"use client";
import { useEffect, useState } from "react";

const area = "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] text-ink outline-none focus:border-accent";
type Data = { defaults: { good: string[]; care: string[] }; extra: { good: string[]; care: string[] }; pushOn: boolean; max: number; listMax: number };
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** 관리자 > 소통: 오늘의 사주 재미 문구("이 말을 하는 사람에게 잘해줘/조심해") 더하기 + 아침 알림 스위치 */
export default function AdminSaju() {
  const [d, setD] = useState<Data | null>(null);
  const [good, setGood] = useState("");
  const [care, setCare] = useState("");
  const [pushOn, setPushOn] = useState(true);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/admin/saju").then((r) => r.json()).then((j: Data & { error?: string }) => {
      if (!j.defaults) return setMsg(j.error ?? "불러오지 못했습니다.");
      setD(j); setGood(j.extra.good.join("\n")); setCare(j.extra.care.join("\n")); setPushOn(j.pushOn);
    }).catch(() => setMsg("불러오지 못했습니다."));
  }, []);

  const save = async () => {
    setBusy(true); setMsg("");
    const r = await fetch("/api/admin/saju", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ good: lines(good), care: lines(care), pushOn }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setMsg(j.error ?? "저장하지 못했습니다.");
    setGood(j.extra.good.join("\n")); setCare(j.extra.care.join("\n")); setPushOn(j.pushOn);
    setMsg("저장했어요. 다음에 사주를 여는 회원부터 바로 반영돼요.");
  };

  if (!d) return <p className="text-sm text-sub">{msg || "불러오는 중…"}</p>;
  return (
    <section data-block-id="A243" data-block-name="사주 문구" className="max-w-xl space-y-5 rounded-2xl bg-white p-5 shadow-card">
      <div>
        <p className="text-[15px] font-semibold">오늘의 사주 · 사람 운 문구</p>
        <p className="mt-1 text-[13px] leading-relaxed text-sub">사주 화면에 “○○ 라고 말하는 사람에게 잘해 주세요 / 조심하세요”로 나오는 말이에요. 아래에 한 줄에 하나씩 더하면 기본 문구와 함께 섞여 나오고, 더한 문구는 둘 중 한 번꼴로 먼저 뽑혀요. 요즘 유행하는 말·회원들이 자주 듣는 말을 계속 넣어 주세요. (한 줄 {d.max}자 이내, 종류마다 {d.listMax}개까지)</p>
      </div>
      <label className="block">
        <span className="text-[13px] font-semibold text-mint">🍀 잘해 주세요 (추가 문구)</span>
        <textarea data-block-id="F481" className={`${area} mt-1 min-h-[110px]`} value={good} onChange={(e) => setGood(e.target.value)} placeholder={"예: 커피 한잔할래요?"} />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold text-warn">👀 조심하세요 (추가 문구)</span>
        <textarea data-block-id="F482" className={`${area} mt-1 min-h-[110px]`} value={care} onChange={(e) => setCare(e.target.value)} placeholder={"예: 이번 한 번만 부탁해"} />
      </label>
      <details className="text-[13px] text-sub">
        <summary className="cursor-pointer">기본 문구 보기 (지울 수 없어요)</summary>
        <p className="mt-2"><b className="text-mint">잘해 주세요:</b> {d.defaults.good.join(" · ")}</p>
        <p className="mt-1"><b className="text-warn">조심하세요:</b> {d.defaults.care.join(" · ")}</p>
      </details>
      <label className="flex items-start gap-2 text-[14px]">
        <input data-block-id="F483" type="checkbox" className="mt-1" checked={pushOn} onChange={(e) => setPushOn(e.target.checked)} />
        <span>매일 아침 7시 40분에 “오늘의 사주가 도착했어요” 알림 보내기 <span className="block text-[12px] text-sub">알림을 누르면 오늘의 사주 창이 열려요. 알림 문구에는 오늘의 ‘잘해 주세요’ 한 줄이 들어가요.</span></span>
      </label>
      {msg && <p className="text-[13px] text-sub">{msg}</p>}
      <button data-block-id="B587" type="button" onClick={save} disabled={busy} className="rounded-xl bg-ink px-5 py-2.5 text-[15px] font-semibold text-white disabled:opacity-40">{busy ? "저장 중…" : "저장"}</button>
    </section>
  );
}
