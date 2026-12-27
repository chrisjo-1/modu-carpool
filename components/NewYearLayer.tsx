"use client";

/** 새해 꾸밈(기간 안에만 App이 불러온다): 맨 위 금색 띠만(2026-12-27 사용자 지적: 떨어지는 색종이가 오히려 불편해 뺌). 눌러지지 않는다(pointer-events none). */
export default function NewYearLayer() {
  return (
    <>
      <div data-block-id="C506" data-block-name="새해 장식 띠" aria-hidden className="ny-band pointer-events-none fixed inset-x-0 top-0 z-[5] h-[5px]" />
    </>
  );
}
