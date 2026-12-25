"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { useT } from "@/components/ui";

type LL = [number, number];
const BLUE = "#2F6BFF", GREEN = "#00754A"; // 토큰 accent·mint와 같은 값(leaflet엔 글자로)

/** 글 상세 경로 지도(2026-12-25): 그 글의 출발→도착만 그린다. 열 때만 불러온다. */
export default function PostRouteMap({ o, d, role }: { o: LL; d: LL | null; role: "driver" | "rider" }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const [touch, setTouch] = useState(false);
  const [move, setMove] = useState(false);
  useEffect(() => {
    let alive = true;
    import("leaflet").then((L) => {
      if (!alive || !box.current || mapRef.current) return;
      const tc = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      setTouch(tc);
      const map = L.map(box.current, { zoomControl: false, dragging: !tc, scrollWheelZoom: false, attributionControl: true });
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(map);
      const color = role === "driver" ? BLUE : GREEN;
      const pts: LL[] = [o];
      if (d) {
        L.polyline([o, d], { color, weight: 4, opacity: 0.75, dashArray: "6 6" }).addTo(map);
        pts.push(d);
      }
      const dot = (p: LL, fill: string, label: string) =>
        L.circleMarker(p, { radius: 7, color: "#fff", weight: 2, fillColor: fill, fillOpacity: 1 }).bindTooltip(label, { permanent: true, direction: "top", offset: [0, -6] }).addTo(map);
      dot(o, color, t("출발"));
      if (d) dot(d, "#1E3A8A", t("도착"));
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 15 });
      else map.setView(o, 15);
    });
    return () => {
      alive = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // 좌표는 글마다 한 번 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggle = () => {
    const m = mapRef.current;
    if (!m) return;
    if (move) m.dragging.disable();
    else m.dragging.enable();
    setMove(!move);
  };
  return (
    <div data-block-id="C946" data-block-name="글 상세 경로 지도" className="relative isolate z-0">
      <div ref={box} className="h-[220px] w-full overflow-hidden rounded-2xl bg-bg" aria-label={t("출발에서 도착까지 경로 지도")} />
      {touch && (
        <button type="button" data-block-id="B592" data-block-name="글 상세 지도 움직이기" onClick={toggle}
          className="absolute right-2 top-2 z-[400] min-h-0 rounded-lg border border-line bg-white px-2.5 py-1 text-[12px] font-semibold text-ink">
          {move ? t("움직이기 끄기") : t("지도 움직이기")}
        </button>
      )}
      <p className="mt-1 text-[12px] text-sub">{t("직선으로 이은 대략적인 경로예요. 정확한 만남 장소는 수락 뒤 채팅에서 정해요.")}</p>
    </div>
  );
}
