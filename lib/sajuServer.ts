import { Solar } from "lunar-javascript";
import { BRANCH_HANJA, BRANCH_KO, FORTUNE_KEYS, STEM_ELEMENT, STEM_HANJA, STEM_KO, WHEN_LABEL, type Fortune, type When } from "./saju";

const ilJin = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const g = Solar.fromYmd(y, m, d).getLunar().getDayInGanZhi();
  return `${STEM_KO[STEM_HANJA.indexOf(g[0])]}${BRANCH_KO[BRANCH_HANJA.indexOf(g[1])]}일`;
};

/** 그 날짜 일진의 천간 번호(0~9). 고정 문구가 나의 일간과의 관계로 풀이를 고를 때 쓴다. */
export const dayStemOf = (date: string): number => {
  const [y, m, d] = date.split("-").map(Number);
  return STEM_HANJA.indexOf(Solar.fromYmd(y, m, d).getLunar().getDayInGanZhi()[0]);
};

const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Claude로 일간 10개를 한 번에 만든다. 키가 없거나 실패하면 null(고정 문구로 대신). */
export async function generateSaju(when: When, dates: string[]): Promise<Fortune[] | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const days = dates.map((d) => `${d}(${ilJin(d)})`).join(", ");
    const stems = STEM_KO.map((s, i) => `${s}(${STEM_ELEMENT[i]})`).join("·");
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.FORTUNE_MODEL || "claude-haiku-5-5",
        max_tokens: 9000,
        messages: [{ role: "user", content: `${WHEN_LABEL[when]} 운세(${days})를 일간별로 ${stems} 순서로 10개 써 줘. 그 날의 일진과 일간의 오행 관계를 반영하고, 일간마다 내용이 서로 달라야 해.
말투: 신뢰감 있는 공손한 점집 선생님 말투(~보입니다, ~하십시오, ~조심하셔야 합니다). 구체적이고 현실감 있게(출퇴근·직장·학교·연락·지출 같은 일상 장면), 막연한 덕담만 늘어놓지 말 것. 다만 죽음·큰 병·사고·이별·파산을 단정하거나 겁주는 말, 굿·부적·돈을 권하는 말은 금지하고 조심할 점은 '~하시면 탈이 없습니다' 식으로 마무리. 재미로 보는 운세 톤.
각 항목 JSON 키(모두 한국어 문자열): total(총운 70~100자), love(연애운 70~100자), wealth(재물운 70~100자), work(일·직장·학업운 70~100자), health(건강운 50~80자), advice(한마디 조언 40~70자), color(행운의 색 1개), avoid(피해야 할 색 1~2개, 행운의 색과 달라야 함), luck(행운 숫자 1~9 중 2개 '3 · 7' 형식), unluck(불운 숫자 1~9 중 1개, 행운 숫자와 달라야 함).
JSON 배열만 출력(10개): [{"total":"...","love":"...","wealth":"...","work":"...","health":"...","advice":"...","color":"...","avoid":"...","luck":"...","unluck":"..."}]` }],
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const text: string = j?.content?.[0]?.text ?? "";
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
    if (!Array.isArray(arr) || arr.length !== 10) return null;
    const out = arr.map((x) => ({
      total: clip(x.total, 160), love: clip(x.love, 160), wealth: clip(x.wealth, 160), work: clip(x.work, 160), health: clip(x.health, 140), advice: clip(x.advice, 120),
      color: clip(x.color, 12), avoid: clip(x.avoid, 20), luck: clip(x.luck, 12), unluck: clip(x.unluck, 6),
    }));
    return out.every((f) => FORTUNE_KEYS.every((k) => f[k])) ? out : null;
  } catch {
    return null;
  }
}
