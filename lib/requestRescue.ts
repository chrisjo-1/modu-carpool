import { sendPush } from "./push";
import { db } from "./server";

/**
 * 응답 없는 신청 구하기(2026-12-27 사용자 지시 '이용자 붙들기', 근거: 최근 30일 신청 37건 중 수락 3건).
 * 신청이 48시간 넘게(7일 안) 대기이면 — 24시간 뒤 비상 연락처 알림(lib/contactReveal.ts)과 겹치지 않게 그 다음 단계로 —
 *  · 신청자에게: 같은 길(출발·도착 모두 3km 안)·같은 역할의 다른 진행 중 글을 최대 3개 찾아 알림(누르면 가장 가까운 글 상세), 없으면 일반 안내
 *  · 글쓴이에게: 답을 기다리는 신청이 있다고 한 번 더 알림
 * 신청마다 한 번(requests.rescue_at). 끝난 글·마감 글·차단 사이·탈퇴·정지 회원 제외. 관리자 스위치 settings `req_rescue_off`.
 * 문구는 정보성(혜택·이벤트 표현 없음).
 */
export const RESCUE_AFTER_HOURS = 48;
const KM = 3;

export async function requestRescueOn() {
  const r = await db()`select value from settings where key = 'req_rescue_off'`;
  return !(r[0] && String(r[0].value) === "1");
}

export async function runRequestRescue(limit = 20) {
  const sql = db();
  const rows = await sql`
    select q.id, q.post_id, q.user_id as req_id, p.user_id as owner_id, p.origin, p.dest, p.role,
      p.origin_lat, p.origin_lng, p.dest_lat, p.dest_lng
    from requests q join posts p on p.id = q.post_id join users o on o.id = p.user_id join users a on a.id = q.user_id
    where q.status = 'pending' and q.rescue_at is null
      and q.created_at < now() - make_interval(hours => ${RESCUE_AFTER_HOURS})
      and q.created_at > now() - interval '7 days'
      and p.status <> 'closed' and (p.regular or p.depart_at > now())
      and not o.blocked and o.withdrawn_at is null and not a.blocked and a.withdrawn_at is null
      and not exists (select 1 from blocks k where (k.blocker = q.user_id and k.blocked = p.user_id) or (k.blocker = p.user_id and k.blocked = q.user_id))
    order by q.created_at limit ${limit}`;
  let n = 0;
  const ownerSeen = new Set<string>();
  for (const r of rows) {
    const claim = await sql`update requests set rescue_at = now() where id = ${r.id} and rescue_at is null and status = 'pending' returning id`;
    if (!claim.length) continue;
    const route = `${r.origin} → ${r.dest}`;
    let alts: { id: string }[] = [];
    if (r.origin_lat != null && r.origin_lng != null && r.dest_lat != null && r.dest_lng != null) {
      const olat = Number(r.origin_lat), olng = Number(r.origin_lng), dlat = Number(r.dest_lat), dlng = Number(r.dest_lng);
      alts = (await sql`
        select p2.id,
          sqrt(power((p2.origin_lat - ${olat}) * 111, 2) + power((p2.origin_lng - ${olng}) * 111 * cos(radians(${olat})), 2)) as od
        from posts p2 join users u2 on u2.id = p2.user_id
        where p2.id <> ${r.post_id} and p2.role = ${r.role} and p2.user_id <> ${r.req_id} and p2.status <> 'closed'
          and (p2.regular or p2.depart_at > now()) and not p2.demo
          and not u2.test and not u2.blocked and u2.withdrawn_at is null
          and p2.origin_lat is not null and p2.dest_lat is not null
          and sqrt(power((p2.origin_lat - ${olat}) * 111, 2) + power((p2.origin_lng - ${olng}) * 111 * cos(radians(${olat})), 2)) <= ${KM}
          and sqrt(power((p2.dest_lat - ${dlat}) * 111, 2) + power((p2.dest_lng - ${dlng}) * 111 * cos(radians(${dlat})), 2)) <= ${KM}
          and not exists (select 1 from requests q2 where q2.post_id = p2.id and q2.user_id = ${r.req_id})
          and not exists (select 1 from blocks k where (k.blocker = ${r.req_id} and k.blocked = p2.user_id) or (k.blocker = p2.user_id and k.blocked = ${r.req_id}))
        order by od limit 3`) as { id: string }[];
    }
    if (alts.length) {
      await sendPush(String(r.req_id), {
        title: `답을 기다리는 중이에요 · 같은 길 카풀 ${alts.length}건`,
        body: `${route} 신청에 아직 답이 없어요. 같은 길로 가는 다른 글을 찾아 왔어요.`.slice(0, 120),
        url: `/?p=${alts[0].id}`,
        tag: `rescue-${r.id}`,
      }).catch(() => undefined);
    } else {
      await sendPush(String(r.req_id), {
        title: "신청에 아직 답이 없어요",
        body: `${route} · 찾기에서 다른 글을 더 둘러보거나, 내 카풀을 올려 두면 상대가 먼저 찾아올 수 있어요.`.slice(0, 120),
        url: "/",
        tag: `rescue-${r.id}`,
      }).catch(() => undefined);
    }
    if (!ownerSeen.has(String(r.owner_id))) {
      ownerSeen.add(String(r.owner_id));
      const c = await sql`select count(*)::int as c from requests q join posts p on p.id = q.post_id where p.user_id = ${r.owner_id} and q.status = 'pending'`;
      await sendPush(String(r.owner_id), {
        title: `답을 기다리는 신청 ${c[0]?.c ?? 1}건`,
        body: "신청하신 분이 이틀 넘게 기다리고 있어요. 수락하거나 거절해 주세요.",
        url: "/?tab=chat&view=received",
        tag: `rescue-o-${r.owner_id}`,
      }).catch(() => undefined);
    }
    n++;
  }
  return n;
}

let lastTry = 0;
/** GET /api/posts after()에서 부른다. 인스턴스 10분 + DB 30분에 한 번. */
export async function maybeRunRequestRescue() {
  if (Date.now() - lastTry < 600_000) return null;
  lastTry = Date.now();
  if (!(await requestRescueOn())) return null;
  const claim = await db()`insert into settings (key, value) values ('req_rescue_at', ${String(Date.now())})
    on conflict (key) do update set value = excluded.value where settings.value::bigint < ${Date.now() - 1_800_000} returning value`;
  if (!claim.length) return null;
  return runRequestRescue();
}
