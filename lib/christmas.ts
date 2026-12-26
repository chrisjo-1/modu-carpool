/** 크리스마스 꾸밈(2026-12-18 사용자 지시 '크리스마스 분위기, 지나면 원래대로'):
 *  기간 안(한국 날짜)에는 저절로 켜지고 끝나면 저절로 꺼진다. 관리자가 settings `christmas_mode`로 강제 켜기(on)·끄기(off)도 가능. */
export type XmasMode = "auto" | "on" | "off";
export const XMAS_FROM = "2026-12-18";
export const XMAS_TO = "2026-12-26";

export function kstDay(now: number = Date.now()): string {
  return new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 새해 꾸밈(2026-12-26 사용자 지시 '크리스마스 끝났으니 새해 이미지로'): 같은 방식으로 기간 안에만 저절로 켜진다. */
export const NY_FROM = "2026-12-27";
export const NY_TO = "2027-01-10";
export type Season = "xmas" | "newyear" | null;

/** 지금 어떤 꾸밈인지. off면 없음, on이면 기간에 맞는 꾸밈(기간 밖이면 마지막 시즌 쪽), auto면 날짜대로. */
export function seasonOf(mode: XmasMode | undefined, now: number = Date.now()): Season {
  if (mode === "off") return null;
  const d = kstDay(now);
  if (d >= XMAS_FROM && d <= XMAS_TO) return "xmas";
  if (d >= NY_FROM && d <= NY_TO) return "newyear";
  if (mode === "on") return d > NY_TO || d > XMAS_TO ? "newyear" : "xmas";
  return null;
}

export function xmasActive(mode: XmasMode | undefined, now: number = Date.now()): boolean {
  if (mode === "off") return false;
  if (mode === "on") return true;
  const d = kstDay(now);
  return d >= XMAS_FROM && d <= XMAS_TO;
}

/** 앱 안 이모티콘 교체표(위급 🚨는 그대로 둔다) */
const SWAP: Record<string, string> = { "🚗": "🛷", "💰": "🎁", "📄": "🎄", "🔔": "🔔" };
const SWAP_NY: Record<string, string> = { "🚗": "🐑", "💰": "🧧", "📄": "🎊", "🔔": "🔔" }; // 2027은 정미년(양의 해)

/** 꾸밈이 켜져 있으면 크리스마스 이모티콘으로, 아니면 그대로(App이 html의 data-xmas를 정한다). */
export function em(e: string): string {
  if (typeof document === "undefined") return e;
  const v = document.documentElement.dataset.xmas;
  return v === "1" ? SWAP[e] ?? e : v === "2" ? SWAP_NY[e] ?? e : e;
}
