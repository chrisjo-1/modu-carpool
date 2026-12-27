import { sendPush } from "./push";
import { db } from "./server";

/**
 * 주간 요약 알림(2026-12-27 사용자 지시 '이용자 붙들기'): 월요일 아침 8시 30분(한국) Vercel 예약 실행이 한 번 보낸다.
 * 내용 = 지난 7일 새로 올라온 카풀 글 수 + (내가 받은) 답 기다리는 신청 수. 둘 다 0이면 그 회원에겐 보내지 않는다.
 * 대상 = 가입을 마친 실회원 중 알림 기기가 있는 사람. 하루 한 번(settings `weekly_digest_day`), 관리자 스위치 `weekly_digest_off`.
 */
export async function weeklyDigestOn() {
  const r = await db()`select value from settings where key = 'weekly_digest_off'`;
  return !(r[0] && String(r[0].value) === "1");
}

export async function runWeeklyDigest(limit = 3000): Promise<{ targets: number; pushed: number; newPosts: number; skipped?: string }> {
  if (!(await weeklyDigestOn())) return { targets: 0, pushed: 0, newPosts: 0, skipped: "off" };
  const sql = db();
  const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const claim = await sql`insert into settings (key, value) values ('weekly_digest_day', ${day})
    on conflict (key) do update set value = excluded.value where settings.value < excluded.value returning value`;
  if (!claim.length) return { targets: 0, pushed: 0, newPosts: 0, skipped: "already" };
  const np = await sql`select count(*)::int as c from posts p join users u on u.id = p.user_id
    where p.created_at > now() - interval '7 days' and not p.demo and not u.test and p.status <> 'closed'`;
  const newPosts = Number(np[0]?.c ?? 0);
  const rows = await sql`
    select u.id, coalesce((select count(*) from requests q join posts p on p.id = q.post_id where p.user_id = u.id and q.status = 'pending'), 0)::int as waiting
    from users u
    where not u.test and not u.blocked and u.withdrawn_at is null and not u.pw_reset_required
      and exists (select 1 from push_subs s where s.user_id = u.id and s.paused_at is null)
    limit ${limit}`;
  let pushed = 0;
  const list = rows.filter((r) => newPosts > 0 || Number(r.waiting) > 0);
  for (let i = 0; i < list.length; i += 20) {
    await Promise.all(
      list.slice(i, i + 20).map(async (r) => {
        const w = Number(r.waiting);
        const parts = [];
        if (newPosts > 0) parts.push(`이번 주 새 카풀 ${newPosts}건이 올라왔어요`);
        if (w > 0) parts.push(`받은 신청 ${w}건이 답을 기다리고 있어요`);
        const n = await sendPush(String(r.id), {
          title: "이번 주 모두의카풀 소식",
          body: parts.join(" · "),
          url: w > 0 ? "/?tab=chat&view=received" : "/",
          tag: `weekly-${day}`,
        });
        if (n) pushed++;
      })
    );
  }
  return { targets: list.length, pushed, newPosts };
}
