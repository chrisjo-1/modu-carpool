/** 크리스마스 꾸밈(2026-12-18 사용자 지시 '크리스마스 분위기, 지나면 원래대로'):
 *  기간 안(한국 날짜)에는 저절로 켜지고 끝나면 저절로 꺼진다. 관리자가 settings `christmas_mode`로 강제 켜기(on)·끄기(off)도 가능. */
export type XmasMode = "auto" | "on" | "off";
export const XMAS_FROM = "2026-12-18";
export const XMAS_TO = "2026-12-26";

export function kstDay(now: number = Date.now()): string {
  return new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function xmasActive(mode: XmasMode | undefined, now: number = Date.now()): boolean {
  if (mode === "off") return false;
  if (mode === "on") return true;
  const d = kstDay(now);
  return d >= XMAS_FROM && d <= XMAS_TO;
}

/** 앱 안 이모티콘 교체표(위급 🚨는 그대로 둔다) */
const SWAP: Record<string, string> = { "🚗": "🛷", "💰": "🎁", "📄": "🎄", "🔔": "🔔" };

/** 꾸밈이 켜져 있으면 크리스마스 이모티콘으로, 아니면 그대로(App이 html의 data-xmas를 정한다). */
export function em(e: string): string {
  if (typeof document === "undefined") return e;
  return document.documentElement.dataset.xmas === "1" ? SWAP[e] ?? e : e;
}
