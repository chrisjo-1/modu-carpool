import { cleanFunList, type FunExtra } from "./sajuFun";
import { db } from "./server";

/** 관리자가 더한 사주 재미 문구(settings `saju_phrases`)와 알림 스위치(`saju_push_off`) */
export async function getSajuExtra(): Promise<FunExtra> {
  try {
    const rows = await db()`select value from settings where key = 'saju_phrases'`;
    const j = rows[0] ? JSON.parse(String(rows[0].value)) : {};
    return { good: cleanFunList(j.good), care: cleanFunList(j.care) };
  } catch {
    return { good: [], care: [] };
  }
}
export async function saveSajuExtra(e: FunExtra): Promise<FunExtra> {
  const clean = { good: cleanFunList(e.good), care: cleanFunList(e.care) };
  await db()`insert into settings (key, value) values ('saju_phrases', ${JSON.stringify(clean)}) on conflict (key) do update set value = excluded.value`;
  return clean;
}
export async function sajuPushOn(): Promise<boolean> {
  try {
    const rows = await db()`select value from settings where key = 'saju_push_off'`;
    return !(rows[0] && String(rows[0].value) === "1");
  } catch {
    return false;
  }
}
export async function setSajuPush(on: boolean) {
  await db()`insert into settings (key, value) values ('saju_push_off', ${on ? "0" : "1"}) on conflict (key) do update set value = excluded.value`;
}
