/**
 * 워프 회원에게 가는 문자·카톡·메일에 넣는 개인정보 삭제 동의 안내(2026-12-10 사용자 지시).
 * 문구를 바꿀 때는 여기만 고친다. 카카오 알림톡 템플릿은 승인 문구와 같아야 하므로 이 문구를 쓰려면 템플릿을 다시 승인받는다.
 */
export const PRIVACY_NOTICE =
  "워프에서 새롭게 변화된 모두의카풀은 개인정보를 최소화하는 서비스로 운영하고 있어요. 휴대폰 번호 등 기존 개인정보는 삭제에 동의해 주시면 바로 지워 드립니다. 삭제하시면 문자·카톡 대신 메일과 앱 알림으로만 안내드려요. 아직 삭제 전이라 문자로 먼저 안내드리게 된 점 양해 부탁드립니다.";
/** 문자·카톡 끝에 붙이는 한 덩어리 */
export const privacyNoticeSms = (): string => `\n\n※ ${PRIVACY_NOTICE}\n개인정보 삭제 동의: moducarpool.com/?leave=1`;
/** 메일 본문(HTML) 끝에 붙이는 작은 안내. 링크는 호출하는 쪽이 준다. */
export const privacyNoticeHtml = (leaveUrl: string): string =>
  `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8B95A1">${PRIVACY_NOTICE} <a href="${leaveUrl}" style="color:#8B95A1;text-decoration:underline">개인정보 삭제 동의하기</a></p>`;
