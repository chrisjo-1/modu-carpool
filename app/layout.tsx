import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_URL } from "@/lib/site";

const title = "카풀 앱 모두의카풀 — 출퇴근 카풀 구하기·지하철 앉아가기";
const description =
  "카풀 앱 모두의카풀(구 워프)에서 방향이 같은 사람과 출퇴근 카풀을 무료로 구하세요. 정기카풀·카풀 CALL·경로 분석, 여성 안심동행, 앉을 칸을 알려 주는 지하철 앉아가기까지.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "모두의카풀",
  alternates: { canonical: "/", types: { "application/rss+xml": [{ url: "/rss.xml", title: "모두의카풀 새 카풀" }] } },
  // 네이버 서치어드바이저 소유확인 메타 태그(공개 값, 비밀 아님)
  verification: {
    google: "eLd5SsUGNzcSx7NFQkSXCKxO2F4nhRVbdqWemv0Wvbo",
    other: { "naver-site-verification": "e146666753d353b3be8c06d95a0eddd5e9832aa8" },
  },
  title: { default: title, template: "%s | 모두의카풀" },
  description,
  keywords: ["카풀", "카풀 앱", "카풀 어플", "카풀 앱 추천", "카풀 구하기", "모두의카풀", "출퇴근 카풀", "정기카풀", "지하철 앉아가기", "워프 카풀", "모카"],
  authors: [{ name: "모두의카풀" }],
  robots: { index: true, follow: true },
  openGraph: { type: "website", locale: "ko_KR", url: "/", title, description, siteName: "모두의카풀", images: [{ url: "/og-v2.png", width: 1200, height: 630, alt: "모두의카풀 — 출퇴근 카풀·지하철 앉아가기·여성 안심동행" }] },
  twitter: { card: "summary_large_image" }, // 제목·설명·그림은 각 페이지 openGraph에서 채워진다(lib/ogMeta.ts)
  formatDetection: { telephone: false },
  appleWebApp: { capable: true, title: "모두의카풀", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#F5F7FA" };

// 검색엔진용 구조화 데이터: 웹앱 + 운영 주체
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebApplication", name: "모두의카풀", url: SITE_URL, description, applicationCategory: "TravelApplication", operatingSystem: "Web, iOS, Android", inLanguage: ["ko", "en", "ja", "zh"], offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" } },
    { "@type": "Organization", name: "모두의카풀", alternateName: ["모두의 카풀", "모카", "워프 카풀"], url: SITE_URL, logo: `${SITE_URL}/icon-512.png` },
    { "@type": "WebSite", name: "모두의카풀", alternateName: "카풀 앱 모두의카풀", url: SITE_URL, inLanguage: "ko" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('modu.seen')==='1')document.documentElement.setAttribute('data-seen','1')}catch(e){}window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__bip=e})" }} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
        {children}
      </body>
    </html>
  );
}
