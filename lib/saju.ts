/** 오늘의 사주: 순수 규칙(브라우저·서버 공용). 생년월일은 저장하지 않고 폰 안에서 만세력만 계산한다. */
export const STEM_KO = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
export const BRANCH_KO = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
export const STEM_HANJA = "甲乙丙丁戊己庚辛壬癸";
export const BRANCH_HANJA = "子丑寅卯辰巳午未申酉戌亥";
export const STEM_ELEMENT = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
export const WHENS = ["today", "tomorrow", "weekend"] as const;
export type When = (typeof WHENS)[number];
export const WHEN_LABEL: Record<When, string> = { today: "오늘 사주", tomorrow: "내일 사주", weekend: "주말 사주" };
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

/** 풀이 한 건: 총운·연애·재물·일·건강·조언 + 색·숫자 */
export type Fortune = { total: string; love: string; wealth: string; work: string; health: string; advice: string; color: string; avoid: string; luck: string; unluck: string };
export type FortuneWithFun = Fortune & { fun?: { good: string; care: string } };
export const FORTUNE_KEYS = ["total", "love", "wealth", "work", "health", "advice", "color", "avoid", "luck", "unluck"] as const;

// 고정 문구(AI 키가 없을 때): 공손한 무당 말투. 같은 기간·일간이면 늘 같은 풀이.
const TOTAL = [
  "오늘은 기운이 차분히 가라앉아 있어 서두르지 않으셔도 제때 풀리는 날입니다. 마음을 급하게 쓰지 마십시오.",
  "막혀 있던 일에 실마리가 보이는 기운입니다. 오전보다는 점심 뒤에 일이 잘 풀리니 그때를 놓치지 마십시오.",
  "주변의 기운이 다소 어수선합니다. 크게 나서기보다 맡은 일만 단정히 하시면 탈이 없겠습니다.",
  "귀한 도움이 슬며시 들어오는 날입니다. 도움을 받으시거든 고마움을 바로 표하셔야 복이 오래갑니다.",
  "몸과 마음이 따로 놀기 쉬운 기운입니다. 한 박자 쉬어 가시면 오히려 얻는 것이 많겠습니다.",
  "오래 품은 생각이 힘을 얻는 때입니다. 미루던 일 하나를 오늘 매듭지으시면 운이 따라붙습니다.",
];
const LOVE = [
  "마음에 둔 분이 있다면 먼저 안부를 건네 보십시오. 짧은 한마디가 인연의 문을 엽니다. 홀로이신 분은 새 인연이 일터나 출퇴근길에서 스치듯 보입니다.",
  "곁에 있는 분과 말이 엇갈리기 쉬운 날입니다. 속뜻을 따지기보다 들어 주는 쪽이 이깁니다. 서운한 말은 하루 묵혔다 하십시오.",
  "인연의 기운이 부드럽게 흐릅니다. 연락이 뜸하던 분에게서 소식이 올 수 있으니 휴대폰을 가까이 두십시오.",
  "연애운은 평탄합니다. 무리하게 마음을 확인하려 들면 오히려 멀어지니, 오늘은 편안한 시간을 나누는 정도가 좋겠습니다.",
  "새로운 만남에 눈길이 가는 날이나 성급히 마음을 주시면 후회가 남습니다. 사람을 보되 서두르지 마십시오.",
  "가까운 분과 마음이 한결 가까워지는 기운입니다. 작은 선물이나 따뜻한 말 한마디가 큰 힘이 되겠습니다.",
];
const WEALTH = [
  "재물은 크게 들어오는 날은 아니나 새는 곳을 막기 좋은 날입니다. 쓸데없는 결제부터 정리하십시오.",
  "뜻밖의 작은 이득이 생길 수 있으나 남의 말만 믿고 큰돈을 움직이시면 손해를 봅니다. 확인하고 또 확인하십시오.",
  "돈이 들어오는 길은 열려 있습니다. 다만 들어온 만큼 나가기 쉬우니 오늘 쓰는 돈은 꼭 필요한 것만 쓰십시오.",
  "투자나 큰 지출은 하루 미루시는 편이 낫습니다. 마음이 들뜬 날의 결정은 뒤탈이 있습니다.",
  "수고한 만큼 돌아오는 재물운입니다. 성실하게 한 일이 눈에 보이는 결과로 이어질 조짐이 있습니다.",
  "지인과 돈이 오가는 일은 조심하십시오. 빌려주기도 빌리기도 오늘은 피하시는 것이 좋겠습니다.",
];
const WORK = [
  "맡은 일이 순서대로 풀립니다. 중요한 보고나 연락은 점심 뒤에 하시면 반응이 좋겠습니다.",
  "윗사람의 눈에 띄는 기운이 있습니다. 군더더기 없이 결과부터 말씀하시면 인정을 받습니다.",
  "동료와 의견이 부딪힐 수 있는 날입니다. 맞서기보다 한 걸음 물러서시면 나중에 오히려 득이 됩니다.",
  "새 일을 시작하기보다 하던 일을 마무리하기에 좋은 날입니다. 마감이 있다면 오늘 앞당기십시오.",
  "실수가 나기 쉬운 기운이니 보내기 전에 한 번 더 확인하십시오. 숫자와 날짜를 특히 살피십시오.",
  "배움의 기운이 강한 날입니다. 모르는 것을 부끄러워 마시고 물어보십시오. 그것이 곧 복이 됩니다.",
];
const HEALTH = [
  "몸은 대체로 무난하나 어깨와 목이 뻣뻣해지기 쉽습니다. 틈틈이 일어나 몸을 풀어 주십시오.",
  "잠이 부족하면 기운이 흐트러지는 날입니다. 오늘만큼은 일찍 눕는 것이 최고의 보약입니다.",
  "속이 예민해질 수 있으니 차갑고 자극적인 음식은 줄이십시오. 따뜻한 물을 자주 드십시오.",
  "기운이 위로 뜨는 날입니다. 급히 걷거나 서두르면 넘어지거나 부딪히기 쉬우니 걸음을 천천히 하십시오.",
  "마음이 몸을 누르는 때입니다. 잠깐이라도 바깥바람을 쐬고 깊이 숨을 쉬십시오.",
  "컨디션이 좋은 편입니다. 가벼운 운동을 하시면 기운이 더욱 맑아지겠습니다.",
];
const ADVICE = [
  "오늘은 말을 아끼는 이가 복을 받습니다. 하고 싶은 말의 절반만 하십시오.",
  "출발은 10분만 일찍 하십시오. 그 작은 여유가 하루의 운을 지켜 줍니다.",
  "받은 것은 돌려주고 준 것은 잊으십시오. 그리하면 인연이 오래갑니다.",
  "화가 나거든 세 번 숨을 쉬고 답하십시오. 한 박자 늦은 대답이 복을 부릅니다.",
  "정리되지 않은 것이 운을 막습니다. 책상과 휴대폰 속을 조금만 비워 보십시오.",
  "고마운 분께 안부 한 줄을 보내십시오. 그 마음이 되돌아와 큰 힘이 됩니다.",
];
const COLORS = ["파랑", "초록", "노랑", "흰색", "주황", "보라", "분홍", "하늘색"];
export function fixedSaju(period: string, stem: number): Fortune {
  let h = 0;
  for (const c of `${period}${stem}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pick = <T,>(a: T[], k: number) => a[(h >>> k) % a.length];
  const ci = (h >>> 2) % COLORS.length;
  const avoid = [COLORS[(ci + 3) % COLORS.length], COLORS[(ci + 5) % COLORS.length]];
  const l = (h % 9) + 1, l2 = ((l + 4) % 9) + 1;
  const rest = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => n !== l && n !== l2);
  const u = rest[(h >>> 5) % rest.length];
  return {
    total: pick(TOTAL, 1), love: pick(LOVE, 3), wealth: pick(WEALTH, 5), work: pick(WORK, 7), health: pick(HEALTH, 9), advice: pick(ADVICE, 11),
    color: COLORS[ci], avoid: avoid.join("·"), luck: `${l} · ${l2}`, unluck: String(u),
  };
}
