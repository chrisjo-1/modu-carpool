import { logOps } from "@/lib/opsLog";
import { logPostDeletion } from "@/lib/postLog";
import { body, currentUserId, db, ensureSchema, fail, isAdminMember, isUuid, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * 앱 안 관리자 글 관리(2026-12-01 사용자 지시 '관리자 아이디로 로그인한 계정은 잘못 올라간 글(워프동기화)을 삭제하는 등 관리 기능').
 * 관리자 메일 회원(ADMIN_EMAILS) 또는 관리자 화면 로그인만. GET ?post= 글 정보(워프동기화·신청·자동 등록) / POST {postId, action: close|open|delete, memo}
 * 워프동기화로 올라간 글을 지우면 그 동기화 줄은 '제외'로 바꿔 다시 올라가지 않게 하고, 정기 매칭 행의 글 연결도 푼다.
 */
async function guard() {
  const me = await currentUserId();
  return (await isAdminMember(me)) ? me ?? "admin" : null;
}

export async function GET(req: Request) {
  if (!(await guard())) return json({ error: "권한이 없습니다." }, 403);
  const id = new URL(req.url).searchParams.get("post");
  if (!isUuid(id)) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    const sql = db();
    const [p] = await sql`select p.id, p.status, p.regular, p.demo, p.auto_id, p.created_at, u.member_code, u.pw_reset_required,
        (select count(*)::int from requests q where q.post_id = p.id) as reqs,
        (select count(*)::int from requests q where q.post_id = p.id and q.status = 'accepted') as accepted
      from posts p join users u on u.id = p.user_id where p.id = ${id}`;
    if (!p) return json({ error: "없는 글입니다." }, 404);
    const sync = await sql`select warp_id, kind, home, work, reg_at, warp_state from warp_sync_items where post_id = ${id} limit 1`;
    const pool = await sql`select code from warp_pools where post_id = ${id} limit 1`;
    return json({
      status: p.status, regular: !!p.regular, demo: !!p.demo, auto: !!p.auto_id, code: p.member_code ?? "",
      joined: !p.pw_reset_required, reqs: Number(p.reqs), accepted: Number(p.accepted),
      createdAt: new Date(p.created_at as string).getTime(),
      sync: sync[0] ? { warpId: sync[0].warp_id, kind: sync[0].kind, home: sync[0].home, work: sync[0].work, state: sync[0].warp_state } : null,
      pool: pool[0] ? String(pool[0].code) : null,
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const me = await guard();
  if (!me) return json({ error: "권한이 없습니다." }, 403);
  const b = await body(req);
  if (!isUuid(b.postId) || !["close", "open", "delete"].includes(String(b.action))) return json({ error: "잘못된 요청입니다." }, 400);
  const memo = String(b.memo ?? "").trim().slice(0, 200);
  try {
    await ensureSchema();
    const sql = db();
    const [p] = await sql`select p.id, p.origin, p.dest, p.status, u.member_code from posts p join users u on u.id = p.user_id where p.id = ${b.postId}`;
    if (!p) return json({ error: "없는 글입니다." }, 404);
    const what = `${p.member_code ?? ""} · ${p.origin} → ${p.dest}${memo ? ` · 사유: ${memo}` : ""}`;
    if (b.action === "delete") {
      // 워프동기화 줄은 다시 올라가지 않게 '제외'로, 정기 매칭 행은 글 연결만 푼다
      await sql`update warp_sync_items set status = 'excluded', stage = 'skip', post_id = null,
          note = ${`관리자 삭제(앱)${memo ? ` · ${memo}` : ""}`.slice(0, 120)}, updated_at = now() where post_id = ${b.postId}`;
      await sql`update warp_pools set post_id = null where post_id = ${b.postId}`;
      await logPostDeletion(String(b.postId), "admin");
      await sql`delete from posts where id = ${b.postId}`;
      await logOps("admin", "앱에서 글 삭제", what, `앱 관리자 ${String(me).slice(0, 8)}`);
      return json({ ok: true });
    }
    const status = b.action === "close" ? "closed" : "open";
    await sql`update posts set status = ${status} where id = ${b.postId}`;
    await logOps("admin", status === "closed" ? "앱에서 글 마감" : "앱에서 글 다시 열기", what, `앱 관리자 ${String(me).slice(0, 8)}`);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
