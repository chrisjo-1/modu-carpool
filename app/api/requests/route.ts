import { driverTier } from "@/lib/types";
import { notify, warpRequestMail } from "@/lib/mail";
import { pushText, sendPush } from "@/lib/push";
import { needProfileBody, profileReady, isVerified } from "@/lib/verify";
import { body, currentUserId, db, ensureSchema, fail, isAdminMember, isUuid, json, needLogin, carPhotoUrl, photoUrl, text } from "@/lib/server";
import { nextOccurrence } from "@/lib/time";
import { notifyUnreachableRequest } from "@/lib/unreachableNotify";
import { notifyAdminRequest } from "@/lib/adminActivity";
import { after } from "next/server";

import { parseBody, uuid, z } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** 카풀 신청 본문: 글 번호만 필수, 메시지는 있으면 글자(길이는 text()가 300자로 자름). */
const applySchema = z.object({ postId: uuid, message: z.unknown().optional() }).passthrough();

/** 내가 보낸 신청 + 내 글에 들어온 신청. 연락처는 수락된 뒤에만 내려준다. */
export async function GET() {
  const me = await currentUserId();
  if (!me) return needLogin();
  try {
    await ensureSchema();
    const rows = await db()`
      select r.id, r.status, r.message, r.created_at, r.user_id as req_id,
             p.id as post_id, p.role as post_role, p.origin, p.dest, p.origin_area, p.dest_area, p.depart_at, p.cost, p.price, p.regular, p.days, p.time_go, p.time_back, (p.regular and p.leg <> 'back' and exists (select 1 from posts b where b.user_id = p.user_id and b.regular and b.leg = 'back' and b.status <> 'closed')) as paired_back, p.user_id as owner_id,
             ou.photo_v as owner_pv, ru.photo_v as req_pv, ou.car_no as owner_car, ou.car_v as owner_cv, ru.car_no as req_car, ru.car_v as req_cv, ou.tier_set as owner_ts, ru.tier_set as req_ts,
             ou.name as owner_name, ou.contact as owner_contact, ou.contact_type as owner_ctype, r.contact_shown_at,
             ru.name as req_name, ru.contact as req_contact, ru.contact_type as req_ctype, ru.bio as req_bio,
             coalesce(rv.stars, 0) as my_stars, (p.regular or p.depart_at < now()) as passed, (not p.regular and p.depart_at < now()) as ended, p.status as post_status,
             (p.regular and r.status = 'accepted' and exists (select 1 from contracts ct where ct.request_id = r.id and ct.status = 'signed')) as signed,
             lm.body as last_body, lm.has_image as last_image, lm.created_at as last_at, (lm.user_id = ${me}) as last_mine,
             (select count(*)::int from messages u where u.request_id = r.id and u.user_id <> ${me}
                and u.id > coalesce((select last_id from chat_reads c where c.request_id = r.id and c.user_id = ${me}), 0)) as unread
      from requests r
      left join lateral (select body, (image <> '') as has_image, created_at, user_id from messages m where m.request_id = r.id order by m.id desc limit 1) lm on true
      left join reviews rv on rv.request_id = r.id and rv.rater = ${me}
      join posts p on p.id = r.post_id
      join users ou on ou.id = p.user_id
      join users ru on ru.id = r.user_id
      where (r.user_id = ${me} or p.user_id = ${me})
        and not exists (select 1 from blocks k where (k.blocker = r.user_id and k.blocked = p.user_id) or (k.blocker = p.user_id and k.blocked = r.user_id))
      order by coalesce(lm.created_at, r.created_at) desc limit 100`;
    return json({
      threads: rows.map((r) => {
        const iAmOwner = r.owner_id === me;
        const accepted = r.status === "accepted";
        return {
          id: r.id,
          postId: r.post_id,
          origin: r.origin,
          dest: r.dest,
          originArea: r.origin_area ?? "",
          destArea: r.dest_area ?? "",
          departAt: r.regular ? nextOccurrence(String(r.days), String(r.time_go)) : new Date(r.depart_at as string).getTime(),
          cost: r.cost,
          price: r.price,
          regular: r.regular,
          days: r.days,
          timeGo: r.time_go,
          timeBack: r.time_back,
          pairedBack: r.paired_back === true,
          otherId: iAmOwner ? r.req_id : r.owner_id,
          otherPhoto: iAmOwner ? photoUrl(r.req_id, r.req_pv) : photoUrl(r.owner_id, r.owner_pv),
          // 상대가 운전자일 때만 등급 배지를 보여 준다
          otherTier: (iAmOwner ? (r.post_role === "driver" ? "rider" : "driver") : r.post_role) === "driver"
            ? iAmOwner
              ? driverTier({ carNo: r.req_car, carPhoto: carPhotoUrl(r.req_id, r.req_cv), photo: photoUrl(r.req_id, r.req_pv), tierSet: r.req_ts })
              : driverTier({ carNo: r.owner_car, carPhoto: carPhotoUrl(r.owner_id, r.owner_cv), photo: photoUrl(r.owner_id, r.owner_pv), tierSet: r.owner_ts })
            : "",
          status: r.status,
          message: r.message,
          iAmOwner,
          // 상대의 역할(운전자/탑승자): 내가 글 주인이면 상대는 반대 역할
          otherRole: iAmOwner ? (r.post_role === "driver" ? "rider" : "driver") : r.post_role,
          other: (iAmOwner ? r.req_name : r.owner_name) || "회원",
          otherBio: iAmOwner ? r.req_bio : "",
          contact: accepted ? (iAmOwner ? r.req_contact : r.owner_contact) : null,
          // 답이 늦어 신청자에게 알려 준 글쓴이 비상 연락처(lib/contactReveal.ts, 신청자에게만)
          revealedContact: !iAmOwner && !accepted && r.contact_shown_at ? String(r.owner_contact ?? "") : "",
          revealedType: !iAmOwner && !accepted && r.contact_shown_at ? String(r.owner_ctype ?? "") : "",
          contactType: accepted ? (iAmOwner ? r.req_ctype : r.owner_ctype) : "",
          canRate: accepted && !!r.passed,
          myStars: r.my_stars,
          signed: r.signed === true,
          // 신청 관리(2026-12-01): 신청 시각·끝난 글·마감한 글
          requestedAt: new Date(r.created_at as string).getTime(),
          ended: r.ended === true,
          postClosed: r.post_status === "closed",
          last: r.last_at ? { text: String(r.last_body ?? ""), image: !!r.last_image, mine: !!r.last_mine, at: new Date(r.last_at as string).getTime() } : null,
          unread: accepted ? Number(r.unread) : 0,
          // 차량번호는 신청이 수락된 상대에게만 보인다.
          otherCarNo: accepted ? String((iAmOwner ? r.req_car : r.owner_car) ?? "") : "",
          otherCarPhoto: accepted ? (iAmOwner ? carPhotoUrl(r.req_id, r.req_cv) : carPhotoUrl(r.owner_id, r.owner_cv)) : "",
        };
      }),
    });
  } catch (e) {
    return fail(e);
  }
}

