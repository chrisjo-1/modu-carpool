/**
 * 관리자 '정기 매칭' 탭의 [문자](2026-12-13 사용자 지시 '관리자페이지에서 정기매칭에서도 문자로 보낼 수 있도록').
 * 앱 안 관리자 창(`/api/admin/match-contacts`)과 같은 방식: 회원별 14일 링크가 담긴 문구를 만들어 관리자 휴대폰 문자 앱에 채워 연다.
 * 실제 발송은 관리자가 문자 앱에서 직접 한다(서버는 보내지 않음). 회원 안내 문구에서 워프는 '워프(풀럭)'으로 쓴다.
 * 이 파일은 순수 문구 규칙만(서버·DB 없음).
 */
export type PoolSmsMode = "pair" | "group" | "workplace" | "self";

export type PoolSmsInput = {
  mode: PoolSmsMode;
  /** 상대(pair) 또는 묶음 상대들(group)의 역할 */
  otherRole?: "driver" | "rider";
  /** 상대 경로 "출발 → 도착"(pair) */
  route?: string;
  chance?: number;
  /** group: 같은 길 상대 수, workplace: 같은 회사 회원 수(본인 제외) */
  count?: number;
  /** 링크를 누르면 상대(또는 본인) 글이 바로 열리는지 */
  opensPost: boolean;
  link: string;
};

const HEAD = "[모두의카풀] 안녕하세요, 워프(풀럭) 후속 플랫폼 모두의카풀입니다.";
export const roleWord = (r?: string) => (r === "driver" ? "운전자" : "탑승자");
const clampPct = (n?: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
const clampCount = (n?: number) => Math.max(0, Math.min(999, Math.round(Number(n) || 0)));

export function poolSmsText(i: PoolSmsInput, tail = ""): string {
  const chance = clampPct(i.chance);
  const count = clampCount(i.count);
  const route = String(i.route ?? "").slice(0, 80);
  let body: string;
  if (i.mode === "pair") {
    const inside = [route, chance ? `매칭 ${chance}%` : ""].filter(Boolean).join(", ");
    body = `회원님 출퇴근 길과 같은 방향의 ${roleWord(i.otherRole)}가 있어요${inside ? `(${inside})` : ""}. `
      + (i.opensPost ? "아래 링크로 들어와 확인하고 신청해 보세요." : "아래 링크로 들어와 출퇴근 카풀을 올려 두시면 운영팀이 연결을 도와드려요.");
  } else if (i.mode === "group") {
    body = `회원님 출퇴근 길과 같은 방향의 ${roleWord(i.otherRole)}가 ${count ? `${count}명 ` : ""}있어요${chance ? `(가장 높은 매칭 ${chance}%)` : ""}. `
      + (i.opensPost ? "아래 링크로 들어와 확인하고 답해 보세요." : "아래 링크로 들어와 출퇴근 카풀을 올려 두시면 운영팀이 연결을 도와드려요.");
  } else if (i.mode === "workplace") {
    body = `회원님과 같은 회사로 출근하는 회원이 ${count ? `${count}명 ` : ""}있어요. 함께 출퇴근해 보세요. `
      + (i.opensPost ? "아래 링크로 들어와 확인해 보세요." : "아래 링크로 들어와 출퇴근 카풀을 올려 두시면 운영팀이 연결을 도와드려요.");
  } else {
    body = "워프(풀럭)에 올리셨던 정기카풀을 모두의카풀에서 이어서 이용하실 수 있어요. 같은 길 회원을 찾아 연결해 드려요. 아래 링크로 들어와 확인해 보세요.";
  }
  return `${HEAD} ${body} \n${i.link}${tail}`;
}
