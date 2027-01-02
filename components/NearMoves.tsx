"use client";
import { useEffect, useState } from "react";
import { useLang, useT } from "./ui";

type NearPost = { id: string; role: "driver" | "rider"; origin: string; dest: string; regular: boolean; timeGo: string; departAt: number };
type Move = { area: string; n: number; drivers: number; riders: number; lat: number; lng: number; posts: NearPost[] };
export type Near = { radius: number; n: number; drivers: number; riders: number; areas: number; moves: Move[] };

const NAVY = "#101B33", CORAL = "#FF5A3C"; // 토큰 brand·coral과 같은 값(leaflet은 글자로 넘겨야 함)
const LINES = 12, LABELS = 5;
/** "경기 성남시 분당구" → "분당구"(지도 이름표는 짧게). 서버가 만든 글자지만 HTML에 넣으므로 기호는 뺀다 */
const shortArea = (a: string) => (a.split(" ").pop() ?? a).replace(/[<>&"']/g, "");

/** 내 출발지 3km 원과 많이 가는 지역까지의 선. 선이 굵을수록 많이 간다. */
export function drawNearMoves(
  L: typeof import("leaflet"), map: import("leaflet").Map, layer: import("leaflet").LayerGroup,
  from: [number, number], near: Near | null, area: string, onArea: (a: string) => void, fit: boolean, reveal: boolean, avoid: [number, number][] = [],
) {
  layer.clearLayers();
  const ring = L.circle(from, { radius: (near?.radius ?? 3) * 1000, color: CORAL, weight: 2, dashArray: "6 6", fillColor: CORAL, fillOpacity: 0.07, interactive: false }).addTo(layer);
  const top = (near?.moves ?? []).slice(0, LINES);
  const picked = near?.moves.find((m) => m.area === area);
  if (picked && !top.includes(picked)) top.push(picked);
  const max = Math.max(1, ...top.map((m) => m.n));
  // 이름표는 많이 가는 곳부터, 서로·내 출발지 핀과 겹치지 않는 자리(아래→위→오른쪽→왼쪽)에만 놓는다
  const pt = (c: [number, number]) => map.latLngToContainerPoint(c);
  const home = pt(from);
  const size = map.getSize();
  const taken: [number, number, number, number][] = [...[home, ...avoid.map(pt)].map((h): [number, number, number, number] => [h.x - 46, h.y - 70, h.x + 46, h.y + 4]), [0, 0, 50, 112], [size.x - 200, 0, size.x, 48]] /* 확대 버튼·오른쪽 위 띠 */;
  let labels = 0;
  top.forEach((m, i) => {
    const on = m.area === area;
    const dim = !!area && !on;
    const to: [number, number] = [m.lat, m.lng];
    const pick = () => onArea(on ? "" : m.area);
    L.polyline([from, to], { color: NAVY, weight: (on ? 3 : 2) + (m.n / max) * 5, opacity: dim ? 0.15 : on ? 0.95 : 0.5 }).on("click", pick).addTo(layer);
    L.circleMarker(to, { radius: on ? 8 : 6, color: "#fff", weight: 2, fillColor: NAVY, fillOpacity: dim ? 0.3 : 1 }).on("click", pick).addTo(layer);
    if (area ? !on : labels >= LABELS) return;
    const text = `${shortArea(m.area)} ${m.n}명`;
    const w = [...text].reduce((s, c) => s + (/[0-9 ]/.test(c) ? 7 : 12), 20), h = 22, c = pt(to);
    const spot = ([[-w / 2, 9], [-w / 2, -9 - h], [10, -h / 2], [-10 - w, -h / 2]] as const).find(([x, y]) => {
      const [l, t, r, b] = [c.x + x, c.y + y, c.x + x + w, c.y + y + h];
      return l > 2 && r < size.x - 2 && t > 2 && b < size.y - 2 && taken.every((k) => r < k[0] || l > k[2] || b < k[1] || t > k[3]);
    }) ?? (on ? ([-w / 2, 9] as const) : null);
    if (spot) {
      labels++;
      taken.push([c.x + spot[0] - 2, c.y + spot[1] - 2, c.x + spot[0] + w + 2, c.y + spot[1] + h + 2]);
      L.marker(to, {
        zIndexOffset: 3000 - i, title: `${m.area} ${m.n}명`,
        icon: L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0],
          html: `<div style="position:absolute;left:${spot[0]}px;top:${spot[1]}px;width:${w}px;box-sizing:border-box;text-align:center;background:${NAVY};color:#fff;border-radius:999px;font:700 12px/22px Pretendard,sans-serif;white-space:nowrap;box-shadow:0 2px 6px rgba(16,27,51,.3)">${text}</div>` }),
      }).on("click", pick).addTo(layer);
    }
  });
  if (fit) {
    const b = ring.getBounds();
    // 먼 지역까지 다 넣으면 3km 원이 점처럼 작아진다. 15km 안쪽만 맞추고 먼 곳은 선이 화면 밖으로 이어진다
    top.slice(0, LABELS + 3).filter((m) => map.distance(from, [m.lat, m.lng]) < 15000).forEach((m) => b.extend([m.lat, m.lng]));
    map.fitBounds(b, { padding: [30, 34], maxZoom: 13 });
  } else if (reveal && picked && !map.getBounds().contains([picked.lat, picked.lng])) {
    // 화면 밖의 먼 지역을 고르면 그곳까지 보이게
    map.fitBounds(ring.getBounds().extend([picked.lat, picked.lng]), { padding: [44, 44] });
  }
}

