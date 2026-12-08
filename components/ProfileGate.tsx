"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@/lib/types";
import { Sheet, btnGhost, btnPrimary, useT } from "./ui";

const SEEN = "modu.profile.gate";

/** 프로필 필수 칸(연락 방법·아이디·성별·역할)이 비어 있는 항목 이름 */
export function missingProfile(user: User): string[] {
  const out: string[] = [];
  if (!user.contactType || !user.contact) out.push("비상연락망(연락 방법·아이디)");
  if (!user.gender) out.push("성별");
  if (!user.rolePref) out.push("역할(운전자·탑승자)");
  return out;
}

/**
 * 앱을 열 때 필수 프로필 칸이 비어 있으면 한 번 안내하는 창(접속마다, 2026-12-08 사용자 지시).
 * [입력하러 가기]는 내 정보 탭으로 보내고(프로필 수정 칸은 비어 있으면 자동으로 펼쳐짐), [나중에]는 이번 접속에서만 닫는다.
 */
export default function ProfileGate({ user, onGo }: { user: User; onGo: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const missing = missingProfile(user);
  const need = missing.length > 0;
  useEffect(() => {
    if (!need) { setOpen(false); return; }
    try { if (sessionStorage.getItem(SEEN)) return; } catch { /* 저장소를 못 쓰면 매번 안내 */ }
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // 다른 창(가입 단계·동의·공지 등)이 열려 있으면 닫힐 때까지 기다린다(최대 1분)
    const tryOpen = () => {
      if (!alive) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') && tries++ < 30) { timer = setTimeout(tryOpen, 2000); return; }
      if (tries > 30) return;
      try { sessionStorage.setItem(SEEN, "1"); } catch { /* 무시 */ }
      setOpen(true);
    };
    timer = setTimeout(tryOpen, 2500);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [need, user.id]);
  if (!open || !need) return null;
  return createPortal(
    <div className="relative z-[60]">
      <Sheet title={t("프로필을 마저 채워 주세요")} onClose={() => setOpen(false)} blockId="S446">
        <div className="space-y-3">
          <p data-block-id="C482" data-block-name="프로필 필수 칸 안내" className="text-[15px] text-ink">
            {t("아래 필수 항목이 비어 있어요. 채워 두면 카풀 신청·수락과 연락이 훨씬 빨라져요.")}
          </p>
          <ul className="space-y-1 rounded-xl bg-bg p-3 text-[14px] font-semibold text-ink">
            {missing.map((m) => <li key={m}>· {t(m)}</li>)}
          </ul>
          <p className="text-[13px] text-sub">{t("비상연락망은 카풀이 수락된 상대에게만 보이고, 답이 늦을 때 신청자에게 알려 주는 용도로도 쓰여요.")}</p>
          <button type="button" data-block-id="B546" data-block-name="프로필 입력하러 가기" onClick={() => { setOpen(false); onGo(); }} className={`${btnPrimary} w-full`}>{t("입력하러 가기")}</button>
          <button type="button" data-block-id="B547" data-block-name="프로필 안내 나중에" onClick={() => setOpen(false)} className={`${btnGhost} w-full`}>{t("나중에")}</button>
        </div>
      </Sheet>
    </div>,
    document.body,
  );
}
