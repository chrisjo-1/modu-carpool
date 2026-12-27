import { body, db, ensureSchema, fail, hasDb, isAdmin, json } from "@/lib/server";

export const dynamic = "force-dynamic";
const denied = () => json({ error: "관리자 로그인이 필요합니다." }, 401);

async function state() {
  const sql = db();
  const s = await sql`select key, value from settings where key in ('req_rescue_off', 'weekly_digest_off', 'weekly_digest_day', 'match_mail_off')`;
  const m = Object.fromEntries(s.map((r) => [String(r.key), String(r.value)]));
  const st = await sql`select
    (select count(*)::int from requests where rescue_at is not null) as rescued,
    (select count(*)::int from requests where rescue_at is not null and status = 'accepted') as rescuedAccepted,
    (select count(*)::int from requests where status = 'pending' and rescue_at is null and created_at < now() - interval '48 hours' and created_at > now() - interval '7 days') as waiting`;
  const ps = await sql`select cat, label, count(*) filter (where sent > 0)::int as sent, count(*) filter (where clicked_at is not null)::int as clicked,
      count(*) filter (where skipped <> '')::int as skipped
    from push_log where created_at > now() - interval '7 days' group by cat, label order by 3 desc limit 30`;
  const sk = await sql`select skipped, count(*)::int as n from push_log where created_at > now() - interval '7 days' and skipped <> '' group by skipped`;
  const mm = await sql`select count(*)::int as n from match_mail_log where created_at > now() - interval '7 days'`;
  return {
    matchMailOn: m.match_mail_off !== "1",
    matchMail7d: Number(mm[0]?.n ?? 0),
    push: ps.map((r) => ({ cat: String(r.cat), label: String(r.label), sent: Number(r.sent), clicked: Number(r.clicked), skipped: Number(r.skipped) })),
    skippedBy: Object.fromEntries(sk.map((r) => [String(r.skipped), Number(r.n)])),
    rescueOn: m.req_rescue_off !== "1",
    digestOn: m.weekly_digest_off !== "1",
    lastDigest: m.weekly_digest_day ?? "",
    rescued: Number(st[0]?.rescued ?? 0),
    rescuedAccepted: Number(st[0]?.rescuedAccepted ?? 0),
    waiting: Number(st[0]?.waiting ?? 0),
  };
}

/** 관리자: 붙들기 알림 스위치(응답 없는 신청 구하기·주간 요약)와 간단한 현황 */
export async function GET() {
  if (!(await isAdmin())) return denied();
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    await ensureSchema();
    return json(await state());
  } catch (e) {
    return fail(e);
  }
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return denied();
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  const b = await body(req);
  try {
    await ensureSchema();
    const sql = db();
    const set = async (key: string, on: unknown) => {
      if (typeof on !== "boolean") return;
      await sql`insert into settings (key, value) values (${key}, ${on ? "0" : "1"}) on conflict (key) do update set value = excluded.value`;
    };
    await set("req_rescue_off", b.rescueOn);
    await set("weekly_digest_off", b.digestOn);
    await set("match_mail_off", b.matchMailOn);
    return json(await state());
  } catch (e) {
    return fail(e);
  }
}
