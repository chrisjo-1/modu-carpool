import { OG_BASE } from "@/lib/ogMeta";
import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import ModelForm from "@/components/ModelForm";
import { BreadcrumbLd } from "@/components/PublicPage";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "모두의카풀 공식 모델 모집",
  description: "모두의카풀 브랜드를 대표할 공식 모델을 모집합니다. 1년 계약, 월 정기 지급, 신인·경력 무관.",
  keywords: ["모두의카풀 모델", "카풀 앱 모델 모집", "공식 모델 모집", "브랜드 모델 모집", "신인 모델 모집", "광고 모델 모집"],
  alternates: { canonical: "/model" },
  openGraph: { ...OG_BASE, title: "모두의카풀 공식 모델 모집", description: "1년 계약, 월 정기 지급, 신인·경력 무관. 지금 지원서를 보내 주세요.", url: "/model", type: "website", locale: "ko_KR" },
};

export default function ModelPage() {
  return (
    <PublicPage blockId="S308" name="공식 모델 모집" crumbs={[{ href: "/model", label: "공식 모델 모집" }]}>
      <BreadcrumbLd items={[{ name: "모두의카풀", url: SITE_URL }, { name: "공식 모델 모집", url: `${SITE_URL}/model` }]} />
      <h1 className="text-[26px] font-extrabold leading-tight text-ink">모두의카풀 공식 모델을 모집합니다</h1>
      <p className="mt-3 text-sub">출퇴근길이 함께 가는 시간이 되도록, 모두의카풀의 얼굴이 되어 주실 분을 찾습니다.</p>
      <ul className="mt-5 space-y-1.5 rounded-2xl bg-accentSoft px-5 py-4 text-[14px] text-ink">
        <li><b>활동 기간</b> 1년 (협의 후 계약)</li>
        <li><b>모델료</b> 경력·활동 범위에 따라 협의, 매월 정기 지급</li>
        <li><b>활동 분야</b> 앱·홈페이지, SNS, 광고 콘텐츠</li>
        <li><b>지원 자격</b> 신인·경력 무관, 성인</li>
      </ul>
      <ModelForm />
    </PublicPage>
  );
}
