"use client";
import StationSign from "./StationSign";
import { useEffect, useState } from "react";
import { SEAT_BENCHES, doorOfSeat, parseSeat, seatId, seatLabel, type SeatPos } from "@/lib/subwayPosition";
import { useT } from "../ui";

/**
 * 차량 안을 위에서 내려다본 좌석 그림. 좌석을 눌러 고른다(readOnly면 표시만).
 * 위·아래 벽에 좌석이 있고, 문 4개(1~4번) 사이에 7석, 양 끝에 노약자석 3석이 있다.
 */
const U = 9; // 좌석 한 칸 너비
const DOOR = 16;
const X0 = 16;
const WALL_Y = { A: 22, B: 106 } as const;
const SEAT_H = 22;

type Seg = { kind: "bench"; bench: number; x: number } | { kind: "door"; door: number; x: number };

function layout(): Seg[] {
  const out: Seg[] = [];
  let x = X0;
  SEAT_BENCHES.forEach((n, b) => {
    out.push({ kind: "bench", bench: b, x });
    x += n * U;
    if (b < 4) {
      out.push({ kind: "door", door: b + 1, x });
      x += DOOR;
    }
  });
  return out;
}
const SEGS = layout();

/**
 * 그림의 왼쪽(1번 문 쪽)이 열차 앞쪽이다. 진행 방향을 보고 서면 그림의 위쪽 줄이 오른쪽, 아래쪽 줄이 왼쪽이다.
 * next: 다음역 이름(알면 화살표 옆에 함께 보여 준다).
 */
