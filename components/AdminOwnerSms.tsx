"use client";
import { useState } from "react";
import type { Post } from "@/lib/types";
import { Sheet, api, useAdminMember } from "./ui";

type Data = { phone: string; contact: string; contactType: string; code: string; joined: boolean; pending: number; warp: boolean; over: boolean; lastSent: string | null; text: string };
const dash = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
const shortDay = (s: string) => new Date(s).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" });
const quiet = () => {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false }));
  return h >= 21 || h < 8;
};

/** 글 상세의 관리자 버튼: 글쓴이에게 가입·신청 수락 안내 문자(번호·문구를 채워 휴대폰 문자 앱을 연다). */
export default function AdminOwnerSms({ post, toast }: { post: Post; toast: (m: string) => void }) {
  const admin = useAdminMember();
  const [d, setD] = useState<Data | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!admin || post.mine) return null;
  const load = async () => {
    setBusy(true);
    const r = await api<Data>("/api/admin/owner-sms", "POST", { post: post.id });
    setBusy(false);
    if (!r.ok) return toast(r.error);
    setText(r.data.text);
    setD(r.data);
  };
  const copy = () => {
    if (!navigator.clipboard) return toast("복사하지 못했어요.");
    navigator.clipboard.writeText(text).then(() => toast("문구를 복사했어요."), () => toast("복사하지 못했어요."));
  };
  const href = () => `sms:${d!.phone}${/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(text)}`;
  return (
    <>
      <button type="button" data-block-id="B625" data-block-name="관리자 글쓴이에게 문자" aria-busy={busy} disabled={busy} onClick={load}
        className="min-h-[48px] w-full rounded-2xl bg-brand px-4 py-3 text-[15px] font-bold text-white">
        관리자 · 글쓴이에게 문자
      </button>
      {d && (
        <Sheet title="글쓴이에게 문자" onClose={() => setD(null)} blockId="S494">
          <div className="space-y-3">
            <p className="flex flex-wrap items-center gap-1.5 text-[14px]">
              <b>{d.code || "글쓴이"}</b>
              <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${d.joined ? "bg-mintSoft text-mint" : "bg-warnSoft text-warn"}`}>{d.joined ? "가입 완료" : "가입 미완료"}</span>
              <span className="rounded-full bg-bg px-2 py-0.5 text-[12px] text-sub">{d.warp ? "워프 회원" : "직접 가입"}</span>
              <span className={`rounded-full px-2 py-0.5 text-[12px] ${d.pending ? "bg-accentSoft font-semibold text-accent" : "bg-bg text-sub"}`}>{d.pending ? `수락 대기 ${d.pending}건` : "대기 신청 없음"}</span>
            </p>
            {d.over && <p className="rounded-xl bg-warnSoft px-3 py-2 text-[13px] font-semibold text-warn">이미 끝났거나 마감된 글이에요. 보내기 전에 확인해 주세요.</p>}
            {!d.phone && !d.contact && <p className="rounded-xl bg-bg px-3 py-3 text-[14px]">등록된 휴대폰 번호와 비상 연락처가 없어서 문자를 보낼 수 없어요.</p>}
            {!d.phone && d.contact && (
              <p className="rounded-xl bg-bg px-3 py-3 text-[14px]">휴대폰 번호가 없어요. 아래 문구를 복사해 비상 연락처로 보내 주세요.<br /><b className="select-all">{d.contact}</b>{d.contactType && <span className="text-sub"> ({d.contactType})</span>}</p>
            )}
            {d.phone && <p className="text-[14px]">받는 번호 <a href={`tel:${d.phone}`} className="num font-semibold text-accent underline">{dash(d.phone)}</a>{d.lastSent && <span className="text-sub"> · 지난 문자 링크 {shortDay(d.lastSent)}</span>}</p>}
            {d.text && (
              <>
                <textarea data-block-id="F500" data-block-name="글쓴이 문자 문구" aria-label="보낼 문구" className="h-56 w-full rounded-xl border border-line bg-white p-3 text-[14px]" maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} />
                {quiet() && <p className="text-[12px] font-semibold text-warn">지금은 밤 9시~아침 8시예요. 문자는 아침 8시 뒤에 보내 주세요.</p>}
                {d.phone && <a data-block-id="B626" data-block-name="문자 앱 열기" href={href()} className="block rounded-xl bg-brand py-3.5 text-center text-[16px] font-bold text-white">문자 앱 열기</a>}
                <button type="button" data-block-id="B627" data-block-name="문구 복사" onClick={copy} className="w-full rounded-xl border border-line bg-white py-3 font-semibold">문구 복사</button>
                <p className="text-[12px] text-sub">{d.joined ? "링크를 누르면 이 글이 열려요(로그인 필요)." : "링크에서 비밀번호를 정하면 가입이 끝나고 바로 이 글이 열려요."} 링크는 14일 동안 쓸 수 있어요. 관리자만 보이고 열람은 기록돼요.</p>
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
