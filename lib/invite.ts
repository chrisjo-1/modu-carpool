import { db } from "./server";
import { getRules } from "./credits";
import { isUniqueViolation } from "./memberCode";
import { sendPush } from "./push";

/**
 * 초대코드(2026-12-13 사용자 지시 '초대코드를 가입시 적지 못했다면 가입한 이후에도 넣을 수 있게', 초대 전용 짧은 코드·양쪽 크레딧).
 * - 회원마다 6자리 코드(헷갈리는 0·O·1·I 제외)를 처음 열 때 한 번 만든다(고유코드와 별개).
 * - 가입 때 적거나, 가입 뒤 가입한 지 `INVITE_WINDOW_DAYS`일 안에 한 번만 넣을 수 있다.
 * - 초대한 사람·받은 사람 모두 크레딧(rules.invite·rules.invited). 한 사람이 보상받는 초대는 `INVITE_MAX_REWARDS`명까지.
 * - 서로 코드를 주고받는 돌려막기는 막는다(내가 초대한 사람의 코드는 쓸 수 없음).
 */
export const INVITE_WINDOW_DAYS = 30;
export const INVITE_MAX_REWARDS = 30;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const normalizeInvite = (v: unknown): string => (typeof v === "string" ? v.replace(/[\s-]+/g, "").toUpperCase() : "");
export const isInviteShape = (v: string) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(v);

function makeInviteCode(): string {
  const b = new Uint32Array(6);
  crypto.getRandomValues(b);
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[b[i] % ALPHABET.length];
  return s;
}

/** 내 초대코드. 없으면 만든다(겹치면 다시 뽑는다). */
export async function ensureInviteCode(userId: string): Promise<string> {
  const sql = db();
  const cur = await sql`select invite_code from users where id = ${userId}`;
  if (!cur.length) return "";
  if (cur[0].invite_code) return String(cur[0].invite_code);
  for (let i = 0; i < 10; i++) {
    const code = makeInviteCode();
    try {
      const r = await sql`update users set invite_code = ${code} where id = ${userId} and invite_code is null returning invite_code`;
      if (r.length) return String(r[0].invite_code);
      const again = await sql`select invite_code from users where id = ${userId}`;
      if (again[0]?.invite_code) return String(again[0].invite_code);
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new Error("초대코드를 만들지 못했습니다.");
}

export type RedeemResult = { ok: true; reward: number } | { ok: false; error: string };

/** 초대코드를 적용하고 양쪽에 크레딧을 준다. */
export async function redeemInvite(userId: string, rawCode: string): Promise<RedeemResult> {
  const code = normalizeInvite(rawCode);
  if (!isInviteShape(code)) return { ok: false, error: "초대코드는 6자리 영문·숫자예요. 다시 확인해 주세요." };
  const sql = db();
  const me = await sql`select invited_by, created_at, invite_code from users where id = ${userId} and withdrawn_at is null`;
  if (!me.length) return { ok: false, error: "회원 정보를 찾을 수 없어요." };
  if (me[0].invited_by) return { ok: false, error: "이미 초대코드를 입력했어요. 초대코드는 한 번만 쓸 수 있어요." };
  if (me[0].invite_code === code) return { ok: false, error: "내 초대코드는 쓸 수 없어요." };
  if (Date.now() - new Date(String(me[0].created_at)).getTime() > INVITE_WINDOW_DAYS * 86400_000)
    return { ok: false, error: `초대코드는 가입 후 ${INVITE_WINDOW_DAYS}일 안에만 입력할 수 있어요.` };
  const inv = await sql`select id, invited_by from users where invite_code = ${code} and withdrawn_at is null and not blocked`;
  if (!inv.length) return { ok: false, error: "없는 초대코드예요. 다시 확인해 주세요." };
  const inviter = String(inv[0].id);
  if (inviter === userId) return { ok: false, error: "내 초대코드는 쓸 수 없어요." };
  if (String(inv[0].invited_by ?? "") === userId) return { ok: false, error: "서로 초대할 수는 없어요." };
  const cnt = await sql`select count(*)::int as n from users where invited_by = ${inviter}`;
  if (Number(cnt[0].n) >= INVITE_MAX_REWARDS) return { ok: false, error: "이 초대코드는 더 이상 쓸 수 없어요." };
  // 한 번만: 아직 초대받은 적 없을 때만 표시한다(동시에 두 번 눌러도 한 번만 통과)
  const mark = await sql`update users set invited_by = ${inviter}, invited_at = now() where id = ${userId} and invited_by is null returning id`;
  if (!mark.length) return { ok: false, error: "이미 초대코드를 입력했어요. 초대코드는 한 번만 쓸 수 있어요." };
  const rules = await getRules();
  const toMe = await pay(userId, "invited", rules.invited, `invited:${inviter}`);
  const toInviter = await pay(inviter, "invite", rules.invite, `invite:${userId}`);
  if (toInviter > 0) sendPush(inviter, { title: "초대한 친구가 가입했어요", body: `초대코드로 새 회원이 들어와 ${toInviter.toLocaleString("ko-KR")} 크레딧을 드렸어요.`, url: "/?tab=me", tag: `invite-${userId}` }).catch(() => {});
  return { ok: true, reward: toMe };
}

/** 크레딧 지급(같은 대상은 한 번만: day 칸에 대상 표시를 넣고 고유 색인으로 막는다). */
async function pay(userId: string, reason: "invite" | "invited", amount: number, key: string): Promise<number> {
  if (!amount) return 0;
  const rows = await db()`
    with ins as (
      insert into credit_ledger (user_id, amount, reason, memo, day)
      values (${userId}, ${amount}, ${reason}, '', ${key})
      on conflict do nothing returning amount)
    update users set credits = credits + coalesce((select sum(amount) from ins), 0) where id = ${userId}
    returning (select coalesce(sum(amount), 0) from ins)::int as added`;
  return rows.length ? Number(rows[0].added) : 0;
}

/** 내 초대 현황 */
export async function inviteStatus(userId: string) {
  const sql = db();
  const code = await ensureInviteCode(userId);
  const [me, cnt, earned] = await Promise.all([
    sql`select invited_by, created_at from users where id = ${userId}`,
    sql`select count(*)::int as n from users where invited_by = ${userId}`,
    sql`select coalesce(sum(amount), 0)::int as s from credit_ledger where user_id = ${userId} and reason = 'invite'`,
  ]);
  const created = new Date(String(me[0]?.created_at)).getTime();
  const rules = await getRules();
  return {
    code,
    invited: !!me[0]?.invited_by,
    canEnter: !me[0]?.invited_by && Date.now() - created <= INVITE_WINDOW_DAYS * 86400_000,
    windowDays: INVITE_WINDOW_DAYS,
    count: Number(cnt[0].n),
    earned: Number(earned[0].s),
    maxRewards: INVITE_MAX_REWARDS,
    rewardInviter: rules.invite,
    rewardInvited: rules.invited,
  };
}