export default function SeatMap({ value, onChange, readOnly = false, car, next, line, station }: { value: string; onChange?: (seat: string) => void; readOnly?: boolean; car?: string; next?: string; line?: string; station?: string }) {
  const t = useT();
  const sel = parseSeat(value);
  // 보는 방향(2026-12-08 사용자 지시 '탑승 위치가 반대면 자리를 특정하기 어려움'): 열차가 가는 쪽(휴대폰 화면의 왼쪽·오른쪽)과
  // 문이 열리는 쪽(화면의 위·아래)을 고르면 그림이 그에 맞게 돌아간다. 저장값(벽 A/B·구간·순번)은 늘 열차 앞쪽 기준이라 그대로.
  const [heading, setHeading] = useState<"L" | "R">("L");
  const [doorEdge, setDoorEdge] = useState<"top" | "bottom">("bottom");
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("modu.seatView") || "null");
      if (v && (v.h === "L" || v.h === "R")) setHeading(v.h);
      if (v && (v.d === "top" || v.d === "bottom")) setDoorEdge(v.d);
    } catch {}
  }, []);
  const setView = (h: "L" | "R", d: "top" | "bottom") => {
    setHeading(h);
    setDoorEdge(d);
    try {
      localStorage.setItem("modu.seatView", JSON.stringify({ h, d }));
    } catch {}
  };
  const flip = !readOnly && heading === "R"; // 오른쪽으로 달리면 그림을 180도 돌린다(앞쪽이 오른쪽, 오른쪽 줄이 아래)
  const topWall: "A" | "B" = flip ? "B" : "A";
  const doorWall: "A" | "B" = doorEdge === "top" ? topWall : topWall === "A" ? "B" : "A";
  const mx = (x: number, w: number) => (flip ? 340 - x - w : x);
  const my = (y: number, h: number) => (flip ? 150 - y - h : y);
  // 휴대폰에서 좌석이 작아서, 그림을 누르면 그 구간을 아래에 크게 펼쳐 정확한 좌석을 고르게 한다.
  const [focus, setFocus] = useState<{ wall: "A" | "B"; bench: number } | null>(sel ? { wall: sel.wall, bench: sel.bench } : null);
  const pick = (p: SeatPos) => {
    if (readOnly || !onChange) return;
    setFocus({ wall: p.wall, bench: p.bench });
    onChange(seatId(p));
  };
  return (
    <figure className="space-y-2">
      {!readOnly && (
        <div className="space-y-1.5 rounded-xl border border-line bg-white p-2.5" data-block-id="C483" data-block-name="그림 방향 고르기">
          <div className="flex items-center gap-2 text-[12px]">
            <span className="w-[74px] shrink-0 font-semibold text-ink">{t("열차 가는 쪽")}</span>
            <div className="flex flex-1 gap-1.5">
              {([["L", "← 왼쪽"], ["R", "오른쪽 →"]] as const).map(([k, label]) => (
                <button key={k} type="button" data-block-id={k === "L" ? "B548" : "B549"} aria-pressed={heading === k} onClick={() => setView(k, doorEdge)} className={`min-h-[36px] flex-1 rounded-lg border text-[13px] font-semibold ${heading === k ? "border-brand bg-brand text-white" : "border-line bg-white text-ink"}`}>
                  {t(label)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-[12px]">
            <span className="w-[74px] shrink-0 font-semibold text-ink">{t("문 열리는 쪽")}</span>
            <div className="flex flex-1 gap-1.5">
              {([["top", "↑ 위"], ["bottom", "↓ 아래"]] as const).map(([k, label]) => (
                <button key={k} type="button" data-block-id={k === "top" ? "B550" : "B551"} aria-pressed={doorEdge === k} onClick={() => setView(heading, k)} className={`min-h-[36px] flex-1 rounded-lg border text-[13px] font-semibold ${doorEdge === k ? "border-brand bg-brand text-white" : "border-line bg-white text-ink"}`}>
                  {t(label)}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11.5px] leading-snug text-sub">{t("내가 탄 열차가 휴대폰 화면 기준 어느 쪽으로 가는지, 문이 어느 쪽에서 열렸는지 고르면 그림이 맞춰져요.")}</p>
        </div>
      )}
      {flip ? (
        <div data-block-id="C131" data-block-name="진행 방향" className="flex items-center justify-end gap-1.5 text-[13px] font-semibold text-brand">
          {next && <span className="font-normal text-sub">{t("다음역")} {next} ·</span>}
          <span>{t("진행 방향")}</span>
          <svg width="28" height="12" viewBox="0 0 28 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M1 6h25M21 1l5 5-5 5" />
          </svg>
        </div>
      ) : line && station ? (
        <StationSign line={line} station={station} next={next} />
      ) : (
      <div data-block-id="C131" data-block-name="진행 방향" className="flex items-center gap-1.5 text-[13px] font-semibold text-brand">
        <svg width="28" height="12" viewBox="0 0 28 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M27 6H2M7 1L2 6l5 5" />
        </svg>
        <span>{t("진행 방향")}</span>
        {next && <span className="font-normal text-sub">· {t("다음역")} {next}</span>}
      </div>
      )}
      <svg viewBox="0 0 340 150" role={readOnly ? "img" : "group"} aria-label={t("차량 안 좌석 그림")} className="h-auto w-full select-none">
        {/* 차체 */}
        <rect x="2" y="12" width="336" height="126" rx="18" fill="#FFFFFF" stroke="#D9DEE8" strokeWidth="1.25" />
        {/* 통로 */}
        <line x1="14" y1="75" x2="326" y2="75" stroke="#E6E9F0" strokeWidth="1" strokeDasharray="4 4" />
        {SEGS.map((s) =>
          s.kind === "door" ? (
            <g key={`d${s.door}`}>
              <rect x={mx(s.x, DOOR)} y="9" width={DOOR} height="6" rx="2" fill={!readOnly && doorEdge === "top" ? "#1E2A5A" : "#FFFFFF"} stroke={!readOnly && doorEdge === "top" ? "#1E2A5A" : "#B9C2D3"} strokeWidth="1" />
              <rect x={mx(s.x, DOOR)} y="135" width={DOOR} height="6" rx="2" fill={!readOnly && doorEdge === "bottom" ? "#1E2A5A" : "#FFFFFF"} stroke={!readOnly && doorEdge === "bottom" ? "#1E2A5A" : "#B9C2D3"} strokeWidth="1" />
              <text x={mx(s.x, DOOR) + DOOR / 2} y="79" textAnchor="middle" fontSize="13" fontWeight="700" fill="#4B5568">{s.door}</text>
            </g>
          ) : (
            (["A", "B"] as const).map((wall) =>
              Array.from({ length: SEAT_BENCHES[s.bench] }, (_, i) => {
                const p: SeatPos = { wall, bench: s.bench, index: i + 1 };
                const on = !!sel && seatId(sel) === seatId(p);
                const priority = s.bench === 0 || s.bench === 4;
                return (
                  <rect
                    key={`${wall}${s.bench}-${i}`}
                    x={mx(s.x + i * U, U) + 0.75}
                    y={my(WALL_Y[wall], SEAT_H)}
                    width={U - 1.5}
                    height={SEAT_H}
                    rx="2.5"
                    fill={on ? "#7C3AED" : priority ? "#FFF4E5" : "#F3EEFF"}
                    stroke={on ? "#7C3AED" : priority ? "#F5C98B" : "#DCD3F7"}
                    strokeWidth="1"
                    role={readOnly ? undefined : "button"}
                    tabIndex={readOnly ? undefined : 0}
                    aria-label={readOnly ? undefined : seatLabel(p)}
                    aria-pressed={readOnly ? undefined : on}
                    style={{ cursor: readOnly ? "default" : "pointer" }}
                    onClick={() => pick(p)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pick(p);
                      }
                    }}
                  />
                );
              })
            )
          )
        )}
      </svg>
      {!readOnly && focus && (
        <div className="space-y-1.5">
          <p className="text-[12px] text-sub">
            {focus.wall === "A" ? t("진행 방향 오른쪽 줄") : t("진행 방향 왼쪽 줄")}{focus.wall === doorWall ? ` (${t("문 열리는 쪽")})` : ""} · {focus.bench === 0 ? t("1번 문 앞 노약자석") : focus.bench === 4 ? t("4번 문 뒤 노약자석") : `${focus.bench}~${focus.bench + 1}${t("번 문 사이")}`}
          </p>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${SEAT_BENCHES[focus.bench]}, minmax(0, 1fr))` }}>
            {Array.from({ length: SEAT_BENCHES[focus.bench] }, (_, k) => {
              const i = flip ? SEAT_BENCHES[focus.bench] - 1 - k : k; // 돌려 보면 순번도 거꾸로 늘어선다
              const p: SeatPos = { wall: focus.wall, bench: focus.bench, index: i + 1 };
              const on = !!sel && seatId(sel) === seatId(p);
              return (
                <button key={k} type="button" aria-pressed={on} aria-label={seatLabel(p)} onClick={() => pick(p)} className={`min-h-[44px] rounded-lg border text-[14px] font-semibold ${on ? "border-lc bg-brand text-white" : "border-line bg-white text-ink"}`}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {/* 표시만 할 때는 바로 옆에 같은 자리 글(spotText)이 있어 겹치므로 숨긴다(2026-11-16 사용자 지시) */}
      {!readOnly && (
        <figcaption className="text-center text-[12px] text-sub">
          {sel ? <><b className="num text-[14px] text-ink">{car ? `${car}-${doorOfSeat(sel)}` : `${doorOfSeat(sel)}${t("번 문")}`}</b> · {seatLabel(sel)}</> : t("앉은 자리 근처를 누르면 아래에 크게 펼쳐져요. 숫자는 문 번호, 주황색은 노약자석이에요.")}
        </figcaption>
      )}
    </figure>
  );
}
