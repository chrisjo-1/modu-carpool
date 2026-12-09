import { blockedPhones } from "./contactBlock";
import { authHeader, kakaoConfig } from "./kakao";
import { db } from "./server";

/**
 * 관리자 '휴대폰 번호' 탭(2026-12-09 사용자 지시 '고유코드 없는 인원 중 메일이 발송된 이용자에게 문자를 보낼 거야 —
 * 휴대폰 번호 관리 탭과 문자 보내는 시스템').
 * 대상 = 구워프(고유코드 없음: 워프 명단 src_no가 '신워프'로 시작하지 않음) 중 탈퇴 안 함 + 아직 모두의카풀을 쓰지 않음
 *   (계정 없음, 또는 비번 미설정·접속 기록 없음) + 캠페인 메일이 실제 발송된 주소.
 * 메일 결과 묶음: bounce 반송·못 받음 / unread 받고 안 열어 봄 / opened 열어 봄.
 * 문자 기록은 phone_sms(고유번호마다 한 줄, 번호는 저장하지 않음): sent·failed·excluded.
 * 보내는 길 두 가지: 문자 앱 열기(관리자 휴대폰, channel app) / 솔라피 문자 자동 발송(channel api — SOLAPI_API_KEY·SECRET·SENDER가 있어야 켜짐).
 */
export type PhoneGroup = "bounce" | "unread" | "opened";
export const PHONE_GROUP_LABEL: Record<PhoneGroup, string> = { bounce: "메일 반송·못 받음", unread: "메일 받고 안 열어 봄", opened: "메일 열어 봄" };

export const PHONE_SMS_TEXT = `[모두의카풀] 워프(풀럭) 회원님, 워프 후속 플랫폼 모두의카풀입니다.

안내 메일을 확인하지 못하셨을 수 있어 문자로 알려 드려요. 아래 링크로 들어와 비밀번호만 정하시면 워프에서 쓰시던 정보로 바로 이용하실 수 있어요.
{링크}

※ 개인정보(휴대폰 번호 등) 삭제를 원하시면 moducarpool.com/?leave=1 에서 신청해 주세요. 삭제 동의가 없으면 번호가 남아 이런 안내 문자를 받으실 수 있어요.`;

/** 자동 발송 하루 상한(비용·스팸 신고 방지)과 한 번에 보낼 수 있는 최대 인원 */
export const PHONE_DAILY_CAP = 300;
export const PHONE_BATCH_MAX = 50;
const PAGE = 50;
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const VALID = /^01[0-9]{8,9}$/;

/** 문자 자동 발송에 필요한 환경변수: 키·시크릿·발신번호(알림톡용 pfId는 필요 없음) */
export function phoneSmsConfig() {
  const c = kakaoConfig();
  return { ready: !!(c.key && c.secret && c.sender), has: { key: !!c.key, secret: !!c.secret, sender: !!c.sender } };
}

/** 한국 시간 밤 9시~아침 8시에는 광고성이 아니어도 문자를 보내지 않는다(관리자 안내와 같은 규칙) */
export function smsQuietNow() {
  const h = new Date(Date.now() + 9 * 3600_000).getUTCHours();
  return h >= 21 || h < 8;
}

type Opts = { group?: PhoneGroup | ""; sms?: "no" | "sent" | "excluded" | "failed" | ""; phone?: "ok" | "no" | ""; q?: string; page?: number };

export type PhoneRow = {
  warpId: string; group: PhoneGroup; domain: string; tail: string; phone: "ok" | "none" | "invalid" | "blocked"; same: number;
  state: string; seen: string | null; lastMail: string | null; sms: string | null; channel: string; sentAt: string | null; error: string;
  note: { reason: "invalid" | "nosend" | "other"; memo: string; blocked: boolean; at: string } | null;
};

async function targetRows() {
  // 메일 기록은 주소별로 한 번만 모아 붙인다(사람마다 찾으면 느림 — lib/smsTargets.ts와 같은 방식)
  return db()`
    with g as (
      select lower(to_email) as em, max(created_at) filter (where status = 'sent') as last_sent,
             bool_or(status = 'sent' and (opened_at is not null or clicked_at is not null)) as opened,
             bool_or(bounced_at is not null) as bounced
      from mail_log group by 1
    ), sup as (select distinct email from mail_suppressions where reason = 'bounce')
    select l.warp_id, split_part(coalesce(l.email_norm, ''), '@', 2) as dom, coalesce(l.phone_norm, '') as ph,
           u.id is not null as account, coalesce(u.pw_reset_required, true) as temp, u.last_seen,
           g.last_sent, coalesce(g.opened, false) as opened, (coalesce(g.bounced, false) or sup.email is not null) as bounced,
           p.status as sms_status, p.channel, p.sent_at, p.error, pn.reason as n_reason, pn.memo as n_memo, pn.blocked as n_blocked, pn.updated_at as n_at
    from legacy_members l
      left join users u on u.id = l.matched_user
      left join g on g.em = l.email_norm
      left join sup on sup.email = l.email_norm
      left join phone_sms p on p.warp_id = l.warp_id
      left join lateral (select reason, memo, blocked, updated_at from phone_notes n
        where n.k = regexp_replace(coalesce(l.phone_norm, ''), '\\D', '', 'g') or n.k = 'w:' || upper(l.warp_id) order by blocked desc limit 1) pn on true
    where not coalesce(l.withdrawn, false)
      and coalesce(l.src_no, '') not like '신워프%'
      and g.last_sent is not null
      and (u.id is null or (u.withdrawn_at is null and not u.blocked and not u.test and u.pw_reset_required and u.last_seen is null))
    order by g.last_sent desc, l.warp_id`;
}

