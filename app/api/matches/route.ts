import { spend } from "@/lib/credits";
import { matchViewCost, matchesFor, nearbyMoves, routeInsights } from "@/lib/matchServer";
import { body, currentUserId, db, ensureSchema, fail, json, needLogin, photoUrl } from "@/lib/server";
import { withMe } from "@/lib/withMe";

export const dynamic = "force-dynamic";

/**
 * GET ?post=글ID — 내 글과 매칭 가능성 있는 회원 글(점수 순).
 * 열람 비용(settings match_view_cost)이 0이면 바로 목록, 0보다 크고 아직 안 냈으면 {locked, cost, count}만.
 * POST {post} — 비용을 내고 열람(같은 글은 한 번만).
 * GET ?post=글ID&lines=1 — 찾기 지도(2026-11-07 사용자 지시): 아무 공개 글이나 그 글과 같은 길 회원의 경로 좌표만(최대 15, 이름·회원번호 없음).
 * GET ?post=글ID&near=1 — 내 출발지 3km 안에서 출발하는 회원들의 도착 지역별 인원(2027-01-02, 내 글만).
 * 위 두 가지에 &rev=1을 붙이면 내 정기카풀의 반대 방향(출근↔퇴근)으로(내 글만, 2027-01-03).
 */
async function own(me: string, postId: string) {
  const r = await db()`select 1 from posts where id = ${postId} and user_id = ${me}`;
  return r.length > 0;
}

export async function GET(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  // 남의 글 상세 '나와의 매칭'(2026-11-27): ?with=글ID → 내 글(없으면 출퇴근 정보)과의 매칭률·경로 좌표
  const withId = new URL(req.url).searchParams.get("with") ?? "";
  if (withId) {
    if (!/^[0-9a-f-]{36}$/i.test(withId)) return json({ error: "잘못된 요청입니다." }, 400);
    try {
      await ensureSchema();
      const r = await withMe(me, withId);
      return json(r ?? { skip: true });
    } catch (e) {
      return fail(e);
    }
  }
  const postId = new URL(req.url).searchParams.get("post") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    const rev = new URL(req.url).searchParams.get("rev") === "1" && (await own(me, postId));
    if (new URL(req.url).searchParams.get("lines") === "1") {
      const ok = await db()`select 1 from posts p join users u on u.id = p.user_id
        where p.id = ${postId} and p.status <> 'closed' and not u.blocked and u.withdrawn_at is null and (p.regular or p.depart_at > now() - interval '1 day')`;
      if (!ok.length) return json({ lines: [] });
      const [{ items }, insights] = await Promise.all([matchesFor(postId, rev), routeInsights(postId, rev).catch(() => null)]);
      const lines = items.slice(0, 15).filter((m) => m.dLat != null).map((m) => ({
        role: m.role, warp: m.warp, chance: m.chance, timeFit: m.timeFit,
        o: [m.oLat, m.oLng], d: [m.dLat, m.dLng], postId: m.warp ? "" : m.postId,
        // 지도 아래 목록용(2026-12-02 사용자 지시). 워프 정기카풀은 집·회사 주소라 장소 이름·코드는 빼고 지역만
        origin: m.warp ? "" : m.origin, dest: m.warp ? "" : m.dest, oArea: m.oArea, dArea: m.dArea, code: m.warp ? "" : m.code,
        regular: m.regular, timeGo: m.timeGo, departAt: m.departAt, onRoute: m.onRoute, dayOk: m.dayOk,
      }));
      return json({ lines, total: items.length, warp: items.filter((m) => m.warp).length, fit: items.filter((m) => m.timeFit).length, insights });
    }
    if (!(await own(me, postId))) return json({ error: "내 글에서만 볼 수 있어요." }, 403);
    if (new URL(req.url).searchParams.get("near") === "1") return json((await nearbyMoves(postId, rev)) ?? { n: 0, drivers: 0, riders: 0, areas: 0, radius: 3, moves: [] });
    const [{ mine, items }, cost] = await Promise.all([matchesFor(postId), matchViewCost()]);
    if (!mine) return json({ error: "글을 찾을 수 없어요." }, 404);
    const paid = cost > 0 ? (await db()`select 1 from match_views where user_id = ${me} and post_id = ${postId}`).length > 0 : true;
    if (!paid) return json({ locked: true, cost, count: items.length, needDest: mine.workLat == null });
    return json({
      locked: false, cost, count: items.length, needDest: mine.workLat == null,
      items: items.map(({ userId, photoV, oLat, oLng, dLat, dLng, warpId: _w, ...m }) => ({ ...m, photo: photoUrl(userId, photoV) })),
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  const postId = String(b.post ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(postId)) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    if (!(await own(me, postId))) return json({ error: "내 글에서만 볼 수 있어요." }, 403);
    const cost = await matchViewCost();
    const already = await db()`select 1 from match_views where user_id = ${me} and post_id = ${postId}`;
    if (!already.length) {
      if (cost > 0 && !(await spend(me, cost, "match", `매칭 회원 열람 ${postId.slice(0, 8)}`))) return json({ error: `크레딧이 모자라요. 열람에는 ${cost.toLocaleString("ko-KR")} 크레딧이 필요해요.` }, 402);
      await db()`insert into match_views (user_id, post_id, paid) values (${me}, ${postId}, ${cost}) on conflict do nothing`;
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
