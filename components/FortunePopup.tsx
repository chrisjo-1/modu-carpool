"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SIGNS, signOf } from "@/lib/fortune";
import { api, btnGhost, btnPrimary, field, useT } from "./ui";

const DAY = "modu.fortune.day";
const YEAR = "modu.fortune.year";
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
type F = { name: string; body: string; lucky: string };

/** 오늘의 운세 팝업(하루 한 번). 태어난 해는 이 기기에만 저장하고 서버로 보내지 않는다(띠 번호만 보냄). */
export default function FortunePopup() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState("");
  const [saved, setSaved] = useState<number | null>(null);
  const [f, setF] = useState<F | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    try { if (localStorage.getItem(DAY) === today()) return; } catch { /* 저장소를 못 쓰면 매번 */ }
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryOpen = () => {
      if (!alive) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') && tries++ < 60) { timer = setTimeout(tryOpen, 2000); return; }
      if (tries > 60) return;
      try { const y = Number(localStorage.getItem(YEAR)); if (y >= 1940 && y <= 2015) setSaved(y); } catch { /* 무시 */ }
      setOpen(true);
    };
    timer = setTimeout(tryOpen, 6000);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!open || saved === null) return;
    api<{ name: string; body: string; lucky: string }>(`/api/fortune?sign=${signOf(saved)}`).then((r) => {
      if (r.ok) setF(r.data); else setErr("운세를 불러오지 못했어요.");
    });
  }, [open, saved]);

  const close = () => {
    try { localStorage.setItem(DAY, today()); } catch { /* 무시 */ }
    setOpen(false);
  };
  const save = () => {
    const y = Math.round(Number(year));
    if (!(y >= 1940 && y <= 2015)) return setErr("태어난 해를 4자리로 입력해 주세요. (예: 1998)");
    try { localStorage.setItem(YEAR, String(y)); } catch { /* 무시 */ }
    setErr("");
    setSaved(y);
  };
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[64] grid place-items-center bg-ink/30 p-5" role="dialog" aria-modal="true" aria-labelledby="fortune-title">
      <div data-block-id="S448" data-block-name="오늘의 운세" className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-card">
        <div>
          <p className="text-[13px] font-semibold text-accent">{t("오늘의 운세")}</p>
          <h2 id="fortune-title" className="mt-1 text-xl font-bold leading-snug">{saved !== null ? `${SIGNS[signOf(saved)]}띠 · ${t("오늘 하루")}` : t("띠로 보는 오늘의 운세")}</h2>
        </div>
        {saved === null ? (
          <div className="space-y-2">
            <label className="block text-sm text-sub">{t("태어난 해")}
              <input data-block-id="F475" className={`${field} mt-1`} inputMode="numeric" maxLength={4} placeholder="1998" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} />
            </label>
            <p className="text-[12px] text-sub">{t("태어난 해는 이 휴대폰에만 저장되고 서버로 보내지 않아요.")}</p>
            {err && <p className="text-[13px] text-warn">{err}</p>}
            <button data-block-id="B568" className={btnPrimary} onClick={save}>{t("운세 보기")}</button>
          </div>
        ) : f ? (
          <div className="space-y-2">
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{f.body}</p>
            {f.lucky && <p className="rounded-xl bg-bg px-3 py-2 text-[13px] text-sub">{t("행운")} · {f.lucky}</p>}
            <p className="text-[11px] text-sub">{t("재미로 보는 운세예요.")}</p>
          </div>
        ) : err ? (
          <p className="text-[14px] text-sub">{err}</p>
        ) : (
          <div className="h-20 animate-pulse rounded-2xl bg-bg" aria-hidden />
        )}
        <div className="flex gap-2">
          {saved !== null && <button data-block-id="B569" className={btnGhost} onClick={() => { try { localStorage.removeItem(YEAR); } catch { /* 무시 */ } setSaved(null); setF(null); }}>{t("띠 바꾸기")}</button>}
          <button data-block-id="B570" className={btnPrimary} onClick={close}>{t("확인")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
