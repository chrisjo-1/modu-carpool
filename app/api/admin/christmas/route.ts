import { body, db, ensureSchema, fail, hasDb, isAdmin, json } from "@/lib/server";
import { features } from "@/lib/features";
import { NY_FROM, NY_TO, XMAS_FROM, XMAS_TO, seasonOf } from "@/lib/christmas";

const info = (mode: "auto" | "on" | "off") => ({ mode, season: seasonOf(mode), active: seasonOf(mode) !== null, from: XMAS_FROM, to: XMAS_TO, nyFrom: NY_FROM, nyTo: NY_TO });

export const dynamic = "force-dynamic";
const denied = () => json({ error: "관리자 로그인이 필요합니다." }, 401);

/** 관리자: 시즌 꾸밈(크리스마스·새해) 상태(auto 기간 자동 · on 강제 켜기 · off 끄기) */
export async function GET() {
  if (!(await isAdmin())) return denied();
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  const f = await features();
  return json(info(f.christmas));
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return denied();
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  const b = await body(req);
  const mode = b.mode === "on" || b.mode === "off" ? b.mode : "auto";
  try {
    await ensureSchema();
    await db()`insert into settings (key, value) values ('christmas_mode', ${mode}) on conflict (key) do update set value = excluded.value`;
    return json(info(mode));
  } catch (e) {
    return fail(e);
  }
}
