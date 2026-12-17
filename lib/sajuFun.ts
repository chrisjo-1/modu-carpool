/** 오늘의 사주 재미 문구: "이 말을 하는 사람에게 잘해줘 / 이 말을 하는 사람을 조심해". 순수 규칙(브라우저·서버 공용). */
export const FUN_MAX = 40; // 문구 한 줄 최대 글자
export const FUN_LIST_MAX = 100; // 관리자가 더하는 문구는 종류마다 최대 개수

export const DEFAULT_GOOD = [
  "밥은 먹고 다니니?",
  "내가 도와줄까요?",
  "천천히 해요, 괜찮아요",
  "먼저 가세요",
  "같이 가요",
  "제가 할게요",
  "오늘 수고 많았어요",
  "잘하고 있어요",
  "이거 하나 드세요",
  "덕분에 살았어요",
];
export const DEFAULT_CARE = [
  "내가 아는 사람이 그러는데…",
  "이거 너한테만 말하는 건데",
  "한 번만 빌려줘",
  "나만 믿어",
  "다음에 밥 한번 먹자",
  "원래 다들 그렇게 해",
  "딱 5분이면 돼",
  "내가 다 알아",
  "급한 건 아닌데 지금 되나요?",
  "아니 근데 그건 좀…",
];

export type FunExtra = { good: string[]; care: string[] };
export type Fun = { good: string; care: string };

/** 관리자가 넣은 문구를 깨끗하게: 앞뒤 공백·따옴표 제거, 중복·빈 줄 없애기 */
export function cleanFunList(v: unknown): string[] {
  const out: string[] = [];
  if (!Array.isArray(v)) return out;
  for (const x of v) {
    const s = String(x ?? "").replace(/\s+/g, " ").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim().slice(0, FUN_MAX);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= FUN_LIST_MAX) break;
  }
  return out;
}

const hashOf = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; // 마지막 글자만 달라도 고르게 퍼지게 섞는다
  return h >>> 0;
};
/** 최신성: 관리자가 더한 문구가 있으면 둘 중 한 번은 그쪽에서 고른다(같은 기간·일간이면 늘 같은 문구). */
function pickOne(base: string[], extra: string[], h: number): string {
  if (extra.length && h % 2 === 0) return extra[(h >>> 3) % extra.length];
  const all = [...base, ...extra];
  return all[(h >>> 3) % all.length];
}
export function pickFun(period: string, stem: number, extra: FunExtra): Fun {
  return {
    good: pickOne(DEFAULT_GOOD, extra.good, hashOf(`g${period}${stem}`)),
    care: pickOne(DEFAULT_CARE, extra.care, hashOf(`c${period}${stem}`)),
  };
}
/** 알림에 쓰는 오늘의 공통 한 줄(사람 가리지 않음) */
export const pickTodayGood = (day: string, extra: FunExtra) => pickOne(DEFAULT_GOOD, extra.good, hashOf(`push${day}`));
