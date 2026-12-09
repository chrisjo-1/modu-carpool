"use client";
import { useEffect, useState } from "react";
import PhoneNote, { NoteBadge, NoteList, type NoteInfo } from "./PhoneNote";

type Row = { warpId: string; newWarp: boolean; tail: string; state: string; seen: string | null; area: string; group: string; sentAt: string | null; note: NoteInfo | null };
type Count = { group: string; label: string; total: number; sent: number };
type Data = { counts: Count[]; total: number; page: number; pageSize: number; rows: Row[]; text: string };

const f = (v: number) => v.toLocaleString("ko-KR");
const day = (t: string) => new Date(t).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const dash = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
const quiet = () => {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false })) % 24;
  return h >= 21 || h < 8;
};
const smsHref = (phone: string, text: string) => `sms:${phone}${/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(text)}`;
const TEXT_KEY = "modu.leaveSmsText";
const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-sm ${on ? "bg-brand font-semibold text-white" : "bg-bg text-sub"}`;

/**
 * 개인정보 삭제·탈퇴 동의 안내 문자(2026-12-07 사용자 지시). 한 명씩 [문자 보내기] → 번호·회원별 링크를 받아
 * 문자 앱을 열고, 그 순간 '보냄'으로 남겨 같은 사람에게 두 번 보내지 않게 한다. 순서는 서울·경기·인천 → 지역 모름 → 그 밖.
 */
export default function LeaveSms() {
  const [group, setGroup] = useState("metro");
  const [sent, setSent] = useState("no");
  const [warp, setWarp] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [tpl, setTpl] = useState("");
  const [editTpl, setEditTpl] = useState(false);
  const [draft, setDraft] = useState<{ warpId: string; phone: string; text: string } | null>(null);
  const [again, setAgain] = useState<{ warpId: string; sentAt: string } | null>(null);
  const [note, setNote] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    setData(null);
    setErr("");
    fetch(`/api/admin/leave-sms?group=${group}&sent=${sent}&warp=${warp}&page=${page}`)
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        if (j.error) return setErr(j.error);
        setData(j);
        setTpl((cur) => {
          if (cur) return cur;
          try { return localStorage.getItem(TEXT_KEY) || j.text; } catch { return j.text; }
        });
      })
      .catch(() => live && setErr("불러오지 못했습니다."));
    return () => { live = false; };
  }, [group, sent, warp, page, reload]);

  const saveTpl = (v: string) => {
    setTpl(v);
    try { localStorage.setItem(TEXT_KEY, v); } catch { /* 저장 못 해도 이번 창에서는 쓴다 */ }
  };

  const prepare = async (warpId: string, force = false) => {
    setBusy(warpId);
    setNote("");
    setAgain(null);
    const r = await fetch("/api/admin/leave-sms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "prepare", warpId, again: force }) });
    const j = await r.json().catch(() => ({ error: "실패했어요." }));
    setBusy("");
    if (r.status === 409) return setAgain({ warpId, sentAt: j.sentAt });
    if (j.error) return setNote(j.error);
    setDraft({ warpId, phone: j.phone, text: (tpl || data?.text || "").replace("{링크}", j.link) });
    setData((d) => d && { ...d, rows: d.rows.map((x) => (x.warpId === warpId ? { ...x, sentAt: j.sentAt } : x)) });
  };

  const unmark = async (warpId: string) => {
    setBusy(warpId);
    await fetch("/api/admin/leave-sms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "unmark", warpId }) });
    setBusy("");
    if (draft?.warpId === warpId) setDraft(null);
    setData((d) => d && { ...d, rows: d.rows.map((x) => (x.warpId === warpId ? { ...x, sentAt: null } : x)) });
    setNote(`${warpId} '보냄' 표시를 지웠어요.`);
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section data-block-id="S445" data-block-name="개인정보 문자" className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card">
      <div>
        <h2 className="text-lg font-semibold">개인정보 삭제·탈퇴 동의 문자</h2>
        <p className="mt-1 text-sm leading-relaxed text-sub">
          휴대폰 번호가 있는 워프(풀럭) 회원에게 한 명씩 보내요. [문자 보내기]를 누르면 회원별 링크(14일)를 만들고 &apos;보냄&apos;으로 표시해 두 번 보내지 않아요.
          링크를 누르면 비밀번호를 정하고(이미 가입했으면 로그인) 바로 탈퇴 창이 열려 메일 확인 없이 처리돼요. 번호를 열 때마다 기록돼요.
        </p>
      </div>

      <div data-block-id="C478" className="grid gap-2 sm:grid-cols-3">
        {(data?.counts ?? []).map((c) => (
          <button key={c.group} type="button" onClick={() => { setGroup(c.group); setPage(0); }} aria-pressed={group === c.group}
            className={`rounded-xl border px-3 py-2.5 text-left ${group === c.group ? "border-brand bg-bg ring-1 ring-brand" : "border-line bg-white"}`}>
            <span className="block text-sm font-semibold text-ink">{c.label}</span>
            <span className="num block text-[13px] text-sub">{f(c.total)}명 · 보냄 {f(c.sent)} · 남음 {f(c.total - c.sent)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {[["no", "안 보낸 분"], ["yes", "보낸 분"], ["", "전체"]].map(([k, l]) => (
          <button key={k} type="button" className={chip(sent === k)} aria-pressed={sent === k} onClick={() => { setSent(k); setPage(0); }}>{l}</button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        {[["", "신·구워프"], ["nw", "신워프"], ["ow", "구워프"]].map(([k, l]) => (
          <button key={k} type="button" className={chip(warp === k)} aria-pressed={warp === k} onClick={() => { setWarp(k); setPage(0); }}>{l}</button>
        ))}
        <button type="button" className="ml-auto text-sm text-sub underline" onClick={() => setEditTpl((v) => !v)}>{editTpl ? "문구 닫기" : "문구 고치기"}</button>
      </div>

      {editTpl && (
        <div className="space-y-1.5 rounded-xl bg-bg p-3">
          <textarea data-block-id="F465" className="h-56 w-full rounded-lg border border-line bg-white p-2 text-sm" value={tpl} onChange={(e) => saveTpl(e.target.value)} />
          <div className="flex items-center justify-between text-xs text-sub">
            <span>{"{링크}"} 자리에 회원별 링크가 들어가요. 고친 문구는 이 기기에 남아요.</span>
            <button type="button" className="underline" onClick={() => data && saveTpl(data.text)}>기본 문구로</button>
          </div>
        </div>
      )}

      {quiet() && <p className="rounded-xl bg-warnSoft px-3 py-2 text-sm font-semibold text-warn">지금은 밤 9시~아침 8시예요. 문자는 아침 8시 뒤에 보내 주세요.</p>}
      {err && <p className="text-sm text-warn">{err}</p>}
      {note && <p className="text-sm text-sub">{note}</p>}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-sub">
            <tr>{["고유번호", "지역", "번호", "가입 상태", "보냄", ""].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!data && !err && <tr><td colSpan={6} className="px-2 py-4 text-sub">불러오는 중…</td></tr>}
            {data?.rows.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-sub">이 조건에 맞는 분이 없어요.</td></tr>}
            {data?.rows.map((r) => (
              <tr key={r.warpId} className="align-top">
                <td className="num px-2 py-2 font-semibold">{r.warpId}<span className="block text-xs font-normal text-sub">{r.newWarp ? "신워프" : "구워프"}</span></td>
                <td className="px-2 py-2">{r.area || <span className="text-sub">모름</span>}</td>
                <td className="num px-2 py-2 text-sub">···{r.tail}</td>
                <td className="px-2 py-2"><b className={r.state === "가입 완료" ? "text-mint" : "text-sub"}>{r.state}</b></td>
                <td className="num px-2 py-2">{r.sentAt ? <span className="font-semibold text-brand">✓ {day(r.sentAt)}</span> : <span className="text-sub">-</span>}</td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" data-block-id="B543" data-block-name="동의 문자 보내기" disabled={!!busy}
                      onClick={() => prepare(r.warpId)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-60 ${r.sentAt ? "border border-line text-sub" : "bg-brand text-white"}`}>
                      {busy === r.warpId ? "…" : r.sentAt ? "다시 보내기" : "문자 보내기"}
                    </button>
                    {r.sentAt && <button type="button" data-block-id="B544" data-block-name="보냄 취소" disabled={!!busy} onClick={() => unmark(r.warpId)} className="px-1 text-xs text-sub underline">보냄 취소</button>}
                    <PhoneNote warpId={r.warpId} note={r.note} onChanged={() => setReload((v) => v + 1)} />
                  </div>
                  {r.note && <div className="mt-1"><NoteBadge note={r.note} /></div>}
                  {again?.warpId === r.warpId && (
                    <div className="mt-1.5 space-y-1 rounded-lg bg-warnSoft p-2 text-xs">
                      <p className="font-semibold text-warn">{day(again.sentAt)}에 이미 보냈어요. 그래도 다시 보낼까요?</p>
                      <div className="flex gap-2">
                        <button type="button" className="rounded-md bg-warn px-2 py-1 font-semibold text-white" onClick={() => prepare(r.warpId, true)}>다시 보내기</button>
                        <button type="button" className="text-sub underline" onClick={() => setAgain(null)}>그만두기</button>
                      </div>
                    </div>
                  )}
                  {draft?.warpId === r.warpId && (
                    <div data-block-id="C479" className="mt-1.5 space-y-1.5 rounded-lg bg-bg p-2">
                      <p className="num text-xs font-semibold">{dash(draft.phone)}</p>
                      <textarea className="h-40 w-full rounded-md border border-line bg-white p-2 text-xs" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
                      <div className="flex flex-wrap gap-1.5">
                        <a href={smsHref(draft.phone, draft.text)} className="rounded-md bg-brand px-2.5 py-1 text-xs font-semibold text-white">문자 앱 열기</a>
                        <button type="button" className="rounded-md border border-line bg-white px-2 py-1 text-xs" onClick={() => navigator.clipboard?.writeText(draft.text).then(() => setNote("문구를 복사했어요."), () => setNote("복사하지 못했어요."))}>문구 복사</button>
                        <button type="button" className="px-1 text-xs text-sub underline" onClick={() => setDraft(null)}>닫기</button>
                      </div>
                      <p className="text-[11px] text-sub">이미 &apos;보냄&apos;으로 표시했어요. 실제로 안 보냈다면 [보냄 취소]를 눌러 주세요.</p>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && data.total > 0 && (
        <div className="flex items-center justify-between text-sm">
          <span className="num text-sub">{f(data.total)}명 중 {f(page * data.pageSize + 1)}~{f(Math.min(data.total, (page + 1) * data.pageSize))}</span>
          <div className="flex gap-1.5">
            <button type="button" className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>이전</button>
            <button type="button" className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>다음</button>
            <button type="button" className="rounded-lg border border-line px-3 py-1.5" onClick={() => setReload((v) => v + 1)}>새로고침</button>
          </div>
        </div>
      )}
      <NoteList refresh={reload} onChanged={() => setReload((v) => v + 1)} />
    </section>
  );
}
