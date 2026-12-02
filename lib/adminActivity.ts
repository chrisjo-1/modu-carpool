import { deliver } from "./mail";
import { sendPush } from "./push";
import { db } from "./server";
import { SITE_URL } from "./site";
import { sourceLabel } from "./visitSource";

/**
 * 관리자 활동 알림(2026-12-02 사용자 지시 '카풀이 신청되고 채팅 진행 시 관리자에게 알림, 구글이나 네이버 검색으로 회원가입된 경우도 메일').
 * ADMIN_EMAILS 전원에게 메일 + 그 메일로 가입한 관리자 계정에 앱 알림. 일마다 한 번만(settings 열쇠).
 * 대화 내용은 넣지 않는다(채팅 열람은 관리자 화면에서 사유를 남기고).
 */
const adminEmails = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim()).filter(Boolean);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const kst = (t: unknown) => (t ? new Date(new Date(t as string).getTime() + 9 * 3600_000).toISOString().slice(0, 16).replace("T", " ") : "-");

async function once(key: string) {
  const r = await db()`insert into settings (key, value) values (${key}, ${new Date().toISOString()}) on conflict (key) do nothing returning key`;
  return r.length > 0;
}

async function send(kind: string, subject: string, rows: [string, string][], note: string, push: { title: string; body: string; url: string; tag: string }) {
  const to = adminEmails();
  if (!to.length) return;
  const html = `<div style="font-family:sans-serif;color:#0f172a;max-width:600px">
    <h2 style="font-size:17px;margin:0 0 10px">${esc(push.title)}</h2>
    <table cellpadding="4" style="border-collapse:collapse;font-size:13px">${rows.map(([k, v]) => `<tr><td style="color:#64748b">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join("")}</table>
    <p style="margin-top:14px;font-size:12px;color:#64748b">${esc(note)}</p></div>`;
  const text = `${push.title}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${note}`;
  for (const addr of to) await deliver({ kind, category: "transactional", to: addr, subject, html, text }).catch(() => false);
  const ids = await db()`select id from users where lower(email) = any(${to.map((e) => e.toLowerCase())}::text[]) and withdrawn_at is null`;
  for (const r of ids) await sendPush(String(r.id), push).catch(() => undefined);
}

const who = (u: { member_code?: unknown; name?: unknown } | undefined) => (u ? `${u.member_code || "-"} · ${u.name || "이름 없음"}` : "-");

async function requestInfo(requestId: string) {
  const r = (await db()`select q.id, q.message, q.created_at, q.status, p.id as post_id, p.role, p.origin, p.dest, p.origin_area, p.dest_area, p.depart_at, p.regular,
      p.time_go, p.source, o.member_code as o_code, o.name as o_name, o.pw_reset_required as o_temp, a.member_code as a_code, a.name as a_name
    from requests q join posts p on p.id = q.post_id join users o on o.id = p.user_id join users a on a.id = q.user_id where q.id = ${requestId}`)[0];
  if (!r) return null;
  const ownerRole = r.role === "driver" ? "운전자" : "탑승자";
  const when = r.regular ? `정기카풀 · 출근 ${r.time_go || "-"}` : `${kst(r.depart_at)} 출발`;
  const rows: [string, string][] = [
    ["경로", `${r.origin} → ${r.dest}`],
    ["지역", `${r.origin_area || "-"} → ${r.dest_area || "-"}`],
    ["일시", when],
    [`글쓴이(${ownerRole})`, `${who({ member_code: r.o_code, name: r.o_name })}${r.o_temp ? " · 가입 미완료" : ""}${r.source === "warp" ? " · 워프 글" : ""}`],
    ["신청자", who({ member_code: r.a_code, name: r.a_name })],
    ["글 보기", `${SITE_URL}/post/${r.post_id}`],
  ];
  return { r, rows };
}

/** 카풀 신청이 새로 생기면(신청마다 한 번). skipMail이면 메일은 보내지 않고 앱 알림만(답이 늦을 수 있는 신청 메일을 이미 보낸 경우). */
export async function notifyAdminRequest(requestId: string, skipMail = false) {
  if (!(await once(`adm-req:${requestId}`))) return;
  const info = await requestInfo(requestId);
  if (!info) return;
  const { r, rows } = info;
  if (r.message) rows.push(["신청 메시지", String(r.message)]);
  const title = "카풀 신청이 들어왔어요";
  const push = { title: `[관리자] ${title}`, body: `${r.a_code || r.a_name} → ${r.o_code || r.o_name} · ${r.origin} → ${r.dest}`.slice(0, 120), url: `/?p=${r.post_id}`, tag: `adm-req-${requestId}` };
  if (skipMail) {
    const to = adminEmails();
    const ids = to.length ? await db()`select id from users where lower(email) = any(${to.map((e) => e.toLowerCase())}::text[]) and withdrawn_at is null` : [];
    for (const u of ids) await sendPush(String(u.id), push).catch(() => undefined);
    return;
  }
  await send("admin-request", `[모두의카풀 관리자] 카풀 신청 · ${r.a_code || r.a_name} → ${r.o_code || r.o_name}`, rows, "관리자에게만 가는 알림이에요. 신청마다 한 번 보내요.", push);
}

/** 수락된 대화방에 첫 메시지가 오가면(대화방마다 한 번). 대화 내용은 넣지 않는다. */
export async function notifyAdminChat(requestId: string) {
  if (!(await once(`adm-chat:${requestId}`))) return;
  const info = await requestInfo(requestId);
  if (!info) return;
  const { r, rows } = info;
  rows.splice(5, 0, ["신청 시각", kst(r.created_at)]);
  const title = "카풀 대화가 시작됐어요";
  await send("admin-chat", `[모두의카풀 관리자] 채팅 시작 · ${r.a_code || r.a_name} ↔ ${r.o_code || r.o_name}`, rows,
    "대화 내용은 넣지 않았어요. 필요하면 관리자 화면 '채팅' 탭에서 사유를 남기고 열어 보세요. 대화방마다 한 번 보내요.",
    { title: `[관리자] ${title}`, body: `${r.a_code || r.a_name} ↔ ${r.o_code || r.o_name} · ${r.origin} → ${r.dest}`.slice(0, 120), url: `/?p=${r.post_id}`, tag: `adm-chat-${requestId}` });
}

const SEARCH = ["naver", "google", "daum", "bing"];
/** 이 알림을 켠 때(2026-12-02 09:40 KST 배포). 그 전에 가입한 회원은 처음 접속해도 알리지 않는다(전날 가입자가 '오늘 가입'처럼 오던 문제). */
const SIGNUP_ALERT_FROM = "2026-12-02T00:40:00Z";
const JOIN_LABEL: Record<string, string> = { search: "검색", friend: "지인 소개", warp: "워프", member: "회원 추천", other: "기타" };

/** 가입 화면으로 가입한 회원이 검색으로 들어왔으면(방문 경로가 네이버·구글·다음·빙, 또는 가입 경로 '검색') 한 번 알림. /api/visit에서 부른다. */
export async function notifySearchSignup(userId: string, vid: string) {
  const sql = db();
  const u = (await sql`select id, member_code, name, email, created_at, join_source, role_pref, gender, test from users
    where id = ${userId} and join_source <> '' and created_at > now() - interval '3 days' and created_at >= ${SIGNUP_ALERT_FROM}::timestamptz and withdrawn_at is null`)[0];
  if (!u || u.test) return;
  const visits = await sql`select source, ref_host, landing, mode, day from site_visits
    where (user_id = ${userId} or vid = ${vid}) and day >= (now() at time zone 'Asia/Seoul')::date - 3 order by day, first_at`;
  const hit = visits.find((v) => SEARCH.includes(String(v.source)));
  if (!hit && u.join_source !== "search") return;
  if (!(await once(`adm-signup:${userId}`))) return;
  const first = hit ?? visits[0];
  const rows: [string, string][] = [
    ["고유코드", String(u.member_code || "-")],
    ["닉네임", String(u.name || "-")],
    ["이메일", String(u.email || "-")],
    ["가입 시각", kst(u.created_at)],
    ["가입 화면에서 고른 경로", JOIN_LABEL[String(u.join_source)] ?? String(u.join_source)],
    ["실제 방문 경로", first ? `${sourceLabel(String(first.source))}${first.ref_host ? ` (${first.ref_host})` : ""}` : "기록 없음"],
    ["처음 들어온 화면", first?.landing ? String(first.landing) : "-"],
    ["접속 방식", first?.mode === "app" ? "앱" : first?.mode === "pc" ? "PC" : first?.mode === "browser" ? "휴대폰 인터넷 창" : "-"],
    ["역할", u.role_pref === "driver" ? "운전자" : u.role_pref === "rider" ? "탑승자" : "-"],
  ];
  const via = hit ? sourceLabel(String(hit.source)) : "검색";
  const joinedDay = kst(u.created_at).slice(5, 10).replace("-", "/");
  await send("admin-search-signup", `[모두의카풀 관리자] ${via} 검색으로 가입 · ${u.member_code || u.name} · ${joinedDay} 가입`, rows,
    "검색으로 들어와 가입한 회원이에요. 가입마다 한 번 보내요.",
    { title: `[관리자] ${via} 검색으로 새 회원이 가입했어요`, body: `${u.member_code || ""} ${u.name || ""}`.trim().slice(0, 120), url: "/admin", tag: `adm-signup-${userId}` });
}
