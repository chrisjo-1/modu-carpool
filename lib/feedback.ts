export const FEEDBACK_CATS: [string, string][] = [
  ["suggest", "건의"],
  ["collab", "협업 문의"],
  ["credit", "크레딧 이관 신청"],
  ["etc", "기타"],
];
/** 협업 문의 세부 구분(2026-12-14 사용자 지시: 제휴·투자·모델 지원·기타). 모델 지원은 모델 신청 폼으로 받는다. */
export const COLLAB_KINDS: [string, string][] = [
  ["partner", "제휴"],
  ["invest", "투자"],
  ["model", "모델 지원"],
  ["other", "기타"],
];
export const FEEDBACK_STATUS: [string, string][] = [
  ["new", "접수"],
  ["review", "검토 중"],
  ["done", "반영"],
  ["closed", "답변 완료"],
];
/** 예전에 쓰던 종류(목록에서 빠졌지만 지난 의견에 남아 있음) */
const OLD_CATS: Record<string, string> = { idea: "아이디어", safety: "안심동행 후기", bug: "불편·오류" };
/** 안심동행 후기(2026-11-06 사용자 지시): [도착했어요] 뒤 창에서만 받는다(일반 의견 종류 목록에는 없음) */
export const SAFETY_FEEDBACK = "safety";
export const SAFETY_RATINGS: [string, string][] = [
  ["good", "안심됐어요"],
  ["soso", "보통이에요"],
  ["bad", "아쉬웠어요"],
];
export const catLabel = (k: string) => FEEDBACK_CATS.find(([x]) => x === k)?.[1] ?? OLD_CATS[k] ?? k;
/** 워프 크레딧 이관 신청 한 건 상한(관리자가 확인 후 한 번에 지급) */
export const WARP_CREDIT_MAX = 1_000_000;
export const statusLabel = (k: string) => FEEDBACK_STATUS.find(([x]) => x === k)?.[1] ?? k;
