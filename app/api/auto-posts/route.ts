import { AUTO_MAX, AUTO_MAX_WEEKS, LEAD_OPTIONS, kstDate, nextSlot } from "@/lib/autoPost";
import { body, currentUserId, db, ensureSchema, fail, isUuid, json, needLogin } from "@/lib/server";
import { validDays } from "@/lib/time";

export const dynamic = "force-dynamic";

/** 자동 등록(lib/autoPost.ts) — GET 내 목록 / POST 글 하나로 만들기 / PATCH 켜기·멈춤 / DELETE 지우기 */
export async function GET() {
  const me = await currentUserId();
  if (!me) return needLogin();
  try {
    await ensureSchema();
    const rows = await db()`select a.*, (select count(*)::int from posts p where p.auto_id = a.id) as made,
        (select count(*)::int from requests q join posts p on p.id = q.post_id where p.auto_id = a.id) as asked
      from auto_posts a where a.user_id = ${me} order by a.active desc, a.created_at desc limit 20`;
    return json({
      max: AUTO_MAX,
      items: rows.map((r) => {
        const n = r.active ? nextSlot(r as never) : null;
        return {
          id: String(r.id), role: r.role, origin: r.origin, dest: r.dest, days: r.days, timeGo: r.time_go,
          leadHours: Number(r.lead_hours), until: String(r.until).slice(0, 10), active: !!r.active,
          made: Number(r.made), asked: Number(r.asked), lastPostId: r.last_post_id ? String(r.last_post_id) : null,
          next: n ? { date: n.ymd, publishAt: n.publish, departAt: n.depart } : null,
        };
      }),
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  if (!isUuid(b.postId)) return json({ error: "잘못된 요청입니다." }, 400);
  if (!validDays(b.days)) return json({ error: "자동으로 올릴 요일을 하나 이상 골라 주세요." }, 400);
  const lead = Number(b.leadHours);
  if (!LEAD_OPTIONS.includes(lead)) return json({ error: "올리는 시점을 골라 주세요." }, 400);
  const weeks = Math.round(Number(b.weeks));
  if (!(weeks >= 1 && weeks <= AUTO_MAX_WEEKS)) return json({ error: `기간은 1~${AUTO_MAX_WEEKS}주로 골라 주세요.` }, 400);
  try {
    await ensureSchema();
    const sql = db();
    const [p] = await sql`select * from posts where id = ${b.postId} and user_id = ${me} and not regular and not coalesce(demo, false)`;
    if (!p) return json({ error: "내 1회 카풀 글만 자동 등록할 수 있어요." }, 404);
    if (p.origin_lat == null || p.dest_lat == null) return json({ error: "출발지·도착지 위치가 있는 글만 자동 등록할 수 있어요." }, 400);
    const on = await sql`select count(*)::int as n from auto_posts where user_id = ${me} and active`;
    if (Number(on[0]?.n) >= AUTO_MAX) return json({ error: `자동 등록은 ${AUTO_MAX}개까지 켤 수 있어요. 내 정보 › 자동 등록에서 하나를 끄고 다시 해 주세요.` }, 429);
    const depart = new Date(p.depart_at as string).getTime();
    const timeGo = new Date(depart + 9 * 3600_000).toISOString().slice(11, 16);
    const until = kstDate(Date.now() + weeks * 7 * 86400_000);
    const [a] = await sql`insert into auto_posts (user_id, role, kind, price, origin, dest, origin_lat, origin_lng, dest_lat, dest_lng, seats, note, tags, days, time_go, lead_hours, until, last_for, last_post_id)
      values (${me}, ${p.role}, ${p.kind}, ${Number(p.price) || 0}, ${p.origin}, ${p.dest}, ${p.origin_lat}, ${p.origin_lng}, ${p.dest_lat}, ${p.dest_lng},
              ${p.seats}, ${p.note ?? ""}, ${p.tags ?? []}::text[], ${b.days}, ${timeGo}, ${lead}, ${until}, ${kstDate(depart)}, ${p.id})
      returning id`;
    await sql`update posts set auto_id = ${a.id} where id = ${p.id}`;
    return json({ id: String(a.id), until });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  if (!isUuid(b.id) || typeof b.active !== "boolean") return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    const sql = db();
    if (b.active) {
      const on = await sql`select count(*)::int as n from auto_posts where user_id = ${me} and active and id <> ${b.id}`;
      if (Number(on[0]?.n) >= AUTO_MAX) return json({ error: `자동 등록은 ${AUTO_MAX}개까지 켤 수 있어요.` }, 429);
    }
    // 다시 켤 때 끝나는 날이 지났으면 4주 늘린다
    const rows = await sql`update auto_posts set active = ${b.active}, asked_at = null,
        until = case when ${b.active} and until < (now() at time zone 'Asia/Seoul')::date + 1 then (now() at time zone 'Asia/Seoul')::date + 28 else until end
      where id = ${b.id} and user_id = ${me} returning id`;
    if (!rows.length) return json({ error: "권한이 없습니다." }, 403);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const id = new URL(req.url).searchParams.get("id");
  if (!isUuid(id)) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    const rows = await db()`delete from auto_posts where id = ${id} and user_id = ${me} returning id`;
    if (!rows.length) return json({ error: "권한이 없습니다." }, 403);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
