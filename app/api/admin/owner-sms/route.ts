import { isContactBlocked } from "@/lib/contactBlock";
import { makeLink } from "@/lib/kakao";
import { ownerSmsText } from "@/lib/ownerSms";
import { body, clientIp, currentUserId, db, ensureSchema, fail, isAdminMember, isUuid, json } from "@/lib/server";
import { contactLabel } from "@/lib/types";

export const dynamic = "force-dynamic";

const phoneOf = (v: unknown) => {
  const s = String(v ?? "").replace(/\D/g, "");
  return /^01[016789]\d{7,8}$/.test(s) ? s : "";
};
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/**
 * 글 상세의 관리자 [글쓴이에게 문자]. POST {post}: 글쓴이 번호·상태·대기 신청 수와 문자 문구(회원별 14일 링크 → 가입 미완료면 비번 설정 뒤 그 글).
 * 관리자 메일 회원 또는 관리자 화면 로그인만. 문자를 보내지는 않는다. 열 때마다 phone_view_log(kind 'owner', 글ID).
 * 번호가 없으면 등록한 비상 연락처(카카오톡 등)를 돌려주고 같은 문구를 복사해 쓰게 한다.
 */
export async function POST(req: Request) {
  if (!(await isAdminMember(await currentUserId()))) return json({ error: "관리자만 쓸 수 있어요." }, 403);
  try {
    const b = await body(req);
    if (!isUuid(b.post)) return json({ error: "잘못된 요청입니다." }, 400);
    await ensureSchema();
    const sql = db();
    const [r] = await sql`select p.origin, p.dest, p.status, p.regular, p.depart_at, p.source, p.demo,
        u.id, u.member_code, u.contact, u.contact_type, u.pw_reset_required, u.withdrawn_at, u.blocked, u.test,
        l.phone, l.warp_id,
        (select count(*)::int from requests q join users a on a.id = q.user_id where q.post_id = p.id and q.status = 'pending' and a.withdrawn_at is null and not a.blocked) as pending,
        (select max(k.created_at) from kakao_links k where k.user_id = u.id and k.template_key in ('req-invite', 'match-invite', 'owner-invite')) as last_sent
      from posts p join users u on u.id = p.user_id
      left join lateral (select phone, warp_id from legacy_members l where l.matched_user = u.id and not coalesce(l.withdrawn, false)
        order by (coalesce(l.phone, '') <> '') desc, (l.src_no like '신워프%') desc limit 1) l on true
      where p.id = ${b.post}`;
    if (!r) return json({ error: "글을 찾을 수 없어요." }, 404);
    if (r.demo || r.test) return json({ error: "임시글·테스트 계정의 글이에요." }, 400);
    if (r.withdrawn_at) return json({ error: "탈퇴한 회원의 글이에요. 문자를 보내지 않아요." }, 400);
    if (r.blocked) return json({ error: "정지된 회원의 글이에요. 문자를 보내지 않아요." }, 400);
    const warpId = String(r.warp_id ?? "");
    if (await isContactBlocked(String(r.id), warpId)) return json({ error: "연락 금지로 지정된 회원이에요. 문자를 보내지 않아요." }, 403);
    const phone = phoneOf(r.phone) || phoneOf(r.contact);
    const contact = phone ? "" : String(r.contact ?? "").trim();
    const joined = !r.pw_reset_required;
    const pending = Number(r.pending) || 0;
    const warp = !!warpId || r.source === "warp";
    const out = {
      phone, contact, contactType: contact ? contactLabel(String(r.contact_type ?? "")) : "", code: String(r.member_code ?? ""), joined, pending, warp,
      over: r.status === "closed" || (!r.regular && new Date(r.depart_at as string).getTime() < Date.now()), lastSent: iso(r.last_sent), text: "",
    };
    if (phone || contact) {
      const link = await makeLink(String(r.id), warpId, "owner-invite", `p:${b.post}`);
      out.text = ownerSmsText({ route: `${r.origin} → ${r.dest}`, pending, joined, warp, link });
      await sql`insert into phone_view_log (kind, ref, ip) values ('owner', ${b.post}, ${clientIp(req)})`;
    }
    return json(out);
  } catch (e) {
    return fail(e);
  }
}
