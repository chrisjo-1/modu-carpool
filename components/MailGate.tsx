"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@/lib/types";
import { isDaumMail } from "@/lib/kakaoMailShape";
import { Sheet, api, btnGhost, btnPrimary, useLang, useT } from "./ui";
import { creditText } from "./Credits";

const SEEN = "modu.mail.gate";
export const MAIL_GO = "modu.mailchange.go";

/**
 * 다음·한메일 회원에게 로그인 메일을 바꾸라고 안내하는 창(접속마다 한 번, 2026-12-14 사용자 지시 '꼭 변경하도록 유도').
 * 이 주소들은 알림·인증 메일이 잘 닿지 않는다. [메일 바꾸기]는 내 정보 탭에서 바꾸는 창을 바로 연다.
 */
export default function MailGate({ user, onGo }: { user: User; onGo: () => void }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [bonus, setBonus] = useState(0);
  const need = isDaumMail(user.email);
  useEffect(() => {
    if (!need) { setOpen(false); return; }
    try { if (sessionStorage.getItem(SEEN)) return; } catch { /* 저장소를 못 쓰면 매번 안내 */ }
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryOpen = () => {
      if (!alive) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') && tries++ < 30) { timer = setTimeout(tryOpen, 2000); return; }
      if (tries > 30) return;
      try { sessionStorage.setItem(SEEN, "1"); } catch { /* 무시 */ }
      setOpen(true);
      api<{ rules?: { kakaomail?: number } }>("/api/credits").then((r) => r.ok && setBonus(r.data.rules?.kakaomail ?? 0));
    };
    timer = setTimeout(tryOpen, 4000);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [need, user.id]);
  if (!open || !need) return null;
  const go = () => {
    setOpen(false);
    try { sessionStorage.setItem(MAIL_GO, "1"); } catch { /* 무시 */ }
    onGo();
    window.dispatchEvent(new Event("modu:change-email"));
  };
  return createPortal(
    <div className="relative z-[60]">
      <Sheet title={t("로그인 메일을 바꿔 주세요")} onClose={() => setOpen(false)} blockId="S449">
        <div className="space-y-3">
          <p data-block-id="C494" data-block-name="다음·한메일 변경 안내" className="text-[15px] leading-relaxed text-ink">
            {t("다음·한메일은 카풀 신청·채팅 알림 메일이 잘 닿지 않아요. 중요한 알림을 놓치지 않도록 다른 메일로 바꿔 주세요.")}
          </p>
          <p className="rounded-xl bg-[#E8F7EE] px-4 py-3 text-[14px] leading-relaxed text-[#14532D]">
            <b>{t("카카오메일(@kakao.com)로 바꾸면")}{bonus > 0 ? ` +${creditText(bonus, lang)} ${t("크레딧")}` : ""}</b> {t("을 드리고, 새 메일이 오면 카카오톡으로 알려 줘요.")}
          </p>
          <button type="button" data-block-id="B572" data-block-name="메일 바꾸러 가기" onClick={go} className={`${btnPrimary} w-full`}>{t("메일 바꾸기")}</button>
          <button type="button" data-block-id="B573" data-block-name="메일 변경 안내 나중에" onClick={() => setOpen(false)} className={`${btnGhost} w-full`}>{t("나중에")}</button>
        </div>
      </Sheet>
    </div>,
    document.body,
  );
}
