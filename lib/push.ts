import webpush from "web-push";
import { db } from "./server";
import { randomUUID } from "node:crypto";
import { OPTIONAL_DAILY_CAP, PUSH_PAUSE_ALLOWED, isQuietKst, pushCategory, tagPrefix } from "./pushPolicy";

/** VAPID 키가 있어야 푸시를 보낼 수 있다. */
export const pushEnabled = () => !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;
let ready = false;
function setup() {
  if (ready) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:noreply@moducarpool.com", process.env.VAPID_PUBLIC_KEY as string, process.env.VAPID_PRIVATE_KEY as string);
  ready = true;
}

export type PushPayload = { title: string; body: string; url: string; tag?: string; image?: string };

/** 회원의 모든 기기로 푸시를 보낸다. 만료된 구독은 지운다. 실패해도 본래 동작은 계속된다. */
export async function sendPush(userId: string, payload: PushPayload) {
  const cat = pushCategory(payload.tag);
  const label = tagPrefix(payload.tag);
  // 소식·매칭 알림은 회원이 끌 수 있다(신청·채팅·안전은 필수). 끈 회원에게는 알림함에도 남기지 않는다.
  if (cat !== "essential") {
    const pr = await db()`select push_news, push_match from users where id = ${userId}`.catch(() => []);
    const on = cat === "news" ? pr[0]?.push_news !== false : pr[0]?.push_match !== false;
    if (!on) {
      await logPush(randomUUID(), userId, cat, label, 0, "pref");
      return 0;
    }
  }
  // 앱 안 알림함에 먼저 남긴다(기기가 받지 못해도 놓친 알림을 볼 수 있게). 같은 tag의 안 읽은 알림은 새 내용으로 바꾼다.
  await saveAlert(userId, payload).catch(() => {});
  if (!pushEnabled()) return 0;
  const lid = randomUUID();
  try {
    setup();
    const sql = db();
    // 소식·매칭은 밤 시간·하루 횟수를 넘으면 푸시는 보내지 않는다(알림함에는 이미 남음)
    if (cat !== "essential") {
      if (isQuietKst()) {
        await logPush(lid, userId, cat, label, 0, "quiet");
        return 0;
      }
      const c = await sql`select count(*)::int as n from push_log where user_id = ${userId} and cat <> 'essential' and sent > 0
        and created_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'`;
      if ((Number(c[0]?.n) || 0) >= OPTIONAL_DAILY_CAP) {
        await logPush(lid, userId, cat, label, 0, "cap");
        return 0;
      }
    }
    // 멈춘 기기라도 회원이 10일 넘게 접속하지 않았으면 멈춤을 풀고 다시 보낸다.
    // 끄기를 막아 둔 동안은 멈춰 둔 기기도 바로 다시 켠다(lib/pushPolicy.ts)
    if (!PUSH_PAUSE_ALLOWED) await sql`update push_subs set paused_at = null where user_id = ${userId} and paused_at is not null`;
    await sql`update push_subs s set paused_at = null from users u
              where s.user_id = ${userId} and u.id = s.user_id and s.paused_at is not null
                and s.paused_at < now() - interval '10 days' and (u.last_seen is null or u.last_seen < now() - interval '10 days')`;
    const subs = await sql`select s.endpoint, s.p256dh, s.auth from push_subs s join users u on u.id = s.user_id where s.user_id = ${userId} and not u.blocked and s.paused_at is null`;
    let sent = 0;
    const data = JSON.stringify({ ...payload, lid });
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: String(s.endpoint), keys: { p256dh: String(s.p256dh), auth: String(s.auth) } }, data, { TTL: 60 * 60 * 6, urgency: "high" });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await sql`delete from push_subs where endpoint = ${s.endpoint}`;
          else console.error("[push]", code, (e as Error).message);
        }
      })
    );
    await logPush(lid, userId, cat, label, sent, sent ? "" : subs.length ? "failed" : "nodevice");
    return sent;
  } catch (e) {
    console.error("[push]", e);
    return 0;
  }
}

/** 발송 기록(통계용, 내용 없음). 클릭하면 서비스워커가 /api/push/click으로 clicked_at을 채운다. 실패해도 알림은 영향 없음. */
async function logPush(id: string, userId: string, cat: string, label: string, sent: number, skipped: string) {
  await db()`insert into push_log (id, user_id, cat, label, sent, skipped) values (${id}, ${userId}, ${cat}, ${label}, ${sent}, ${skipped})`.catch(() => undefined);
}

async function saveAlert(userId: string, p: PushPayload) {
  const sql = db();
  const url = typeof p.url === "string" && p.url.startsWith("/") ? p.url.slice(0, 300) : "/";
  const tag = String(p.tag ?? "").slice(0, 120);
  if (tag) {
    const up = await sql`update user_alerts set title = ${p.title.slice(0, 120)}, body = ${String(p.body ?? "").slice(0, 300)}, url = ${url}, created_at = now()
      where user_id = ${userId} and tag = ${tag} and read_at is null returning id`;
    if (up.length) return;
  }
  await sql`insert into user_alerts (user_id, title, body, url, tag) values (${userId}, ${p.title.slice(0, 120)}, ${String(p.body ?? "").slice(0, 300)}, ${url}, ${tag})`;
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
export const pushText = { cut };
