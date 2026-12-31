import { DAILY_FROM, dayStatus, mailDaily, pctText } from "@/lib/mailDaily";
import { ensureSchema, fail, isAdmin, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 관리자 발송 화면 '매일 메일 분석표': ?days=(7~400, 기본 30) / ?csv=1 엑셀용 전체 내려받기. 주소·이름은 없고 수만. */
export async function GET(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  try {
    await ensureSchema();
    const q = new URL(req.url).searchParams;
    if (q.get("csv") === "1") {
      const rows = await mailDaily(100000);
      const head = ["날짜", "대량 보냄", "대량 반송", "대량 반송률", "gmail 보냄", "gmail 반송", "네이버 보냄", "네이버 반송", "열람", "클릭", "개별 보냄", "개별 반송", "스팸 신고", "수신거부", "최근 7일 반송률", "누적 보냄", "누적 반송", "누적 반송률", "상태"];
      const body = rows.map((d) => [d.day, d.sent, d.bounced, pctText(d.bounced, d.sent), d.gSent, d.gBounced, d.nSent, d.nBounced, d.opened, d.clicked, d.etcSent, d.etcBounced, d.complaints, d.unsubs, pctText(d.wBounced, d.wSent), d.cSent, d.cBounced, pctText(d.cBounced, d.cSent), dayStatus(d)].join(","));
      return new Response("\uFEFF" + [head.join(","), ...body].join("\r\n"), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="mail-daily-${rows[0]?.day ?? "none"}.csv"`, "Cache-Control": "no-store" },
      });
    }
    const days = Math.min(400, Math.max(7, Math.floor(Number(q.get("days")) || 30)));
    return json({ from: DAILY_FROM, rows: (await mailDaily(days)).map((d) => ({ ...d, status: dayStatus(d) })) });
  } catch (e) {
    return fail(e);
  }
}
