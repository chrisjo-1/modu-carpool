/** 오늘의 사주: 순수 규칙(브라우저·서버 공용). 생년월일은 저장하지 않고 폰 안에서 만세력만 계산한다. */
export const STEM_KO = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
export const BRANCH_KO = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
export const STEM_HANJA = "甲乙丙丁戊己庚辛壬癸";
export const BRANCH_HANJA = "子丑寅卯辰巳午未申酉戌亥";
export const STEM_ELEMENT = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
export const WHENS = ["today", "tomorrow", "weekend"] as const;
export type When = (typeof WHENS)[number];
export const WHEN_LABEL: Record<When, string> = { today: "오늘", tomorrow: "내일", weekend: "주말" };
export const MAX_PEOPLE = 4; // 본인 1 + 지인 3

/** 만세력 한 사람: 별명 + 기둥(예: 庚午). 시주는 모르면 빈칸. 생년월일은 담지 않는다. */
export type Person = { id: string; nick: string; y: string; m: string; d: string; h: string };

export const stemOfPillar = (p: string) => STEM_HANJA.indexOf(p.charAt(0));
export const pillarKo = (p: string) => (p && stemOfPillar(p) >= 0 && BRANCH_HANJA.indexOf(p.charAt(1)) >= 0 ? `${STEM_KO[stemOfPillar(p)]}${BRANCH_KO[BRANCH_HANJA.indexOf(p.charAt(1))]}` : "");
export const dayStem = (p: Person) => stemOfPillar(p.d);

const pad = (n: number) => String(n).padStart(2, "0");
const kstDate = (off = 0) => {
  const d = new Date(Date.now() + 9 * 3600e3 + off * 86400e3);
  return { key: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, dow: d.getUTCDay() };
};
/** 기간 열쇠: 오늘·내일은 날짜, 주말은 이번 주 토요일 날짜 + 'w'(토·일이면 그 주말, 평일이면 다가오는 주말) */
export function periodKey(when: When): { key: string; dates: string[] } {
  if (when === "today") { const t = kstDate(0); return { key: t.key, dates: [t.key] }; }
  if (when === "tomorrow") { const t = kstDate(1); return { key: t.key, dates: [t.key] }; }
  const t = kstDate(0);
  const toSat = t.dow === 0 ? -1 : 6 - t.dow; // 일요일이면 어제 토요일부터 보는 주말
  const sat = kstDate(toSat), sun = kstDate(toSat + 1);
  return { key: `${sat.key}w`, dates: [sat.key, sun.key] };
}

const FIXED = [
  "서두르지 않아도 제때 도착하는 날이에요. 출발 10분 전에 여유를 두면 하루가 가벼워요.",
  "작은 인사가 좋은 인연이 돼요. 같은 길로 다니는 사람에게 먼저 말을 건네 보세요.",
  "계획한 일이 한 걸음씩 풀려요. 점심 뒤 집중이 잘 되니 중요한 일을 그때 하세요.",
  "뜻밖의 도움을 받는 때예요. 부탁은 짧고 분명하게, 고마움은 바로 전하세요.",
  "컨디션을 챙기면 운이 따라와요. 물 한 잔 더 마시고 어깨를 풀어 주세요.",
  "만나는 사람이 이야기를 잘 들어줘요. 속마음을 가볍게 꺼내 보기 좋아요.",
];
const LUCKY = ["파랑", "초록", "노랑", "흰색", "주황", "보라"];
export function fixedSaju(period: string, stem: number) {
  let h = 0;
  for (const c of `${period}${stem}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { body: FIXED[h % FIXED.length], lucky: `${LUCKY[(h >> 3) % LUCKY.length]} · 숫자 ${(h % 9) + 1}` };
}
