"use client";

/** 크리스마스 꾸밈(기간 안에만 App이 불러온다): 살살 내리는 눈 + 맨 위 장식 띠. 눌러지지 않고(pointer-events none) 움직임 줄이기면 눈은 안 보인다. */
const FLAKES = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 7.3 + 4) % 100,
  size: 5 + ((i * 3) % 5),
  dur: 11 + ((i * 5) % 9),
  delay: -((i * 2.3) % 14),
  drift: ((i % 2 ? 1 : -1) * (12 + ((i * 4) % 18))),
}));

export default function ChristmasLayer() {
  return (
    <>
      <div data-block-id="C503" data-block-name="크리스마스 장식 띠" aria-hidden className="xmas-garland pointer-events-none fixed inset-x-0 top-0 z-[5] h-[5px]" />
      <div data-block-id="C504" data-block-name="크리스마스 눈" aria-hidden className="xmas-snow pointer-events-none fixed inset-0 z-[5] overflow-hidden">
        {FLAKES.map((f, i) => (
          <span key={i} className="xmas-flake" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ["--dx" as string]: `${f.drift}px` }} />
        ))}
      </div>
    </>
  );
}
