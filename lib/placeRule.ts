import type { Place } from "./types";

/**
 * 출발지·도착지는 위치(좌표)가 있어야 저장한다(2026-12-01 사용자 지시 '임의로 입력하면 저장하지 말고,
 * 주변 주소를 고르게 한 뒤 세부 장소는 채팅으로 다시 정하게 안내'). 좌표가 없으면 매칭·지도·지역 글씨에서 빠진다.
 */
export const PLACE_PICK_MSG = "출발지·도착지는 목록에서 가까운 장소를 고르거나 지도에서 찍어 주세요. 정확한 만남 장소는 채팅에서 정하면 돼요.";

export const hasCoord = (p: Pick<Place, "lat" | "lng">) => p.lat != null && p.lng != null && Number.isFinite(p.lat) && Number.isFinite(p.lng);
