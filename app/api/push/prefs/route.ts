import { body, currentUserId, db, ensureSchema, fail, json, needLogin } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 내 알림 종류 설정: 소식(사주·주간 요약·반복 카풀 알림)·매칭(같은 길 새 글). 신청·채팅·안전 알림은 항상 받는다. */
export async function GET() {
  const me = await currentUserId();
  if (!me) return needLogin();
  try {
    await ensureSchema();
    const r = await db()`select push_news, push_match from users where id = ${me}`;
    return json({ news: r[0]?.push_news !== false, match: r[0]?.push_match !== false });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  try {
    await ensureSchema();
    const sql = db();
    if (typeof b.news === "boolean") await sql`update users set push_news = ${b.news} where id = ${me}`;
    if (typeof b.match === "boolean") await sql`update users set push_match = ${b.match} where id = ${me}`;
    const r = await sql`select push_news, push_match from users where id = ${me}`;
    return json({ news: r[0]?.push_news !== false, match: r[0]?.push_match !== false });
  } catch (e) {
    return fail(e);
  }
}
