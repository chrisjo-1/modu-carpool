"use client";
import { useEffect, useState } from "react";

type Data = { mode: "auto" | "on" | "off"; active: boolean; season?: "xmas" | "newyear" | null; from: string; to: string; nyFrom?: string; nyTo?: string };

/** 관리자: 크리스마스 꾸밈 — 기간 자동(기본) / 지금 강제로 켜기 / 끄기 */
export default function AdminChristmas() {
  const [d, setD] = useState<Data | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => fetch("/api/admin/christmas").then((r) => r.json()).then((j) => (j.error ? setMsg(j.error) : setD(j))).catch(() => setMsg("불러오지 못했습니다."));
  useEffect(() => {
    load();
  }, []);
  const set = async (mode: Data["mode"]) => {
    setBusy(true);
    const r = await fetch("/api/admin/christmas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? "저장했습니다. 회원 화면은 다음에 열 때 바뀝니다." : j.error ?? "저장하지 못했습니다.");
    load();
  };
  const chip = (m: Data["mode"], label: string, id: string) => (
    <button key={m} data-block-id={id} disabled={busy} onClick={() => set(m)} className={`rounded-xl border px-4 py-2.5 text-[15px] font-semibold ${d?.mode === m ? "border-xmas bg-xmasSoft text-xmas" : "border-line bg-white text-ink"}`}>{label}</button>
  );
  return (
    <section data-block-id="S472" data-block-name="시즌 꾸밈" className="mt-4 space-y-3 rounded-2xl border border-line bg-white p-5 shadow-card">
      <h2 className="text-lg font-semibold">
        시즌 꾸밈 (크리스마스·새해){" "}
        {d && <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${d.active ? "bg-xmasSoft text-xmas" : "bg-line text-sub"}`}>{d.active ? (d.season === "newyear" ? "새해 켜짐" : "크리스마스 켜짐") : "꺼짐"}</span>}
      </h2>
      <p className="text-sm text-sub">크리스마스({d ? `${d.from.slice(5)} ~ ${d.to.slice(5)}` : "12-18 ~ 12-26"})는 눈·산타모자·붉은 띠, 새해({d?.nyFrom ? `${d.nyFrom.slice(5)} ~ ${d.nyTo?.slice(5)}` : "12-27 ~ 01-10"})는 색종이·금색 띠·로고 2027 표시·이모티콘이 바뀝니다. 기본(자동)은 한국 날짜 기간에만 켜지고 끝나면 저절로 원래대로 돌아갑니다. [지금 켜기]는 기간에 맞는 꾸밈을 보여 줍니다.</p>
      <div className="flex flex-wrap gap-2">
        {chip("auto", "기간 자동", "B588")}
        {chip("on", "지금 켜기", "B589")}
        {chip("off", "끄기", "B590")}
      </div>
      {msg && <p className="text-sm text-sub">{msg}</p>}
    </section>
  );
}
