import { db } from "./server";

/**
 * 매일 메일 분석표(2026-12-31 사용자 지시 '매일 분석 내용을 표로 만들어서 관리해').
 * 따로 저장하지 않고 발송 기록(mail_log)에서 한국 날짜별로 센다 — 늦게 들어온 반송·열람도 그 메일을 보낸 날에 반영된다.
 * 2026-11-05까지는 반송이 기록되지 않아(제외 목록에만 남음) DAILY_FROM부터 센다. 누적도 이 날부터.
 */
export const DAILY_FROM = "2026-11-06";

export type MailDay = {
  day: string;
  /** 대량(캠페인) */
  sent: number; bounced: number; opened: number; clicked: number;
  gSent: number; gBounced: number; nSent: number; nBounced: number;
  /** 개별(인증·알림 등) */
  etcSent: number; etcBounced: number;
  complaints: number; unsubs: number;
  /** 그날까지 최근 7일(그날 포함) 대량 메일 */
  wSent: number; wBounced: number;
  /** DAILY_FROM부터 그날까지 모든 메일 */
  cSent: number; cBounced: number;
};

type Raw = Omit<MailDay, "wSent" | "wBounced" | "cSent" | "cBounced">;

/** 날짜 순 원자료 → 최근 7일·누적을 붙인다(빠진 날 없이 이어진 날짜여야 한다). */
export function withRolling(rows: Raw[]): MailDay[] {
  let cSent = 0, cBounced = 0;
  return rows.map((r, i) => {
    cSent += r.sent + r.etcSent;
    cBounced += r.bounced + r.etcBounced;
    const w = rows.slice(Math.max(0, i - 6), i + 1);
    return { ...r, cSent, cBounced, wSent: w.reduce((a, x) => a + x.sent, 0), wBounced: w.reduce((a, x) => a + x.bounced, 0) };
  });
}

export const pctText = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : "-");

/** 최근 7일 대량 반송률로 상태: 2% 이하 좋음 · 4% 이하 주의 · 넘으면 위험(Resend 기준 4%) */
export function dayStatus(d: MailDay): "좋음" | "주의" | "위험" | "발송 없음" {
  if (!d.wSent) return "발송 없음";
  const r = d.wBounced / d.wSent;
  return r <= 0.02 ? "좋음" : r <= 0.04 ? "주의" : "위험";
}

/** 최근 days일(최신이 위). 누적·7일 값은 DAILY_FROM부터 전부 세서 붙인다. */
export async function mailDaily(days = 30): Promise<MailDay[]> {
  const r = await db()`
    with d as (select generate_series(${DAILY_FROM}::date, (now() at time zone 'Asia/Seoul')::date, interval '1 day')::date as dt),
    l as (select (created_at at time zone 'Asia/Seoul')::date as dt, kind = 'campaign' as c, split_part(to_email, '@', 2) as dom,
        bounced_at is not null as b, (opened_at is not null or clicked_at is not null) as o, clicked_at is not null as k
      from mail_log where status = 'sent' and created_at >= ${`${DAILY_FROM}T00:00:00+09:00`}::timestamptz),
    m as (select dt,
        count(*) filter (where c) as sent, count(*) filter (where c and b) as bounced, count(*) filter (where c and o) as opened, count(*) filter (where c and k) as clicked,
        count(*) filter (where c and dom = 'gmail.com') as g_sent, count(*) filter (where c and b and dom = 'gmail.com') as g_bounced,
        count(*) filter (where c and dom = 'naver.com') as n_sent, count(*) filter (where c and b and dom = 'naver.com') as n_bounced,
        count(*) filter (where not c) as etc_sent, count(*) filter (where not c and b) as etc_bounced from l group by dt),
    s as (select (created_at at time zone 'Asia/Seoul')::date as dt, count(*) filter (where reason = 'complaint') as complaints, count(*) filter (where reason = 'unsubscribe') as unsubs
      from mail_suppressions group by 1)
    select to_char(d.dt, 'YYYY-MM-DD') as day, m.*, s.complaints, s.unsubs from d left join m on m.dt = d.dt left join s on s.dt = d.dt order by d.dt`;
  const n = (v: unknown) => Number(v ?? 0);
  return withRolling(r.map((x) => ({
    day: String(x.day), sent: n(x.sent), bounced: n(x.bounced), opened: n(x.opened), clicked: n(x.clicked),
    gSent: n(x.g_sent), gBounced: n(x.g_bounced), nSent: n(x.n_sent), nBounced: n(x.n_bounced),
    etcSent: n(x.etc_sent), etcBounced: n(x.etc_bounced), complaints: n(x.complaints), unsubs: n(x.unsubs),
  }))).slice(-Math.max(1, days)).reverse();
}
