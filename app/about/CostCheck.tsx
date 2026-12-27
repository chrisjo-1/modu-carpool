"use client";
import { useState } from "react";
import { inCommuteWindow } from "@/lib/time";

const DAYS = ["월", "화", "수", "목", "금", "토", "일", "공휴일"];
const WINDOWS = [[420, 540], [1080, 1200]];

/** 요일·시각을 고르면 카풀 비용을 받을 수 있는지 보여 준다. 시간대 규칙은 글 등록과 같은 lib/time.ts를 쓴다. */
export default function CostCheck() {
  const [day, setDay] = useState(0);
  const [min, setMin] = useState(480);
  const weekday = day < 5;
  const ok = weekday && inCommuteWindow(min);
  const h = Math.floor(min / 60);
  const label = `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(min % 60).padStart(2, "0")}`;
  const why = weekday ? "평일이지만 오전 7~9시, 오후 6~8시가 아니에요." : `${day === 7 ? "공휴일은" : "주말은"} 시각과 상관없이 비용을 나눌 수 없어요.`;
  return (
    <div className="chk" data-block-id="S485" data-block-name="비용 받을 수 있는지 확인">
      <div className="in">
        <h3>출발하는 날</h3>
        <div className="days" role="group" aria-label="출발하는 날">
          {DAYS.map((d, i) => (
            <button key={d} type="button" aria-pressed={i === day} onClick={() => setDay(i)}>{d}</button>
          ))}
        </div>
        <div className="t">
          <label className="lab" htmlFor="about-time">출발 시각</label>
          <output htmlFor="about-time">{label}</output>
        </div>
        <input id="about-time" type="range" min={0} max={1430} step={10} value={min} aria-valuetext={label} onChange={(e) => setMin(Number(e.target.value))} />
        <div className="bar">{weekday && WINDOWS.map(([a, b]) => <i key={a} style={{ left: `${a / 14.4}%`, width: `${(b - a) / 14.4}%` }} />)}</div>
        <div className="tick"><span style={{ left: "4%" }}>0시</span><span style={{ left: "33.3%" }}>7~9시</span><span style={{ left: "79.2%" }}>18~20시</span></div>
      </div>
      <div className={ok ? "out ok" : "out"} aria-live="polite">
        <b>{ok ? "카풀 비용을 받을 수 있어요" : "무료로만 함께 타요"}</b>
        <p>{ok ? "운전자는 이 비용을 할부금, 리스료, 렌트비에 보탤 수 있어요." : `${why} 돈을 주고받지 않으면 함께 탈 수 있어요.`}</p>
      </div>
    </div>
  );
}
