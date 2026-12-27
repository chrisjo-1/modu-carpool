import { body, db, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 알림을 눌렀을 때 서비스워커가 부른다. 발송 기록의 clicked_at만 처음 한 번 채운다(내용·회원 정보는 다루지 않음). */
export async function POST(req: Request) {
  const b = await body(req);
  const id = typeof b.id === "string" ? b.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false }, 400);
  try {
    await db()`update push_log set clicked_at = now() where id = ${id} and clicked_at is null`;
  } catch {
    /* 통계라 실패해도 무시 */
  }
  return json({ ok: true });
}
