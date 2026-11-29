import { getRules, kstDay } from "./credits";
import { pushText, sendPush } from "./push";
import { db } from "./server";

/**
 * 쪽지(2026-11-29 사용자 지시 '종료 등 채팅을 할 수 없을 때도 쪽지를 보내게, 첫 접촉에 500크레딧').
 * 결정: 7일 답이 없으면 절반 환불 · 모든 글에 상시 · 하루 5통 · 크레딧이 모자라면 못 보냄.
 * 받는 사람이 [답장하기]를 누르면 그 글로 수락된 대화방(requests status accepted)을 만들어 그때부터는 무료 채팅.
 */
export const NOTE_DAILY_LIMIT = 5;
export const NOTE_EXPIRE_DAYS = 7;
const NOTE_MAX = 300;

type Fail = { error: string; status: number };

/** 쪽지 보내기. 성공하면 { id, cost }, 아니면 { error, status } */
export async function sendNote(me: string, postId: string, raw: string): Promise<{ id: string; cost: number } | Fail> {
  const sql = db();
  const body = raw.trim().slice(0, NOTE_MAX);
  if (body.length < 2) return { error: "쪽지 내용을 적어 주세요.", status: 400 };
  const [p] = await sql`select p.id, p.user_id, p.origin, p.dest, p.demo, u.withdrawn_at, u.blocked
    from posts p join users u on u.id = p.user_id where p.id = ${postId}`;
  if (!p) return { error: "없는 글입니다.", status: 404 };
  if (p.demo) return { error: "예시 글에는 쪽지를 보낼 수 없어요.", status: 400 };
  const to = String(p.user_id);
  if (to === me) return { error: "내 글에는 쪽지를 보낼 수 없어요.", status: 400 };
  if (p.withdrawn_at || p.blocked) return { error: "쪽지를 받을 수 없는 회원이에요.", status: 409 };
  const [cut, talk, prev, today] = await Promise.all([
    sql`select 1 from blocks where (blocker = ${me} and blocked = ${to}) or (blocker = ${to} and blocked = ${me}) limit 1`,
    // 이 글로 이미 수락된 대화방이 있으면 쪽지 대신 대화하기
    sql`select 1 from requests where post_id = ${postId} and user_id = ${me} and status = 'accepted' limit 1`,
    // 같은 사람에게 답을 기다리는 쪽지·거절된 쪽지가 있으면 다시 못 보냄(7일 무응답으로 닫힌 뒤에는 다시 보낼 수 있음)
    sql`select status from notes where from_user = ${me} and to_user = ${to} and status in ('sent', 'declined') order by created_at desc limit 1`,
    sql`select count(*)::int as n from notes where from_user = ${me}
      and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')`,
  ]);
  if (cut.length) return { error: "쪽지를 보낼 수 없는 회원이에요.", status: 403 };
  if (talk.length) return { error: "이미 이 글로 대화 중이에요. 채팅에서 이야기해 주세요.", status: 409 };
  if (prev.length) {
    return prev[0].status === "sent"
      ? { error: "이 회원에게 보낸 쪽지의 답을 기다리는 중이에요.", status: 409 }
      : { error: "이 회원은 쪽지를 받지 않기로 했어요.", status: 409 };
  }
  if (Number(today[0]?.n ?? 0) >= NOTE_DAILY_LIMIT) return { error: `쪽지는 하루 ${NOTE_DAILY_LIMIT}통까지 보낼 수 있어요.`, status: 429 };
  const cost = (await getRules()).note;
  // 크레딧 차감과 쪽지 저장을 한 문장으로(잔액이 모자라면 둘 다 안 됨)
  const made = await sql`
    with u as (update users set credits = credits - ${cost} where id = ${me} and credits >= ${cost} returning id),
    n as (insert into notes (post_id, from_user, to_user, body, cost) select ${postId}::uuid, ${me}::uuid, ${to}::uuid, ${body}::text, ${cost}::int from u returning id),
    l as (insert into credit_ledger (user_id, amount, reason, memo) select ${me}::uuid, ${-cost}::int, 'note', ${`${p.origin} → ${p.dest}`.slice(0, 100)}::text from n where ${cost}::int > 0 returning id)
    select id from n`;
  if (!made.length) return { error: `크레딧이 부족해요. 쪽지 1통에 ${cost.toLocaleString("ko-KR")} 크레딧이 필요해요.`, status: 402 };
  const [who] = await sql`select name from users where id = ${me}`;
  await sendPush(to, {
    title: "쪽지가 왔어요",
    body: pushText.cut(`${who?.name || "회원"}님 · ${p.origin} → ${p.dest} · ${body}`, 120),
    url: "/?tab=chat",
    tag: `note-${made[0].id}`,
  }).catch((e) => console.error("[note-push]", e));
  return { id: String(made[0].id), cost };
}

