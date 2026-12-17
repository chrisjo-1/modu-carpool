/** 폰 안에서만 쓰는 만세력 계산(생년월일은 저장·전송하지 않는다). 라이브러리는 열 때만 불러온다. */
import { BRANCH_HANJA, STEM_HANJA } from "./saju";

export type Pillars = { y: string; m: string; d: string; h: string };
const ok = (p: string) => p.length === 2 && STEM_HANJA.includes(p[0]) && BRANCH_HANJA.includes(p[1]);

export async function calcPillars(y: number, m: number, d: number, hour: number | null): Promise<Pillars | null> {
  const { Solar } = await import("lunar-javascript");
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null; // 없는 날짜(2월 30일 등)
  const e = Solar.fromYmdHms(y, m, d, hour ?? 12, 0, 0).getLunar().getEightChar();
  const out = { y: e.getYear(), m: e.getMonth(), d: e.getDay(), h: hour === null ? "" : e.getTime() };
  return ok(out.y) && ok(out.m) && ok(out.d) ? out : null;
}
