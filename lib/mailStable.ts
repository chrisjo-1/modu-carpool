import { db } from "./server";

/**
 * 대량 메일이 '안정'인지(2026-12-31 사용자 지시 '구워프 회원은 추후 반송률이 안정되면 gmail·네이버 위주로 100통씩').
 * 최근 7일 대량 메일 1,000통 이상 + 반송 2% 이하 + 최근 30일 스팸 신고 0건.
 * 스팸 신고는 메일 회사가 Resend에 알려 준 것만 잡힌다(Gmail은 알려 주지 않음).
 */
export const STABLE_MIN_SENT = 1000;
export const STABLE_BOUNCE = 0.02;
export type Stability = { stable: boolean; sent: number; bounced: number; complaints: number };

export function isStable(sent: number, bounced: number, complaints: number): boolean {
  return sent >= STABLE_MIN_SENT && bounced <= sent * STABLE_BOUNCE && complaints === 0;
}

export async function mailStability(): Promise<Stability> {
  const r = (await db()`select
      (select count(*) from mail_log where kind = 'campaign' and status = 'sent' and created_at > now() - interval '7 days')::int as sent,
      (select count(*) from mail_log where kind = 'campaign' and status = 'sent' and created_at > now() - interval '7 days' and bounced_at is not null)::int as bounced,
      (select count(*) from mail_suppressions where reason = 'complaint' and created_at > now() - interval '30 days')::int as complaints`)[0];
  const sent = Number(r?.sent ?? 0), bounced = Number(r?.bounced ?? 0), complaints = Number(r?.complaints ?? 0);
  return { stable: isStable(sent, bounced, complaints), sent, bounced, complaints };
}

export function stabilityText(s: Stability): string {
  const rate = s.sent ? ((s.bounced / s.sent) * 100).toFixed(1) : "0.0";
  return `${s.stable ? "안정" : "아직 안정 전"} · 최근 7일 ${s.sent.toLocaleString("ko-KR")}통 중 반송 ${rate}% · 최근 30일 스팸 신고 ${s.complaints}건 (안정 기준: 1,000통 이상 · 반송 2% 이하 · 신고 0건)`;
}
