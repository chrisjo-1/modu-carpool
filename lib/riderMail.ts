import { APPLE_MAIL_DOMAINS } from "./appleMail";
import { ensureAccount, makeLink } from "./kakao";
import { deliver } from "./mail";
import { SKIP_DOMAINS } from "./mailFilter";
import { db } from "./server";
import { SITE_URL } from "./site";
import { PRIVACY_NOTICE, privacyNoticeHtml } from "./privacyNotice";
import { suppressedNow, unsubUrl } from "./unsub";

/**
 * 탑승자 글 → 근처 운전자 메일(2026-11-30 사용자 지시 '탑승자 카풀 등록 시 같은 동과 주변 동 운전자에게 메일, 가입 유도 포함,
 * 3km, 가장 최근 등록한 탑승자 글부터').
 * - 대상: 출발지가 탑승자 출발지에서 3km 안인 운전자(도착 방향은 보지 않음, 2026-11-30 사용자 지시 '도착 방향은 무시').
 *   앱 진행 중 운전자 글 + 워프 정기카풀 운전자(자택 기준), 가까운 순, 같은 사람은 한 번.
 * - 메일은 아직 가입을 마치지 않은 운전자(비번 미설정·계정 없는 워프)에게만 — 가입한 운전자는 앱 알림(notifyMatches)으로 받는다.
 * - 한 글당 최대 PER_POST명, 같은 운전자는 20시간에 한 통, 하루 전체 DAILY_CAP통. 정기카풀 글은 아침 8시~밤 9시, 1회 카풀 글은 밤에도, 10분에 한 번 글 POSTS_PER_RUN개.
 * - 아이폰 메일·반송 많은 도메인·반송된 주소·수신거부·탈퇴 주소는 뺀다. 버튼은 14일 1회용 링크(비번 설정 뒤 그 글이 열림).
 * - 끄기: settings `rider_mail_off`에 아무 값이나 넣으면 멈춘다.
 */
const RADIUS_KM = 3;
const PER_POST = 20;
const POSTS_PER_RUN = 2;
const DAILY_CAP = 800;
const KIND = "rider-near";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const kstHour = () => Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Seoul" }).format(new Date())) % 24;
const dong = (area: string, fallback: string) => (area.trim().split(/\s+/).pop() || fallback).slice(0, 20);

