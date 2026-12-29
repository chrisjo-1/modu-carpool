import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F5F7FA", surface: "#FFFFFF", line: "#E5E8EE", ink: "#10141C", sub: "#6B7482",
        // 로고 색(2026-11-05 새 로고: 잉크 네이비 + 코랄 점). 로고·아이콘에만 쓰고 버튼 색 규칙은 그대로.
        brand: "#101B33", coral: "#FF5A3C",
        accent: "#2F6BFF", accentSoft: "#EAF1FF", warn: "#C2410C", warnSoft: "#FFF4EC", mint: "#00754A", mintSoft: "#E7F7EE",
        violet: "#7C3AED", violetSoft: "#F3EEFF",
        // 지하철: 고른 노선 색(SubwayTab이 lineTheme으로 CSS 변수를 넣음, 없으면 로고 남색)
        lc: "var(--lc, #101B33)", lcSoft: "var(--lc-soft, #EEF0F5)", lcInk: "var(--lc-ink, #FFFFFF)",
        mind: "#EC4899", mindSoft: "#FFF0F6", mindInk: "#BE185D",
        // 오늘의 사주 전용: 파랑(운전자색) 대신 산뜻한 복숭아 코랄(2026-12-17 사용자 지시)
        xmas: "#C8352E", newyear: "#B45309", newyearSoft: "#FEF3C7", xmasGreen: "#1E7B4B", xmasSoft: "#FDECEA", saju: "#E2552B", sajuSoft: "#FFF1EA", sajuInk: "#B8401D",
      },
      fontFamily: { sans: ["Pretendard Variable", "Pretendard", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(16,20,28,.04), 0 8px 24px rgba(16,20,28,.06)", call: "0 4px 10px rgba(0,117,74,.28), 0 12px 28px rgba(0,117,74,.42)" },
    },
  },
  plugins: [],
} satisfies Config;
