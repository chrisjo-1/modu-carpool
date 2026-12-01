"use client";
import { useEffect, useState } from "react";
import { Card, api, useT } from "./ui";

/**
 * 자동 등록(2026-12-01 사용자 지시): 정한 요일·시각에 1회 카풀 글이 저절로 올라가고, 그때마다 같은 길 상대에게 알림.
 * AutoSetup = 등록 화면(새 1회 글) 안 설정 칸, AutoPostList = 내 정보 › 내 카풀 › 자동 등록 목록.
 */
export type AutoSetupValue = { on: boolean; days: string; leadHours: number; weeks: number };
const DAYS: [string, string][] = [["1", "월"], ["2", "화"], ["3", "수"], ["4", "목"], ["5", "금"], ["6", "토"], ["0", "일"]];
const LEADS: [number, string][] = [[0, "전날 저녁 8시"], [1, "출발 1시간 전"], [2, "출발 2시간 전"], [3, "출발 3시간 전"], [6, "출발 6시간 전"], [12, "출발 12시간 전"]];
const WEEKS = [2, 4, 8];
const dayText = (days: string) => DAYS.filter(([v]) => days.includes(v)).map(([, l]) => l).join("·");
const leadText = (h: number) => LEADS.find(([v]) => v === h)?.[1] ?? "";

export function AutoSetup({ value, onChange, role, firstDay }: { value: AutoSetupValue; onChange: (v: AutoSetupValue) => void; role: "driver" | "rider"; firstDay: string }) {
  const t = useT();
  const other = role === "rider" ? t("운전자") : t("탑승자");
  const tone = role === "rider" ? "border-mint bg-mint text-white" : "border-accent bg-accent text-white";
  const toggleDay = (d: string) => {
    const has = value.days.includes(d);
    const next = has ? value.days.replace(d, "") : value.days + d;
    onChange({ ...value, days: next });
  };
  return (
    <Card data-block-id="C473" data-block-name="자동 등록 설정" className="space-y-3 p-5">
      <label className="flex items-start justify-between gap-3">
        <span>
          <b className="block text-[16px]">{t("매주 자동으로 올리기")}</b>
          <span className="text-[13px] leading-relaxed text-sub">{t("고른 요일마다 같은 시각 카풀이 저절로 올라가고, 그때마다 요일·시간이 맞는")} {other}{t("에게 먼저 알려요.")}</span>
        </span>
        <input data-block-id="F462" type="checkbox" className={`mt-1 h-6 w-6 shrink-0 ${role === "rider" ? "accent-mint" : "accent-accent"}`} checked={value.on}
          onChange={(e) => onChange({ ...value, on: e.target.checked, days: e.target.checked && !value.days ? firstDay : value.days })} />
      </label>
      {value.on && (
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-sm text-sub">{t("요일")}</p>
            <div className="grid grid-cols-7 gap-1">
              {DAYS.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={value.days.includes(v)} onClick={() => toggleDay(v)}
                  className={`rounded-lg border py-2 text-[15px] font-semibold ${value.days.includes(v) ? tone : "border-line bg-white text-ink"}`}>{t(l)}</button>
              ))}
            </div>
          </div>
          <label className="block text-sm text-sub">
            {t("올리는 때")}
            <select data-block-id="F463" className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-3 text-[16px] text-ink" value={value.leadHours} onChange={(e) => onChange({ ...value, leadHours: Number(e.target.value) })}>
              {LEADS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
            </select>
          </label>
          <div>
            <p className="mb-1.5 text-sm text-sub">{t("기간")}</p>
            <div className="grid grid-cols-3 gap-2">
              {WEEKS.map((w) => (
                <button key={w} type="button" aria-pressed={value.weeks === w} onClick={() => onChange({ ...value, weeks: w })}
                  className={`rounded-lg border py-2 text-[15px] font-semibold ${value.weeks === w ? tone : "border-line bg-white text-ink"}`}>{w}{t("주")}</button>
              ))}
            </div>
          </div>
          <p className="text-[13px] leading-relaxed text-sub">{t("출발 시각·경로·비용·메모는 지금 올리는 글과 같아요. 평일 출퇴근 시간 밖에 출발하는 날은 무료로 올라가요. 내 정보 › 자동 등록에서 언제든 멈출 수 있어요.")}</p>
        </div>
      )}
    </Card>
  );
}