/** 받은 쪽지에 답장(→ 수락된 대화방) 또는 거절. 답장이면 대화방 id를 돌려준다. */
export async function answerNote(me: string, noteId: string, action: "reply" | "decline"): Promise<{ requestId?: string } | Fail> {
  const sql = db();
  const [n] = await sql`select n.id, n.post_id, n.from_user, n.body, n.status, p.origin, p.dest, p.user_id as owner
    from notes n left join posts p on p.id = n.post_id where n.id = ${noteId} and n.to_user = ${me}`;
  if (!n) return { error: "없는 쪽지예요.", status: 404 };
  if (n.status !== "sent") return { error: "이미 답했거나 닫힌 쪽지예요.", status: 409 };
  if (action === "decline") {
    await sql`update notes set status = 'declined', answered_at = now() where id = ${noteId} and status = 'sent'`;
    return {};
  }
  if (!n.post_id || String(n.owner) !== me) return { error: "글이 지워져 대화방을 열 수 없어요.", status: 409 };
  const cut = await sql`select 1 from blocks where (blocker = ${me} and blocked = ${n.from_user}) or (blocker = ${n.from_user} and blocked = ${me}) limit 1`;
  if (cut.length) return { error: "대화할 수 없는 회원이에요.", status: 403 };
  // 그 글에 보낸 사람의 신청이 있으면 수락으로, 없으면 쪽지 내용을 첫 한마디로 수락된 신청을 만든다
  const [r] = await sql`insert into requests (post_id, user_id, message, status) values (${n.post_id}, ${n.from_user}, ${String(n.body).slice(0, 300)}, 'accepted')
    on conflict (post_id, user_id) do update set status = 'accepted' returning id`;
  await sql`update notes set status = 'replied', answered_at = now(), request_id = ${r.id} where id = ${noteId}`;
  const [who] = await sql`select name from users where id = ${me}`;
  await sendPush(String(n.from_user), {
    title: "쪽지에 답장이 왔어요",
    body: pushText.cut(`${who?.name || "회원"}님 · ${n.origin} → ${n.dest} · 이제 대화할 수 있어요`, 120),
    url: `/?room=${r.id}`,
    tag: `chat-${r.id}`,
  }).catch((e) => console.error("[note-push]", e));
  return { requestId: String(r.id) };
}

export type NoteItem = {
  id: string;
  postId: string | null;
  route: string;
  body: string;
  status: "sent" | "replied" | "declined" | "expired";
  cost: number;
  refunded: number;
  at: number;
  other: string;
  otherId: string;
  requestId: string | null;
};

/** 받은 쪽지(답 기다리는 것) + 보낸 쪽지(최근 30일) */
export async function listNotes(me: string): Promise<{ received: NoteItem[]; sent: NoteItem[] }> {
  const sql = db();
  const rows = await sql`select n.id, n.post_id, n.body, n.status, n.cost, n.refunded, n.created_at, n.request_id, n.from_user, n.to_user,
      p.origin, p.dest, f.name as from_name, t.name as to_name
    from notes n left join posts p on p.id = n.post_id join users f on f.id = n.from_user join users t on t.id = n.to_user
    where (n.to_user = ${me} and n.status = 'sent')
       or (n.from_user = ${me} and n.created_at > now() - interval '30 days')
    order by n.created_at desc limit 60`;
  const item = (r: Record<string, unknown>, mineSent: boolean): NoteItem => ({
    id: String(r.id),
    postId: r.post_id ? String(r.post_id) : null,
    route: r.origin ? `${r.origin} → ${r.dest}` : "지워진 글",
    body: String(r.body),
    status: r.status as NoteItem["status"],
    cost: Number(r.cost),
    refunded: Number(r.refunded),
    at: new Date(r.created_at as string).getTime(),
    other: String((mineSent ? r.to_name : r.from_name) || "회원"),
    otherId: String(mineSent ? r.to_user : r.from_user),
    requestId: r.request_id ? String(r.request_id) : null,
  });
  return {
    received: rows.filter((r) => String(r.to_user) === me).map((r) => item(r, false)),
    sent: rows.filter((r) => String(r.from_user) === me).map((r) => item(r, true)),
  };
}

/**
 * 7일 동안 답이 없는 쪽지를 닫고 쓴 크레딧의 절반을 돌려준다. GET /api/posts after()에서 인스턴스마다 한 시간에 한 번,
 * 처리할 것이 있을 때만 쓰기(부분 색인 notes_sent_idx).
 */
let expireTry = 0;
export async function maybeExpireNotes() {
  if (Date.now() - expireTry < 3600_000) return;
  expireTry = Date.now();
  const sql = db();
  const gone = await sql`
    with e as (update notes set status = 'expired', answered_at = now(), refunded = cost / 2
      where status = 'sent' and created_at < now() - make_interval(days => ${NOTE_EXPIRE_DAYS}) returning id, from_user, refunded),
    u as (update users set credits = credits + s.amt from (select from_user, sum(refunded)::int as amt from e group by from_user) s
      where users.id = s.from_user and s.amt > 0 returning users.id),
    l as (insert into credit_ledger (user_id, amount, reason, memo) select from_user, refunded, 'note_refund', ${`7일 무응답 · ${kstDay()}`}::text from e where refunded > 0 returning id)
    select id, from_user, refunded from e`;
  for (const g of gone) {
    await sendPush(String(g.from_user), {
      title: "쪽지 답이 없어 크레딧 절반을 돌려드렸어요",
      body: `7일 동안 답이 없어 쪽지를 닫고 ${Number(g.refunded).toLocaleString("ko-KR")} 크레딧을 돌려드렸어요.`,
      url: "/?tab=chat",
      tag: `note-${g.id}`,
    }).catch(() => undefined);
  }
}
