import { resetBlockCache } from "./contactBlock";
import { db } from "./server";

/**
 * 문자 제외·메모(2026-12-09 사용자 지시 '유효하지 않은 번호나 추후 다시 보내지 말아야 할 번호에 대해 문자 발송 시스템 모두에 메모를 남기거나 제외 처리').
 * 표 phone_notes(k = 번호의 숫자만, 번호가 없거나 형식이 틀리면 'w:고유번호'·'u:회원ID') — 사유·메모·제외 여부.
 * 제외(blocked)한 숫자 번호는 contactBlock `blockedPhones`에 합쳐져서 개인정보 문자·휴대폰 번호 탭·같은 길 연락처·신청 문자·알림톡이 모두 막는다.
 * 번호는 이 표에만 있고 목록·응답에는 끝 4자리만 낸다.
 */
export type NoteReason = "invalid" | "nosend" | "other";
export const NOTE_REASONS: NoteReason[] = ["invalid", "nosend", "other"];
export type PhoneNote = { reason: NoteReason; memo: string; blocked: boolean; at: string };

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const rowNote = (r: { reason: unknown; memo: unknown; blocked: unknown; updated_at: unknown }): PhoneNote => ({
  reason: (NOTE_REASONS.includes(r.reason as NoteReason) ? r.reason : "other") as NoteReason,
  memo: String(r.memo ?? ""), blocked: !!r.blocked, at: new Date(r.updated_at as string).toISOString(),
});

/** 회원(워프 고유번호 또는 앱 회원 ID)이 쓰는 메모 열쇠를 찾는다: 워프 명단 번호 → 앱 연락처 숫자 → 번호가 없으면 w:/u: 열쇠 */
export async function resolveKey(warpId: string, userId: string): Promise<{ k: string; warpId: string } | null> {
  const sql = db();
  const w = warpId.trim().toUpperCase();
  const l = w
    ? (await sql`select warp_id, phone_norm from legacy_members where upper(warp_id) = ${w} limit 1`)[0]
    : userId
      ? (await sql`select warp_id, phone_norm from legacy_members where matched_user::text = ${userId} order by (src_no like '신워프%') desc limit 1`)[0]
      : undefined;
  if (l) {
    const d = digits(l.phone_norm);
    return { k: d.length >= 8 ? d : `w:${String(l.warp_id).toUpperCase()}`, warpId: String(l.warp_id).toUpperCase() };
  }
  if (userId) {
    const u = (await sql`select contact from users where id::text = ${userId}`)[0];
    if (!u) return null;
    const d = digits(u.contact);
    return { k: d.length >= 9 ? d : `u:${userId}`, warpId: "" };
  }
  return null;
}

export async function setNote(k: string, warpId: string, n: { reason: NoteReason; memo: string; blocked: boolean }, by: string) {
  await db()`insert into phone_notes (k, warp_id, reason, memo, blocked, by) values (${k}, ${warpId}, ${n.reason}, ${n.memo}, ${n.blocked}, ${by})
    on conflict (k) do update set reason = excluded.reason, memo = excluded.memo, blocked = excluded.blocked, warp_id = excluded.warp_id, by = excluded.by, updated_at = now()`;
  resetBlockCache();
}

export async function clearNote(k: string) {
  await db()`delete from phone_notes where k = ${k}`;
  resetBlockCache();
}

/** 워프 고유번호·앱 회원 ID 여러 명의 메모를 한 번에 찾는다(목록 화면용). 키 = 'w:고유번호'(대문자) / 'u:회원ID' */
export async function notesFor(warpIds: string[], userIds: string[]): Promise<Map<string, PhoneNote>> {
  const out = new Map<string, PhoneNote>();
  const w = [...new Set(warpIds.map((x) => x.toUpperCase()).filter(Boolean))];
  const u = [...new Set(userIds.filter(Boolean))];
  if (!w.length && !u.length) return out;
  const rows = await db()`
    select 'w:' || upper(l.warp_id) as who, n.reason, n.memo, n.blocked, n.updated_at
      from legacy_members l join phone_notes n on n.k = regexp_replace(coalesce(l.phone_norm, ''), '\\D', '', 'g') or n.k = 'w:' || upper(l.warp_id)
      where upper(l.warp_id) = any(${w}::text[])
    union all
    select 'u:' || x.uid, n.reason, n.memo, n.blocked, n.updated_at
      from (select id::text as uid, regexp_replace(coalesce(contact, ''), '\\D', '', 'g') as d from users where id::text = any(${u}::text[])) x
      join phone_notes n on n.k = x.d or n.k = 'u:' || x.uid
    union all
    select 'u:' || l.matched_user::text, n.reason, n.memo, n.blocked, n.updated_at
      from legacy_members l join phone_notes n on n.k = regexp_replace(coalesce(l.phone_norm, ''), '\\D', '', 'g') or n.k = 'w:' || upper(l.warp_id)
      where l.matched_user::text = any(${u}::text[])`;
  for (const r of rows) {
    const key = String(r.who);
    const cur = out.get(key);
    if (!cur || (!cur.blocked && r.blocked)) out.set(key, rowNote(r as never));
  }
  return out;
}

/** 관리 목록: 메모·제외한 번호 전체(번호는 끝 4자리만) */
export async function listNotes() {
  const rows = await db()`select k, warp_id, reason, memo, blocked, by, updated_at from phone_notes order by updated_at desc limit 500`;
  return rows.map((r) => ({
    k: String(r.k), tail: /^[0-9]+$/.test(String(r.k)) ? String(r.k).slice(-4) : "", warpId: String(r.warp_id ?? ""),
    by: String(r.by ?? ""), ...rowNote(r as never),
  }));
}
