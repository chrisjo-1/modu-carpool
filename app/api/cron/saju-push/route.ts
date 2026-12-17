import { ensureSchema, json } from "@/lib/server";
import { runSajuPush } from "@/lib/sajuPush";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** 매일 아침 7시 40분(한국 시간) 오늘의 사주 알림. Vercel 예약 실행이 부른다(CRON_SECRET 필요). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ error: "CRON_SECRET이 설정되지 않았어요." }, 503);
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "권한이 없어요." }, 401);
  await ensureSchema();
  return json(await runSajuPush());
}
