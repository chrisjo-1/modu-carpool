import { carReady } from "./car";
import { notifyDrivers } from "./drivers";
import { allowedTags, getKeywords } from "./keywords";
import { notifyMatches } from "./matchServer";
import { notifyRouteAlerts } from "./alerts";
import { pushText, sendPush } from "./push";
import { db } from "./server";
import { priceAllowedAt, toMinutes } from "./time";
import { hasPhoto, isVerified } from "./verify";

/**
 * 자동 등록(2026-12-01 사용자 지시 '내가 지정한 요일·시간에 자동으로 게시물이 등록되도록 해서 가능한 운전자에게 알림').
 * 1회 카풀 글을 올릴 때 [매주 자동으로 올리기]를 켜면 auto_posts에 설정이 남고, 정한 요일마다 같은 내용의 1회 글을
 * '올리는 시점'(전날 저녁 8시 또는 출발 n시간 전)에 만든다. 만든 글은 일반 글과 같고(posts.auto_id로 표시),
 * 그때마다 같은 길 상대(요일·시간 맞는 회원 먼저, notifyMatches)·경로 알림·근처 운전자(탑승자 글)에게 알린다.
 * 한 사람 3개까지, 최대 8주. 2주 동안 올린 글에 신청이 하나도 없으면 "계속 올릴까요?"를 한 번 묻는다.
 * 자동으로 만든 글에는 글 등록 크레딧을 주지 않는다.
 */
export const AUTO_MAX = 3;
export const AUTO_MAX_WEEKS = 8;
export const LEAD_OPTIONS = [0, 1, 2, 3, 6, 12]; // 0 = 전날 저녁 8시
const KST = 9 * 3600_000;
const DAY = 86400_000;

/** 한국 날짜 'YYYY-MM-DD' */
export const kstDate = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10);
/** 한국 날짜(자정)의 ms(UTC 기준) */
const dayStart = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) - KST;
const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();

/** 그 날짜의 출발 시각과 올리는 시각(ms) */
export function slotOf(ymd: string, timeGo: string, leadHours: number) {
  const depart = dayStart(ymd) + Math.max(0, toMinutes(timeGo)) * 60_000;
  const publish = leadHours > 0 ? depart - leadHours * 3600_000 : dayStart(ymd) - 4 * 3600_000; // 전날 20:00
  return { depart, publish };
}

type Row = {
  id: string; user_id: string; role: string; kind: string; price: number; origin: string; dest: string;
  origin_lat: number | null; origin_lng: number | null; dest_lat: number | null; dest_lng: number | null;
  seats: number; note: string; tags: string[]; days: string; time_go: string; lead_hours: number;
  until: string; active: boolean; last_for: string | null; asked_at: string | null; created_at: string;
};

/** 다음에 올릴 날짜(오늘부터 8일 안, 마지막으로 올린 날 뒤, 끝나는 날까지). 없으면 null */
export function nextSlot(r: Pick<Row, "days" | "time_go" | "lead_hours" | "until" | "last_for">, now = Date.now()) {
  const until = String(r.until).slice(0, 10);
  const last = r.last_for ? String(r.last_for).slice(0, 10) : "";
  for (let i = 0; i < 9; i++) {
    const ymd = kstDate(now + i * DAY);
    if (ymd > until) return null;
    if (last && ymd <= last) continue;
    if (!r.days.includes(String(weekdayOf(ymd)))) continue;
    const s = slotOf(ymd, r.time_go, Number(r.lead_hours));
    if (s.depart - now < 30 * 60_000) continue; // 출발 30분 전이 지난 날은 건너뜀
    return { ymd, ...s };
  }
  return null;
}

