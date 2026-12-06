import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { findNewWarp, notifyNewWarpLeave } from "@/lib/withdrawNotify";
import { maskEmail, normEmail } from "@/lib/legacy";
import { sendWithdrawConfirmMail, siteUrl } from "@/lib/mail";
import { body, clientIp, currentUserId, db, ensureSchema, fail, json, overLimit, recordAttempt } from "@/lib/server";
import { hashWithdrawToken, performPurgeInfo, performSelfLeave, performWithdraw, withdrawStatus } from "@/lib/withdraw";

export const dynamic = "force-dynamic";

/**
 * 탈퇴 창구(워프 기존 회원·모두의카풀 가입 회원 공통).
 * - check: 메일 주소로 상태(이용 중·탈퇴됨·기록 없음)와 가입 계정 여부를 알려 준다.
 * - request: kind가 withdraw(탈퇴)면 탈퇴, purge(계속 이용·개인정보만 삭제)면 개인정보 삭제 확인 메일을 보낸다.
 * - confirm: 확인 링크를 누르면 그 처리를 완료한다.
 * - self: 로그인한 본인이 탈퇴 창에서 바로 처리(메일 확인 없음, 2026-12-07 문자 안내 링크용).
 */
export async function POST(req: Request) {
  const b = await body(req);
  try {
    await ensureSchema();
    if (b.action === "check") return check(req, b);
    if (b.action === "request") return request(req, b);
    if (b.action === "confirm") return confirm(b);
    if (b.action === "self") return self(b);
    return json({ error: "잘못된 요청입니다." }, 400);
  } catch (e) {
    return fail(e);
  }
}

async function check(req: Request, b: Record<string, unknown>) {
  const email = normEmail(b.email);
  if (!email) return json({ error: "이메일 형식을 확인해 주세요." }, 400);
  const ip = clientIp(req);
  if (await overLimit("withdraw-ip", ip, 10, 60)) return json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, 429);
  await recordAttempt("withdraw-ip", ip);
  const s = await withdrawStatus(email);
  // 신워프 회원이면 탈퇴 창에 '워프도 함께 탈퇴(7일 안)' 안내를 띄운다(2026-12-01)
  const newWarp = s.state === "active" ? !!(await findNewWarp(email).catch(() => null)) : false;
  return json({ state: s.state, account: s.account, newWarp });
}

async function request(req: Request, b: Record<string, unknown>) {
  const email = normEmail(b.email);
  if (!email) return json({ error: "이메일 형식을 확인해 주세요." }, 400);
  const kind = b.kind === "purge" ? "purge" : "withdraw";
  const ip = clientIp(req);
  if (await overLimit("withdraw-req-ip", ip, 10, 60)) return json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, 429);
  const s = await withdrawStatus(email);
  if (s.state !== "active") return json({ error: "지금 탈퇴 신청할 수 있는 계정이 아니에요." }, 400);
  if (kind === "purge" && !s.account) return json({ error: "이 메일로 이용 중인 계정이 없어서 개인정보만 삭제할 수 없어요. 탈퇴 신청을 이용해 주세요." }, 400);
  if (await overLimit("withdraw-mail", email, 3, 60)) return json({ error: "확인 메일은 1시간에 3번까지 보낼 수 있어요." }, 429);
  await recordAttempt("withdraw-req-ip", ip);
  await recordAttempt("withdraw-mail", email);
  // 메일 한 통에 탈퇴 확인 링크와(계정이 있으면) 개인정보만 삭제 링크를 함께 넣는다.
  const withdrawToken = randomBytes(32).toString("hex");
  await claimToken(withdrawToken, email, "withdraw");
  let purgeLink: string | undefined;
  if (s.account) {
    const purgeToken = randomBytes(32).toString("hex");
    await claimToken(purgeToken, email, "purge");
    purgeLink = `${siteUrl()}/?withdraw=${purgeToken}`;
  }
  const newWarp = !!(await findNewWarp(email).catch(() => null));
  const sent = await sendWithdrawConfirmMail(email, { withdraw: `${siteUrl()}/?withdraw=${withdrawToken}`, purge: purgeLink }, kind, newWarp).catch(() => false);
  if (!sent) return json({ error: "확인 메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요." }, 503);
  return json({ ok: true, sentTo: maskEmail(email), kind });
}

async function claimToken(token: string, email: string, kind: "withdraw" | "purge") {
  await db()`insert into withdraw_claims (token_hash, email_norm, kind, expires_at) values (${hashWithdrawToken(token)}, ${email}, ${kind}, now() + interval '72 hours')`;
}

async function confirm(b: Record<string, unknown>) {
  const token = typeof b.token === "string" && /^[a-f0-9]{64}$/.test(b.token) ? b.token : "";
  if (!token) return json({ error: "링크가 올바르지 않아요." }, 400);
  const c = await db()`update withdraw_claims set used = true
    where token_hash = ${hashWithdrawToken(token)} and not used and expires_at > now() returning email_norm, kind`;
  if (!c.length) return json({ error: "링크가 만료되었거나 이미 사용되었어요. 다시 확인해 주세요." }, 400);
  const email = String(c[0].email_norm);
  const kind = c[0].kind === "purge" ? "purge" : "withdraw";
  // 신워프 회원이면 관리자에게 알린다. 개인정보를 지우기 전에 고유번호를 찾아 두고, 메일은 응답 뒤에 보낸다.
  const warp = await findNewWarp(email).catch(() => null);
  if (kind === "purge") await performPurgeInfo(email);
  else await performWithdraw(email);
  if (warp) after(() => notifyNewWarpLeave(warp, kind).catch((e) => console.warn("[withdraw] 신워프 알림 실패", e)));
  return json({ ok: true, kind });
}

async function self(b: Record<string, unknown>) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "로그인이 필요해요." }, 401);
  if (await overLimit("withdraw-self", uid, 5, 60)) return json({ error: "잠시 후 다시 시도해 주세요." }, 429);
  await recordAttempt("withdraw-self", uid);
  const kind = b.kind === "purge" ? "purge" : "withdraw";
  const u = (await db()`select email from users where id = ${uid} and withdrawn_at is null`)[0];
  if (!u) return json({ error: "이미 탈퇴한 계정이에요." }, 400);
  // 신워프 회원이면 관리자에게 알린다(메일 확인 경로와 같음). 개인정보를 지우기 전에 고유번호를 찾아 둔다.
  const warp = await findNewWarp(normEmail(u.email) ?? "").catch(() => null);
  await performSelfLeave(uid, kind);
  if (warp) after(() => notifyNewWarpLeave(warp, kind).catch((e) => console.warn("[withdraw] 신워프 알림 실패", e)));
  return json({ ok: true, kind });
}