/** 하루 카풀 신청 한도(한국 날짜) */
const DAILY_REQUEST_LIMIT = 5;

/** 카풀 신청 */
export async function POST(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  if (!parseBody(applySchema, b)) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    const sql = db();
    // 서로 상관없는 확인을 한꺼번에 보내고, 결과는 예전과 같은 순서로 따진다.
    const [verified, photo, isAdm, cnt, post] = await Promise.all([
      isVerified(me),
      profileReady(me),
      isAdminMember(me),
      sql`select count(*)::int as n from requests where user_id = ${me}
        and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')`,
      sql`select user_id, status, origin, dest, demo, source, (not regular and depart_at <= now()) as ended from posts where id = ${b.postId}`,
    ]);
    if (!verified) return json({ error: "이메일 인증을 마치면 카풀을 신청할 수 있어요. 메일함을 확인해 주세요." }, 403);
    if (!photo) return json(needProfileBody, 403);
    // 하루 카풀 신청 5건(한국 날짜 기준, 2026-11-28 사용자 지시 '하루에 너무 많은 신청 — 5건으로 제한'). 관리자 회원은 제외
    if (!isAdm && Number(cnt[0].n) >= DAILY_REQUEST_LIMIT) return json({ error: `카풀 신청은 하루 ${DAILY_REQUEST_LIMIT}건까지 할 수 있어요. 내일 다시 신청해 주세요.` }, 429);
    if (post.length && post[0].demo) return json({ error: "예시 글에는 신청할 수 없어요." }, 400);
    if (post.length && post[0].ended) return json({ error: "출발 시각이 지나 종료된 카풀입니다." }, 409);
    if (post.length && post[0].status === "progress") return json({ error: "이미 카풀이 진행 중인 글이라 신청할 수 없습니다." }, 409);
    if (!post.length || post[0].status !== "open") return json({ error: "마감되었거나 없는 글입니다." }, 404);
    if (post[0].user_id === me) return json({ error: "내가 올린 글에는 신청할 수 없습니다." }, 400);
    const cut = await sql`select 1 from blocks where (blocker = ${me} and blocked = ${post[0].user_id}) or (blocker = ${post[0].user_id} and blocked = ${me})`;
    if (cut.length) return json({ error: "신청할 수 없는 글입니다." }, 403);
    const made = await sql`insert into requests (post_id, user_id, message) values (${b.postId}, ${me}, ${text(b.message, 300)})
              on conflict (post_id, user_id) do nothing returning id`;
    if (made.length) {
      const who = await sql`select name from users where id = ${me}`;
      const route = `${post[0].origin} → ${post[0].dest}`;
      await Promise.all([
        notify(String(post[0].user_id), "request", String(who[0]?.name ?? ""), route, text(b.message, 300)),
        post[0].source === "warp" ? warpRequestMail(String(post[0].user_id), String(who[0]?.name ?? ""), route, text(b.message, 300)) : null,
        sendPush(String(post[0].user_id), { title: "카풀 신청이 왔어요", body: pushText.cut(`${who[0]?.name || "회원"}님 · ${route}`, 120), url: "/?tab=chat&view=received", tag: `req-${b.postId}` }),
      ]);
      // 글쓴이가 가입 전·알림 기기 없음·오래 미접속이면 관리자에게 양쪽 연락처와 함께 알림(응답 뒤에)
      // 모든 신청은 관리자에게도 알림(2026-12-02 사용자 지시). 답이 늦을 수 있는 신청 메일을 보냈으면 메일은 그 한 통으로.
      const postId = String(b.postId), msg = text(b.message, 300), reqId = String(made[0].id);
      after(async () => {
        const sentUnreach = await notifyUnreachableRequest(postId, me, msg).catch((e) => (console.error("[unreachable]", e), false));
        await notifyAdminRequest(reqId, sentUnreach).catch((e) => console.error("[admin-request]", e));
      });
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 글 작성자가 신청을 수락·거절 */
export async function PATCH(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const b = await body(req);
  if (!isUuid(b.id) || (b.status !== "accepted" && b.status !== "declined")) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    const sql = db();
    if (b.status === "accepted" && !(await profileReady(me))) return json(needProfileBody, 403);
    const before = await sql`select status from requests where id = ${b.id}`;
    const rows = await sql`
      update requests r set status = ${b.status} from posts p
      where r.id = ${b.id} and p.id = r.post_id and p.user_id = ${me} returning r.id, r.user_id, p.origin, p.dest`;
    if (!rows.length) return json({ error: "권한이 없습니다." }, 403);
    if (b.status === "accepted" && before[0]?.status !== "accepted") {
      const who = await sql`select name from users where id = ${me}`;
      const route = `${rows[0].origin} → ${rows[0].dest}`;
      await Promise.all([
        notify(String(rows[0].user_id), "accepted", String(who[0]?.name ?? ""), route),
        sendPush(String(rows[0].user_id), { title: "카풀 신청이 수락됐어요", body: pushText.cut(`${who[0]?.name || "회원"}님 · ${route} · 이제 대화할 수 있어요`, 120), url: `/?room=${b.id}`, tag: `chat-${b.id}` }),
      ]);
    }
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

/** 신청자가 신청 취소 */
export async function DELETE(req: Request) {
  const me = await currentUserId();
  if (!me) return needLogin();
  const id = new URL(req.url).searchParams.get("id");
  if (!isUuid(id)) return json({ error: "잘못된 요청입니다." }, 400);
  try {
    await ensureSchema();
    // 수락 전(대기 중)인 신청만 취소할 수 있다. 수락된 뒤에는 대화방에서 이야기한다.
    const gone = await db()`delete from requests where id = ${id} and user_id = ${me} and status = 'pending' returning id`;
    if (!gone.length) return json({ error: "이미 수락되었거나 취소된 신청이에요." }, 409);
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
