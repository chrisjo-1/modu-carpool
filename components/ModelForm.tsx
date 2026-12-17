"use client";
import { useState } from "react";

const field = "w-full rounded-xl border border-line bg-white px-4 py-3 text-[16px] text-ink outline-none focus:border-accent";

/** 공개 모델 지원서(S308). 사진은 브라우저에서 가로 1000px JPEG로 줄여 최대 3장. */
async function shrink(f: File): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("img")); i.src = url; });
    const w = Math.min(1000, img.width), h = Math.round((img.height * w) / img.width);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.8);
  } finally { URL.revokeObjectURL(url); }
}

export default function ModelForm({ embedded }: { embedded?: boolean } = {}) {
  const [f, setF] = useState({ name: "", ageGroup: "20대", contact: "", career: "신인", link: "", intro: "" });
  const [photos, setPhotos] = useState<string[]>([]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    try {
      const out: string[] = [];
      for (const file of Array.from(files).slice(0, 3 - photos.length)) out.push(await shrink(file));
      setPhotos((p) => [...p, ...out].slice(0, 3));
    } catch { setErr("사진을 읽지 못했어요. 다른 사진으로 시도해 주세요."); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const r = await fetch("/api/model-apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, photos, agree }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(j.error ?? "접수하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      else setDone(true);
    } catch { setErr("네트워크 오류가 났어요. 다시 시도해 주세요."); }
    setBusy(false);
  };

  if (done)
    return (
      <div data-block-id="C481" className={`${embedded ? "mt-2" : "mt-8"} rounded-2xl border border-line bg-white px-5 py-8 text-center`}>
        <p className="text-[18px] font-bold text-ink">지원서가 접수됐어요</p>
        <p className="mt-2 text-sub">서류 확인 후 적어 주신 연락처로 개별 연락드릴게요. 감사합니다.</p>
      </div>
    );

  return (
    <form data-block-id="F466" onSubmit={submit} className={`${embedded ? "mt-2" : "mt-8"} space-y-4`}>
      <h2 className="text-[20px] font-bold text-ink">지원서 작성</h2>
      <label className="block space-y-1"><span className="text-[14px] font-semibold">이름(활동명) *</span>
        <input className={field} value={f.name} maxLength={40} onChange={(e) => set("name", e.target.value)} required /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1"><span className="text-[14px] font-semibold">나이대</span>
          <select className={field} value={f.ageGroup} onChange={(e) => set("ageGroup", e.target.value)}>{["20대", "30대", "40대", "50대", "60대 이상"].map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className="block space-y-1"><span className="text-[14px] font-semibold">경력</span>
          <select className={field} value={f.career} onChange={(e) => set("career", e.target.value)}>{["신인", "경력"].map((v) => <option key={v}>{v}</option>)}</select></label>
      </div>
      <label className="block space-y-1"><span className="text-[14px] font-semibold">연락처 * <span className="font-normal text-sub">(메일, 카카오톡 아이디, 인스타그램 중 편한 것)</span></span>
        <input className={field} value={f.contact} maxLength={120} onChange={(e) => set("contact", e.target.value)} required /></label>
      <label className="block space-y-1"><span className="text-[14px] font-semibold">포트폴리오·SNS 링크 <span className="font-normal text-sub">(선택)</span></span>
        <input className={field} type="url" inputMode="url" placeholder="https://" value={f.link} maxLength={300} onChange={(e) => set("link", e.target.value)} /></label>
      <label className="block space-y-1"><span className="text-[14px] font-semibold">자기소개 <span className="font-normal text-sub">(선택, 1500자)</span></span>
        <textarea className={field} rows={5} value={f.intro} maxLength={1500} onChange={(e) => set("intro", e.target.value)} /></label>
      <div className="space-y-2">
        <p className="text-[14px] font-semibold">프로필 사진 <span className="font-normal text-sub">(선택, 최대 3장)</span></p>
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" decoding="async" src={p} alt={`올린 사진 ${i + 1}`} className="h-24 w-24 rounded-xl border border-line object-cover" />
              <button type="button" aria-label="사진 지우기" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))} className="absolute -right-2 -top-2 h-7 w-7 rounded-full bg-ink text-[14px] text-white">×</button>
            </div>
          ))}
          {photos.length < 3 && (
            <label className="flex h-24 w-24 cursor-pointer items-center justify-center rounded-xl border border-dashed border-line text-[13px] text-sub">
              + 사진<input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
            </label>
          )}
        </div>
      </div>
      <label className="flex items-start gap-2 rounded-2xl bg-accentSoft px-4 py-3 text-[13px] text-ink">
        <input type="checkbox" className="mt-1 h-4 w-4" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>(필수) 모델 선발 심사를 위해 이름·연락처·사진 등을 수집·이용하는 데 동의합니다. 심사 종료 후 3개월 안에 삭제하며, 사진·초상의 사용은 선정 시 별도 계약으로 정합니다.</span>
      </label>
      {err && <p role="alert" className="text-[14px] text-warn">{err}</p>}
      <button type="submit" disabled={busy || !agree} aria-busy={busy} className="w-full rounded-xl bg-accent px-5 py-4 text-[16px] font-bold text-white disabled:opacity-50">{busy ? "접수 중…" : "지원서 보내기"}</button>
    </form>
  );
}
