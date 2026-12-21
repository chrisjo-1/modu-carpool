import { periodKey, STEM_KO, WHENS, type When } from "@/lib/saju";
import { fixedSaju } from "@/lib/sajuFixed";
import { pickFun } from "@/lib/sajuFun";
import { getSajuExtra } from "@/lib/sajuExtraServer";
import { dayStemOf, generateSaju } from "@/lib/sajuServer";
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
    let rows = await sql`select data from saju_fortunes2 where period = ${key} and stem = ${stem}`;
    if (!rows.length) {
      const gen = await generateSaju(when, dates);
      let ds: number | undefined;
      try { ds = dayStemOf(dates[0]); } catch { ds = undefined; }
      for (let i = 0; i < 10; i++) {
        const f = gen ? gen[i] : fixedSaju(key, i, when, ds);
        await sql`insert into saju_fortunes2 (period, stem, data, src) values (${key}, ${i}, ${JSON.stringify(f)}::jsonb, ${gen ? "ai" : "fixed"}) on conflict do nothing`;
      }
      rows = await sql`select data from saju_fortunes2 where period = ${key} and stem = ${stem}`;
    }
    return json({ period: key, stem, name: STEM_KO[stem], ...(rows[0].data as object), fun: pickFun(key, stem, await getSajuExtra()) });
  } catch (e) {
    return fail(e);
  }
}
