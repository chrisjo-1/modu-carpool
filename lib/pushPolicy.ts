/**
 * 푸시 알림 끄기 허용 여부(2026-11-06 사용자 지시: "너무 풀어 놓는 유저가 많아" — 당분간 고정, 추후 반영).
 * false인 동안: 설정 화면 스위치는 끌 수 없고(누르면 준비 중 안내), 서버도 멈춤 요청을 거절하며,
 * 이미 멈춰 둔 기기는 다음 알림·접속 때 멈춤을 풀고 보낸다. 다시 열려면 true로.
 */
export const PUSH_PAUSE_ALLOWED = false;
export const PUSH_LOCK_TEXT = "푸시 알림 끄기는 준비 중이에요. 카풀 신청·채팅을 놓치지 않도록 지금은 켜 둔 채로 두고, 추후 반영할게요.";

/**
 * 알림 종류(2026-12-27 웹알림 고도화). 신청·채팅·안전·공지 등은 '필수'(끌 수 없음), 소식·매칭만 회원이 끌 수 있다.
 * 종류는 알림 tag의 앞 낱말로 가른다(예: saju-2026-12-27 → saju). 새 알림을 만들 때 소식·매칭이면 아래 집합에 앞 낱말을 넣는다.
 */
export type PushCat = "essential" | "news" | "match";
export const tagPrefix = (tag?: string) => String(tag ?? "").split("-")[0].slice(0, 20) || "etc";
const NEWS = new Set(["saju", "weekly", "repost"]);
const MATCH = new Set(["match", "rider"]);
export const pushCategory = (tag?: string): PushCat => {
  const p = tagPrefix(tag);
  return NEWS.has(p) ? "news" : MATCH.has(p) ? "match" : "essential";
};
/** 소식·매칭 알림은 사람당 하루 이만큼까지만 푸시(알림함에는 남음), 한국 시각 밤 10시~아침 7시에는 푸시를 미룬다(알림함에만 남김) */
export const OPTIONAL_DAILY_CAP = 3;
export const isQuietKst = (now = Date.now()) => {
  const h = new Date(now + 9 * 3600_000).getUTCHours();
  return h >= 22 || h < 7;
};
