import { db } from "./server";
import type { XmasMode } from "./christmas";

/** 앱 설치 안내: off(끄기) · nudge(권유, 닫을 수 있음) · require(필수, 닫기 없음) */
export type InstallGate = "off" | "nudge" | "require";

/** 관리자가 켜는 기능 설정을 한 번에 읽는다(settings repost_on · install_gate). */
export async function features(): Promise<{ repostOn: boolean; installGate: InstallGate; christmas: XmasMode }> {
  try {
    const r = await db()`select key, value from settings where key in ('repost_on', 'install_gate', 'christmas_mode')`;
    const m = new Map(r.map((x) => [String(x.key), String(x.value)]));
    const g = m.get("install_gate");
    const xm = m.get("christmas_mode");
    return { repostOn: m.get("repost_on") === "1", installGate: g === "nudge" || g === "require" ? g : "off", christmas: xm === "on" || xm === "off" ? xm : "auto" };
  } catch {
    return { repostOn: false, installGate: "off", christmas: "auto" };
  }
}

/** 다시 올리기 버튼·하루 전 알림: 관리자가 '정책 적용'을 눌러야 가동한다(settings repost_on = '1'). */
export async function repostOn(): Promise<boolean> {
  return (await features()).repostOn;
}
