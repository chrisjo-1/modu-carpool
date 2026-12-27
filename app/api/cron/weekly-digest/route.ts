import { ensureSchema, json } from "@/lib/server";
import { runWeeklyDigest } from "@/lib/weeklyDigest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** 매주 월요일 아침 8시 30분(한국 시간) 주간 요약 알림. Vercel 예약 실행이 부른다(CRON_SECRET 필요). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ error: "CRON_SECRET이 설정되지 않았어요." }, 503);
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "권한이 없어요." }, 401);
  await ensureSchema();
  return json(await runWeeklyDigest());
}
