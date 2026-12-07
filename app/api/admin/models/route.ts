import { body, db, ensureSchema, fail, isAdmin, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 관리자 '모델 지원' 탭: 목록(최근 200) / PATCH {id, status, memo} / DELETE ?id= */
export async function GET() {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  try {
    await ensureSchema();
    const rows = await db()`select id::text, name, age_group, contact, career, link, intro, photos, status, memo, created_at from model_applications order by id desc limit 200`;
    return json({ rows });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  try {
    await ensureSchema();
    const b = await body(req);
    const status = ["new", "review", "contacted", "chosen", "hold"].includes(String(b.status)) ? String(b.status) : "new";
    await db()`update model_applications set status = ${status}, memo = ${String(b.memo ?? "").slice(0, 500)} where id = ${Number(b.id)}`;
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  try {
    await ensureSchema();
    const id = Number(new URL(req.url).searchParams.get("id"));
    await db()`delete from model_applications where id = ${id}`;
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
