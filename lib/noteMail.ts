import { makeLink } from "./kakao";
import { deliver } from "./mail";
import { db } from "./server";
import { SITE_URL } from "./site";
import { suppressedNow, unsubUrl } from "./unsub";

/**
 * 쪽지 → 받는 사람 메일(2026-12-29 사용자 지시 '쪽지보내기로 크레딧을 사용 시 해당 내용을 수신인의 메일로도').
 * 쪽지가 저장된 뒤 POST /api/notes after()에서 부른다 — 메일이 실패해도 쪽지·크레딧에는 영향 없음, 쪽지 한 통에 메일 한 통.
 * 보내지 않는 경우: 내 정보 '메일 알림' 끔, 수신거부·반송·연락 금지(mail_suppressions), 탈퇴·정지·테스트, 명단 대기 가짜 주소.
 * 가입을 마치지 않은 글쓴이(워프 임시 계정)는 /s/코드(14일) → 비밀번호 설정 → 채팅 탭의 쪽지함으로 이어진다.
 */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export type NoteMail = { to: string; toCode: string; from: string; route: string; body: string; link: string; temp: boolean; days: number; unsub: string };

export function noteMailContent(m: NoteMail) {
  const subject = `[모두의카풀] ${m.from} 님이 쪽지를 보냈어요`;
  const hi = `안녕하세요 ${m.toCode ? `${m.toCode}님` : "회원님"}, 회원님이 올리신 카풀을 보고 ${m.from} 님이 쪽지를 보냈어요.`;
  const how = m.temp
    ? `아래 버튼을 누르면 비밀번호를 정하고 바로 답장할 수 있어요. ${m.days}일 안에 답이 없으면 쪽지가 닫혀요.`
    : `앱에서 답장하면 바로 대화방이 열려요. ${m.days}일 안에 답이 없으면 쪽지가 닫혀요.`;
  const button = "쪽지 확인하고 답장하기";
  const foot = "이 메일에 바로 답장하면 상대에게 전달되지 않아요. 이런 메일을 받고 싶지 않으면";
  const html = `<div style="background:#F5F7FA;padding:24px 12px;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#191F28">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #E5E8EB;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 16px;font-size:18px;font-weight:700;color:#2F6BFF">모두의카풀</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6">${esc(hi)}</p>
<p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#6B7684">카풀</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;font-weight:700">${esc(m.route)}</p>
<p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#6B7684">쪽지 내용</p>
<p style="margin:0 0 16px;padding:14px 16px;background:#F5F7FA;border-radius:12px;font-size:16px;line-height:1.7;white-space:pre-wrap;word-break:break-word">${esc(m.body)}</p>
<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4E5968">${esc(how)}</p>
<a href="${esc(m.link)}" style="display:block;text-align:center;background:#2F6BFF;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px;border-radius:12px">${button}</a>
<p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#8B95A1">${foot} 앱 내 정보에서 '메일 알림'을 끄거나 <a href="${esc(m.unsub)}" style="color:#8B95A1">수신거부</a>를 눌러 주세요.</p>
</div></div>`;
  const text = `${hi}\n\n카풀: ${m.route}\n\n쪽지 내용:\n"${m.body}"\n\n${how}\n\n${button}: ${m.link}\n\n${foot} 앱 내 정보에서 '메일 알림'을 끄거나 수신거부를 눌러 주세요.\n수신거부: ${m.unsub}`;
  return { subject, html, text };
}

export async function sendNoteMail(noteId: string, days: number): Promise<boolean> {
  try {
    const [n] = await db()`select n.body, n.to_user, t.email, t.member_code as to_code, t.pw_reset_required, f.name as from_name, f.member_code as from_code, p.origin, p.dest
      from notes n join users t on t.id = n.to_user join users f on f.id = n.from_user left join posts p on p.id = n.post_id
      where n.id = ${noteId} and n.status = 'sent' and t.notify and not t.test and not t.blocked and t.withdrawn_at is null`;
    if (!n?.email) return false;
    const to = String(n.email);
    if (await suppressedNow(to)) return false;
    const userId = String(n.to_user);
    const temp = n.pw_reset_required === true;
    const link = temp ? await makeLink(userId, "", "note-mail", "note") : `${SITE_URL}/?tab=chat`;
    const mail = noteMailContent({
      to, toCode: String(n.to_code ?? ""), from: String(n.from_name || n.from_code || "회원"), route: n.origin ? `${n.origin} → ${n.dest}` : "회원님의 카풀",
      body: String(n.body), link, temp, days, unsub: unsubUrl(to),
    });
    return await deliver({ kind: "note-mail", category: "transactional", to, userId, ...mail });
  } catch (e) {
    console.error("[note-mail]", e);
    return false;
  }
}
