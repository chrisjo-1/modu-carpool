import { fixedSaju, periodKey, STEM_KO, WHENS, type When } from "@/lib/saju";
import { generateSaju } from "@/lib/sajuServer";
import { db, ensureSchema, fail, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/** GET ?stem=0..9&when=today|tomorrow|weekend — 그 일간의 운세. 기간마다 첫 요청이 10개를 만들어 저장한다(회원과 연결하지 않음). */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const stem = Math.round(Number(sp.get("stem")));
  const when = String(sp.get("when") || "today") as When;
  if (!(stem >= 0 && stem < 10) || !WHENS.includes(when)) return json({ error: "잘못된 요청입니다." }, 400);
  const { key, dates } = periodKey(when);
  try {
    await ensureSchema();
    const sql = db();
    let rows = await sql`select body, lucky from saju_fortunes where period = ${key} and stem = ${stem}`;
    if (!rows.length) {
      const gen = await generateSaju(when, dates);
      for (let i = 0; i < 10; i++) {
        const f = gen ? gen[i] : fixedSaju(key, i);
        await sql`insert into saju_fortunes (period, stem, body, lucky, src) values (${key}, ${i}, ${f.body}, ${f.lucky}, ${gen ? "ai" : "fixed"}) on conflict do nothing`;
      }
      rows = await sql`select body, lucky from saju_fortunes where period = ${key} and stem = ${stem}`;
    }
    return json({ period: key, stem, name: STEM_KO[stem], body: String(rows[0].body), lucky: String(rows[0].lucky) });
  } catch (e) {
    return fail(e);
  }
}
