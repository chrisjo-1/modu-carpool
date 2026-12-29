"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Card, Sheet, api, btnGhost, btnRole, field, shake, useT } from "./ui";

/**
 * 쪽지(2026-11-29 사용자 지시): 신청·채팅을 할 수 없을 때도 글쓴이에게 첫 연락. 1통에 크레딧(기본 500),
 * 7일 동안 답이 없으면 절반 환불, 하루 5통, 크레딧이 모자라면 못 보냄. 받는 사람이 답장하면 무료 채팅으로 이어진다.
 * NoteSend = 글 상세에서 여는 쓰기 창, NoteBox = 채팅 탭 위 받은·보낸 쪽지. 둘 다 Home·Chat에서 dynamic으로 불러온다.
 */
type Info = { cost: number; credits: number; today: number; limit: number };
type Item = { id: string; postId: string | null; route: string; body: string; status: "sent" | "replied" | "declined" | "expired"; cost: number; refunded: number; at: number; other: string; requestId: string | null };
const won = (n: number) => n.toLocaleString("ko-KR");

export function NoteSend({ postId, toName, route, senderRole, onClose, toast }: { postId: string; toName: string; route: string; senderRole: "driver" | "rider"; onClose: () => void; toast: (m: string) => void }) {
  const t = useT();
  const [info, setInfo] = useState<Info | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Info>("/api/notes?info=1").then((r) => r.ok && setInfo(r.data));
  }, []);
  const short = info != null && info.credits < info.cost;
  const full = info != null && info.today >= info.limit;
  const send = async () => {
    if (text.trim().length < 2) return toast(t("쪽지 내용을 적어 주세요."));
    setBusy(true);
    const r = await api<{ cost: number }>("/api/notes", "POST", { action: "send", postId, body: text });
    setBusy(false);
    if (!r.ok) {
      shake(document.querySelector('[data-block-id="B527"]'));
      return toast(t(r.error));
    }
    toast(`${t("쪽지를 보냈어요.")} −${won(r.data.cost)} ${t("크레딧")}`);
    onClose();
  };
  return createPortal(
    <Sheet title={t("쪽지 보내기")} blockId="S444" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-[14px] text-sub">
          <b className="text-ink">{toName}</b>{t("님에게")} · {route}
        </p>
        <textarea data-block-id="F461" className={field} rows={4} maxLength={300} autoFocus placeholder={t("예: 같은 길로 출퇴근해요. 다음에 함께 가실래요?")} value={text} onChange={(e) => setText(e.target.value)} />
        <ul data-block-id="C466" data-block-name="쪽지 안내" className="space-y-1 rounded-xl bg-bg px-4 py-3 text-[13px] leading-relaxed text-sub">
          <li>· {t("쪽지 1통에")} <b className="text-ink">{won(info?.cost ?? 500)} {t("크레딧")}</b>{t("이 쓰여요.")} {info && <>({t("내 잔액")} {won(info.credits)})</>}</li>
          <li>· {t("상대에게 앱 알림과 메일로 쪽지 내용을 보내 드려요. 메일 알림을 끈 회원은 앱 알림만 가요.")}</li>
          <li>· {t("상대가 답장하면 그때부터는 무료로 대화해요.")}</li>
          <li>· {t("7일 동안 답이 없으면 절반을 돌려드려요.")}</li>
          <li>· {t("하루")} {info?.limit ?? 5}{t("통까지 보낼 수 있어요.")} {info && <>({t("오늘")} {info.today}{t("통")})</>}</li>
        </ul>
        {short && <p className="text-[13px] font-semibold text-warn">{t("크레딧이 부족해 지금은 보낼 수 없어요.")}</p>}
        {full && !short && <p className="text-[13px] font-semibold text-warn">{t("오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.")}</p>}
        <button type="button" data-block-id="B527" data-block-name="쪽지 보내기 확인" aria-busy={busy} disabled={busy || short || full} className={btnRole(senderRole)} onClick={send}>
          {t("쪽지 보내기")} ({won(info?.cost ?? 500)} {t("크레딧")})
        </button>
      </div>
    </Sheet>,
    document.body,
  );
}

/** 채팅 탭 위: 받은 쪽지(답장하기·거절) + 보낸 쪽지 상태. 쪽지가 없으면 아무것도 그리지 않는다. */
export function NoteBox({ toast, onReplied }: { toast: (m: string) => void; onReplied: (requestId: string) => void }) {
  const t = useT();
  const [data, setData] = useState<{ received: Item[]; sent: Item[] } | null>(null);
  const [busy, setBusy] = useState("");
  const load = () => api<{ received: Item[]; sent: Item[] }>("/api/notes").then((r) => r.ok && setData(r.data));
  useEffect(() => {
    load();
  }, []);
  if (!data || (!data.received.length && !data.sent.length)) return null;
  const answer = async (it: Item, action: "reply" | "decline") => {
    if (action === "decline" && !window.confirm(t("이 쪽지를 거절할까요? 이 회원은 다시 쪽지를 보낼 수 없어요."))) return;
    setBusy(it.id + action);
    const r = await api<{ requestId?: string }>("/api/notes", "POST", { action, id: it.id });
    setBusy("");
    if (!r.ok) return toast(t(r.error));
    load();
    if (action === "reply" && r.data.requestId) onReplied(r.data.requestId);
    else toast(t("쪽지를 거절했어요."));
  };
  const state = (it: Item) =>
    it.status === "sent" ? t("답을 기다리는 중") : it.status === "replied" ? t("답장 받음 · 대화방이 열렸어요") : it.status === "declined" ? t("상대가 거절했어요") : `${t("7일 무응답 · 환불")} +${won(it.refunded)}`;
  return (
    <Card data-block-id="C467" data-block-name="쪽지함" className="space-y-3 px-5 py-4">
      {data.received.length > 0 && (
        <div className="space-y-2">
          <p className="text-[15px] font-bold">{t("받은 쪽지")} <span className="text-accent">{data.received.length}</span></p>
          {data.received.map((it) => (
            <div key={it.id} className="space-y-2 rounded-xl border border-line bg-white p-3">
              <p className="text-[13px] text-sub"><b className="text-ink">{it.other}</b> · {it.route}</p>
              <p className="whitespace-pre-wrap text-[15px]">{it.body}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" data-block-id="B528" data-block-name="쪽지 답장하기" aria-busy={busy === it.id + "reply"} disabled={!!busy} className="rounded-xl bg-accent py-2.5 text-[14px] font-semibold text-white" onClick={() => answer(it, "reply")}>{t("답장하기 · 대화 열기")}</button>
                <button type="button" data-block-id="B529" data-block-name="쪽지 거절" aria-busy={busy === it.id + "decline"} disabled={!!busy} className={`${btnGhost} py-2.5 text-[14px]`} onClick={() => answer(it, "decline")}>{t("거절")}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {data.sent.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-[14px] font-semibold text-sub">{t("보낸 쪽지")} {data.sent.length}</summary>
          <ul className="mt-2 space-y-2">
            {data.sent.map((it) => (
              <li key={it.id} className="rounded-xl bg-bg px-3 py-2 text-[13px]">
                <p className="text-sub"><b className="text-ink">{it.other}</b> · {it.route}</p>
                <p className="truncate">{it.body}</p>
                <p className={it.status === "replied" ? "font-semibold text-mint" : "text-sub"}>
                  {state(it)}
                  {it.status === "replied" && it.requestId && (
                    <button type="button" className="ml-2 min-h-0 underline" onClick={() => onReplied(it.requestId as string)}>{t("대화하기")}</button>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
