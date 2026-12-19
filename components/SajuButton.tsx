"use client";
import { useEffect, useState } from "react";
import { useT } from "@/components/ui";

const KEY = "modu.saju.bubble";
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

/**
 * 홈 위쪽 [오늘의 사주 보기] 달 아이콘 버튼 + 말풍선(2026-12-19 사용자 지시 '달 아이콘이라 아무도 몰라 — 매일 첫 접속 때 말풍선으로 알림').
 * 말풍선은 하루에 한 번(이 기기), 1.2초 뒤 나타나 8초 동안 보이고, 누르면 사주 창을 연다.
 */
export default function SajuButton() {
  const t = useT();
  const [show, setShow] = useState(false);

  useEffect(() => {
    try { if (localStorage.getItem(KEY) === today()) return; } catch { /* 저장소를 못 쓰면 매번 */ }
    let hide: ReturnType<typeof setTimeout> | undefined;
    const open = setTimeout(() => {
      // 다른 창(사주 창 포함)이 떠 있으면 이번엔 건너뛴다
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      setShow(true);
      try { localStorage.setItem(KEY, today()); } catch { /* 무시 */ }
      hide = setTimeout(() => setShow(false), 8000);
    }, 1200);
    return () => { clearTimeout(open); if (hide) clearTimeout(hide); };
  }, []);

  const openSaju = () => { setShow(false); window.dispatchEvent(new Event("modu:saju")); };

  return (
    <span className="relative shrink-0">
      <button type="button" data-block-id="B575" data-block-name="오늘의 사주 보기" aria-label={t("오늘의 사주 보기")} onClick={openSaju} className="grid h-11 w-10 place-items-center rounded-full text-ink active:bg-bg">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /><path d="M17 3v3M15.5 4.5h3" /></svg>
      </button>
      {show && (
        <button type="button" data-block-id="B591" data-block-name="사주 말풍선" onClick={openSaju} role="note" aria-live="polite" className="fade-in absolute right-0 top-full z-20 mt-1 w-[210px] rounded-xl bg-saju px-3.5 py-2.5 text-left text-[14px] font-semibold leading-snug text-white shadow-card">
          <span aria-hidden className="absolute -top-1.5 right-3.5 h-3 w-3 rotate-45 bg-saju" />
          {t("오늘의 사주, 여기서 볼 수 있어요")}
          <span className="mt-0.5 block text-[12px] font-medium opacity-90">{t("눌러서 오늘·내일·주말 운세 보기")}</span>
        </button>
      )}
    </span>
  );
}