function when(p: Record<string, unknown>) {
  if (p.regular) {
    const days = String(p.days ?? "");
    const names = "월화수목금토일";
    const dayText = days === "12345" || days === "" ? "평일" : [...days].filter((c) => /[1-7]/.test(c)).map((c) => names[Number(c) - 1]).join("·") || "정해진 요일";
    return `${dayText} ${String(p.time_go ?? "").slice(0, 5)} 출발 · 정기카풀`.trim();
  }
  const k = new Date(new Date(p.depart_at as string).getTime() + 9 * 3600_000);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 ${k.getUTCHours()}:${String(k.getUTCMinutes()).padStart(2, "0")} 출발`;
}

function mailBody(o: { to: string; code: string; dongName: string; origin: string; oArea: string; dest: string; dArea: string; when: string; km: number; price: number; note: string; link: string }) {
  const title = `${o.dongName}에서 같은 길로 가실 탑승자가 카풀을 찾고 있어요`;
  const fare = o.price > 0 ? `편도 ${o.price.toLocaleString("ko-KR")}원` : "비용은 대화로 정해요";
  const noteHtml = o.note ? esc(o.note).replace(/\n/g, "<br>") : "";
  const row = (k: string, v: string) => `<tr><td style="padding:3px 12px 3px 0;color:#6B7684;white-space:nowrap">${k}</td><td style="padding:3px 0">${v}</td></tr>`;
  const html = `<div style="background:#F5F7FA;padding:24px 12px;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#191F28">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 6px;font-size:13px;color:#6B7684">워프 후속 플랫폼 모두의카풀</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.4">${esc(title)}</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.7">안녕하세요 ${esc(o.code ? `${o.code}님` : "회원님")}, 회원님 동네 근처에서 출퇴근 카풀을 찾는 탑승자가 새로 글을 올렸어요.</p>
<table style="border-collapse:collapse;font-size:15px;line-height:1.6;background:#F5F7FA;border-radius:10px;padding:12px 14px;margin:0 0 16px;width:100%"><tbody>
${row("출발", `<b>${esc(o.origin)}</b><br><span style="color:#6B7684;font-size:13px">${esc(o.oArea)} · 회원님 출발지에서 약 ${o.km}km</span>`)}
${row("도착", `<b>${esc(o.dest)}</b><br><span style="color:#6B7684;font-size:13px">${esc(o.dArea)}</span>`)}
${row("일시", esc(o.when))}
${row("희망 비용", esc(fare))}
${noteHtml ? row("하고 싶은 말", noteHtml) : ""}
</tbody></table>
<p style="margin:0 0 20px;font-size:15px;line-height:1.7">같은 길로 출퇴근하신다면 함께 가 보세요. 차량 실비(기름값·통행료)를 나눠 내는 카풀이라 출퇴근 비용 부담을 덜 수 있어요.</p>
<a href="${o.link}" style="display:block;text-align:center;background:#2F6BFF;color:#fff;text-decoration:none;font-weight:700;font-size:16px;padding:14px;border-radius:12px">이 카풀 보러 가기</a>
<div style="margin:20px 0 0;padding:14px 16px;border:1px solid #E5E8EB;border-radius:12px;font-size:14px;line-height:1.7">
<b>아직 모두의카풀 비밀번호를 정하지 않으셨어요.</b><br>
워프에 가입하신 메일 그대로, 위 버튼을 누르고 비밀번호만 정하시면 바로 이 글을 볼 수 있어요.<br>
· 워프 크레딧은 이관 신청 후 옮겨 드려요.<br>
· 가입하시면 같은 길 탑승자가 올 때마다 앱 알림으로 먼저 알려 드려요.</div>
<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#8B95A1">버튼 링크는 14일 동안 쓸 수 있어요. 이런 안내를 그만 받으시려면 <a href="${unsubUrl(o.to)}" style="color:#8B95A1">수신거부</a>, 개인정보 삭제·탈퇴는 <a href="${SITE_URL}/?leave=1" style="color:#8B95A1">여기</a>에서 신청할 수 있어요.</p>
${privacyNoticeHtml(`${SITE_URL}/?leave=1`)}
</div></div>`;
  const text = `${title}\n\n출발: ${o.origin} (${o.oArea}, 회원님 출발지에서 약 ${o.km}km)\n도착: ${o.dest} (${o.dArea})\n일시: ${o.when}\n희망 비용: ${fare}\n${o.note ? `하고 싶은 말: ${o.note}\n` : ""}\n같은 길로 출퇴근하신다면 함께 가 보세요. 차량 실비를 나눠 내는 카풀이에요.\n이 카풀 보러 가기: ${o.link}\n\n아직 모두의카풀 비밀번호를 정하지 않으셨어요. 위 링크를 누르고 비밀번호만 정하시면 바로 이 글을 볼 수 있어요.\n수신거부: ${unsubUrl(o.to)}\n개인정보 삭제·탈퇴: ${SITE_URL}/?leave=1\n\n${PRIVACY_NOTICE}`;
  return { subject: `[모두의카풀] ${title}`, html, text };
}

const blockedDomain = (email: string) => {
  const d = email.split("@")[1] ?? "";
  return !d || APPLE_MAIL_DOMAINS.includes(d) || SKIP_DOMAINS.includes(d);
};

type Near = { warp: boolean; userId: string; warpId: string; homeKm: number };
/** 탑승자 출발지에서 3km 안에 출발지가 있는 운전자(앱 글 운전자 + 워프 정기카풀 자택). 가까운 순, 같은 사람(계정·워프 번호)은 한 번. */
async function nearDrivers(p: Record<string, unknown>, limit: number): Promise<Near[]> {
  const lat = Number(p.origin_lat), lng = Number(p.origin_lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const dLat = RADIUS_KM / 111, dLng = RADIUS_KM / (111 * Math.cos((lat * Math.PI) / 180));
  const me = String(p.user_id);
  const rows = await db()`
    with c as (
      select false as warp, d.user_id::text as uid, '' as wid, d.origin_lat as la, d.origin_lng as lo
      from posts d join users u on u.id = d.user_id
      where d.role = 'driver' and d.status <> 'closed' and not coalesce(d.demo, false) and (d.regular or d.depart_at > now())
        and d.origin_lat between ${lat - dLat} and ${lat + dLat} and d.origin_lng between ${lng - dLng} and ${lng + dLng}
        and d.user_id <> ${me}::uuid and not u.test and not u.blocked and u.withdrawn_at is null
      union all
      select true, '', upper(coalesce(w.warp_id, '')), w.home_lat, w.home_lng
      from warp_pools w
      where w.active and w.role = 'driver' and coalesce(w.warp_id, '') <> '' and w.post_id is null
        and w.home_lat between ${lat - dLat} and ${lat + dLat} and w.home_lng between ${lng - dLng} and ${lng + dLng}
    )
    select warp, uid, wid, 6371 * 2 * asin(sqrt(power(sin(radians(la - ${lat}) / 2), 2)
      + cos(radians(${lat})) * cos(radians(la)) * power(sin(radians(lo - ${lng}) / 2), 2))) as km
    from c order by km limit 400`;
  const seen = new Set<string>();
  const out: Near[] = [];
  for (const r of rows) {
    const km = Number(r.km);
    if (km > RADIUS_KM) continue;
    const key = r.warp ? `w:${r.wid}` : `u:${r.uid}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ warp: !!r.warp, userId: String(r.uid), warpId: String(r.wid), homeKm: km });
    if (out.length >= limit) break;
  }
  return out;
}

