import { after } from "next/server";
import { getRules } from "@/lib/credits";
import { sendNoteMail } from "@/lib/noteMail";
import { NOTE_DAILY_LIMIT, NOTE_EXPIRE_DAYS, answerNote, listNotes, sendNote } from "@/lib/notes";
import { body, currentUserId, db, ensureSchema, fail, isUuid, json, needLogin } from "@/lib/server";
import { needProfileBody, profileReady, isVerified } from "@/lib/verify";

export const dynamic = "force-dynamic";

/** 쪽지(2026-11-29): GET 받은 쪽지(답 기다림)·보낸 쪽지(30일) / POST send·reply·decline */
export async function GET(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  try {
    await ensureSchema();
    // 쪽지 쓰기 창: 1통 크레딧·내 잔액·오늘 보낸 수
    if (new URL(req.url).searchParams.get("info")) {
      const sql = db();
      const [rules, [u], [d]] = await Promise.all([
        getRules(),
        sql`select credits from users where id = ${me}`,
        sql`select count(*)::int as n from notes where from_user = ${me}
          and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')`,
      ]);
      return json({ cost: rules.note, credits: Number(u?.credits ?? 0), today: Number(d?.n ?? 0), limit: NOTE_DAILY_LIMIT });
    }
    return json(await listNotes(me));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  try {
    await ensureSchema();
    if (b.action === "send") {
      if (!isUuid(b.postId)) return json({ error: "잘못된 요청입니다." }, 400);
      if (!(await isVerified(me))) return json({ error: "이메일 인증을 마치면 쪽지를 보낼 수 있어요. 메일함을 확인해 주세요." }, 403);
      if (!(await profileReady(me))) return json(needProfileBody, 403);
      const r = await sendNote(me, String(b.postId), typeof b.body === "string" ? b.body : "");
      if ("error" in r) return json({ error: r.error }, r.status);
      // 쪽지 내용을 받는 사람 메일로도(2026-12-29). 응답 뒤에 보내 보내는 사람을 기다리게 하지 않는다.
      after(() => sendNoteMail(r.id, NOTE_EXPIRE_DAYS));
      return json({ ok: true, ...r });
    }
    if (b.action === "reply" || b.action === "decline") {
      if (!isUuid(b.id)) return json({ error: "잘못된 요청입니다." }, 400);
      if (b.action === "reply" && !(await profileReady(me))) return json(needProfileBody, 403);
      const r = await answerNote(me, String(b.id), b.action);
      if ("error" in r) return json({ error: r.error }, r.status);
      return json({ ok: true, ...r });
    }
    return json({ error: "잘못된 요청입니다." }, 400);
  } catch (e) {
    return fail(e);
  }
}
