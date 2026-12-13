/**
 * 카카오메일(2026-12-13 사용자 지시): @kakao.com 주소는 카카오톡으로 메일 알림이 와서 알림을 놓치지 않는다.
 * 그래서 카카오메일로 가입하거나 로그인 메일을 카카오메일로 바꾸면 보너스 크레딧을 준다(회원당 1회, rules.kakaomail).
 * 클라이언트에서도 쓰므로 서버 코드를 가져오지 않는다. 다음·한메일(daum.net·hanmail.net)은 대상이 아니다.
 */
export const KAKAO_MAIL_DOMAINS = ["kakao.com"];

export function isKakaoMail(email: unknown): boolean {
  if (typeof email !== "string") return false;
  const at = email.trim().toLowerCase().lastIndexOf("@");
  return at > 0 && KAKAO_MAIL_DOMAINS.includes(email.trim().toLowerCase().slice(at + 1));
}

/**
 * 다음·한메일(daum.net·hanmail.net)은 알림·인증 메일이 잘 닿지 않아(반송·차단이 많음) 카카오메일 등으로 바꾸도록 안내한다
 * (2026-12-14 사용자 지시 '다음메일 한메일은 꼭 변경하도록 유도'). 가입을 막지는 않는다.
 */
export const DAUM_MAIL_DOMAINS = ["daum.net", "hanmail.net"];

export function isDaumMail(email: unknown): boolean {
  if (typeof email !== "string") return false;
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  return at > 0 && DAUM_MAIL_DOMAINS.includes(e.slice(at + 1));
}
