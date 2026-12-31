"use client";
import { useEffect, useState } from "react";
import type { MailDay } from "@/lib/mailDaily";

type Row = MailDay & { status: string };
const n = (v: number) => v.toLocaleString("ko-KR");
const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : "-");
const TONE: Record<string, string> = { 좋음: "bg-mintSoft text-mint", 주의: "bg-warnSoft text-warn", 위험: "bg-warn text-white" };
const WEEK = "일월화수목금토";

/** 관리자 발송 화면: 날짜별 메일 분석표(2026-12-31). 발송 기록에서 저절로 채워진다. */
export default function MailDaily() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [from, setFrom] = useState("");
  const [days, setDays] = useState(14);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    setErr("");
    fetch(`/api/admin/mail/daily?days=${days}`)
      .then(async (r) => ({ ok: r.ok, d: await r.json() }))
      .then(({ ok, d }) => { if (!live) return; if (ok) { setRows(d.rows); setFrom(d.from); } else setErr(d.error || "분석표를 불러오지 못했어요."); })
      .catch(() => { if (live) setErr("분석표를 불러오지 못했어요."); });
    return () => { live = false; };
  }, [days]);
  const t = rows?.[0];
  return (
    <div data-block-id="C527" data-block-name="매일 메일 분석표" className="rounded-2xl border border-line bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[18px] font-bold">매일 메일 분석표</h2>
        <div className="flex items-center gap-1.5">
          {[14, 30, 90].map((d) => (
            <button key={d} type="button" data-block-id="B620" data-block-name="분석표 기간" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`rounded-lg border px-3 py-1.5 font-semibold ${days === d ? "border-accent bg-accentSoft text-accent" : "border-line bg-white text-sub"}`}>{d}일</button>
          ))}
          <a data-block-id="B621" data-block-name="분석표 내려받기" href="/api/admin/mail/daily?csv=1" className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-white px-3 font-semibold">엑셀(CSV)</a>
        </div>
      </div>
      {err && <p className="mt-2 text-warn">{err}</p>}
      {!rows && !err && <p className="mt-2 text-sub">불러오는 중…</p>}
      {t && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {([["누적 반송률", pct(t.cBounced, t.cSent), `${n(t.cSent)}통`], ["최근 7일 대량", pct(t.wBounced, t.wSent), `${n(t.wSent)}통`], ["오늘 대량", pct(t.bounced, t.sent), `${n(t.sent)}통`]] as const).map(([a, b, c]) => (
            <div key={a} className="rounded-xl bg-bg p-3"><p className="text-[13px] text-sub">{a}</p><p className="num text-[19px] font-bold">{b}</p><p className="num text-[12px] text-sub">{c}</p></div>
          ))}
        </div>
      )}
      {rows && (
        <div className="mt-3 overflow-x-auto rounded-xl border border-line">
          <table className="num w-full min-w-[860px] text-right text-[13px]">
            <thead className="bg-bg text-sub">
              <tr>{["날짜", "상태", "대량 보냄", "반송", "gmail 반송", "네이버 반송", "열람", "개별 보냄", "개별 반송", "신고", "수신거부", "최근 7일", "누적"].map((h, i) => <th key={h} className={`whitespace-nowrap p-2 font-semibold ${i > 1 ? "" : "text-left"}`}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.day} className="border-t border-line whitespace-nowrap">
                  <td className="p-2 text-left font-semibold">{d.day.slice(5).replace("-", ".")}({WEEK[new Date(`${d.day}T00:00:00Z`).getUTCDay()]})</td>
                  <td className="p-2 text-left"><span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${TONE[d.status] ?? "bg-bg text-sub"}`}>{d.status}</span></td>
                  <td className="p-2">{d.sent ? n(d.sent) : "-"}</td>
                  <td className="p-2">{d.sent ? <><b>{pct(d.bounced, d.sent)}</b> <span className="text-sub">({n(d.bounced)})</span></> : "-"}</td>
                  <td className="p-2">{pct(d.gBounced, d.gSent)}</td>
                  <td className="p-2">{pct(d.nBounced, d.nSent)}</td>
                  <td className="p-2">{pct(d.opened, d.sent)}</td>
                  <td className="p-2">{n(d.etcSent)}</td>
                  <td className="p-2">{n(d.etcBounced)}</td>
                  <td className={`p-2 ${d.complaints ? "font-bold text-warn" : ""}`}>{d.complaints}</td>
                  <td className="p-2">{d.unsubs}</td>
                  <td className="p-2">{pct(d.wBounced, d.wSent)}</td>
                  <td className="p-2">{pct(d.cBounced, d.cSent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[13px] leading-relaxed text-sub">상태는 최근 7일 대량 메일 반송률 기준이에요: 2% 이하 좋음 · 4% 이하 주의 · 4% 초과 위험. 늦게 들어온 반송·열람은 그 메일을 보낸 날에 더해져 지난 숫자가 조금 바뀔 수 있어요. {from && `누적은 반송 기록이 온전한 ${from}부터 세요.`}</p>
    </div>
  );
}