/** 설정 하나를 보고, 올릴 때가 됐으면 글을 만든다. 만든 글 id 또는 null */
async function runOne(r: Row, now: number): Promise<string | null> {
  const sql = db();
  const s = nextSlot(r, now);
  if (!s || now < s.publish) return null;
  const uid = String(r.user_id);
  const [u] = await sql`select blocked, withdrawn_at, test from users where id = ${uid}`;
  // 회원 상태가 안 맞으면 이 날은 건너뛰고(같은 날 다시 시도하지 않게) 다음 날 다시 본다
  const skip = async (why: string) => {
    await sql`update auto_posts set last_for = ${s.ymd} where id = ${r.id}`;
    console.log(`[auto-post] ${r.id} ${s.ymd} skip: ${why}`);
    return null;
  };
  if (!u || u.blocked || u.withdrawn_at) {
    await sql`update auto_posts set active = false where id = ${r.id}`;
    return null;
  }
  if (!(await isVerified(uid)) || !(await hasPhoto(uid))) return skip("verify/photo");
  if (r.role === "driver" && !(await carReady(uid))) return skip("car");
  if (r.origin_lat == null || r.dest_lat == null) return skip("coords");
  const at = new Date(s.depart).toISOString();
  const dup = await sql`select 1 from posts where user_id = ${uid} and not regular and status <> 'closed'
    and origin = ${r.origin} and dest = ${r.dest} and depart_at between ${new Date(s.depart - 3600_000).toISOString()} and ${new Date(s.depart + 3600_000).toISOString()} limit 1`;
  if (dup.length) return skip("dup");
  const open = await sql`select count(*)::int as n from posts where user_id = ${uid} and status = 'open' and not regular and depart_at > now()`;
  if (Number(open[0]?.n) >= 10) return skip("open10");
  // 비용: 평일 출퇴근 시간대 출발이면 정한 금액, 아니면 무료(지금 글 규칙과 같음)
  const fixed = r.kind === "commute" && Number(r.price) > 0 && priceAllowedAt(s.depart);
  const cost = fixed ? "fixed" : "free";
  const price = fixed ? Number(r.price) : 0;
  const tags = allowedTags(await getKeywords(), r.tags ?? [], r.role, cost);
  const [p] = await sql`insert into posts (user_id, role, kind, cost, price, origin, dest, depart_at, seats, note, origin_lat, origin_lng, dest_lat, dest_lng, tags, taxi_share, auto_id)
    values (${uid}, ${r.role}, ${r.kind}, ${cost}, ${price}, ${r.origin}, ${r.dest}, ${at}, ${r.seats}, ${r.note},
            ${r.origin_lat}, ${r.origin_lng}, ${r.dest_lat}, ${r.dest_lng}, ${tags}::text[], false, ${r.id})
    returning id`;
  const postId = String(p.id);
  await sql`update auto_posts set last_for = ${s.ymd}, last_post_id = ${postId} where id = ${r.id}`;

  // 알림: 같은 길 상대(요일·시간 맞는 회원이 먼저 정렬됨) → 경로 알림 → 탑승자 글이면 근처 운전자
  const matched = await notifyMatches(postId).catch((e) => (console.error("[auto-post] match", e), 0));
  await notifyRouteAlerts(postId).catch(() => 0);
  const near = r.role === "rider" ? await notifyDrivers(postId).catch(() => 0) : 0;
  const other = r.role === "rider" ? "운전자" : "탑승자";
  const wd = "일월화수목금토"[weekdayOf(s.ymd)];
  const md = `${Number(s.ymd.slice(5, 7))}/${Number(s.ymd.slice(8, 10))}`;
  const told = matched + near;
  await sendPush(uid, {
    title: "카풀을 자동으로 올렸어요",
    body: pushText.cut(`${md}(${wd}) ${r.time_go} 출발 · ${r.origin} → ${r.dest}${told ? ` · 같은 길 ${other} ${told}명에게 알렸어요` : ""}`, 120),
    url: `/?p=${postId}`,
    tag: `auto-${r.id}`,
  }).catch(() => undefined);

  // 2주 동안 올린 글에 신청이 하나도 없으면 한 번 묻는다
  if (Date.parse(r.created_at) < now - 13 * DAY && (!r.asked_at || Date.parse(r.asked_at) < now - 14 * DAY)) {
    const [q] = await sql`select count(*)::int as n,
        count(*) filter (where exists (select 1 from requests q where q.post_id = p.id))::int as asked
      from posts p where p.auto_id = ${r.id} and p.id <> ${postId} and p.created_at > now() - interval '14 days'`;
    if (Number(q?.n) >= 2 && Number(q?.asked) === 0) {
      await sql`update auto_posts set asked_at = now() where id = ${r.id}`;
      await sendPush(uid, {
        title: "자동 등록을 계속할까요?",
        body: pushText.cut(`2주 동안 ${r.origin} → ${r.dest} 카풀에 신청이 없었어요. 내 정보 › 자동 등록에서 멈추거나 끌 수 있어요.`, 120),
        url: "/?tab=me",
        tag: `auto-ask-${r.id}`,
      }).catch(() => undefined);
    }
  }
  return postId;
}

/** 올릴 때가 된 자동 등록을 처리한다. deadline(ms)까지만. */
export async function runAutoPosts(deadlineMs = 40_000) {
  const sql = db();
  const t0 = Date.now();
  // 끝나는 날이 지난 설정은 끈다
  await sql`update auto_posts set active = false where active and until < (now() at time zone 'Asia/Seoul')::date`;
  const rows = (await sql`select * from auto_posts where active order by created_at limit 200`) as Row[];
  let made = 0;
  for (const r of rows) {
    if (Date.now() - t0 > deadlineMs) break;
    try {
      if (await runOne(r, Date.now())) made++;
    } catch (e) {
      console.error("[auto-post]", r.id, e);
    }
  }
  return { checked: rows.length, made };
}

let lastTry = 0;
/** GET /api/posts after()와 예약 실행에서 부른다. 10분에 한 번(인스턴스 + DB 기록). */
export async function maybeRunAutoPosts(force = false) {
  if (!force && Date.now() - lastTry < 120_000) return null;
  lastTry = Date.now();
  const sql = db();
  const has = await sql`select 1 from auto_posts where active limit 1`;
  if (!has.length) return null;
  const claim = await sql`insert into settings (key, value) values ('auto_post_at', ${String(Date.now())})
    on conflict (key) do update set value = excluded.value
    where settings.value::bigint < ${Date.now() - (force ? 60_000 : 600_000)} returning value`;
  if (!claim.length) return null;
  return runAutoPosts();
}
