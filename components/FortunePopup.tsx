"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BRANCH_HANJA, dayStem, MAX_PEOPLE, pillarKo, STEM_ELEMENT, STEM_HANJA, WHEN_LABEL, WHENS, type FortuneWithFun, type Person, type When } from "@/lib/saju";
import { api, btnGhost, btnPrimary, field, useT } from "./ui";

const DAY = "modu.saju.day"; // 접속 때 묻는 건 하루 한 번
const PEOPLE = "modu.saju.people"; // 이 폰에만 저장: 별명 + 만세력(기둥). 생년월일은 저장하지 않는다.
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
type F = FortuneWithFun & { name: string };
const btnSaju = btnPrimary.replace("bg-accent", "bg-saju").replace("text-[17px] font-semibold", "text-[18px] font-bold"); // 사주는 파랑(운전자색) 대신 코랄
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1920 + 1 }, (_, i) => THIS_YEAR - i);
const SECTIONS: ["total" | "love" | "wealth" | "work" | "health" | "advice", string][] = [["total", "총운"], ["love", "연애운"], ["wealth", "재물운"], ["work", "일·직장·학업운"], ["health", "건강운"], ["advice", "오늘의 한마디"]];
const HOURS = ["모름", "자시 23~01", "축시 01~03", "인시 03~05", "묘시 05~07", "진시 07~09", "사시 09~11", "오시 11~13", "미시 13~15", "신시 15~17", "유시 17~19", "술시 19~21", "해시 21~23"];
const hourToNum = (i: number) => (i === 0 ? null : i === 1 ? 0 : (i - 1) * 2); // 시진 가운데 시각(자시는 0시)

function loadPeople(): Person[] {
  try {
    const a = JSON.parse(localStorage.getItem(PEOPLE) || "[]");
    if (!Array.isArray(a)) return [];
    return a.filter((p) => p && typeof p.id === "string" && STEM_HANJA.includes(String(p.d || "")[0]) && BRANCH_HANJA.includes(String(p.d || "")[1])).slice(0, MAX_PEOPLE);
  } catch { return []; }
}
const savePeople = (p: Person[]) => { try { localStorage.setItem(PEOPLE, JSON.stringify(p)); } catch { /* 저장소를 못 쓰면 이번 접속만 */ } };