/** 지도 아래 목록(C531): 많이 가는 지역 순서. 누르면 그 지역으로 가는 카풀 글이 펼쳐진다. */
export default function NearMoves({ near, error, area, onArea, onOpen }: { near: Near | null; error: string; area: string; onArea: (a: string) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [all, setAll] = useState(false);
  // 지도에서 아래쪽 지역을 고르면 목록도 펼친다
  useEffect(() => { if (area && near && near.moves.findIndex((m) => m.area === area) >= LABELS) setAll(true); }, [area, near]);
  if (error) return <p role="alert" className="rounded-2xl bg-bg px-4 py-3 text-[14px] text-sub">{t(error)}</p>;
  if (!near) return <p className="rounded-2xl bg-bg px-4 py-3 text-[14px] text-sub">{t("주변 3km를 살펴보는 중…")}</p>;
  if (near.n === 0) return <p className="rounded-2xl bg-bg px-4 py-3 text-[14px] text-sub">{t("아직 내 출발지 3km 안에서 출발하는 회원이 없어요.")}</p>;
  const list = all ? near.moves : near.moves.slice(0, LABELS);
  const max = near.moves[0].n;
  const when = (p: NearPost) => p.regular ? `${t("정기")} ${p.timeGo}`.trim()
    : new Date(p.departAt).toLocaleString(lang === "ko" ? "ko-KR" : "en-US", { month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" });
  return (
    <div data-block-id="C531" data-block-name="내 주변 3km 이동" className="space-y-2">
      <div className="rounded-2xl bg-bg px-4 py-3">
        <p className="text-[15px] font-bold">{t("내 출발지 3km 안에서")} {near.n}{t("명이 출발해요")}</p>
        <p className="text-[13px] text-sub">{t("운전자")} {near.drivers}{t("명")} · {t("탑승자")} {near.riders}{t("명")} · {t("가는 지역")} {near.areas}{t("곳")}</p>
      </div>
      <p className="pt-1 text-[15px] font-semibold">{t("많이 가는 곳")}</p>
      <ul className="space-y-1.5">
        {list.map((m, i) => {
          const on = m.area === area;
          return (
            <li key={m.area} className={`overflow-hidden rounded-xl border bg-white ${on ? "border-brand" : "border-line"}`}>
              <button type="button" data-block-id="B632" data-block-name="가는 지역" aria-expanded={on} onClick={() => onArea(on ? "" : m.area)} className="block w-full px-3 py-2.5 text-left">
                <span className="flex items-baseline gap-2">
                  <span className="num w-5 shrink-0 text-[13px] text-sub">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{m.area}</span>
                  <b className="num shrink-0 text-[15px] text-brand">{m.n}{t("명")}</b>
                </span>
                <span className="mt-1.5 flex items-center gap-2 pl-7">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round((m.n / max) * 100)}%` }} /></span>
                  <span className="shrink-0 text-[12px] text-sub">{t("운전자")} {m.drivers} · {t("탑승자")} {m.riders}</span>
                </span>
              </button>
              {on && (
                <div className="space-y-1.5 border-t border-line bg-bg p-2">
                  {m.posts.map((p) => (
                    <button key={p.id} type="button" data-block-id="B633" data-block-name="주변 카풀 글 보기" onClick={() => onOpen(p.id)} className="flex w-full items-center gap-2 rounded-lg bg-white px-3 py-2 text-left">
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold ${p.role === "driver" ? "bg-accentSoft text-accent" : "bg-mintSoft text-mint"}`}>{p.role === "driver" ? t("운전자") : t("탑승자")}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{p.origin} → {p.dest}</span><span className="num block text-[12px] text-sub">{when(p)}</span></span>
                      <span aria-hidden className="text-sub">›</span>
                    </button>
                  ))}
                  {m.posts.length === 0 && <p className="px-2 py-1 text-[13px] text-sub">{t("워프 회원만 있어서 아직 볼 수 있는 글이 없어요.")}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {near.moves.length > LABELS && <button type="button" data-block-id="B634" data-block-name="가는 지역 더 보기" onClick={() => setAll((v) => !v)} className="min-h-[44px] w-full rounded-xl border border-line bg-white text-[14px] font-semibold">{all ? t("접기") : `${near.moves.length - LABELS}${t("곳 더 보기")}`}</button>}
      <p className="text-[12px] text-sub">{t("선이 굵을수록 많이 가는 곳이에요. 지역을 누르면 그쪽으로 가는 카풀을 볼 수 있어요.")}</p>
    </div>
  );
}
