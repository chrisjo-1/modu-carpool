import { ensureSchema, json } from "@/lib/server";
import { maybeRunAutoPosts } from "@/lib/autoPost";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** 자동 등록 예약 실행(15분마다, vercel.json). 보조로 GET /api/posts after()도 부른다. CRON_SECRET 필요. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ error: "CRON_SECRET이 설정되지 않았어요." }, 503);
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "권한이 없어요." }, 401);
  await ensureSchema();
  return json((await maybeRunAutoPosts(true)) ?? { skipped: true });
}