/** 오늘의 사주 팝업. 접속하면 "사주를 보시겠어요? 오늘·내일·주말"을 먼저 묻는다. 생년월일은 폰 안에서 만세력만 계산하고 버린다(서버엔 일간 하나만 보냄). */
export default function FortunePopup({ auto = true }: { auto?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [sel, setSel] = useState("");
  const [when, setWhen] = useState<When | null>(null);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState<F | null>(null);
  const [err, setErr] = useState("");
  const [nick, setNick] = useState("");
  const [yy, setYy] = useState(""), [mm, setMm] = useState(""), [dd, setDd] = useState(""), [hh, setHh] = useState(0);
  const [busy, setBusy] = useState(false);
  const ask = useRef(true); // 처음 화면(보시겠어요?)을 보이는 중인가

  const reset = (all: Person[], to?: When) => { setPeople(all); setSel((s) => (all.some((p) => p.id === s) ? s : all[0]?.id || "")); setWhen(to ?? null); setAdding(false); setF(null); setErr(""); };

  // 접속 때 한 번(하루 한 번): 다른 창이 모두 닫힌 뒤에 연다(끝까지 기다림)
  useEffect(() => {
    if (!auto) return; // 약관 동의 전 등: 자동으로는 안 띄우고, 홈 버튼으로만 연다
    try { if (localStorage.getItem(DAY) === today()) return; } catch { /* 저장소를 못 쓰면 매번 */ }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryOpen = () => {
      if (!alive) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) { timer = setTimeout(tryOpen, 2500); return; }
      ask.current = true; reset(loadPeople()); setOpen(true);
    };
    timer = setTimeout(tryOpen, 6000);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [auto]);

  // 알림을 눌러 들어온 경우(/?saju=1): 바로 연다(주소에서는 지움)
  useEffect(() => {
    try {
      const u = new URL(location.href);
      if (u.searchParams.get("saju") !== "1") return;
      u.searchParams.delete("saju");
      history.replaceState(null, "", u.pathname + u.search);
      ask.current = true; reset(loadPeople()); setOpen(true);
    } catch { /* 주소를 못 읽으면 건너뜀 */ }
  }, []);

  // 홈의 [오늘의 사주 보기] 버튼
  useEffect(() => {
    const on = () => { ask.current = true; reset(loadPeople()); setOpen(true); };
    window.addEventListener("modu:saju", on);
    return () => window.removeEventListener("modu:saju", on);
  }, []);

  const person = people.find((p) => p.id === sel) || null;
  useEffect(() => {
    if (!open || !person || !when) return;
    let alive = true;
    setF(null); setErr("");
    api<F>(`/api/fortune?stem=${dayStem(person)}&when=${when}`).then((r) => { if (!alive) return; if (r.ok) setF(r.data); else setErr("운세를 불러오지 못했어요."); });
    return () => { alive = false; };
  }, [open, person?.id, when]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { try { localStorage.setItem(DAY, today()); } catch { /* 무시 */ } setOpen(false); };
  const pick = (w: When) => { ask.current = false; if (people.length) { setWhen(w); } else { setWhen(w); setAdding(true); setNick(t("나")); } };

  const add = async () => {
    const y = Math.round(Number(yy)), m = Math.round(Number(mm)), d = Math.round(Number(dd));
    if (!(y >= 1920 && y <= new Date().getFullYear()) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return setErr("태어난 해·월·일을 모두 골라 주세요.");
    setBusy(true); setErr("");
    try {
      const { calcPillars } = await import("@/lib/sajuCalc");
      const p = await calcPillars(y, m, d, hourToNum(hh));
      if (!p) return setErr("없는 날짜예요. 다시 확인해 주세요.");
      const one: Person = { id: String(Date.now()), nick: (nick.trim() || (people.length ? t("지인") : t("나"))).slice(0, 8), ...p };
      const all = [...people, one].slice(0, MAX_PEOPLE);
      savePeople(all); // 생년월일(yy·mm·dd)은 여기서 끝, 저장하지 않는다
      setYy(""); setMm(""); setDd(""); setHh(0); setNick("");
      setPeople(all); setSel(one.id); setAdding(false);
    } finally { setBusy(false); }
  };
  const remove = () => {
    if (!person) return;
    const all = people.filter((p) => p.id !== person.id);
    savePeople(all);
    setPeople(all); setSel(all[0]?.id || ""); setF(null);
    if (!all.length) { setAdding(true); setNick(t("나")); }
  };

  if (!open || typeof document === "undefined") return null;
  const showAsk = ask.current && !when;
  return createPortal(
    <div className="fixed inset-0 z-[64] grid place-items-center bg-ink/30 p-5" role="dialog" aria-modal="true" aria-labelledby="fortune-title">
      <div data-block-id="S448" data-block-name="오늘의 사주" className="max-h-[90vh] w-full max-w-sm space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-card">
        <div>
          <p className="text-[13px] font-semibold text-sajuInk">{t("오늘의 사주")}</p>
          <h2 id="fortune-title" className="mt-1 text-xl font-bold leading-snug">{showAsk ? t("사주를 보시겠어요?") : adding ? t("만세력 만들기") : person ? `${person.nick} · ${t(WHEN_LABEL[when || "today"])}` : t("사주 보기")}</h2>
        </div>

        {showAsk && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              {WHENS.map((w, i) => <button key={w} data-block-id={`B${576 + i}`} className={btnSaju} onClick={() => pick(w)}>{t(WHEN_LABEL[w])}</button>)}
            </div>
            <button data-block-id="B579" className={btnGhost} onClick={close}>{t("다음에 볼게요")}</button>
          </div>
        )}

        {!showAsk && adding && (
          <div className="space-y-2">
            <label className="block text-sm text-sub">{t("별명 (예: 나, 엄마)")}
              <input data-block-id="F477" className={`${field} mt-1`} maxLength={8} value={nick} onChange={(e) => setNick(e.target.value)} />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <select data-block-id="F475" className={field} aria-label={t("태어난 해")} value={yy} onChange={(e) => setYy(e.target.value)}>
                <option value="">{t("년")}</option>{YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select data-block-id="F478" className={field} aria-label={t("태어난 달")} value={mm} onChange={(e) => setMm(e.target.value)}>
                <option value="">{t("월")}</option>{Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}{t("월")}</option>)}
              </select>
              <select data-block-id="F479" className={field} aria-label={t("태어난 날")} value={dd} onChange={(e) => setDd(e.target.value)}>
                <option value="">{t("일")}</option>{Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}{t("일")}</option>)}
              </select>
            </div>
            <label className="block text-sm text-sub">{t("태어난 시간 (선택)")}
              <select data-block-id="F480" className={`${field} mt-1`} value={hh} onChange={(e) => setHh(Number(e.target.value))}>{HOURS.map((h, i) => <option key={h} value={i}>{t(h)}</option>)}</select>
            </label>
            <p data-block-id="C497" className="text-[12px] leading-relaxed text-sub">{t("입력한 생년월일은 저장하지 않아요. 이 휴대폰 안에서 만세력(사주 여덟 글자)만 계산해 이 휴대폰에만 남기고, 서버에는 오늘 풀이를 고르는 '일간' 글자 하나만 보내요.")}</p>
            {err && <p className="text-[13px] text-warn">{err}</p>}
            <div className="flex gap-2">
              {people.length > 0 && <button data-block-id="B580" className={btnGhost} onClick={() => { setAdding(false); setErr(""); }}>{t("취소")}</button>}
              <button data-block-id="B581" className={btnSaju} onClick={add} disabled={busy}>{t("만세력 저장하고 보기")}</button>
            </div>
          </div>
        )}

        {!showAsk && !adding && person && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {people.map((p) => (
                <button key={p.id} data-block-id="B582" onClick={() => setSel(p.id)} className={`rounded-full border px-3 py-1.5 text-[13px] ${p.id === sel ? "border-saju bg-saju text-white" : "border-line bg-white text-sub"}`}>{p.nick}</button>
              ))}
              {people.length < MAX_PEOPLE && <button data-block-id="B583" onClick={() => { setAdding(true); setNick(t("지인")); setErr(""); }} className="rounded-full border border-dashed border-line px-3 py-1.5 text-[13px] text-sub">+ {t("지인 추가")}</button>}
            </div>
            <div className="flex gap-1.5">
              {WHENS.map((w) => <button key={w} data-block-id="B584" onClick={() => setWhen(w)} className={`flex-1 rounded-xl border py-1.5 text-[13px] ${w === when ? "border-saju bg-sajuSoft font-semibold text-sajuInk" : "border-line text-sub"}`}>{t(WHEN_LABEL[w])}</button>)}
            </div>
            <div className="rounded-xl bg-sajuSoft px-3 py-2 text-center text-[12px] text-sub">
              {([["년", person.y], ["월", person.m], ["일", person.d], ["시", person.h]] as const).map(([k, v]) => (
                <span key={k} className="inline-block w-1/4 align-top"><span className="block">{t(k)}주</span><span className="block text-[15px] font-semibold text-ink">{v ? pillarKo(v) : "—"}</span><span className="block text-[11px]">{v || t("모름")}</span></span>
              ))}
              <span className="mt-1 block text-[11px]">{t("일간")} {STEM_HANJA[dayStem(person)]} · {t(STEM_ELEMENT[dayStem(person)])}</span>
            </div>
            {f ? (
              <div className="space-y-3">
                {SECTIONS.map(([k, label]) => (
                  <div key={k}>
                    <p className="text-[12px] font-semibold text-sajuInk">{t(label)}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[14.5px] leading-relaxed">{f[k]}</p>
                  </div>
                ))}
                {f.fun && (
                  <div data-block-id="C502" data-block-name="오늘의 사람 운" className="space-y-2">
                    <div className="rounded-2xl bg-mintSoft px-4 py-3">
                      <p className="text-[12px] font-semibold text-mint">{t("🍀 오늘 잘해 주면 복이 와요")}</p>
                      <p className="mt-1 text-[15px] font-bold leading-snug">{t("“")}{f.fun.good}{t("”")} <span className="font-semibold">{t("라고 말하는 사람에게 잘해 주세요")}</span></p>
                      <p className="mt-0.5 text-[12px] text-sub">{t("작은 친절이 귀인의 기운으로 돌아와요.")}</p>
                    </div>
                    <div className="rounded-2xl bg-warnSoft px-4 py-3">
                      <p className="text-[12px] font-semibold text-warn">{t("👀 오늘은 한 박자 쉬고 들으세요")}</p>
                      <p className="mt-1 text-[15px] font-bold leading-snug">{t("“")}{f.fun.care}{t("”")} <span className="font-semibold">{t("라고 말하는 사람을 조심하세요")}</span></p>
                      <p className="mt-0.5 text-[12px] text-sub">{t("겁낼 일은 아니고, 확인하고 움직이면 탈이 없어요.")}</p>
                    </div>
                  </div>
                )}
                <div data-block-id="C498" className="grid grid-cols-2 gap-2 text-[13px]">
                  {([["행운의 색", f.color], ["피해야 할 색", f.avoid], ["행운 숫자", f.luck], ["불운 숫자", f.unluck]] as const).map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-sajuSoft px-3 py-2"><span className="block text-[11px] text-sub">{t(k)}</span><span className="font-semibold">{v}</span></div>
                  ))}
                </div>
                <p className="text-[11px] text-sub">{t("재미로 보는 사주예요.")}</p>
              </div>
            ) : err ? <p className="text-[14px] text-sub">{t(err)}</p> : <div className="h-20 animate-pulse rounded-2xl bg-bg" aria-hidden />}
            <div className="flex gap-2">
              <button data-block-id="B585" className={btnGhost} onClick={remove}>{t("이 사람 삭제")}</button>
              <button data-block-id="B586" className={btnSaju} onClick={close}>{t(WHEN_LABEL[when || "today"])} {t("닫기")}</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
