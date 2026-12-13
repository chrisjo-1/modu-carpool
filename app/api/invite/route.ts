import { redeemInvite, inviteStatus } from "@/lib/invite";
import { body, currentUserId, ensureSchema, fail, json, needLogin, overLimit, recordAttempt } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 내 초대코드·초대 현황 */
export async function GET() {
  const me = await currentUserId();
  if (!me) return needLogin();
  try {
    await ensureSchema();
    return json(await inviteStatus(me));
  } catch (e) {
    return fail(e);
  }
}

/** 초대코드 입력(가입 뒤): {code} — 한 번만, 가입 후 30일 안 */
export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  try {
    await ensureSchema();
    // 코드 알아맞히기 방지: 한 사람이 1시간에 10번까지
    if (await overLimit("invite-try", me, 10, 60)) return json({ error: "시도가 너무 많아요. 잠시 후 다시 해 주세요." }, 429);
    await recordAttempt("invite-try", me);
    const r = await redeemInvite(me, String(b.code ?? ""));
    if (!r.ok) return json({ error: r.error }, 400);
    return json({ ok: true, reward: r.reward, status: await inviteStatus(me) });
  } catch (e) {
    return fail(e);
  }
}
