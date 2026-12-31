import RequestSms from "@/components/admin/RequestSms";

/** 관리자 메일의 [글쓴이에게 문자 보내기]가 여는 화면. 메일 앱(지메일)이 sms: 주소를 막아서 웹 주소로 거쳐 간다. */
export default async function Page({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  return <RequestSms id={typeof r === "string" ? r : ""} />;
}
