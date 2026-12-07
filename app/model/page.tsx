import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import ModelForm from "@/components/ModelForm";

export const metadata: Metadata = {
  title: "모두의카풀 공식 모델 모집",
  description: "모두의카풀 브랜드를 대표할 공식 모델을 모집합니다. 1년 계약, 월 정기 지급, 신인·경력 무관.",
  alternates: { canonical: "/model" },
};

export default function ModelPage() {
  return (
    <PublicPage blockId="S308" name="공식 모델 모집" crumbs={[{ href: "/model", label: "공식 모델 모집" }]}>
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