/** 글 하나 처리: 보낸 수 */
async function sendForPost(postId: string, budget: number, deadline: number): Promise<number> {
  const sql = db();
  const [p] = await sql`select p.id, p.user_id, p.origin, p.dest, p.origin_area, p.dest_area, p.regular, p.days, p.time_go, p.depart_at, p.price, p.note,
      p.origin_lat, p.origin_lng
    from posts p where p.id = ${postId}`;
  if (!p) return 0;
  const drivers = await nearDrivers(p, PER_POST * 4);
  let sent = 0;
  for (const m of drivers) {
    if (sent >= Math.min(PER_POST, budget) || Date.now() > deadline) break;
    // 받는 사람 계정·메일 찾기: 앱 글 운전자는 계정 그대로, 워프 정기카풀은 명단(계정 없으면 임시 계정을 만든다)
    let userId = m.warp ? "" : m.userId;
    const warpId = m.warpId || "";
    if (m.warp) {
      if (!warpId) continue;
      const [l] = await sql`select email_norm, withdrawn, matched_user from legacy_members where upper(warp_id) = upper(${warpId}) limit 1`;
      if (!l || l.withdrawn) continue;
      const em = String(l.email_norm ?? "").toLowerCase();
      if (!em || blockedDomain(em)) continue;
      if (!l.matched_user) {
        if (await suppressedNow(em)) continue; // 수신거부 주소면 임시 계정도 만들지 않는다
        const acc = await ensureAccount(warpId);
        if (!acc) continue;
        userId = acc.userId;
      } else userId = String(l.matched_user);
    }
    const [u] = await sql`select id, email, member_code, pw_reset_required, withdrawn_at, blocked, test from users where id = ${userId}`;
    if (!u || u.withdrawn_at || u.blocked || u.test) continue;
    if (!u.pw_reset_required) continue; // 가입을 마친 운전자는 앱 알림으로 받는다
    const email = String(u.email ?? "").toLowerCase();
    if (!email || blockedDomain(email)) continue;
    const [recent, bounced] = await Promise.all([
      sql`select 1 from mail_log where kind = ${KIND} and to_email = ${email} and status = 'sent' and created_at > now() - interval '20 hours' limit 1`,
      sql`select 1 from mail_log where to_email = ${email} and bounced_at is not null limit 1`,
    ]);
    if (recent.length || bounced.length) continue;
    if (await suppressedNow(email)) continue;
    const link = await makeLink(String(u.id), warpId, KIND, `p:${postId}`);
    const mail = mailBody({
      to: email, code: String(u.member_code ?? ""), dongName: dong(String(p.origin_area ?? ""), String(p.origin)),
      origin: String(p.origin), oArea: String(p.origin_area ?? ""), dest: String(p.dest), dArea: String(p.dest_area ?? ""),
      when: when(p), km: Math.max(0.1, Math.round(m.homeKm * 10) / 10), price: Number(p.price) || 0, note: String(p.note ?? "").trim().slice(0, 300), link,
    });
    const ok = await deliver({ kind: KIND, category: "transactional", to: email, userId: String(u.id), ...mail }).catch(() => false);
    if (ok) sent += 1;
  }
  return sent;
}

