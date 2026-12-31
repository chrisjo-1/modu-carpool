"use client";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Sparkle } from "./MapSparkle";
import { Bubble, Sheet, btnGhost, useT } from "./ui";

/**
 * 홈 검색·필터 한 줄(2026-12-29 사용자 지시 '공간을 차지하는 필터들을 하나로 모아서').
 * 예전에는 검색 상자 + [지역·운전자만·탑승자만] + [거리순·출발순·내 글·정기카풀] 세 줄이었다.
 * 고르는 칸은 모두 필터 창에 두고, 켜 둔 조건만 아래에 작은 칩으로 보여 준다(누르면 꺼짐). 거르고 정렬하는 계산은 Home.tsx.
 */
type Role = "all" | "driver" | "rider";
type Sort = "new" | "near" | "soon";
type By = "o" | "d" | "b";

const FilterIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
);

const ResetIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12a7 7 0 1 0 2.2-5.1" /><path d="M5 4.5v4h4" /></svg>
);

function Pick({ on, onClick, id, children, tone = "border-ink bg-white text-ink" }: { on: boolean; onClick: () => void; id: string; children: ReactNode; tone?: string }) {
  return (
    <button type="button" data-block-id={id} aria-pressed={on} onClick={onClick}
      className={`min-h-[44px] whitespace-nowrap rounded-full border px-4 text-[15px] ${on ? `${tone} font-semibold` : "border-line bg-white text-sub"}`}>
      {children}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="space-y-2">
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export default function HomeFilter(p: {
  q: string; setQ: (v: string) => void;
  view: "list" | "map"; onView: () => void; mapSeen: boolean;
  role: Role; setRole: (r: Role) => void;
  sort: Sort; pickSort: (s: Sort) => void; locating: boolean; hasHere: boolean;
  nearBy: By; setNearBy: (v: By) => void;
  regularOnly: boolean; setRegular: (v: boolean, quiet?: boolean) => void;
  mineOnly: boolean; setMine: (v: boolean) => void;
  appliedOnly: boolean; setApplied: (v: boolean) => void;
  regionCount: number; onRegion: () => void; clearRegions: () => void;
  count: number; searching: boolean; onReset: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const accent = "border-accent bg-accentSoft text-accent";
  const byLabel = p.nearBy === "o" ? t("출발지") : p.nearBy === "d" ? t("도착지") : t("둘 다");
  const on = [
    p.role !== "all" && { k: "role", label: p.role === "driver" ? t("운전자만") : t("탑승자만"), tone: p.role === "rider" ? "border-mint bg-mintSoft text-mint" : accent, off: () => p.setRole("all") },
    p.sort !== "new" && { k: "sort", label: p.sort === "near" ? `${t("거리순")} · ${byLabel}` : t("출발순"), tone: accent, off: () => p.pickSort("new") },
    p.regularOnly && { k: "regular", label: t("정기카풀"), tone: "border-ink bg-white text-ink", off: () => p.setRegular(false) },
    p.mineOnly && { k: "mine", label: t("내 글"), tone: "border-ink bg-white text-ink", off: () => p.setMine(false) },
    p.appliedOnly && { k: "applied", label: t("내가 신청한 글"), tone: "border-ink bg-white text-ink", off: () => p.setApplied(false) },
    p.regionCount > 0 && { k: "region", label: `${t("지역")} ${p.regionCount}${t("곳")}`, tone: "border-ink bg-white text-ink", off: p.onRegion },
  ].filter((x): x is { k: string; label: string; tone: string; off: () => void } => !!x);
  const typed = !!p.q.trim();
  const n = p.count.toLocaleString("ko-KR");
  return (
    <>
      <div data-block-id="C524" data-block-name="검색·필터 한 줄" className="flex items-center gap-1.5 rounded-2xl border border-line bg-white p-1.5 pl-3.5 focus-within:border-accent">
        <input data-block-id="F001" type="search" value={p.q} onChange={(e) => p.setQ(e.target.value)} placeholder={t("장소·코드 검색")} aria-label={t("장소, 고유코드, 키워드 등 검색")}
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          // 키보드의 [검색]을 눌러도 이미 찾은 상태라 키보드만 닫는다
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} enterKeyHint="done"
          className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink !outline-none !shadow-none placeholder:text-sub" />
        <button type="button" data-block-id="B004" data-block-name="목록 지도 전환" aria-pressed={p.view === "map"} onClick={p.onView}
          className={`relative flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-[14px] font-semibold ${p.view === "map" ? "border-accent bg-accentSoft text-accent" : "border-brand bg-brand text-white"}`}>
          {p.view === "map" ? t("목록") : <><Sparkle className="h-4 w-4" />{t("경로 분석")}</>}
          {p.view === "list" && !p.mapSeen && <span className="absolute -right-1 -top-1 h-3 w-3 animate-ping rounded-full bg-coral" aria-hidden />}
        </button>
        <button type="button" data-block-id="B609" data-block-name="필터 열기" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
          className={`flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-[14px] font-semibold ${on.length ? "border-accent bg-accentSoft text-accent" : "border-line bg-white text-ink"}`}>
          <FilterIcon />{t("필터")}{on.length > 0 && <span className="num">{on.length}</span>}
        </button>
      </div>
      {on.length > 0 && (
        <div data-block-id="C525" data-block-name="켜 둔 필터" className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button type="button" data-block-id="B616" data-block-name="필터 모두 지우기" aria-label={t("필터 모두 지우기")} onClick={p.onReset} style={{ minHeight: 38 }}
            className="grid w-11 shrink-0 place-items-center rounded-full border border-line bg-white text-sub active:bg-bg"><ResetIcon /></button>
          {on.map((x) => (
            <button key={x.k} type="button" onClick={x.off} aria-label={`${x.label} ${t("필터 끄기")}`} style={{ minHeight: 38 }}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[14px] font-semibold ${x.tone}`}>{x.label}<span aria-hidden>×</span></button>
          ))}
        </div>
      )}
      {(focus || typed) && (
        <p data-block-id="C447" data-block-name="검색 안내" aria-live="polite" className="px-1 text-[13px] text-sub">
          {t("입력하는 대로 바로 찾아요 · 검색 버튼은 안 눌러도 돼요")}
          {typed && (p.searching ? <span className="ml-1">· {t("찾는 중…")}</span> : <span className="num ml-1 font-semibold text-ink">· {n}{t("건")}</span>)}
        </p>
      )}
      {p.view === "list" && <div className="flex justify-end empty:hidden"><Bubble blockId="C931" align="right">{t("지도에서 같은 길 회원 수, 모이는 곳, 카풀로 줄이는 월 납입금까지 분석해 드려요.")}</Bubble></div>}
      {open && createPortal(
        <Sheet title={t("필터")} blockId="S492" onClose={() => setOpen(false)}>
          <div className="space-y-5 pt-1">
            <Group title={t("누구를 찾으세요?")}>
              <Pick id="B610" on={p.role === "all"} onClick={() => p.setRole("all")}>{t("전체")}</Pick>
              <Pick id="B010" on={p.role === "driver"} onClick={() => p.setRole("driver")} tone={accent}>{t("운전자만")}</Pick>
              <Pick id="B011" on={p.role === "rider"} onClick={() => p.setRole("rider")} tone="border-mint bg-mintSoft text-mint">{t("탑승자만")}</Pick>
            </Group>
            {/* 지도에는 순서가 없어 정렬은 목록에서만 */}
            {p.view === "list" && (
              <div data-block-id="B003" data-block-name="정렬" className="space-y-2">
                <Group title={t("정렬")}>
                  <Pick id="B611" on={p.sort === "new"} onClick={() => p.pickSort("new")} tone={accent}>{t("최신순")}</Pick>
                  <Pick id="B612" on={p.sort === "near"} onClick={() => p.sort !== "near" && !p.locating && p.pickSort("near")} tone={accent}>{p.locating ? t("위치를 찾는 중…") : t("거리순")}</Pick>
                  <Pick id="B613" on={p.sort === "soon"} onClick={() => p.sort !== "soon" && p.pickSort("soon")} tone={accent}>{t("출발순")}</Pick>
                </Group>
                <Bubble blockId="C932" align="left">{t("거리순은 내 위치를 허용하면 쓸 수 있어요. 출발지·도착지·둘 다 중 기준을 고를 수 있어요.")}</Bubble>
                {p.sort === "near" && p.hasHere && (
                  <div data-block-id="C448" data-block-name="거리순 기준" className="space-y-1.5 rounded-2xl bg-bg p-3">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-[13px] text-sub">{t("기준")}</span>
                      <Pick id="B501" on={p.nearBy === "o"} onClick={() => p.setNearBy("o")} tone={accent}>{t("출발지")}</Pick>
                      <Pick id="B502" on={p.nearBy === "d"} onClick={() => p.setNearBy("d")} tone={accent}>{t("도착지")}</Pick>
                      <Pick id="B503" on={p.nearBy === "b"} onClick={() => p.setNearBy("b")} tone={accent}>{t("둘 다")}</Pick>
                    </div>
                    <p className="text-[13px] text-sub">
                      {t(p.nearBy === "o" ? "내 위치에서 출발지가 가까운 글부터 보여 드려요." : p.nearBy === "d" ? "내 위치에서 도착지가 가까운 글부터 보여 드려요." : "출발지와 도착지 중 내 위치에 더 가까운 쪽 기준으로 보여 드려요.")}
                      {" "}{t("위치가 없는 글은 아래에 나와요.")}
                    </p>
                  </div>
                )}
              </div>
            )}
            <Group title={t("이것만 보기")}>
              <Pick id="B619" on={!p.regularOnly && !p.mineOnly && !p.appliedOnly && p.regionCount === 0} onClick={() => { if (p.regularOnly) p.setRegular(false, true); p.setMine(false); p.setApplied(false); if (p.regionCount > 0) p.clearRegions(); }}>{t("전체")}</Pick>
              <Pick id="B002" on={p.regularOnly} onClick={() => p.setRegular(!p.regularOnly, true)}>{t("정기카풀")}</Pick>
              <Pick id="B008" on={p.mineOnly} onClick={() => p.setMine(!p.mineOnly)}>{t("내 글")}</Pick>
              <Pick id="B628" on={p.appliedOnly} onClick={() => p.setApplied(!p.appliedOnly)}>{t("내가 신청한 글")}</Pick>
              <Pick id="B009" on={p.regionCount > 0} onClick={() => { setOpen(false); p.onRegion(); }}>{t("지역")}{p.regionCount > 0 ? ` ${p.regionCount}${t("곳")}` : ""}</Pick>
            </Group>
            <div className="flex gap-2 pt-1">
              <button type="button" data-block-id="B615" data-block-name="필터 초기화" disabled={!on.length} onClick={p.onReset} className={`${btnGhost} !w-auto shrink-0 !px-5 !py-3.5 !text-[15px] disabled:opacity-50`}><span className="flex items-center gap-1.5"><ResetIcon />{t("초기화")}</span></button>
              <button type="button" data-block-id="B614" data-block-name="필터 결과 보기" onClick={() => { setOpen(false); requestAnimationFrame(() => window.scrollTo({ top: 0 })); }} className="num flex-1 rounded-2xl bg-accent px-4 py-3.5 text-[16px] font-semibold text-white active:opacity-90">{p.searching ? t("찾는 중…") : `${n}${t("건 보기")}`}</button>
            </div>
          </div>
        </Sheet>,
        document.body,
      )}
    </>
  );
}
