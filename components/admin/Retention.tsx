"use client";
import { useEffect, useState } from "react";

type PushRow = { cat: string; label: string; sent: number; clicked: number; skipped: number };
type Data = { rescueOn: boolean; digestOn: boolean; matchMailOn: boolean; matchMail7d: number; lastDigest: string; rescued: number; rescuedAccepted: number; waiting: number; push: PushRow[]; skippedBy: Record<string, number> };
const LABELS: Record<string, string> = { chat: "채팅", req: "카풀 신청·수락", match: "같은 길 매칭", rider: "근처 탑승자", saju: "오늘의 사주", weekly: "주간 요약", repost: "다시 올리기", rescue: "응답 없는 신청", reveal: "비상 연락처", safety: "안심동행", call: "CALL", note: "쪽지", notice: "공지", auto: "자동 등록", alert: "경로 알림", fb: "의견 답변" };
const SKIP: Record<string, string> = { pref: "회원이 끔", quiet: "밤 시간 보류", cap: "하루 횟수 초과", nodevice: "알림 기기 없음", failed: "전송 실패" };

/** 관리자: 붙들기 알림 — 응답 없는 신청 구하기 / 주간 요약 알림 켜기·끄기와 현황 */
export default function AdminRetention() {
  const [d, setD] = useState<Data | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => fetch("/api/admin/retention").then((r) => r.json()).then((j) => (j.error ? setMsg(j.error) : setD(j))).catch(() => setMsg("불러오지 못했습니다."));
  useEffect(() => {
    load();
  }, []);
  const save = async (patch: Partial<Pick<Data, "rescueOn" | "digestOn" | "matchMailOn">>) => {
    setBusy(true);
    const r = await fetch("/api/admin/retention", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) setD(j);
    setMsg(r.ok ? "저장했습니다." : j.error ?? "저장하지 못했습니다.");
  };
  const sw = (on: boolean | undefined, id: string, onClick: () => void) => (
    <button data-block-id={id} disabled={busy || d == null} onClick={onClick} className={`shrink-0 rounded-xl border px-4 py-2 text-[15px] font-semibold ${on ? "border-accent bg-accentSoft text-accent" : "border-line bg-white text-sub"}`}>
      {on ? "켜짐" : "꺼짐"}
    </button>
  );
  return (
    <section data-block-id="S473" data-block-name="붙들기 알림" className="mt-4 space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card">
      <h2 className="text-lg font-semibold">붙들기·알림 관리</h2>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">응답 없는 신청 구하기</p>
          <p className="text-sm text-sub">신청이 48시간 넘게 답이 없으면 신청자에게 같은 길 다른 글을, 글쓴이에게 신청 대기를 알려요(신청마다 한 번). 24시간 뒤 비상 연락처 알림과 별개예요.</p>
          {d && <p className="mt-1 text-sm text-sub">지금까지 알린 신청 {d.rescued}건 · 그중 수락 {d.rescuedAccepted}건 · 알림 대기 중 {d.waiting}건</p>}
        </div>
        {sw(d?.rescueOn, "B593", () => d && save({ rescueOn: !d.rescueOn }))}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">주간 요약 알림</p>
          <p className="text-sm text-sub">월요일 아침 8시 30분, 알림 켠 가입 회원에게 새 카풀 글 수와 답 기다리는 신청 수를 알려요(둘 다 0이면 안 보내요).</p>
          {d?.lastDigest && <p className="mt-1 text-sm text-sub">마지막 발송일 {d.lastDigest}</p>}
        </div>
        {sw(d?.digestOn, "B594", () => d && save({ digestOn: !d.digestOn }))}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">같은 동네·일치 글 메일</p>
          <p className="text-sm text-sub">새 카풀이 올라오면 같은 동네에서 출발·도착하거나 요일·시간이 맞는 등 일치하는 요소가 있는 가입 회원에게 메일을 보내요(회원 '메일 알림'을 끈 사람 제외, 하루 최대 2통, 같은 글은 한 번).</p>
          {d && <p className="mt-1 text-sm text-sub">최근 7일 보낸 메일 {d.matchMail7d}통</p>}
        </div>
        {sw(d?.matchMailOn, "B595", () => d && save({ matchMailOn: !d.matchMailOn }))}
      </div>
      <div data-block-id="C510" data-block-name="푸시 통계">
        <p className="font-semibold">푸시 알림 통계 (최근 7일)</p>
        <p className="text-sm text-sub">눌림은 알림을 눌러 앱이 열린 횟수예요(2026-12-27 이후 발송분부터 집계).</p>
        {d && d.push.length === 0 && <p className="mt-2 text-sm text-sub">아직 기록이 없어요.</p>}
        {d && d.push.length > 0 && (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead><tr className="text-sub"><th className="py-1 pr-3 font-medium">종류</th><th className="py-1 pr-3 font-medium">보냄</th><th className="py-1 pr-3 font-medium">눌림</th><th className="py-1 pr-3 font-medium">눌린 비율</th><th className="py-1 font-medium">건너뜀</th></tr></thead>
              <tbody>
                {d.push.map((r) => (
                  <tr key={r.cat + r.label} className="border-t border-line">
                    <td className="py-1.5 pr-3">{LABELS[r.label] ?? r.label}{r.cat !== "essential" && <span className="ml-1 text-xs text-sub">(끌 수 있음)</span>}</td>
                    <td className="py-1.5 pr-3">{r.sent}</td>
                    <td className="py-1.5 pr-3">{r.clicked}</td>
                    <td className="py-1.5 pr-3">{r.sent ? Math.round((r.clicked / r.sent) * 100) : 0}%</td>
                    <td className="py-1.5">{r.skipped}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d && Object.keys(d.skippedBy).length > 0 && <p className="mt-2 text-sm text-sub">건너뜀 사유: {Object.entries(d.skippedBy).map(([k, v]) => `${SKIP[k] ?? k} ${v}`).join(" · ")}</p>}
      </div>
      {msg && <p data-block-id="C509" className="text-sm text-sub">{msg}</p>}
    </section>
  );
}
