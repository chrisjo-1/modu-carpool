import { fixedFortune, generateFortunes, SIGNS } from "@/lib/fortune";
import { db, ensureSchema, fail, json } from "@/lib/server";

export const dynamic = "force-dynamic";

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

/** GET ?sign=0..11 — 오늘 그 띠의 운세. 하루 첫 요청이 12개를 만들어 저장한다. */
export async function GET(req: Request) {
  const sign = Math.round(Number(new URL(req.url).searchParams.get("sign")));
  if (!(sign >= 0 && sign < 12)) return json({ error: "잘못된 요청입니다." }, 400);
  const day = today();
  try {
    await ensureSchema();
    const sql = db();
    let rows = await sql`select body, lucky from fortunes where day = ${day} and sign = ${sign}`;
    if (!rows.length) {
      const gen = await generateFortunes(day);
      const all = Array.from({ length: 12 }, (_, i) => ({ ...(gen ? gen[i] : fixedFortune(day, i)), src: gen ? "ai" : "fixed" }));
      for (let i = 0; i < 12; i++) await sql`insert into fortunes (day, sign, body, lucky, src) values (${day}, ${i}, ${all[i].body}, ${all[i].lucky}, ${all[i].src}) on conflict do nothing`;
      rows = await sql`select body, lucky from fortunes where day = ${day} and sign = ${sign}`;
    }
    return json({ day, sign, name: SIGNS[sign], body: String(rows[0].body), lucky: String(rows[0].lucky) });
  } catch (e) {
    return fail(e);
  }
}
