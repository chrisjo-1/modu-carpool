import { currentUserId, db, ensureSchema, hasDb, isAdminMember, isUuid } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 프로필 사진을 이미지로 내려준다. 사진은 가입자가 올린 240px JPEG만 저장된다. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const id = p.get("u");
  if (!hasDb() || !isUuid(id)) return new Response(null, { status: 404 });
  try {
    await ensureSchema();
    const car = p.get("car") === "1";
    // 차량 사진은 본인·관리자·수락된 카풀 상대만(2026-12-01 사용자 지시 '글에 바로 노출하지 말고 채팅에서 차량 확인하기로')
    if (car) {
      const me = await currentUserId();
      const ok = !!me && (me === id || (await isAdminMember(me)) || (await db()`select 1 from requests q join posts p on p.id = q.post_id
          where q.status = 'accepted' and ((q.user_id = ${me} and p.user_id = ${id}) or (q.user_id = ${id} and p.user_id = ${me})) limit 1`).length > 0);
      if (!ok) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const rows = car ? await db()`select car_photo as photo from users where id = ${id}` : await db()`select photo from users where id = ${id}`;
    const photo = rows.length ? String(rows[0].photo) : "";
    if (!photo) return new Response(null, { status: 404 });
    return new Response(Buffer.from(photo, "base64"), {
      headers: {
        "Content-Type": "image/jpeg",
        // 주소의 v 값이 바뀔 때만 내용이 달라지므로 길게 보관해도 된다.
        "Cache-Control": car ? "private, max-age=86400" : p.get("v") ? "public, max-age=31536000, immutable" : "public, max-age=300",
      },
    });
  } catch (e) {
    console.error("[photo]", e);
    return new Response(null, { status: 500 });
  }
}
