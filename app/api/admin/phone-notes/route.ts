import { logOps } from "@/lib/opsLog";
import { clearNote, listNotes, NOTE_REASONS, resolveKey, setNote, type NoteReason } from "@/lib/phoneNotes";
import { body, currentUserId, db, ensureSchema, fail, hasDb, isAdminMember, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/**
 * 문자 제외·메모(lib/phoneNotes.ts). 관리자 화면과 앱 안 관리자(같은 길 연락처·신청 문자)가 함께 쓴다.
 * GET → 메모·제외한 번호 목록(번호는 끝 4자리만).
 * POST {action:'set', warpId?|userId?, reason:'invalid'|'nosend'|'other', memo?, blocked?} → 메모 저장(+ 제외 켬/끔). 제외하면 모든 문자 보내기가 그 번호를 막는다.
 * POST {action:'clear', warpId?|userId?} 또는 {action:'clear', k} → 메모·제외 지우기.
 */
export async function GET() {
  if (!(await isAdminMember(await currentUserId()))) return json({ error: "관리자만 볼 수 있어요." }, 403);
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    await ensureSchema();
    return json({ rows: await listNotes() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const me = await currentUserId();
  if (!(await isAdminMember(me))) return json({ error: "관리자만 쓸 수 있어요." }, 403);
  try {
    await ensureSchema();
    const b = await body(req);
    const warpId = String(b.warpId ?? "").slice(0, 24);
    const userId = /^[0-9a-f-]{36}$/i.test(String(b.userId ?? "")) ? String(b.userId) : "";
    if (b.action === "clear" && typeof b.k === "string" && b.k) {
      await clearNote(b.k.slice(0, 40));
      await logOps("admin", "문자 제외·메모 지움", "목록에서", "관리자");
      return json({ ok: true });
    }
    const key = await resolveKey(warpId, userId);
    if (!key) return json({ error: "회원을 찾을 수 없어요." }, 404);
    if (b.action === "clear") {
      await clearNote(key.k);
      await logOps("admin", "문자 제외·메모 지움", key.warpId || key.k.slice(0, 2), "관리자");
      return json({ ok: true });
    }
    if (b.action !== "set") return json({ error: "잘못된 요청입니다." }, 400);
    const reason = NOTE_REASONS.includes(b.reason as NoteReason) ? (b.reason as NoteReason) : "other";
    const memo = String(b.memo ?? "").trim().slice(0, 200);
    if (reason === "other" && !memo) return json({ error: "기타는 메모를 적어 주세요." }, 400);
    const blocked = b.blocked !== false;
    const who = (await db()`select lower(email) as e from users where id::text = ${me ?? ""}`)[0];
    await setNote(key.k, key.warpId, { reason, memo, blocked }, String(who?.e ?? "관리자"));
    await logOps("admin", blocked ? "문자 제외" : "문자 메모", `${key.warpId || key.k.slice(0, 2)} · ${reason}`, "관리자");
    return json({ ok: true, k: key.k });
  } catch (e) {
    return fail(e);
  }
}
