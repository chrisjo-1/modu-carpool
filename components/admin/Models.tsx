"use client";
import { useEffect, useState } from "react";

type Row = { id: string; name: string; age_group: string; contact: string; career: string; link: string; intro: string; photos: string[]; status: string; memo: string; created_at: string };
const STATUS: [string, string][] = [["new", "새 지원"], ["review", "검토 중"], ["contacted", "연락함"], ["chosen", "선정"], ["hold", "보류"]];

/** 관리자 > 소통 > 모델 지원: 공식 모델 지원서 목록·상태·메모. */
export default function AdminModels() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState("");
  const load = () =>
    fetch("/api/admin/models").then((r) => r.json()).then((j) => setRows(j.rows ?? [])).catch(() => setMsg("불러오지 못했어요."));
  useEffect(() => { void load(); }, []);
  const save = async (r: Row) => {
    const res = await fetch("/api/admin/models", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, status: r.status, memo: r.memo }) });
    setMsg(res.ok ? "저장했어요." : "저장하지 못했어요.");
  };
  const del = async (r: Row) => {
    if (!window.confirm(`${r.name}님의 지원서를 지울까요? 되돌릴 수 없어요.`)) return;
    await fetch(`/api/admin/models?id=${r.id}`, { method: "DELETE" });
    void load();
  };
  const edit = (id: string, patch: Partial<Row>) => setRows((p) => (p ?? []).map((x) => (x.id === id ? { ...x, ...patch } : x)));
  if (!rows) return <p className="text-sub">{msg || "불러오는 중…"}</p>;
  return (
    <div className="space-y-3">
      <p className="text-[14px] text-sub">공개 신청 페이지: <a className="text-accent underline" href="/model" target="_blank" rel="noreferrer">/model</a> · 지원 {rows.length}건 {msg && `· ${msg}`}</p>
      {rows.length === 0 && <p className="text-sub">아직 지원서가 없어요.</p>}
      {rows.map((r) => (
        <div key={r.id} className="space-y-2 rounded-2xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[16px] font-bold text-ink">{r.name} <span className="text-[13px] font-normal text-sub">{r.age_group} · {r.career}</span></p>
            <span className="text-[12px] text-sub">{new Date(r.created_at).toLocaleString("ko-KR")}</span>
          </div>
          <p className="text-[14px] text-ink">연락처: {r.contact}</p>
          {r.link && <p className="break-all text-[14px]"><a className="text-accent underline" href={r.link} target="_blank" rel="noreferrer">{r.link}</a></p>}
          {r.intro && <p className="whitespace-pre-wrap text-[14px] text-ink">{r.intro}</p>}
          {r.photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.photos.map((p, i) => <img loading="lazy" decoding="async" key={i} src={p} alt={`${r.name} 사진 ${i + 1}`} className="h-28 w-auto rounded-xl border border-line object-cover" />)}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <select value={r.status} onChange={(e) => edit(r.id, { status: e.target.value })} className="rounded-xl border border-line bg-white px-3 py-2 text-[14px]">
              {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input value={r.memo} onChange={(e) => edit(r.id, { memo: e.target.value })} placeholder="메모" className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2 text-[14px]" />
            <button onClick={() => void save(r)} className="rounded-xl bg-accent px-4 py-2 text-[14px] font-semibold text-white">저장</button>
            <button onClick={() => void del(r)} className="rounded-xl border border-line bg-white px-4 py-2 text-[14px] text-sub">삭제</button>
          </div>
        </div>
      ))}
    </div>
  );
}
