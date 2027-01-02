/**
 * 공유 미리보기(카카오톡·네이버 등) 공통값. Next는 페이지가 openGraph를 따로 적으면 layout 값을 통째로 바꾸므로
 * (그림·사이트 이름이 빠진다, 2027-01-03 점검) 페이지마다 `openGraph: { ...OG_BASE, title, url }`로 쓴다.
 * 트위터 카드는 layout에 card만 두어 제목·설명·그림이 각 페이지의 openGraph에서 저절로 채워진다.
 */
export const OG_BASE = {
  type: "website" as const,
  locale: "ko_KR",
  siteName: "모두의카풀",
  images: [{ url: "/og-v2.png", width: 1200, height: 630, alt: "모두의카풀 — 출퇴근 카풀·지하철 앉아가기·여성 안심동행" }],
};
