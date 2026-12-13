/** 오늘의 운세: 띠(12간지)별 하루 한 번 생성해 DB에 두고 모두가 같은 글을 본다(개인정보 없음). */
export const SIGNS = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"];
export const signOf = (year: number) => (((year - 4) % 12) + 12) % 12;

const FIXED = [
  "서두르지 않아도 제때 도착하는 날이에요. 출발 10분 전에 여유를 두면 하루가 가벼워요.",
  "오늘은 작은 인사가 좋은 인연이 돼요. 같은 길로 다니는 사람에게 먼저 말을 건네 보세요.",
  "계획한 일이 한 걸음씩 풀려요. 점심 뒤 집중이 잘 되니 중요한 일을 그때 하세요.",
  "뜻밖의 도움을 받는 날이에요. 부탁은 짧고 분명하게, 고마움은 바로 전하세요.",
  "컨디션을 챙기면 운이 따라와요. 물 한 잔 더 마시고 어깨를 풀어 주세요.",
  "오늘 만나는 사람이 이야기를 잘 들어줘요. 속마음을 가볍게 꺼내 보기 좋아요.",
];
const LUCKY = ["파랑", "초록", "노랑", "흰색", "주황", "보라"];

export function fixedFortune(day: string, sign: number) {
  let h = 0;
  for (const c of `${day}${sign}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { body: FIXED[h % FIXED.length], lucky: `${LUCKY[(h >> 3) % LUCKY.length]} · 숫자 ${(h % 9) + 1}` };
}

/** Claude로 12개를 한 번에 만든다. 키가 없거나 실패하면 null(고정 문구로 대신). */
export async function generateFortunes(day: string): Promise<{ body: string; lucky: string }[] | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.FORTUNE_MODEL || "claude-haiku-5-5",
        max_tokens: 1800,
        messages: [{ role: "user", content: `${day} 오늘의 띠별 운세를 쥐·소·호랑이·토끼·용·뱀·말·양·원숭이·닭·개·돼지 순서로 12개 써 줘. 출퇴근하는 직장인·대학생에게 힘이 되는 따뜻하고 가벼운 말투, 각 60~90자, 불안·건강·돈·사고를 단정하거나 겁주는 말은 금지. JSON 배열만 출력: [{"body":"...","lucky":"색 · 숫자"}] (12개)` }],
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const text: string = j?.content?.[0]?.text ?? "";
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
    if (!Array.isArray(arr) || arr.length !== 12) return null;
    return arr.map((x) => ({ body: String(x.body ?? "").slice(0, 200), lucky: String(x.lucky ?? "").slice(0, 40) }));
  } catch {
    return null;
  }
}
