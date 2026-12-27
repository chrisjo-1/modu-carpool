import { deliver } from "./mail";
import { db } from "./server";
import { SITE_URL } from "./site";
import { unsubUrl } from "./unsub";

/**
 * 같은 동네·일치 요소 새 글 → 메일(2026-12-27 사용자 지시 '자신의 동네거나 일치하는 요소가 있다면 메일로 알려주기').
 * 새 글이 올라오면(lib/matchServer.ts notifyMatches 안) 그 글과 같은 동네에서 출발·도착하거나 요일·시간이 맞거나 가는 길 위이거나
 * 같은 학교이거나 매칭 70% 이상인 상대 '가입 회원'에게 메일 한 통. 워프 회원(앱 가입 전)은 대상이 아님(그쪽은 기존 가입 유도 메일).
 * 안전장치: 내 정보 '메일 알림'을 끈 회원 제외, 같은 글은 한 번(match_mail_log), 하루 최대 MAIL_DAILY통, 수신거부·탈퇴·반송 주소는 deliver가 걸러냄.
 * 문구는 정보성(혜택·이벤트 표현 없음). 관리자 스위치: settings `match_mail_off` = '1'이면 멈춤(관리자 → 설정 → 사이트 '붙들기 알림').
 */
export const MATCH_MAIL_DAILY = 2;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
/** 지역 글씨 "서울 마포구 공덕동" → "마포구 공덕동"(같은 이름 동이 다른 구에 있어도 구분) */
export const dongKey = (area: string) => area.trim().split(/\s+/).slice(-2).join(" ");
const dongName = (area: string) => area.trim().split(/\s+/).pop() ?? "";

export async function matchMailOn() {
  const r = await db()`select value from settings where key = 'match_mail_off'`;
  return !(r[0] && String(r[0].value) === "1");
}

type Mine = { id: string; role: "driver" | "rider"; origin: string; dest: string; oArea: string; dArea: string; departAt: number; regular: boolean; days: string; timeGo: string };
type Cand = { chance: number; timeFit: boolean; onRoute: boolean; sameSchool: boolean; oArea: string; dArea: string };

/** 일치하는 요소 목록(비면 메일을 보내지 않는다) */
export function matchReasons(mine: Mine, m: Cand, minChance: number): string[] {
  const why: string[] = [];
  if (dongKey(mine.oArea) && dongKey(mine.oArea) === dongKey(m.oArea)) why.push(`같은 동네(${dongName(m.oArea)})에서 출발해요`);
  if (dongKey(mine.dArea) && dongKey(mine.dArea) === dongKey(m.dArea)) why.push(`같은 동네(${dongName(m.dArea)})로 도착해요`);
  if (m.timeFit) why.push("요일·시간이 맞아요");
  if (m.onRoute) why.push("가는 길 위에 있어요");
  if (m.sameSchool) why.push("같은 학교 회원이에요");
  if (m.chance >= minChance) why.push(`매칭 ${m.chance}%`);
  return why;
}

function whenText(p: Mine) {
  if (p.regular) {
    const names = "월화수목금토일";
    const dayText = p.days === "12345" || p.days === "" ? "평일" : [...p.days].filter((c) => /[1-7]/.test(c)).map((c) => names[Number(c) - 1]).join("·") || "정해진 요일";
    return `${dayText} ${p.timeGo.slice(0, 5)} 출발 · 정기카풀`.trim();
  }
  const k = new Date(p.departAt + 9 * 3600_000);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 ${k.getUTCHours()}:${String(k.getUTCMinutes()).padStart(2, "0")} 출발`;
}

export async function sendMatchMail(userId: string, mine: Mine, why: string[]): Promise<boolean> {
  if (!why.length) return false;
  const sql = db();
  const u = await sql`select email, member_code from users where id = ${userId} and notify and not test and not blocked and withdrawn_at is null and not pw_reset_required`;
  if (!u.length) return false;
  const today = await sql`select count(*)::int as n from match_mail_log where user_id = ${userId}
    and created_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'`;
  if ((Number(today[0]?.n) || 0) >= MATCH_MAIL_DAILY) return false;
  const claim = await sql`insert into match_mail_log (user_id, post_id) values (${userId}, ${mine.id}) on conflict do nothing returning user_id`;
  if (!claim.length) return false;
  const to = String(u[0].email);
  const who = mine.role === "driver" ? "운전자" : "탑승자";
  const dong = why.some((w) => w.startsWith("같은 동네")) ? dongName(mine.oArea) : "";
  const subject = dong ? `[모두의카풀] ${dong} 근처에 ${who} 카풀이 새로 올라왔어요` : `[모두의카풀] 같은 길 ${who} 카풀이 새로 올라왔어요`;
  const link = `${SITE_URL}/?p=${mine.id}`;
  const code = String(u[0].member_code ?? "");
  const whenStr = whenText(mine);
  const row = (k: string, v: string) => `<tr><td style="padding:3px 12px 3px 0;color:#6B7684;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:3px 0">${v}</td></tr>`;
  const html = `<div style="background:#F5F7FA;padding:24px 12px;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#191F28">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 6px;font-size:13px;color:#6B7684">모두의카풀</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.4">${esc(dong ? `${dong} 근처에 ${who} 카풀이 새로 올라왔어요` : `같은 길 ${who} 카풀이 새로 올라왔어요`)}</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.7">안녕하세요 ${esc(code ? `${code}님` : "회원님")}, 회원님의 출퇴근 길과 맞는 요소가 있는 카풀이 올라와서 알려 드려요.</p>
<table style="border-collapse:collapse;font-size:15px;line-height:1.6;background:#F5F7FA;border-radius:10px;margin:0 0 16px;width:100%"><tbody>
${row("출발", `<b>${esc(mine.origin)}</b>${mine.oArea ? `<br><span style="color:#6B7684;font-size:13px">${esc(mine.oArea)}</span>` : ""}`)}
${row("도착", `<b>${esc(mine.dest)}</b>${mine.dArea ? `<br><span style="color:#6B7684;font-size:13px">${esc(mine.dArea)}</span>` : ""}`)}
${row("일시", esc(whenStr))}
${row("맞는 점", why.map((w) => `✓ ${esc(w)}`).join("<br>"))}
</tbody></table>
<a href="${link}" style="display:block;text-align:center;background:#2F6BFF;color:#fff;text-decoration:none;font-weight:700;font-size:16px;padding:14px;border-radius:12px">이 카풀 보러 가기</a>
<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8B95A1">카풀은 차량 실비를 나눠 내는 방식이에요. 이런 메일을 받고 싶지 않으면 앱 내 정보 › 설정에서 '메일 알림'을 꺼 주시거나 <a href="${unsubUrl(to)}" style="color:#8B95A1">수신거부</a>를 눌러 주세요.</p>
</div></div>`;
  const text = `${subject}\n\n출발: ${mine.origin}${mine.oArea ? ` (${mine.oArea})` : ""}\n도착: ${mine.dest}${mine.dArea ? ` (${mine.dArea})` : ""}\n일시: ${whenStr}\n맞는 점: ${why.join(", ")}\n\n이 카풀 보러 가기: ${link}\n\n받고 싶지 않으면 앱 내 정보 › 설정에서 '메일 알림'을 꺼 주세요.\n수신거부: ${unsubUrl(to)}`;
  return deliver({ kind: "match-mail", category: "transactional", to, userId, subject, html, text });
}
