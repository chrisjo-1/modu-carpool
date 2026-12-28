/** 유상 카풀이 허용되는 출퇴근 시간대(평일 07:00~09:00, 18:00~20:00, 한국 시각). 주말만 제외하고 공휴일은 따로 보지 않는다. */
export const CALL_PRICE_MAX = 50000;
export function inCommuteWindow(ms: number): boolean {
  const k = new Date(ms + 9 * 3600_000);
  const dow = k.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const x = k.getUTCHours() * 60 + k.getUTCMinutes();
  return (x >= 420 && x <= 540) || (x >= 1080 && x <= 1200);
}
/** 보낸 금액을 정리한다. 허용 시간대 밖이면 금액은 받지 않는다(오류). */
export function cleanCallPrice(v: unknown, departMs: number): { price: number } | { error: string } {
  const n = v == null || v === "" ? 0 : Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0) return { error: "금액을 다시 확인해 주세요." };
  if (n === 0) return { price: 0 };
  if (n > CALL_PRICE_MAX) return { error: `금액은 ${CALL_PRICE_MAX.toLocaleString("ko-KR")}원까지 적을 수 있어요.` };
  if (!inCommuteWindow(departMs)) return { error: "금액은 평일 출퇴근 시간(오전 7~9시, 오후 6~8시)에 출발할 때만 적을 수 있어요." };
  return { price: n };
}
