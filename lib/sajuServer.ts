import { Solar } from "lunar-javascript";
import { BRANCH_HANJA, BRANCH_KO, STEM_ELEMENT, STEM_HANJA, STEM_KO, WHEN_LABEL, type When } from "./saju";

const ilJin = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const g = Solar.fromYmd(y, m, d).getLunar().getDayInGanZhi();
  return `${STEM_KO[STEM_HANJA.indexOf(g[0])]}${BRANCH_KO[BRANCH_HANJA.indexOf(g[1])]}일`;
};

/** Claude로 일간 10개를 한 번에 만든다. 키가 없거나 실패하면 null(고정 문구로 대신). */
export async function generateSaju(when: When, dates: string[]): Promise<{ body: string; lucky: string }[] | null> {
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
        max_tokens: 2200,
        messages: [{ role: "user", content: `${WHEN_LABEL[when]} 사주 운세(${days})를 일간별로 ${stems} 순서로 10개 써 줘. 그 날의 일진과 일간의 오행 관계를 가볍게 반영하고, 출퇴근하는 직장인·대학생에게 힘이 되는 따뜻하고 가벼운 말투, 각 70~100자, 불안·건강·돈·사고·이별을 단정하거나 겁주는 말은 금지, 재미로 보는 운세라는 톤. JSON 배열만 출력: [{"body":"...","lucky":"색 · 숫자"}] (10개)` }],
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const text: string = j?.content?.[0]?.text ?? "";
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
    if (!Array.isArray(arr) || arr.length !== 10) return null;
    return arr.map((x) => ({ body: String(x.body ?? "").slice(0, 220), lucky: String(x.lucky ?? "").slice(0, 40) }));
  } catch {
    return null;
  }
}
