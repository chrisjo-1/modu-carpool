import { privacyNoticeSms } from "./privacyNotice";

/**
 * 글 상세의 관리자 [글쓴이에게 문자] 문구(2026-12-31 사용자 지시 '글 주인에게 문자를 보내 가입하고 신청을 수락하도록').
 * 대기 신청이 있으면 수락 안내, 없으면 글이 올라가 있다는 안내만(없는 신청을 있다고 쓰지 않는다). 가입 미완료면 비밀번호 설정 안내.
 * 정보성 문구만(혜택·이벤트 없음). 워프 회원에게만 '워프 후속 플랫폼'과 개인정보 삭제 안내를 붙인다.
 */
export function ownerSmsText(o: { route: string; pending: number; joined: boolean; warp: boolean; link: string }): string {
  const hello = `[모두의카풀] 안녕하세요, ${o.warp ? "워프 후속 플랫폼 " : ""}모두의카풀입니다.`;
  const what = o.pending
    ? `회원님이 올리신 카풀(${o.route})에 함께 가고 싶다는 신청이 ${o.pending > 1 ? `${o.pending}건 ` : ""}왔어요.`
    : `회원님의 카풀(${o.route})이 모두의카풀에 올라가 있어요.`;
  const act = o.joined
    ? o.pending ? "아래 링크로 들어와 확인하고 수락해 주세요." : "아래 링크로 들어와 내용이 맞는지 확인해 주세요."
    : o.pending
      ? "아래 링크에서 비밀번호만 정하면 가입이 끝나고, 바로 신청을 확인하고 수락할 수 있어요."
      : "아래 링크에서 비밀번호만 정하면 가입이 끝나고, 신청이 오면 확인하고 수락할 수 있어요.";
  return `${hello} ${what} ${act}\n${o.link}${o.warp ? privacyNoticeSms() : ""}`;
}
