"use client";
import { useEffect, useState } from "react";
import { SITE_URL } from "@/lib/site";
import { api, btnGhost, btnPrimary, field, useT } from "./ui";

type Status = { code: string; invited: boolean; canEnter: boolean; windowDays: number; count: number; earned: number; maxRewards: number; rewardInviter: number; rewardInvited: number };

/** 친구 초대: 내 초대코드 공유 + 가입 뒤 초대코드 입력(한 번만) (2026-12-13) */
export default function InviteCard({ toast, onCredit }: { toast: (m: string) => void; onCredit?: () => void }) {
  const t = useT();
  const [s, setS] = useState<Status | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<Status>("/api/invite").then((r) => r.ok && setS(r.data));
  }, []);
  if (!s) return <p className="py-2 text-[14px] text-sub">{t("불러오는 중…")}</p>;

  const link = `${SITE_URL}/?invite=${s.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.code);
      toast(t("초대코드를 복사했어요."));
    } catch {
      toast(t("코드를 길게 눌러 복사해 주세요."));
    }
  };
  const share = async () => {
    const text = `${t("모두의카풀 같이 써요! 가입할 때 초대코드")} ${s.code} ${t("를 넣으면 크레딧을 드려요.")}`;
    try {
      if (navigator.share) await navigator.share({ title: t("모두의카풀"), text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        toast(t("초대 링크를 복사했어요."));
      }
    } catch {
      /* 공유 취소 */
    }
  };
  const enter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setErr("");
    const r = await api<{ reward: number; status: Status }>("/api/invite", "POST", { code: code.trim() });
    setBusy(false);
    if (!r.ok) return setErr(t(r.error));
    setS(r.data.status);
    setCode("");
    toast(`${t("초대코드를 적용했어요.")}${r.data.reward ? ` +${r.data.reward.toLocaleString("ko-KR")} ${t("크레딧")}` : ""}`);
    onCredit?.();
  };

  return (
    <div data-block-id="C490" data-block-name="친구 초대" className="space-y-3">
      <div className="space-y-1 rounded-2xl bg-bg px-4 py-3 text-center">
        <p className="text-[12px] text-sub">{t("내 초대코드")}</p>
        <p className="num select-all text-[28px] font-bold tracking-[0.2em] text-ink">{s.code}</p>
        <p className="text-[13px] text-sub">
          {t("친구가 이 코드로 가입하면 서로")} {s.rewardInviter.toLocaleString("ko-KR")}/{s.rewardInvited.toLocaleString("ko-KR")} {t("크레딧")}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" data-block-id="B564" data-block-name="초대코드 복사" className={btnGhost} onClick={copy}>{t("코드 복사")}</button>
        <button type="button" data-block-id="B565" data-block-name="초대 링크 공유" className={btnPrimary} onClick={share}>{t("링크 공유")}</button>
      </div>
      <p className="text-center text-[13px] text-sub">
        {t("초대한 친구")} <b className="num text-ink">{s.count}</b>{t("명")} · {t("받은 크레딧")} <b className="num text-ink">{s.earned.toLocaleString("ko-KR")}</b>
        {s.count >= s.maxRewards && ` · ${t("보상은 최대")} ${s.maxRewards}${t("명까지예요.")}`}
      </p>
      {s.canEnter ? (
        <form onSubmit={enter} className="space-y-2 border-t border-line pt-3">
          <label className="block text-sm text-sub">
            {t("친구에게 받은 초대코드가 있나요?")}
            <input data-block-id="F473" className={`${field} mt-1 uppercase`} value={code} maxLength={12} autoCapitalize="characters" autoComplete="off" placeholder={t("6자리 코드")} onChange={(e) => setCode(e.target.value)} />
          </label>
          <p className="text-[12px] text-sub">{t("가입 후")} {s.windowDays}{t("일 안에 한 번만 입력할 수 있어요.")}</p>
          {err && <p role="alert" className="text-[14px] text-warn">{err}</p>}
          <button data-block-id="B566" data-block-name="초대코드 입력" aria-busy={busy} disabled={busy || !code.trim()} className={btnPrimary}>{t("초대코드 입력하기")}</button>
        </form>
      ) : s.invited ? (
        <p className="border-t border-line pt-3 text-center text-[13px] text-sub">{t("초대코드를 이미 입력했어요.")}</p>
      ) : null}
    </div>
  );
}
