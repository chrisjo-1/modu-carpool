import { deliver } from "./mail";
import { sendPush } from "./push";
import { db } from "./server";
import { SITE_URL } from "./site";
import { contactLabel } from "./types";

/** 전화번호처럼 보이면 알려 주지 않는다(휴대폰 번호는 받지 않는 규칙) */
const looksPhone = (v: string) => (v.replace(/\D/g, "").length >= 9 && /^[\d\s()+.-]+$/.test(v.trim())) || /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/.test(v);

/**
 * 답이 늦은 신청 → 신청자에게 글쓴이 SNS 연락처(비상연락망) 알림(2026-12-02 사용자 지시 '글쓴이가 답이 없으면 신청자에게 글쓴이의 카카오 아이디를',
 * 방식은 '기본 켜짐 + 처리방침 고지'; 같은 날 '카카오 등 SNS는 연락이 안 되는 경우 비상연락망' → 모든 SNS 연락 방법으로 넓힘).
 * 신청이 24시간 넘게 대기이고, 글쓴이가 연락 방법(카카오톡·LINE·텔레그램·WeChat·WhatsApp·기타, 전화번호 모양은 제외)을 등록했고
 * 내 정보에서 끄지 않았으면(users.contact_open) 신청자에게 앱 알림으로 알려 주고, 글쓴이에게도 알렸다고 메일·앱 알림.
 * 신청마다 한 번(requests.contact_shown_at). 끝난 글·마감 글·차단 사이·탈퇴·정지 회원은 제외.
 */
export const CONTACT_REVEAL_HOURS = 24;

export async function runContactReveal(limit = 20) {
  const sql = db();
  const rows = await sql`
    select q.id, q.post_id, q.user_id as req_id, p.user_id as owner_id, p.origin, p.dest,
      o.contact, o.contact_type, o.member_code as o_code, o.email as o_email, a.member_code as a_code, a.name as a_name
    from requests q join posts p on p.id = q.post_id join users o on o.id = p.user_id join users a on a.id = q.user_id
    where q.status = 'pending' and q.contact_shown_at is null
      and q.created_at < now() - make_interval(hours => ${CONTACT_REVEAL_HOURS})
      and q.created_at > now() - interval '14 days'
      and p.status <> 'closed' and (p.regular or p.depart_at > now())
      and o.contact_type <> '' and o.contact <> '' and o.contact_open
      and not o.blocked and o.withdrawn_at is null and not a.blocked and a.withdrawn_at is null
      and not exists (select 1 from blocks k where (k.blocker = q.user_id and k.blocked = p.user_id) or (k.blocker = p.user_id and k.blocked = q.user_id))
    order by q.created_at limit ${limit}`;
  let n = 0;
  for (const r of rows) {
    if (looksPhone(String(r.contact))) continue;
    const label = contactLabel(String(r.contact_type)) || "연락처";
    const claim = await sql`update requests set contact_shown_at = now() where id = ${r.id} and contact_shown_at is null returning id`;
    if (!claim.length) continue;
    const route = `${r.origin} → ${r.dest}`;
    await sendPush(String(r.req_id), {
      title: "글쓴이 답이 늦어 비상 연락처를 알려 드려요",
      body: `${route} · ${label}: ${r.contact}`.slice(0, 120),
      url: "/?tab=chat&view=sent",
      tag: `reveal-${r.id}`,
    }).catch(() => undefined);
    const ownerMsg = `${r.a_code || r.a_name || "회원"}님이 ${route} 카풀을 신청하고 ${CONTACT_REVEAL_HOURS}시간 넘게 기다리고 있어, 신청자에게 회원님 ${label}(비상 연락처)를 알려 드렸어요. 앱에서 신청을 수락하거나 거절해 주세요.`;
    await sendPush(String(r.owner_id), { title: "신청자에게 비상 연락처를 알려 드렸어요", body: ownerMsg.slice(0, 120), url: "/?tab=chat&view=received", tag: `reveal-o-${r.id}` }).catch(() => undefined);
    if (r.o_email) {
      const link = `${SITE_URL}/?tab=chat&view=received`;
      await deliver({
        kind: "contact-reveal", category: "transactional", to: String(r.o_email),
        subject: "[모두의카풀] 답이 늦은 신청자에게 비상 연락처를 알려 드렸어요",
        html: `<div style="font-family:sans-serif;color:#0f172a;max-width:560px"><p style="font-size:15px;line-height:1.6">${ownerMsg}</p>
          <p><a href="${link}" style="display:inline-block;background:#2F6BFF;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700">받은 신청 보기</a></p>
          <p style="font-size:12px;color:#64748b">답이 늦은 신청에 연락처를 알려 주지 않으려면 앱 내 정보 › 프로필 수정에서 '답이 늦으면 연락처 알려 주기(비상연락망)'를 꺼 주세요.</p></div>`,
        text: `${ownerMsg}\n\n받은 신청 보기: ${link}\n\n알려 주지 않으려면 앱 내 정보 › 프로필 수정에서 '답이 늦으면 연락처 알려 주기(비상연락망)'를 꺼 주세요.`,
      }).catch(() => false);
    }
    n++;
  }
  return n;
}

let lastTry = 0;
/** GET /api/posts after()에서 부른다. 인스턴스 10분 + DB 30분에 한 번. */
export async function maybeRunContactReveal() {
  if (Date.now() - lastTry < 600_000) return null;
  lastTry = Date.now();
  const claim = await db()`insert into settings (key, value) values ('contact_reveal_at', ${String(Date.now())})
    on conflict (key) do update set value = excluded.value where settings.value::bigint < ${Date.now() - 1_800_000} returning value`;
  if (!claim.length) return null;
  return runContactReveal();
}