/** 명단(쪽마다 50명)과 묶음별 인원. 번호는 끝 4자리만 내보낸다. */
export async function phoneSmsList(o: Opts) {
  const blocked = await blockedPhones();
  const rows = await targetRows();
  const dup = new Map<string, number>();
  for (const x of rows) {
    const d = digits(x.ph);
    if (VALID.test(d)) dup.set(d, (dup.get(d) ?? 0) + 1);
  }
  const all: PhoneRow[] = rows.map((x) => {
    const d = digits(x.ph);
    const phone: PhoneRow["phone"] = !d ? "none" : !VALID.test(d) ? "invalid" : blocked.has(d) || x.n_blocked ? "blocked" : "ok";
    return {
      warpId: String(x.warp_id),
      group: x.bounced ? "bounce" : x.opened ? "opened" : "unread",
      domain: String(x.dom || ""),
      tail: phone === "ok" ? d.slice(-4) : "",
      phone,
      same: phone === "ok" ? dup.get(d) ?? 1 : 0,
      state: !x.account ? "계정 없음" : "가입 미완료",
      seen: x.last_seen ? new Date(x.last_seen as string).toISOString() : null,
      lastMail: x.last_sent ? new Date(x.last_sent as string).toISOString() : null,
      sms: x.sms_status ? String(x.sms_status) : null,
      channel: String(x.channel ?? ""),
      sentAt: x.sent_at ? new Date(x.sent_at as string).toISOString() : null,
      error: String(x.error ?? ""),
      note: x.n_reason ? { reason: x.n_reason as "invalid" | "nosend" | "other", memo: String(x.n_memo ?? ""), blocked: !!x.n_blocked, at: new Date(x.n_at as string).toISOString() } : null,
    };
  });
  const groups = (Object.keys(PHONE_GROUP_LABEL) as PhoneGroup[]).map((g) => {
    const list = all.filter((x) => x.group === g);
    return {
      group: g, label: PHONE_GROUP_LABEL[g], total: list.length, phone: list.filter((x) => x.phone === "ok").length,
      sent: list.filter((x) => x.sms === "sent").length, excluded: list.filter((x) => x.sms === "excluded").length,
    };
  });
  const sum = {
    total: all.length,
    phone: all.filter((x) => x.phone === "ok").length,
    noPhone: all.filter((x) => x.phone !== "ok").length,
    sent: all.filter((x) => x.sms === "sent").length,
    failed: all.filter((x) => x.sms === "failed").length,
    excluded: all.filter((x) => x.sms === "excluded").length,
    todo: all.filter((x) => x.phone === "ok" && (!x.sms || x.sms === "failed")).length,
  };
  const q = String(o.q ?? "").trim().toUpperCase();
  const filtered = all.filter((x) =>
    (!o.group || x.group === o.group) &&
    (!o.sms || (o.sms === "no" ? !x.sms || x.sms === "failed" : x.sms === o.sms)) &&
    (!o.phone || (o.phone === "ok" ? x.phone === "ok" : x.phone !== "ok")) &&
    (!q || x.warpId.toUpperCase().includes(q)));
  const page = Math.max(0, o.page ?? 0);
  return { groups, sum, total: filtered.length, page, pageSize: PAGE, rows: filtered.slice(page * PAGE, page * PAGE + PAGE) };
}

/** 오늘(한국 날짜) 자동 발송한 수 */
export async function todayApiSent() {
  const r = await db()`select count(*)::int as n from phone_sms where channel = 'api' and status = 'sent'
    and (sent_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date`;
  return Number(r[0]?.n ?? 0);
}

const bytesOf = (s: string) => [...s].reduce((n, ch) => n + ((ch.codePointAt(0) ?? 0) > 127 ? 2 : 1), 0);

export type SmsOut = { to: string; text: string };

/** 솔라피 문자(SMS 90바이트 이하, 넘으면 LMS) 여러 건 발송. failed: 받는 번호 → 실패 사유(번호는 이 함수 밖 기록에 남기지 않음). */
export async function solapiSms(list: SmsOut[]): Promise<{ ok: boolean; error: string; failed: Map<string, string>; groupId: string }> {
  const c = kakaoConfig();
  if (!(c.key && c.secret && c.sender)) return { ok: false, error: "솔라피 키·발신번호가 없어요", failed: new Map(), groupId: "" };
  const messages = list.map((m) => {
    const long = bytesOf(m.text) > 90;
    return { to: m.to, from: c.sender, text: m.text, type: long ? "LMS" : "SMS", ...(long ? { subject: "모두의카풀 안내" } : {}) };
  });
  const res = await fetch("https://api.solapi.com/messages/v4/send-many/detail", {
    method: "POST",
    headers: { Authorization: authHeader(c.key, c.secret), "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal: AbortSignal.timeout(25_000),
  }).catch((e) => ({ ok: false, status: 0, json: async () => ({ errorMessage: String(e) }) }) as unknown as Response);
  const j = (await res.json().catch(() => ({}))) as {
    errorCode?: string; errorMessage?: string;
    groupInfo?: { _id?: string; groupId?: string };
    failedMessageList?: { to?: string; statusCode?: string; statusMessage?: string }[];
  };
  if (!res.ok) return { ok: false, error: `${res.status} ${j.errorCode ?? ""} ${j.errorMessage ?? ""}`.trim(), failed: new Map(), groupId: "" };
  const failed = new Map<string, string>();
  for (const f of j.failedMessageList ?? []) if (f.to) failed.set(String(f.to), `${f.statusCode ?? ""} ${f.statusMessage ?? ""}`.trim());
  return { ok: true, error: "", failed, groupId: String(j.groupInfo?.groupId ?? j.groupInfo?._id ?? "") };
}
