import { db } from "./server";
import { getRules } from "./credits";
import { isKakaoMail } from "./kakaoMailShape";

export { isKakaoMail };

/**
 * 카카오메일 보너스 지급(회원당 1회: 고유 색인 credit_kakaomail_uniq). 이메일 인증이 끝난 주소에만 준다.
 * 돌려주는 값: 이번에 지급한 크레딧(이미 받았거나 대상이 아니면 0).
 */
export async function grantKakaoMail(userId: string, email: string): Promise<number> {
  if (!isKakaoMail(email)) return 0;
  const amount = (await getRules()).kakaomail;
  if (!amount) return 0;
  const rows = await db()`
    with ins as (
      insert into credit_ledger (user_id, amount, reason, memo, day)
      values (${userId}, ${amount}, 'kakaomail', '', '')
      on conflict do nothing returning amount)
    update users set credits = credits + coalesce((select sum(amount) from ins), 0)
    where id = ${userId} and email_verified and withdrawn_at is null
    returning (select coalesce(sum(amount), 0) from ins)::int as added`;
  return rows.length ? Number(rows[0].added) : 0;
}