let lastTry = 0;
/** GET /api/posts after()에서 부른다. 10분에 한 번(DB 기록으로 인스턴스끼리 겹치지 않게), 가장 최근 탑승자 글부터. */
export async function maybeRunRiderMail() {
  if (Date.now() - lastTry < 120_000) return;
  lastTry = Date.now();
  const h = kstHour();
  // 2026-12-19 사용자 지시: 시간 규칙(아침 8시~밤 9시)은 정기카풀에만. 1회 카풀은 밤에도 메일·앱 알림(문자 등 방해 큰 연락만 주의)
  const night = h < 8 || h >= 21;
  const sql = db();
  if ((await sql`select 1 from settings where key = 'rider_mail_off' limit 1`).length) return;
  const claim = await sql`insert into settings (key, value) values ('rider_mail_at', ${String(Date.now())})
    on conflict (key) do update set value = excluded.value
    where settings.value::bigint < ${Date.now() - 600_000} returning value`;
  if (!claim.length) return;
  const [d] = await sql`select count(*)::int as n from mail_log where kind = ${KIND} and status = 'sent'
    and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')`;
  let budget = DAILY_CAP - Number(d?.n ?? 0);
  if (budget <= 0) return;
  // 처리할 글을 먼저 표시해 두고(다른 실행과 겹치지 않게) 보낸다
  const picked = await sql`update posts set rider_mail_at = now() where id in (
      select p.id from posts p join users u on u.id = p.user_id
      where p.role = 'rider' and p.rider_mail_at is null and p.status <> 'closed' and not coalesce(p.demo, false)
        and not u.test and u.withdrawn_at is null and not u.blocked
        and p.origin_lat is not null and p.dest_lat is not null and (p.regular or p.depart_at > now())
        and (not ${night} or not p.regular)
        -- 올라온 지 3일 안의 새 글만(2026-12-07 사용자 지시: 한 달 전 워프 글까지 '새로 올렸어요'로 가던 문제)
        and p.created_at > now() - interval '3 days'
      order by p.created_at desc limit ${POSTS_PER_RUN})
    returning id`;
  // 한 번 실행은 40초 안에서만(응답 뒤 작업이 너무 길어지지 않게). 못 다 보낸 글도 처리한 것으로 두고 다음 글로 넘어간다.
  const deadline = Date.now() + 40_000;
  const done = new Set<string>();
  for (const r of picked) {
    if (budget <= 0 || Date.now() > deadline) break;
    done.add(String(r.id));
    const n = await sendForPost(String(r.id), budget, deadline).catch((e) => {
      console.error("[rider-mail]", e);
      return 0;
    });
    budget -= n;
    await sql`update posts set rider_mail_sent = ${n} where id = ${r.id}`.catch(() => {});
  }
  // 시간·하루 몫이 모자라 손대지 못한 글은 다음 실행 때 다시
  const undo = picked.map((r) => String(r.id)).filter((id) => !done.has(id));
  if (undo.length) await sql`update posts set rider_mail_at = null where id = any(${undo}::uuid[])`.catch(() => {});
}
