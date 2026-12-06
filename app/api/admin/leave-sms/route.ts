import { isPhoneBlocked } from "@/lib/contactBlock";
import { ensureAccount, makeLink } from "@/lib/kakao";
import { LEAVE_SMS_TEXT, leaveSmsList, type LeaveGroup } from "@/lib/leaveSms";
import { body, clientIp, db, ensureSchema, fail, hasDb, isAdmin, json } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 관리자 '개인정보 문자' 탭(lib/leaveSms.ts).
 * GET ?group=metro|unknown|other&sent=no|yes&warp=nw|ow&page= → 묶음별 인원·보낸 수 + 명단(번호는 끝 4자리만).
 * POST {action:'prepare', warpId, again?} → 번호·회원별 링크(/s/코드, 14일, 비번 설정·로그인 뒤 탈퇴 창)·문구, 그 자리에서 '보냄' 기록.
 *      이미 보낸 회원은 again 없이는 409(중복 방지). 번호를 내줄 때마다 phone_view_log(kind 'leave').
 * POST {action:'unmark', warpId} → '보냄' 기록 지우기(문자 앱만 열고 실제로 안 보냈을 때).
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    await ensureSchema();
    const p = new URL(req.url).searchParams;
    const group = ["metro", "unknown", "other"].includes(p.get("group") ?? "") ? (p.get("group") as LeaveGroup) : "";
    const sent = p.get("sent") === "yes" ? "yes" : p.get("sent") === "no" ? "no" : "";
    const warp = p.get("warp") === "nw" ? "nw" : p.get("warp") === "ow" ? "ow" : "";
    const page = Math.min(2000, Math.max(0, Number(p.get("page")) || 0));
    return json({ ...(await leaveSmsList({ group, sent, warp, page })), text: LEAVE_SMS_TEXT });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  try {
    await ensureSchema();
    const b = await body(req);
    const warpId = String(b.warpId ?? "").trim();
    if (!warpId) return json({ error: "고유번호가 없어요." }, 400);
    const sql = db();
    if (b.action === "unmark") {
      await sql`delete from leave_sms_sent where warp_id = ${warpId}`;
      return json({ ok: true });
    }
    if (b.action !== "prepare") return json({ error: "잘못된 요청입니다." }, 400);
    const l = (await sql`select warp_id, phone_norm, withdrawn from legacy_members where warp_id = ${warpId}`)[0];
    if (!l || l.withdrawn) return json({ error: "탈퇴했거나 명단에 없는 회원이에요." }, 400);
    const phone = String(l.phone_norm ?? "").replace(/\D/g, "");
    if (!/^01[0-9]{8,9}$/.test(phone)) return json({ error: "휴대폰 번호가 없어요(개인정보를 이미 지웠을 수 있어요)." }, 400);
    if (await isPhoneBlocked(phone)) return json({ error: "연락 금지 번호예요." }, 403);
    const prev = (await sql`select sent_at from leave_sms_sent where warp_id = ${warpId}`)[0];
    if (prev && !b.again) return json({ error: "이미 보낸 회원이에요.", sentAt: new Date(prev.sent_at as string).toISOString() }, 409);
    const acc = await ensureAccount(warpId);
    if (!acc) return json({ error: "계정을 준비하지 못했어요(메일 주소가 없거나 정지·탈퇴 계정)." }, 400);
    const link = await makeLink(acc.userId, warpId, "leave-invite", "leave");
    const code = link.split("/s/")[1] ?? "";
    await sql`insert into leave_sms_sent (warp_id, link_code) values (${warpId}, ${code})
      on conflict (warp_id) do update set sent_at = now(), link_code = excluded.link_code`;
    await sql`insert into phone_view_log (kind, ref, ip) values ('leave', ${warpId}, ${clientIp(req)})`;
    return json({ ok: true, phone, link, sentAt: new Date().toISOString() });
  } catch (e) {
    return fail(e);
  }
}
