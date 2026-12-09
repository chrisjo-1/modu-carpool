"use client";
import { useEffect, useState } from "react";
import PhoneNote, { NoteBadge, NoteList, type NoteInfo } from "./PhoneNote";

type Row = {
  warpId: string; group: string; domain: string; tail: string; phone: "ok" | "none" | "invalid" | "blocked"; same: number;
  state: string; seen: string | null; lastMail: string | null; sms: string | null; channel: string; sentAt: string | null; error: string; note: NoteInfo | null;
};
type Group = { group: string; label: string; total: number; phone: number; sent: number; excluded: number };
type Sum = { total: number; phone: number; noPhone: number; sent: number; failed: number; excluded: number; todo: number };
type Config = { ready: boolean; has: { key: boolean; secret: boolean; sender: boolean }; quiet: boolean; todaySent: number; dailyCap: number; batchMax: number };
type Data = { groups: Group[]; sum: Sum; total: number; page: number; pageSize: number; rows: Row[]; text: string; config: Config };

const f = (v: number) => v.toLocaleString("ko-KR");
const day = (t: string) => new Date(t).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const dash = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
const smsHref = (phone: string, text: string) => `sms:${phone}${/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(text)}`;
const TEXT_KEY = "modu.phoneSmsText";
const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-sm ${on ? "bg-brand font-semibold text-white" : "bg-bg text-sub"}`;
const PHONE_LABEL: Record<string, string> = { ok: "", none: "번호 없음", invalid: "번호 형식 오류", blocked: "연락 금지" };
const post = (b: Record<string, unknown>) =>
  fetch("/api/admin/phone-sms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({ error: "실패했어요." })) }));

/**
 * 휴대폰 번호 관리 + 문자 발송(2026-12-09 사용자 지시). 대상 = 구워프(고유코드 없음) 중 메일이 발송된 회원 — 반송·못 받음 / 받고 안 열어 봄 / 열어 봄.
 * 문자 앱 열기(한 명씩, 관리자 휴대폰)와 솔라피 자동 발송(키·발신번호가 있을 때만, 체크한 사람들에게 한 번에)을 함께 둔다.
 * 번호는 목록에 끝 4자리만 보이고, [번호 보기]·문자를 열 때마다 기록돼요.
 */
export default function PhoneSms() {
  const [group, setGroup] = useState("");
  const [sms, setSms] = useState("no");
  const [phone, setPhone] = useState("ok");
  const [q, setQ] = useState("");
  const [qs, setQs] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [tpl, setTpl] = useState("");
  const [editTpl, setEditTpl] = useState(false);
  const [draft, setDraft] = useState<{ warpId: string; phone: string; text: string } | null>(null);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [again, setAgain] = useState<{ warpId: string; sentAt: string | null } | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [testTo, setTestTo] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => { setQs(q.trim()); setPage(0); }, 350);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let live = true;
    setData(null);
    setErr("");
    fetch(`/api/admin/phone-sms?group=${group}&sms=${sms}&phone=${phone}&q=${encodeURIComponent(qs)}&page=${page}`)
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
  }, [group, sms, phone, qs, page, reload]);

  const saveTpl = (v: string) => {
    setTpl(v);
    try { localStorage.setItem(TEXT_KEY, v); } catch { /* 저장 못 해도 이번 창에서는 쓴다 */ }
  };
  const patchRow = (warpId: string, p: Partial<Row>) => setData((d) => d && { ...d, rows: d.rows.map((x) => (x.warpId === warpId ? { ...x, ...p } : x)) });
  const selectable = (r: Row) => r.phone === "ok" && (!r.sms || r.sms === "failed");

  const reveal = async (warpId: string) => {
    setBusy(warpId);
    const { j } = await post({ action: "reveal", warpId });
    setBusy("");
    if (j.error) return setNote(j.error);
    setShown((s) => ({ ...s, [warpId]: j.phone }));
  };

  const prepare = async (warpId: string, force = false) => {
    setBusy(warpId);
    setNote("");
    setAgain(null);
    const { status, j } = await post({ action: "prepare", warpId, again: force });
    setBusy("");
    if (status === 409) return setAgain({ warpId, sentAt: j.sentAt });
    if (j.error) return setNote(j.error);
    setDraft({ warpId, phone: j.phone, text: (tpl || data?.text || "").replace("{링크}", j.link) });
    patchRow(warpId, { sms: "sent", channel: "app", sentAt: j.sentAt, error: "" });
    setPick((s) => { const n = new Set(s); n.delete(warpId); return n; });
  };

  const unmark = async (warpId: string) => {
    setBusy(warpId);
    await post({ action: "unmark", warpId });
    setBusy("");
    if (draft?.warpId === warpId) setDraft(null);
    patchRow(warpId, { sms: null, channel: "", sentAt: null });
    setNote(`${warpId} '보냄' 표시를 지웠어요.`);
  };

  const exclude = async (warpId: string, on: boolean) => {
    setBusy(warpId);
    await post({ action: "exclude", warpId, on });
    setBusy("");
    patchRow(warpId, { sms: on ? "excluded" : null, channel: "", sentAt: null });
    setPick((s) => { const n = new Set(s); n.delete(warpId); return n; });
    setReload((v) => v + 1);
  };

  const sendAuto = async () => {
    if (!pick.size) return;
    setBusy("auto");
    setNote("");
    const { j } = await post({ action: "send", warpIds: [...pick], text: tpl || data?.text });
    setBusy("");
    if (j.error) return setNote(j.error);
    const skipped = (j.skipped as { warpId: string; why: string }[]) ?? [];
    setNote(`보냄 ${j.sent ?? 0}명 · 실패 ${j.failed ?? 0}명${skipped.length ? ` · 건너뜀 ${skipped.length}명(${skipped.slice(0, 4).map((s) => `${s.warpId} ${s.why}`).join(", ")}${skipped.length > 4 ? " …" : ""})` : ""}`);
    setPick(new Set());
    setReload((v) => v + 1);
  };

  const sendTest = async () => {
    setBusy("test");
    setNote("");
    const { j } = await post({ action: "test", to: testTo, text: tpl || data?.text });
    setBusy("");
    setNote(j.error ? j.error : "시험 문자를 보냈어요. 받은 문자를 확인해 주세요.");
  };

  const rows = data?.rows ?? [];
  const pageSel = rows.filter(selectable);
  const allOn = pageSel.length > 0 && pageSel.every((r) => pick.has(r.warpId));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const cfg = data?.config;
  const missing = cfg ? [!cfg.has.key && "API 키", !cfg.has.secret && "API 시크릿", !cfg.has.sender && "발신번호"].filter(Boolean).join("·") : "";

  return (
    <section data-block-id="S447" data-block-name="휴대폰 번호" className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-card">
      <div>
        <h2 className="text-lg font-semibold">휴대폰 번호 관리 · 문자 보내기</h2>
        <p className="mt-1 text-sm leading-relaxed text-sub">
          구워프(고유코드 없음) 중 안내 메일이 발송된 회원이에요. 아직 모두의카풀을 쓰지 않은 분만 나와요. 번호는 끝 4자리만 보이고, [번호 보기]나 문자를 열 때마다 기록돼요.
          문자를 보내면 회원별 링크(14일)를 만들고 &apos;보냄&apos;으로 남겨 같은 사람에게 두 번 보내지 않아요.
        </p>
      </div>

      {data && cfg && (
        <div data-block-id="C484" className="space-y-1.5 rounded-xl bg-bg p-3 text-sm">
          <p className="num">
            전체 <b>{f(data.sum.total)}</b>명 · 문자 보낼 수 있는 번호 <b>{f(data.sum.phone)}</b> · 번호 없음·오류·금지 {f(data.sum.noPhone)} · 보냄 <b className="text-brand">{f(data.sum.sent)}</b>
            {data.sum.failed > 0 && <> · 실패 {f(data.sum.failed)}</>} · 제외 {f(data.sum.excluded)} · <b>남음 {f(data.sum.todo)}</b>
          </p>
          <p className={cfg.ready ? "text-mint" : "text-sub"}>
            {cfg.ready
              ? <>자동 발송 켜짐 · 오늘 <span className="num font-semibold">{f(cfg.todaySent)}/{f(cfg.dailyCap)}</span>명 (한 번에 {cfg.batchMax}명까지)</>
              : <>자동 발송은 꺼져 있어요 — 솔라피 {missing}가 아직 없어요. 지금은 [문자 앱 열기]로 한 명씩 보내세요. (Vercel 환경변수 SOLAPI_API_KEY·SOLAPI_API_SECRET·SOLAPI_SENDER를 넣으면 켜져요)</>}
          </p>
        </div>
      )}

      <div data-block-id="C485" className="grid gap-2 sm:grid-cols-3">
        {(data?.groups ?? []).map((c) => (
          <button key={c.group} type="button" onClick={() => { setGroup(group === c.group ? "" : c.group); setPage(0); }} aria-pressed={group === c.group}
            className={`rounded-xl border px-3 py-2.5 text-left ${group === c.group ? "border-brand bg-bg ring-1 ring-brand" : "border-line bg-white"}`}>
            <span className="block text-sm font-semibold text-ink">{c.label}</span>
            <span className="num block text-[13px] text-sub">{f(c.total)}명 · 번호 {f(c.phone)} · 보냄 {f(c.sent)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {[["no", "안 보낸 분"], ["sent", "보낸 분"], ["failed", "실패"], ["excluded", "제외"], ["", "전체"]].map(([k, l]) => (
          <button key={k} type="button" className={chip(sms === k)} aria-pressed={sms === k} onClick={() => { setSms(k); setPage(0); }}>{l}</button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" />
        {[["ok", "번호 있음"], ["no", "번호 없음"], ["", "전체"]].map(([k, l]) => (
          <button key={k} type="button" className={chip(phone === k)} aria-pressed={phone === k} onClick={() => { setPhone(k); setPage(0); }}>{l}</button>
        ))}
        <input data-block-id="F468" data-block-name="고유번호 검색" value={q} onChange={(e) => setQ(e.target.value)} placeholder="고유번호 검색" className="ml-auto w-36 rounded-lg border border-line px-2.5 py-1.5 text-sm" />
        <button type="button" className="text-sm text-sub underline" onClick={() => setEditTpl((v) => !v)}>{editTpl ? "문구 닫기" : "문구 고치기"}</button>
      </div>

      {editTpl && (
        <div className="space-y-2 rounded-xl bg-bg p-3">
          <textarea data-block-id="F467" data-block-name="문자 문구" className="h-52 w-full rounded-lg border border-line bg-white p-2 text-sm" value={tpl} onChange={(e) => saveTpl(e.target.value)} />
          <div className="flex items-center justify-between text-xs text-sub">
            <span>{"{링크}"} 자리에 회원별 링크가 들어가요. 고친 문구는 이 기기에 남아요.</span>
            <button type="button" className="underline" onClick={() => data && saveTpl(data.text)}>기본 문구로</button>
          </div>
          {cfg?.ready && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
              <input data-block-id="F469" data-block-name="시험 발송 번호" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="시험 문자 받을 내 번호" inputMode="tel" className="w-48 rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm" />
              <button type="button" data-block-id="B558" data-block-name="시험 문자 보내기" disabled={busy === "test" || !testTo.trim()} onClick={sendTest} className="rounded-md border border-line bg-white px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50">{busy === "test" ? "…" : "시험 문자 보내기"}</button>
              <span className="text-xs text-sub">기록은 남지 않아요.</span>
            </div>
          )}
        </div>
      )}

      {cfg?.quiet && <p className="rounded-xl bg-warnSoft px-3 py-2 text-sm font-semibold text-warn">지금은 밤 9시~아침 8시예요. 문자는 아침 8시 뒤에 보내 주세요.{cfg.ready ? " (자동 발송도 막혀요)" : ""}</p>}
      {err && <p className="text-sm text-warn">{err}</p>}
      {note && <p className="text-sm text-sub">{note}</p>}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" data-block-id="B552" data-block-name="이 쪽 모두 선택" disabled={!pageSel.length} onClick={() => setPick((s) => { const n = new Set(s); pageSel.forEach((r) => (allOn ? n.delete(r.warpId) : n.add(r.warpId))); return n; })}
          className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40">{allOn ? "이 쪽 선택 해제" : `이 쪽 모두 선택 (${pageSel.length})`}</button>
        <button type="button" data-block-id="B553" data-block-name="자동 발송" disabled={!cfg?.ready || !pick.size || busy === "auto" || !!cfg?.quiet} onClick={sendAuto}
          className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white disabled:opacity-40">{busy === "auto" ? "보내는 중…" : `자동 발송 ${pick.size}명`}</button>
        {pick.size > 0 && <button type="button" className="text-sub underline" onClick={() => setPick(new Set())}>선택 지우기</button>}
        {pick.size > (cfg?.batchMax ?? 50) && <span className="text-warn">한 번에 {cfg?.batchMax}명까지만 보내요. 나머지는 다시 눌러 주세요.</span>}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-sub">
            <tr>{["", "고유번호", "메일 결과", "번호", "가입 상태", "문자", ""].map((h, i) => <th key={i} className="px-2 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!data && !err && <tr><td colSpan={7} className="px-2 py-4 text-sub">불러오는 중…</td></tr>}
            {data?.rows.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-sub">이 조건에 맞는 분이 없어요.</td></tr>}
            {rows.map((r) => (
              <tr key={r.warpId} className="align-top">
                <td className="px-2 py-2">
                  <input type="checkbox" aria-label={`${r.warpId} 선택`} disabled={!selectable(r)} checked={pick.has(r.warpId)}
                    onChange={(e) => setPick((s) => { const n = new Set(s); if (e.target.checked) n.add(r.warpId); else n.delete(r.warpId); return n; })} />
                </td>
                <td className="num px-2 py-2 font-semibold">{r.warpId}<span className="block text-xs font-normal text-sub">{r.domain}</span></td>
                <td className="px-2 py-2">
                  <b className={r.group === "opened" ? "text-mint" : r.group === "bounce" ? "text-warn" : "text-sub"}>{r.group === "bounce" ? "반송·못 받음" : r.group === "opened" ? "열어 봄" : "안 열어 봄"}</b>
                  {r.lastMail && <span className="num block text-xs text-sub">{day(r.lastMail)} 발송</span>}
                </td>
                <td className="num px-2 py-2">
                  {r.phone === "ok" ? (
                    <>
                      {shown[r.warpId] ? <span className="font-semibold">{dash(shown[r.warpId])}</span> : <span className="text-sub">···{r.tail}</span>}
                      {r.same > 1 && <span className="block text-xs text-warn">같은 번호 {r.same}명</span>}
                    </>
                  ) : <span className="text-warn">{PHONE_LABEL[r.phone]}</span>}
                </td>
                <td className="px-2 py-2 text-sub">{r.state}</td>
                <td className="num px-2 py-2">
                  {r.sms === "sent" && <span className="font-semibold text-brand">✓ {r.sentAt ? day(r.sentAt) : ""}<span className="block text-xs font-normal text-sub">{r.channel === "api" ? "자동 발송" : "문자 앱"}</span></span>}
                  {r.sms === "failed" && <span className="text-warn">실패<span className="block max-w-[140px] truncate text-xs" title={r.error}>{r.error}</span></span>}
                  {r.sms === "excluded" && <span className="text-sub">제외</span>}
                  {!r.sms && <span className="text-sub">-</span>}
                </td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap gap-1.5">
                    {r.phone === "ok" && r.sms !== "excluded" && (
                      <>
                        <button type="button" data-block-id="B554" data-block-name="번호 보기" disabled={!!busy} onClick={() => reveal(r.warpId)} className="rounded-md border border-line px-2 py-1 text-xs disabled:opacity-60">번호 보기</button>
                        <button type="button" data-block-id="B555" data-block-name="문자 앱 열기 준비" disabled={!!busy} onClick={() => prepare(r.warpId)}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-60 ${r.sms === "sent" ? "border border-line text-sub" : "bg-brand text-white"}`}>
                          {busy === r.warpId ? "…" : r.sms === "sent" ? "다시 보내기" : "문자 보내기"}
                        </button>
                      </>
                    )}
                    {r.sms === "sent" && <button type="button" data-block-id="B557" data-block-name="보냄 취소" disabled={!!busy} onClick={() => unmark(r.warpId)} className="px-1 text-xs text-sub underline">보냄 취소</button>}
                    {r.sms === "excluded"
                      ? <button type="button" data-block-id="B559" data-block-name="제외 해제" disabled={!!busy} onClick={() => exclude(r.warpId, false)} className="px-1 text-xs text-sub underline">제외 해제</button>
                      : r.sms !== "sent" && <button type="button" data-block-id="B556" data-block-name="문자 제외" disabled={!!busy} onClick={() => exclude(r.warpId, true)} className="px-1 text-xs text-sub underline">문자 제외</button>}
                    <PhoneNote warpId={r.warpId} note={r.note} onChanged={() => setReload((v) => v + 1)} />
                  </div>
                  {r.note && <div className="mt-1"><NoteBadge note={r.note} /></div>}
                  {again?.warpId === r.warpId && (
                    <div className="mt-1.5 space-y-1 rounded-lg bg-warnSoft p-2 text-xs">
                      <p className="font-semibold text-warn">{again.sentAt ? `${day(again.sentAt)}에 ` : ""}이미 보냈어요. 그래도 다시 보낼까요?</p>
                      <div className="flex gap-2">
                        <button type="button" className="rounded-md bg-warn px-2 py-1 font-semibold text-white" onClick={() => prepare(r.warpId, true)}>다시 보내기</button>
                        <button type="button" className="text-sub underline" onClick={() => setAgain(null)}>그만두기</button>
                      </div>
                    </div>
                  )}
                  {draft?.warpId === r.warpId && (
                    <div data-block-id="C486" data-block-name="문자 앱 열기" className="mt-1.5 space-y-1.5 rounded-lg bg-bg p-2">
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
