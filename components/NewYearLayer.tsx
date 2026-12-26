"use client";

/** 새해 꾸밈(기간 안에만 App이 불러온다): 살살 떨어지는 색종이 + 맨 위 금색 띠. 눌러지지 않고(pointer-events none) 움직임 줄이기면 색종이는 안 보인다. */
const COLORS = ["#E3B341", "#C8352E", "#2F6BFF", "#00A878", "#F59E0B"];
const BITS = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 6.1 + 3) % 100,
  w: 5 + ((i * 3) % 4),
  h: 8 + ((i * 5) % 5),
  dur: 10 + ((i * 5) % 9),
  delay: -((i * 2.1) % 14),
  drift: (i % 2 ? 1 : -1) * (10 + ((i * 4) % 20)),
  color: COLORS[i % COLORS.length],
}));

export default function NewYearLayer() {
  return (
    <>
      <div data-block-id="C506" data-block-name="새해 장식 띠" aria-hidden className="ny-band pointer-events-none fixed inset-x-0 top-0 z-[5] h-[5px]" />
      <div data-block-id="C507" data-block-name="새해 색종이" aria-hidden className="ny-confetti pointer-events-none fixed inset-0 z-[5] overflow-hidden">
        {BITS.map((f, i) => (
          <span key={i} className="ny-bit" style={{ left: `${f.left}%`, width: f.w, height: f.h, background: f.color, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ["--dx" as string]: `${f.drift}px` }} />
        ))}
      </div>
    </>
  );
}
