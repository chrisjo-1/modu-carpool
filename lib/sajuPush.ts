import { db } from "./server";
import { sendPush } from "./push";
import { pickTodayGood } from "./sajuFun";
import { getSajuExtra, sajuPushOn } from "./sajuExtraServer";

/**
 * 매일 아침(한국 시간 7시 40분 무렵) "오늘의 사주가 도착했어요" 알림. 누르면 /?saju=1 로 열려 오늘의 사주 창이 뜬다.
 * 사주 내용(생년월일·만세력)은 서버에 없으므로 모든 회원에게 같은 알림을 보낸다. 하루 한 번만(settings saju_push_day).
 */
export async function runSajuPush(limit = 3000): Promise<{ targets: number; pushed: number; skipped?: string }> {
  if (!(await sajuPushOn())) return { targets: 0, pushed: 0, skipped: "off" };
  const sql = db();
  const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const claim = await sql`insert into settings (key, value) values ('saju_push_day', ${day})
    on conflict (key) do update set value = excluded.value where settings.value < excluded.value returning value`;
  if (!claim.length) return { targets: 0, pushed: 0, skipped: "already" };
  const extra = await getSajuExtra();
  const phrase = pickTodayGood(day, extra);
  const rows = await sql`
    select u.id from users u
    where not u.test and not u.blocked and u.withdrawn_at is null
      and exists (select 1 from push_subs s where s.user_id = u.id and s.paused_at is null)
    limit ${limit}`;
  let pushed = 0;
  for (let i = 0; i < rows.length; i += 20) {
    await Promise.all(
      rows.slice(i, i + 20).map(async (r) => {
        const n = await sendPush(String(r.id), {
          title: "오늘의 사주가 도착했어요",
          body: `오늘은 "${phrase}" 하는 사람에게 잘해 주세요. 눌러서 내 사주를 확인해 보세요.`,
          url: "/?saju=1",
          tag: `saju-${day}`,
        });
        if (n) pushed++;
      })
    );
  }
  return { targets: rows.length, pushed };
}
