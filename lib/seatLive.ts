import { getMyTrain, listRequests } from "./seatDb";
import { realtimeLine, realtimeReady, trainPositions } from "./seoulRealtime";
import { routePath } from "./subwayRoute";

/**
 * 수락된 매칭에서 '자리를 내주는 분'이 탄 열차의 실제 위치로 남은 정거장 수를 센다(2026-12-13 사용자 지시 '실제 열차 위치로 하차 안내').
 * 내주는 분이 오늘 탄 열차를 골라 둔 경우에만 가능하고, 열차가 만나는 역~자리 나는 역 구간 위에 없으면 null(예전 시각 추정을 계속 씀).
 * 열차번호·상대 정보는 돌려주지 않는다(남은 정거장 수만).
 */
export async function liveStopsLeft(requestId: string, userId: string): Promise<{ stopsLeft: number } | null> {
  if (!realtimeReady()) return null;
  const { incoming, outgoing } = await listRequests(userId);
  const v = [...incoming, ...outgoing].find((r) => r.id === requestId && r.status === "accepted");
  if (!v || !v.pair) return null;
  const giver = v.pair.role === "take" ? v.otherUser : userId;
  const train = await getMyTrain(giver);
  if (!train || !realtimeLine(train.line)) return null;
  const path = routePath(train.line, v.pair.meetStation, v.pair.seatStation);
  if (!path || path.length < 2) return null;
  const pos = (await trainPositions(train.line).catch(() => [])).find((p) => p.trainNo === train.trainNo);
  if (!pos) return null;
  const idx = path.indexOf(pos.station);
  if (idx < 0) return null; // 구간 밖(아직 만나는 역 전이거나 이미 지나감)
  return { stopsLeft: path.length - 1 - idx };
}
