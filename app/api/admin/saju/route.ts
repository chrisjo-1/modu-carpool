import { DEFAULT_CARE, DEFAULT_GOOD, FUN_LIST_MAX, FUN_MAX, cleanFunList } from "@/lib/sajuFun";
import { getSajuExtra, saveSajuExtra, sajuPushOn, setSajuPush } from "@/lib/sajuExtraServer";
import { logOps } from "@/lib/opsLog";
import { body, ensureSchema, fail, hasDb, isAdmin, json } from "@/lib/server";

export const dynamic = "force-dynamic";
const denied = () => json({ error: "관리자 로그인이 필요합니다." }, 401);

/** 관리자: 사주 재미 문구(기본 + 추가)와 아침 알림 스위치 */
export async function GET() {
  if (!(await isAdmin())) return denied();
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    await ensureSchema();
    return json({ defaults: { good: DEFAULT_GOOD, care: DEFAULT_CARE }, extra: await getSajuExtra(), pushOn: await sajuPushOn(), max: FUN_MAX, listMax: FUN_LIST_MAX });
  } catch (e) {
    return fail(e);
  }
}

/** 관리자: 추가 문구 저장(종류마다 한 줄에 하나) + 알림 켜기·끄기 */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return denied();
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  const b = await body(req);
  try {
    await ensureSchema();
    const extra = await saveSajuExtra({ good: cleanFunList(b.good), care: cleanFunList(b.care) });
    if (typeof b.pushOn === "boolean") await setSajuPush(b.pushOn);
    await logOps("admin", "사주 문구 저장", `잘해줘 ${extra.good.length}개 · 조심해 ${extra.care.length}개`);
    return json({ extra, pushOn: await sajuPushOn() });
  } catch (e) {
    return fail(e);
  }
}
