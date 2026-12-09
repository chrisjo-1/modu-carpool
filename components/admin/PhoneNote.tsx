"use client";
import { useEffect, useState } from "react";

export type NoteInfo = { reason: "invalid" | "nosend" | "other"; memo: string; blocked: boolean; at: string };

export const REASON_LABEL: Record<string, string> = { invalid: "유효하지 않은 번호", nosend: "다시 보내지 말 것", other: "기타" };

/** 목록 줄에 붙이는 작은 표시: 제외 여부 + 사유 + 메모 */
export function NoteBadge({ note }: { note?: NoteInfo | null }) {
  if (!note) return null;
  return (
    <span data-block-id="C487" data-block-name="문자 제외·메모 표시"
      className={`inline-block max-w-full rounded-md px-2 py-0.5 text-[11px] font-semibold ${note.blocked ? "bg-warn/10 text-warn" : "bg-bg text-sub"}`}>
      {note.blocked ? "문자 제외" : "메모"} · {REASON_LABEL[note.reason]}{note.memo ? ` · ${note.memo}` : ""}
    </span>
  );
}

const call = (b: Record<string, unknown>) =>
  fetch("/api/admin/phone-notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({ error: "실패했어요." })) }));

/**
 * 문자 제외·메모 버튼(2026-12-09 사용자 지시). 유효하지 않은 번호·다시 보내지 말아야 할 번호에 사유와 메모를 남기고,
 * '문자 제외'를 켜면 문자를 보내는 모든 화면(개인정보 문자·휴대폰 번호·같은 길 연락처·신청 문자·알림톡)에서 그 번호를 막는다.
 */
export default function PhoneNote({ warpId, userId, note, onChanged }: { warpId?: string; userId?: string; note?: NoteInfo | null; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<NoteInfo["reason"]>(note?.reason ?? "invalid");
  const [memo, setMemo] = useState(note?.memo ?? "");
  const [blocked, setBlocked] = useState(note ? note.blocked : true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    setBusy(true);
    setErr("");
    const r = await call({ action: "set", warpId, userId, reason, memo, blocked });
    setBusy(false);
    if (!r.ok) return setErr(String(r.j.error ?? "실패했어요."));
    setOpen(false);
    onChanged();
  };
  const clear = async () => {
    setBusy(true);
    setErr("");
    const r = await call({ action: "clear", warpId, userId });
    setBusy(false);
    if (!r.ok) return setErr(String(r.j.error ?? "실패했어요."));
    setOpen(false);
    onChanged();
  };

  return (
    <span className="inline-block">
      <button type="button" data-block-id="B560" data-block-name="메모·제외" onClick={() => setOpen((v) => !v)}
        className="rounded-md border border-line bg-white px-2 py-1 text-xs font-semibold text-sub">{note ? "메모·제외 수정" : "메모·제외"}</button>
      {open && (
        <span data-block-id="C488" data-block-name="문자 제외·메모 입력" className="mt-2 block w-full min-w-[250px] rounded-xl border border-line bg-white p-3 text-left shadow-sm">
          <span className="flex flex-wrap gap-1.5">
            {(["invalid", "nosend", "other"] as const).map((r) => (
              <button key={r} type="button" onClick={() => { setReason(r); if (r !== "other") setBlocked(true); }}
                className={`rounded-full px-2.5 py-1 text-xs ${reason === r ? "bg-brand font-semibold text-white" : "bg-bg text-sub"}`}>{REASON_LABEL[r]}</button>
            ))}
          </span>
          <input data-block-id="F470" data-block-name="문자 제외 메모" value={memo} maxLength={200} onChange={(e) => setMemo(e.target.value)}
            placeholder={reason === "other" ? "메모(필수) 예: 본인이 원치 않는다고 연락 옴" : "메모(선택) 예: 없는 번호, 통화 중 항의"}
            className="mt-2 w-full rounded-lg border border-line px-2.5 py-2 text-[16px]" />
          <label className="mt-2 flex items-start gap-2 text-xs text-ink">
            <input type="checkbox" checked={blocked} onChange={(e) => setBlocked(e.target.checked)} className="mt-0.5" />
            <span>문자 제외 — 문자를 보내는 모든 화면에서 이 번호를 막아요(번호 보기·문자 앱 열기·자동 발송·알림톡)</span>
          </label>
          {err && <span className="mt-2 block text-xs text-warn">{err}</span>}
          <span className="mt-2 flex gap-2">
            <button type="button" data-block-id="B561" data-block-name="메모·제외 저장" disabled={busy} onClick={save}
              className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : "저장"}</button>
            {note && <button type="button" data-block-id="B562" data-block-name="메모·제외 풀기" disabled={busy} onClick={clear}
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-sub disabled:opacity-60">메모 지우기·제외 풀기</button>}
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-line px-3 py-1.5 text-xs text-sub">닫기</button>
          </span>
        </span>
      )}
    </span>
  );
}

type ListRow = NoteInfo & { k: string; tail: string; warpId: string; by: string };

/**
 * 메모·제외한 번호 전체 목록(2026-12-09 사용자 지시). 문자를 보내는 모든 화면이 같은 표를 보므로 여기서 한 번에 확인하고 풀 수 있다.
 * 번호는 끝 4자리만 보인다. `refresh`가 바뀌면 다시 불러온다.
 */
export function NoteList({ refresh = 0, onChanged }: { refresh?: number; onChanged?: () => void }) {
  const [rows, setRows] = useState<ListRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/admin/phone-notes").then((r) => r.json()).then((j) => { if (live && Array.isArray(j.rows)) setRows(j.rows); }).catch(() => {});
    return () => { live = false; };
  }, [refresh, n]);

  const clear = async (k: string) => {
    const r = await call({ action: "clear", k });
    if (!r.ok) return setMsg(String(r.j.error ?? "실패했어요."));
    setMsg("풀었어요.");
    setN((v) => v + 1);
    onChanged?.();
  };
  const blocked = rows?.filter((x) => x.blocked).length ?? 0;

  return (
    <section data-block-id="C489" data-block-name="메모·제외한 번호 목록" className="rounded-xl border border-line bg-white p-3">
      <button type="button" data-block-id="B563" data-block-name="메모·제외 목록 펼치기" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-left text-sm font-semibold">
        <span>메모·제외한 번호 {rows ? `${rows.length}건 (문자 제외 ${blocked})` : ""}</span>
        <span className="text-xs text-sub">{open ? "접기" : "보기"}</span>
      </button>
      <p className="mt-1 text-xs text-sub">유효하지 않거나 다시 보내지 말아야 할 번호예요. 제외한 번호는 문자를 보내는 모든 화면에서 막혀요.</p>
      {open && (
        <div className="mt-2 divide-y divide-line">
          {rows?.length === 0 && <p className="py-2 text-xs text-sub">아직 없어요.</p>}
          {rows?.map((x) => (
            <div key={x.k} className="flex flex-wrap items-center gap-2 py-2 text-xs">
              <span className="num font-semibold">{x.warpId || "앱 회원"}{x.tail ? ` ···${x.tail}` : ""}</span>
              <NoteBadge note={x} />
              <span className="text-sub">{new Date(x.at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}{x.by ? ` · ${x.by.split("@")[0]}` : ""}</span>
              <button type="button" onClick={() => clear(x.k)} className="ml-auto rounded-md border border-line px-2 py-1 text-xs font-semibold text-sub">풀기</button>
            </div>
          ))}
          {msg && <p className="pt-2 text-xs text-sub">{msg}</p>}
        </div>
      )}
    </section>
  );
}
