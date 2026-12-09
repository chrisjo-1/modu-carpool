import { db } from "./server";

/**
 * 연락 금지 번호(2026-12-01 사용자 지시 '특정 번호 회원에게 문자·메일 등이 발송되지 않게 막아').
 * settings `contact_block_phones` = 숫자만 적은 번호 JSON 배열(번호는 저장소에 적지 않고 DB에만 둔다). 이 번호를 가진 워프 명단·회원에게는
 * 관리자 화면의 문자 보내기·번호 보기·알림톡·문자 대상 명단에서 번호를 보이지 않고 막는다.
 * 메일은 그 회원들의 주소를 mail_suppressions에 넣어 막는다(캠페인·알림·근처 운전자 메일 모두 이 표를 본다).
 */
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
let cache: { at: number; set: Set<string> } | null = null;

export async function blockedPhones(): Promise<Set<string>> {
  if (cache && Date.now() - cache.at < 20_000) return cache.set;
  const r = await db()`select value from settings where key = 'contact_block_phones'`.catch(() => []);
  // 관리자가 '메모·제외'로 막은 번호(phone_notes, 번호 칸 k가 숫자인 것)도 같은 막기에 합친다
  const noted = await db()`select k from phone_notes where blocked and k ~ '^[0-9]+$'`.catch(() => []);
  let list: string[] = [];
  try {
    list = JSON.parse(String(r[0]?.value ?? "[]"));
  } catch {
    list = [];
  }
  cache = { at: Date.now(), set: new Set([...list, ...noted.map((x) => String(x.k))].map(digits).filter(Boolean)) };
  return cache.set;
}

export function resetBlockCache() {
  cache = null;
}

export async function isPhoneBlocked(phone: unknown): Promise<boolean> {
  const p = digits(phone);
  return !!p && (await blockedPhones()).has(p);
}

/** 회원(또는 워프 고유번호)이 연락 금지 번호를 가졌는지: 워프 명단 번호·앱 연락처 둘 다 본다 */
export async function isContactBlocked(userId: string | null, warpId = ""): Promise<boolean> {
  const set = await blockedPhones();
  if (!set.size) return false;
  const rows = await db()`select regexp_replace(coalesce(l.phone, ''), '\\D', '', 'g') as p from legacy_members l
      where (${userId ?? ""} <> '' and l.matched_user::text = ${userId ?? ""}) or (${warpId} <> '' and upper(l.warp_id) = upper(${warpId}))
    union all select regexp_replace(coalesce(contact, ''), '\\D', '', 'g') from users where ${userId ?? ""} <> '' and id::text = ${userId ?? ""}`;
  return rows.some((r) => set.has(String(r.p)));
}
