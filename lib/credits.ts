import { db } from "./server";

/** 크레딧 기준(관리자 화면에서 바꿀 수 있다). nudge 는 '메일로 알리기' 1회에 차감하는 양. */
export const DEFAULT_RULES = { signup: 1000, attend: 100, post: 1000, nudge: 500, legacy: 2000, car: 1000, photo: 1000, firstpost: 2000, subway: 2000, sit: 200, spot: 200, karrot: 1000, note: 500, invite: 1000, invited: 1000, kakaomail: 3000 };
export type Rules = typeof DEFAULT_RULES;
export const REASON_LABEL: Record<string, string> = {
  signup: "가입 축하",
  legacy: "워프 회원 이전 축하",
  car: "차량 등록 축하",
  photo: "프로필 사진 등록 축하",
  feedback: "의견 감사",
  firstpost: "첫 카풀 등록 축하",
  subway: "지하철 출퇴근 등록 축하",
  karrot: "당근함 첫 물건 등록 축하",
  warp_credit: "워프 크레딧 이관",
  sit: "지하철 앉아가기(하루 1회)",
  spot: "지하철 자리 위치 남기기(하루 1회)",
  photo_del: "프로필 사진 삭제 차감",
  attend: "출석",
  post: "카풀 게시",
  nudge: "메일로 알리기",
  admin: "운영자 지급·회수",
  refund: "환불",
  call: "주변 호출",
  match: "매칭 회원 열람",
  penpal: "손편지매칭에서 사용",
  note: "쪽지 보내기",
  note_refund: "쪽지 무응답 절반 환불",
  invite: "친구 초대 보상",
  invited: "초대코드 입력 보상",
  kakaomail: "카카오메일 사용 보상",
};

export async function getRules(): Promise<Rules> {
  const rows = await db()`select value from settings where key = 'credit_rules'`;
  try {
    const v = rows.length ? JSON.parse(String(rows[0].value)) : {};
    const out = { ...DEFAULT_RULES };
    for (const k of Object.keys(out) as (keyof Rules)[]) if (Number.isInteger(v[k]) && v[k] >= 0 && v[k] <= 1_000_000) out[k] = v[k];
    return out;
  } catch {
    return { ...DEFAULT_RULES };
  }
}

/** 한국 날짜(YYYY-MM-DD). 출석·게시 적립은 하루 한 번 */
export const kstDay = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);

/**
 * 적립. 같은 날 같은 사유(출석·게시)나 가입 축하가 이미 있으면 아무것도 하지 않고 0을 돌려준다.
 * 장부 기록과 잔액 변경을 한 문장으로 처리해 중복 지급을 막는다.
 * 고유 색인이 없는 사유(sit 등)도 같은 날(한 번만 주는 사유는 day '') 기록이 있으면 주지 않는다(2026-11-13, sit 하루 여러 번 적립되던 문제).
 */
export async function grant(userId: string, reason: "signup" | "attend" | "post" | "legacy" | "car" | "photo" | "firstpost" | "subway" | "sit" | "spot" | "karrot", memo = ""): Promise<number> {
  const rules = await getRules();
  const amount = rules[reason];
  if (!amount) return 0;
  const day = reason === "signup" || reason === "legacy" || reason === "car" || reason === "photo" || reason === "firstpost" || reason === "subway" || reason === "karrot" ? "" : kstDay();
  const rows = await db()`
    with ins as (
      insert into credit_ledger (user_id, amount, reason, memo, day)
      select ${userId}, ${amount}, ${reason}, ${memo}, ${day}
      where not exists (select 1 from credit_ledger where user_id = ${userId} and reason = ${reason} and day = ${day})
      on conflict do nothing returning amount)
    update users set credits = credits + coalesce((select sum(amount) from ins), 0) where id = ${userId}
    returning (select coalesce(sum(amount), 0) from ins)::int as added`;
  return rows.length ? Number(rows[0].added) : 0;
}

/** 정해진 금액을 차감한다. 잔액이 모자라도 음수 잔액이 되며(음수 허용), 장부에 그대로 남긴다. */
export async function charge(userId: string, amount: number, reason: string, memo = ""): Promise<number> {
  if (amount <= 0) return 0;
  const rows = await db()`
    with u as (update users set credits = credits - ${amount} where id = ${userId} returning id)
    insert into credit_ledger (user_id, amount, reason, memo) select id, ${-amount}, ${reason}, ${memo} from u returning id`;
  return rows.length ? -amount : 0;
}

/** 차감. 잔액이 모자라면 false. */
export async function spend(userId: string, amount: number, reason: string, memo = ""): Promise<boolean> {
  if (amount <= 0) return true;
  const rows = await db()`
    with u as (update users set credits = credits - ${amount} where id = ${userId} and credits >= ${amount} returning id)
    insert into credit_ledger (user_id, amount, reason, memo) select id, ${-amount}, ${reason}, ${memo} from u returning id`;
  return rows.length > 0;
}

/** 운영자 지급(+)·회수(-). 회수로 잔액이 0 아래로 내려가지는 않는다. */
export async function adjust(userId: string, amount: number, memo: string) {
  // 실제로 바뀐 양(회수는 잔액까지만)을 장부에 남긴다.
  const rows = await db()`
    with o as (select id, credits from users where id = ${userId}),
    u as (update users set credits = o.credits + greatest(${amount}::int, -o.credits) from o where users.id = o.id
          returning users.id, users.credits, greatest(${amount}::int, -o.credits) as delta)
    insert into credit_ledger (user_id, amount, reason, memo) select id, delta, 'admin', ${memo} from u where delta <> 0
    returning (select credits from u) as credits`;
  if (!rows.length) {
    const cur = await db()`select credits from users where id = ${userId}`;
    return cur.length ? Number(cur[0].credits) : null;
  }
  return rows.length ? Number(rows[0].credits) : null;
}

/** 워프 고유번호를 직접 입력해 연결된 회원이면 이전 축하 크레딧을 한 번 지급한다. */
export async function grantLegacy(userId: string): Promise<number> {
  const hit = await db()`select 1 from legacy_members l join users u on u.id = l.matched_user where l.matched_user = ${userId} and l.matched_by = '번호입력' and u.email_verified limit 1`;
  return hit.length ? grant(userId, "legacy") : 0;
}
