import type { Metadata } from "next";

// 메일 수신거부 화면은 검색에 나오지 않게 한다.
export const metadata: Metadata = { title: "메일 수신거부", description: "모두의카풀 안내 메일을 그만 받고 싶을 때 쓰는 화면이에요.", alternates: { canonical: "/unsubscribe" }, robots: { index: false, follow: false } };

export default function UnsubscribeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
