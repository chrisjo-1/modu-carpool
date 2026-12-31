"use client";
import { useEffect, useState } from "react";

type Res = { phone: string; text: string; route: string };
const dash = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
const quiet = () => {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false }));
  return h >= 21 || h < 8;
};

/** 관리자 메일 → 글쓴이에게 문자(S493). 주소에는 신청 번호만 있고, 번호·문구는 관리자로 로그인한 기기에서만 받는다. 문자는 이 화면이 보내지 않는다. */
export default function RequestSms({ id }: { id: string }) {
  const [d, setD] = useState<Res | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [login, setLogin] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let off = false;
    fetch("/api/admin/requests", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "sms", id }) })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (off) return;
        if (r.status === 401) return setLogin(true);
        if (!r.ok) return setErr(j.error ?? "문구를 만들지 못했어요.");
        if (!j.phone) return setErr("문자를 보낼 수 있는 휴대폰 번호가 없어요.");
        setD(j);
        setText(j.text);
      })
      .catch(() => !off && setErr("불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
    return () => { off = true; };
  }, [id]);

  const copy = () => {
    if (!navigator.clipboard) return setNote("복사하지 못했어요. 문구를 길게 눌러 복사해 주세요.");
    navigator.clipboard.writeText(text).then(() => setNote("문구를 복사했어요."), () => setNote("복사하지 못했어요. 문구를 길게 눌러 복사해 주세요."));
  };
  const href = () => `sms:${d!.phone}${/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(text)}`;

  return (
    <main data-block-id="S493" data-block-name="글쓴이에게 문자" className="mx-auto min-h-[var(--vh100)] w-full max-w-md bg-bg p-4">
      <div className="rounded-2xl bg-white p-5 shadow-card">
        <h1 className="text-lg font-bold">글쓴이에게 문자</h1>
        {!d && !err && !login && <p className="py-6 text-center text-sub">문구 만드는 중…</p>}
        {login && (
          <div className="mt-3 space-y-3">
            <p className="text-[15px]">관리자 로그인이 필요해요. 로그인한 뒤 메일의 버튼을 다시 눌러 주세요.</p>
            <a data-block-id="B622" data-block-name="관리자 로그인하러 가기" href="/admin" className="block rounded-xl bg-accent py-3 text-center font-bold text-white">관리자 로그인</a>
          </div>
        )}
        {err && (
          <div className="mt-3 space-y-3">
            <p role="alert" className="rounded-xl bg-warnSoft px-3 py-2 font-semibold text-warn">{err}</p>
            <a href="/admin" className="block rounded-xl border border-line py-3 text-center font-semibold">관리자 화면으로</a>
          </div>
        )}
        {d && (
          <div data-block-id="C528" data-block-name="글쓴이 문자 문구" className="mt-2 space-y-3">
            <p className="text-[14px] text-sub">{d.route}</p>
            <p>받는 번호 <a href={`tel:${d.phone}`} className="num font-semibold text-accent underline">{dash(d.phone)}</a></p>
            {quiet() && <p className="text-[13px] font-semibold text-warn">지금은 밤 9시~아침 8시예요. 문자는 아침 8시 뒤에 보내 주세요.</p>}
            <a data-block-id="B623" data-block-name="문자 앱 열기" href={href()} className="block rounded-xl bg-accent py-3.5 text-center text-[16px] font-bold text-white">문자 앱 열기</a>
            <button type="button" data-block-id="B624" data-block-name="문구 복사" onClick={copy} className="w-full rounded-xl border border-line bg-white py-3 font-semibold">문구 복사</button>
            {note && <p role="status" className="text-[13px] text-sub">{note}</p>}
            <label className="block text-[13px] text-sub">보낼 문구 (고칠 수 있어요)
              <textarea data-block-id="F499" data-block-name="글쓴이 문자 문구 고치기" className="mt-1 h-64 w-full rounded-xl border border-line bg-white p-3 text-[14px] text-ink" maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <p className="text-[12px] text-sub">문자 앱에서 [보내기]를 눌러야 발송돼요. 전화번호 열람은 기록돼요.</p>
          </div>
        )}
      </div>
    </main>
  );
}
