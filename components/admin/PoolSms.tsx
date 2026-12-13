"use client";
import { useEffect, useState } from "react";

export type PoolSmsTarget = {
  label: string;
  warpId: string;
  userId: string | null;
  /** 이 회원 자신의 지점(본인 글을 열 링크용) */
  self?: { kind: "warp" | "post"; ref: string };
  mode: "pair" | "group" | "workplace" | "self";
  /** pair: 상대 지점 */
  other?: { kind: "warp" | "post"; ref: string };
  chance?: number;
  count?: number;
};
type Res = { phone: string; text: string; link: string; opensPost: boolean; lastSent: string | null };

/** 정보통신망법: 밤 9시~아침 8시에는 광고성 문자를 보내지 않는다(정보성이어도 피함) */
const quiet = () => {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false }));
  return h >= 21 || h < 8;
};
const dash = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
const day = (s: string) => new Date(s).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" });

/**
 * 관리자 > 정기 매칭 [문자](S471, 2026-12-13 사용자 지시). 앱 안 관리자 창(C456)과 같은 방식:
 * 서버가 회원별 14일 링크가 담긴 문구를 만들고, 관리자가 고친 뒤 [문자 앱 열기]로 휴대폰 문자 앱에서 직접 보낸다.
 * 이 창은 문자를 보내지 않는다. 열 때 전화번호 열람 기록이 남는다.
 */
export default function PoolSms({ target, onClose }: { target: PoolSmsTarget; onClose: () => void }) {
  const [d, setD] = useState<Res | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let off = false;
    fetch("/api/admin/warp-pools", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "sms", warpId: target.warpId, userId: target.userId, self: target.self, mode: target.mode, other: target.other, chance: target.chance, count: target.count }),
    }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (off) return;
      if (!r.ok) return setErr(j.error ?? "문구를 만들지 못했어요.");
      setD(j);
      setText(j.text ?? "");
    }, () => !off && setErr("문구를 만들지 못했어요."));
    return () => { off = true; };
  }, [target]);

  const smsHref = (phone: string, body: string) => {
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    return `sms:${phone}${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div data-block-id="S471" data-block-name="정기 매칭 문자" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold">이 회원에게 문자</h3>
        <p className="mt-1 text-sm text-sub">{target.label}</p>
        {!d && !err && <p className="py-6 text-center text-sub">문구 만드는 중…</p>}
        {err && <p className="mt-3 rounded-xl bg-warnSoft px-3 py-2 text-sm font-semibold text-warn">{err}</p>}
        {d && (
          <div data-block-id="C501" data-block-name="문자 문구" className="mt-3 space-y-2">
            <p className="text-sm">
              받는 번호 <a href={`tel:${d.phone}`} className="num font-semibold text-accent underline">{dash(d.phone)}</a>
              {d.lastSent && <span className="text-sub"> · 지난 문자 링크 {day(d.lastSent)}</span>}
            </p>
            <textarea data-block-id="F471" data-block-name="문자 문구 고치기" className="h-48 w-full rounded-xl border border-line bg-white p-3 text-[14px]" maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} />
            {quiet() && <p className="text-[12px] font-semibold text-warn">지금은 밤 9시~아침 8시예요. 문자는 아침 8시 뒤에 보내 주세요.</p>}
            <div className="flex flex-wrap gap-2">
              <a data-block-id="B564" data-block-name="문자 앱 열기" href={smsHref(d.phone, text)} className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white">문자 앱 열기</a>
              <button data-block-id="B565" data-block-name="문자 문구 복사" type="button" className="min-h-0 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold"
                onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied("문구를 복사했어요."), () => setCopied("복사하지 못했어요."))}>문구 복사</button>
            </div>
            {copied && <p className="text-[12px] text-sub">{copied}</p>}
            <p className="text-[12px] text-sub">
              링크는 14일 동안 쓸 수 있어요. 가입을 안 마친 분은 링크로 비밀번호를 정하면 {d.opensPost ? "바로 상대 카풀 글이 열려요." : "모두의카풀 첫 화면이 열려요(상대가 아직 글로 올라가지 않았어요)."}
              {" "}휴대폰(또는 문자 앱이 있는 PC)에서 열어야 보낼 수 있어요.
            </p>
          </div>
        )}
        <p className="mt-3 text-[12px] text-sub">관리자만 보이는 화면이에요. 문자 문구를 만들 때 전화번호 열람이 기록돼요. 연락 금지·워프 탈퇴 회원에게는 만들지 않아요.</p>
        <button data-block-id="B566" data-block-name="문자 창 닫기" className="mt-4 min-h-0 w-full rounded-xl border border-line bg-white py-3 font-semibold" onClick={onClose}>닫기</button>
      </div>
    </div>
  );
}