type Item = { id: string; role: string; origin: string; dest: string; days: string; timeGo: string; leadHours: number; until: string; active: boolean; made: number; asked: number; next: { date: string; publishAt: number } | null };

export function AutoPostList({ toast }: { toast: (m: string) => void }) {
  const t = useT();
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState("");
  const load = () => api<{ items: Item[] }>("/api/auto-posts").then((r) => setItems(r.ok ? r.data.items : []));
  useEffect(() => {
    load();
  }, []);
  const act = async (it: Item, what: "on" | "off" | "del") => {
    if (what === "del" && !window.confirm(t("이 자동 등록을 지울까요? 이미 올라간 글은 그대로 남아요."))) return;
    setBusy(it.id + what);
    const r = what === "del" ? await api(`/api/auto-posts?id=${it.id}`, "DELETE") : await api("/api/auto-posts", "PATCH", { id: it.id, active: what === "on" });
    setBusy("");
    if (!r.ok) return toast(t(r.error));
    toast(t(what === "on" ? "자동 등록을 다시 켰어요." : what === "off" ? "자동 등록을 멈췄어요." : "자동 등록을 지웠어요."));
    load();
  };
  const when = (ms: number) => new Date(ms).toLocaleString("ko-KR", { month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" });
  if (!items) return <p className="px-5 py-4 text-[14px] text-sub">{t("불러오는 중…")}</p>;
  if (!items.length)
    return <p className="px-5 py-5 text-[14px] leading-relaxed text-sub">{t("아직 자동 등록이 없어요. 1회 카풀을 올릴 때 '매주 자동으로 올리기'를 켜면 여기서 관리해요.")}</p>;
  return (
    <ul data-block-id="C474" data-block-name="자동 등록 목록" className="divide-y divide-line">
      {items.map((it) => (
        <li key={it.id} className={`space-y-2 px-5 py-4 ${it.active ? "" : "opacity-70"}`}>
          <p className="truncate font-semibold">{it.origin} → {it.dest}</p>
          <p className="num text-[13px] text-sub">
            {t("매주")} {dayText(it.days)} {it.timeGo} {t("출발")} · {t(leadText(it.leadHours))} · {it.until}{t("까지")}
          </p>
          <p className="num text-[13px]">
            {it.active ? (it.next ? <>{t("다음에 올림")}: <b>{when(it.next.publishAt)}</b></> : t("올릴 날이 남지 않았어요")) : <span className="text-sub">{t("멈춤")}</span>}
            <span className="text-sub"> · {t("올린 글")} {it.made} · {t("받은 신청")} {it.asked}</span>
          </p>
          <div className="flex justify-end gap-2">
            {it.active ? (
              <button type="button" data-block-id="B533" data-block-name="자동 등록 멈춤" aria-busy={busy === it.id + "off"} disabled={!!busy} onClick={() => act(it, "off")} className="rounded-xl border border-line bg-white px-3 py-2 text-[14px] font-semibold text-ink">{t("멈추기")}</button>
            ) : (
              <button type="button" data-block-id="B534" data-block-name="자동 등록 다시 켜기" aria-busy={busy === it.id + "on"} disabled={!!busy} onClick={() => act(it, "on")} className={`rounded-xl px-3 py-2 text-[14px] font-semibold text-white ${it.role === "rider" ? "bg-mint" : "bg-accent"}`}>{t("다시 켜기")}</button>
            )}
            <button type="button" data-block-id="B535" data-block-name="자동 등록 지우기" aria-busy={busy === it.id + "del"} disabled={!!busy} onClick={() => act(it, "del")} className="rounded-xl border border-line bg-white px-3 py-2 text-[14px] font-semibold text-sub">{t("지우기")}</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
