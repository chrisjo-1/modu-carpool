import { createHmac, timingSafeEqual } from "node:crypto";
import { keyedHash } from "./legacy";
import { db, ensureSchema } from "./server";
import { SITE_URL as SITE } from "./site";

/** 수신거부 링크 서명. 비밀 키(SESSION_SECRET)가 있어야 만들 수 있어, 아무 주소나 거부 처리할 수 없다. */
const sign = (email: string) => createHmac("sha256", process.env.SESSION_SECRET ?? "").update(`unsub:${email}`).digest("hex");

export const unsubToken = (email: string) => {
  const e = email.trim().toLowerCase();
  return `${Buffer.from(e).toString("base64url")}.${sign(e)}`;
};

export function emailFromToken(t: string): string | null {
  const [b, s] = t.split(".");
  if (!b || !s || !process.env.SESSION_SECRET) return null;
  const email = Buffer.from(b, "base64url").toString("utf8");
  const a = Buffer.from(s);
  const e = Buffer.from(sign(email));
  return a.length === e.length && timingSafeEqual(a, e) ? email : null;
}

export const unsubUrl = (email: string) => `${SITE}/api/unsubscribe?t=${unsubToken(email)}`;

/** 광고 수신 동의 변경을 기록한다(언제, 누가, 어디서 바꿨는지 증명용). */
export async function logConsent(userId: string | null, email: string, on: boolean, source: string) {
  await ensureSchema();
  await db()`insert into marketing_consent_log (user_id, email, action, source) values (${userId}, ${email.trim().toLowerCase()}, ${on ? "grant" : "revoke"}, ${source})`;
}

/** 발송 제외 주소로 등록하고, 가입 회원이면 광고 동의도 끈다(동의 철회 기록 포함). */
export async function suppress(email: string, reason: string) {
  const e = email.trim().toLowerCase();
  await ensureSchema();
  await db()`insert into mail_suppressions (email, reason) values (${e}, ${reason})
    on conflict (email) do update set reason = excluded.reason, created_at = now()`;
  const u = await db()`update users set marketing = false, marketing_at = now() where lower(email) = ${e} and marketing returning id`;
  if (u.length) await logConsent(String(u[0].id), e, false, reason);
}

/** 광고성 메일을 보내면 안 되는 이유(발송 제외 주소, 정지·테스트·탈퇴 회원). 보내도 되면 빈 문자열. */
export async function suppressedNow(email: string): Promise<string> {
  const e = email.trim().toLowerCase();
  if (e.endsWith("@pending.moducarpool.invalid")) return "명단 대기 임시 주소";
  await ensureSchema();
  const s = await db()`select 1 from mail_suppressions where email = ${e}`;
  if (s.length) return "발송 제외 주소(수신거부·반송·스팸 신고)";
  const u = await db()`select blocked, test, withdrawn_at from users where lower(email) = ${e}`;
  if (u[0] && (u[0].blocked === true || u[0].test === true || u[0].withdrawn_at)) return "정지·테스트·탈퇴 회원";
  // 구 워프에서 탈퇴한 회원(옮겨 온 명단에 탈퇴로 표시된 메일 주소)
  // 같은 메일로 워프에 다시 가입한(탈퇴 안 한 명단 행이 있는) 회원은 막지 않는다
  const l = await db()`select 1 from legacy_members where withdrawn and (email_norm = ${e} or email_h = ${keyedHash(e)})
    and not exists (select 1 from legacy_members a where not coalesce(a.withdrawn, false) and a.email_norm = ${e}) limit 1`;
  if (l.length) return "워프 탈퇴 회원";
  return "";
}

/** suppressedNow를 여러 주소에 한 번에(캠페인 묶음 발송용 — 주소마다 쿼리 3개씩 하면 300통에 1분을 넘겨 예약 실행이 끊겼다, 2026-11-17). 보내면 안 되는 주소만 이유와 함께 돌려준다. */
export async function suppressedMany(emails: string[]): Promise<Map<string, string>> {
  const list = [...new Set(emails.map((x) => x.trim().toLowerCase()).filter(Boolean))];
  const out = new Map<string, string>();
  if (!list.length) return out;
  await ensureSchema();
  const sql = db();
  const hashes = list.map((e) => keyedHash(e));
  const [s, u, l] = await Promise.all([
    sql`select email from mail_suppressions where email = any(${list}::text[])`,
    sql`select lower(email) as email from users where lower(email) = any(${list}::text[]) and (blocked or test or withdrawn_at is not null)`,
    sql`select email_norm, email_h from legacy_members w where withdrawn and (email_norm = any(${list}::text[]) or email_h = any(${hashes}::text[]))
      and not exists (select 1 from legacy_members a where not coalesce(a.withdrawn, false) and a.email_norm is not null and a.email_norm = w.email_norm)`,
  ]);
  const byHash = new Map(list.map((e, i) => [hashes[i], e]));
  for (const r of l) {
    const e = r.email_norm && list.includes(String(r.email_norm)) ? String(r.email_norm) : byHash.get(String(r.email_h));
    if (e) out.set(e, "워프 탈퇴 회원");
  }
  for (const r of u) out.set(String(r.email), "정지·테스트·탈퇴 회원");
  for (const r of s) out.set(String(r.email), "발송 제외 주소(수신거부·반송·스팸 신고)");
  for (const e of list) if (e.endsWith("@pending.moducarpool.invalid")) out.set(e, "명단 대기 임시 주소");
  return out;
}
