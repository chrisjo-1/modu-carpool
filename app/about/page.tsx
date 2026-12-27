import type { Metadata } from "next";
import { BreadcrumbLd } from "@/components/PublicPage";
import { SITE_URL } from "@/lib/site";
import CostCheck from "./CostCheck";
import "./about.css";

/** 서비스 설명 페이지(2026-12-27). 정적 화면이며 DB 요청이 없다. 비용 확인(CostCheck)만 브라우저에서 움직인다. */
const title = "쉬운 설명서 — 카풀 비용·CALL·안심동행";
const description = "모두의카풀이 처음이라면 여기부터. 카풀 비용을 받을 수 있는 시간, 정기카풀과 CALL의 차이, 연락처 공개 시점, 안심동행, 지하철 앉아가기를 그림으로 쉽게 설명해요.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
  openGraph: { title: "모두의카풀 쉬운 설명서", description, url: "/about", images: [{ url: "/og-v2.png", width: 1200, height: 630 }] },
};

export default function Page() {
  return (
    <main className="ab" data-block-id="S475" data-block-name="쉬운 설명서">
      <BreadcrumbLd items={[{ name: "모두의카풀", url: SITE_URL }, { name: "쉬운 설명서", url: `${SITE_URL}/about` }]} />
<header className="b hero" data-block-id="S476" data-block-name="첫 화면"><div className="w">
<a className="logo" href="/"><svg viewBox="12 14 178 82" aria-hidden="true"><path d="M24 84V56a30 30 0 0 1 60 0v8a12 12 0 0 0 24 0v-8a30 30 0 0 1 60 0v28" fill="none" stroke="#101B33" strokeWidth="15" strokeLinecap="round"/><circle cx="168" cy="78" r="13" fill="#FF5A3C"/></svg>모두의카풀</a>
<div className="top"><div><h1>가는 길이 겹치면<br />같이 타는 서비스예요</h1>
<p>매일 가는 출퇴근길의 빈자리를 나누고, 그 비용으로 내 차 할부금, 리스료, 렌트비 부담을 덜어요. 최종 목표는 금융사와 연결한 자동상환이에요.</p>
<nav className="jump" aria-label="헷갈리는 부분 바로가기"><a href="#goal">할부금이 줄어요?</a><a href="#cost">돈을 내나요?</a><a href="#which">CALL이 뭐예요?</a><a href="#contact">내 연락처는요?</a><a href="#safe">안전한가요?</a><a href="#seat">지하철은 뭐예요?</a></nav></div>
<div className="say"><img src="/about/guide.webp" alt="모두의카풀 안내 캐릭터" width="128" height="128" /><p>처음이라 헷갈리는 부분, 여기서 하나씩 풀어 드릴게요.</p></div></div>
<svg className="road l" viewBox="0 0 1080 270" role="img" aria-label="운전자와 탑승자의 길이 중간에 합쳐져 같은 회사 방향으로 가는 그림">
<path d="M70 70C230 70 250 150 400 150H1010" fill="none" stroke="#fff" strokeWidth="46" strokeLinecap="round"/><path d="M150 225C270 225 270 150 400 150" fill="none" stroke="#fff" strokeWidth="46" strokeLinecap="round"/>
<path d="M70 70C230 70 250 142 400 142H1010" fill="none" stroke="#2F6BFF" strokeWidth="9" strokeLinecap="round"/><path d="M150 225C270 225 270 158 400 158H1010" fill="none" stroke="#00754A" strokeWidth="9" strokeLinecap="round"/>
<circle cx="70" cy="70" r="15" fill="#2F6BFF" stroke="#fff" strokeWidth="5"/><text x="98" y="50" fontSize="19" fill="#2F6BFF">운전자 집</text>
<circle cx="150" cy="225" r="15" fill="#00754A" stroke="#fff" strokeWidth="5"/><text x="60" y="190" fontSize="19" fill="#00754A">탑승자 집</text>
<text x="400" y="108" fontSize="19" fill="#101B33">여기서 만나요</text><circle cx="400" cy="150" r="13" fill="#FF5A3C" stroke="#fff" strokeWidth="5"/>
<g transform="translate(620 88)"><path d="M6 50V38q0-9 10-11l18-3L50 8q5-6 14-6h36q9 0 15 6l15 16 20 4q10 2 10 12v10q0 6-6 6H12q-6 0-6-6z" fill="#101B33"/><path d="M46 24 57 12q3-3 8-3h15v15zM87 9h12q6 0 10 4l10 11H87z" fill="#cfe0ff"/><circle cx="40" cy="56" r="13" fill="#101B33" stroke="#fff" strokeWidth="5"/><circle cx="126" cy="56" r="13" fill="#101B33" stroke="#fff" strokeWidth="5"/></g>
<text x="620" y="205" fontSize="19" fill="#101B33">겹치는 길은 한 차로</text>
<g transform="translate(975 60)"><path d="M0 0h70v112H0z" fill="#101B33"/><path d="M12 14h14v14H12zM44 14h14v14H44zM12 42h14v14H12zM44 42h14v14H44z" fill="#cfe0ff"/></g><text x="985" y="205" fontSize="19" fill="#101B33">회사</text></svg>
<svg className="road s" viewBox="0 0 360 330" role="img" aria-label="운전자와 탑승자의 길이 중간에 합쳐져 같은 회사 방향으로 가는 그림">
<path d="M50 40C50 120 180 90 180 150V270" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round"/><path d="M310 40C310 120 180 90 180 150" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round"/>
<path d="M50 40C50 120 174 90 174 150V275" fill="none" stroke="#2F6BFF" strokeWidth="7" strokeLinecap="round"/><path d="M310 40C310 120 186 90 186 150V275" fill="none" stroke="#00754A" strokeWidth="7" strokeLinecap="round"/>
<circle cx="50" cy="40" r="11" fill="#2F6BFF" stroke="#fff" strokeWidth="4"/><text x="72" y="36" fontSize="16" fill="#2F6BFF">운전자 집</text><circle cx="310" cy="40" r="11" fill="#00754A" stroke="#fff" strokeWidth="4"/><text x="288" y="36" fontSize="16" fill="#00754A" textAnchor="end">탑승자 집</text>
<circle cx="180" cy="146" r="11" fill="#FF5A3C" stroke="#fff" strokeWidth="4"/><text x="208" y="151" fontSize="16" fill="#101B33">여기서 만나요</text>
<g transform="translate(118 178) scale(.8)"><path d="M6 50V38q0-9 10-11l18-3L50 8q5-6 14-6h36q9 0 15 6l15 16 20 4q10 2 10 12v10q0 6-6 6H12q-6 0-6-6z" fill="#101B33"/><path d="M46 24 57 12q3-3 8-3h15v15zM87 9h12q6 0 10 4l10 11H87z" fill="#cfe0ff"/><circle cx="40" cy="56" r="13" fill="#101B33" stroke="#fff" strokeWidth="5"/><circle cx="126" cy="56" r="13" fill="#101B33" stroke="#fff" strokeWidth="5"/></g>
<path d="M150 262h60v68h-60z" fill="#101B33"/><path d="M160 272h12v12h-12zM188 272h12v12h-12zM160 296h12v12h-12zM188 296h12v12h-12z" fill="#cfe0ff"/><text x="224" y="302" fontSize="16" fill="#101B33">회사</text></svg>
</div></header>

<section className="b goal" id="goal" data-block-id="S477" data-block-name="추구하는 방향"><div className="w"><h2>출퇴근 카풀이 내 차 할부금을 갚아 주는 날을 향해 가요</h2>
<p>기름값을 조금 아끼는 데서 끝나지 않아요. 매달 나가는 할부금, 리스료, 렌트비를 카풀 비용으로 갚아 나가는 것, 당장은 어렵지만 모두의카풀이 추구하는 방향이에요.</p>
<ol className="pay">
<li><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 32v-7l5-3 5-9h15l7 9 4 2v8h-4M16 32h15M8 32H6M12 22h25"/><circle cx="12" cy="33" r="4"/><circle cx="35" cy="33" r="4"/></svg><em>지금 돼요</em><b>출퇴근 카풀</b><span>같은 길 이웃을 태우고 출근해요.</span></li>
<li><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 6h28v36l-5-4-4 4-5-4-5 4-4-4-5 4zM17 16h14M17 24h14"/></svg><em>지금 돼요</em><b>카풀 비용</b><span>금액은 회당이나 월 정액으로 정하고, 지금은 회원끼리 직접 주고받아요.</span></li>
<li className="soon"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 19 24 8l18 11zM11 19v17M20 19v17M28 19v17M37 19v17M6 41h36"/></svg><em>추구하는 방향</em><b>금융사 연결</b><span>할부, 리스, 렌트 계약과 카풀 비용을 이어요.</span></li>
<li className="soon"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M40 20A17 17 0 0 0 10 14M8 28a17 17 0 0 0 30 6M10 6v8h8M38 42v-8h-8M18 24l4 4 8-8"/></svg><em>추구하는 방향</em><b>자동상환</b><span>카풀 비용이 월 납입금으로 바로 들어가요.</span></li></ol>
<div className="pat"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="18" r="12"/><path d="m18 18 4 4 8-8M16 28l-4 14 12-5 12 5-4-14"/></svg><p><b>이 자동상환 방식은 특허로 등록됐어요</b>금융상품 이용 고객의 출퇴근 운행을 기반으로 한 자동 상환형 카풀 정산 방법 및 시스템<small>특허 제10-3019386호 (2026년 9월 9일 등록)</small></p></div>
<p className="end"><b>지금은 예상 금액을 볼 수 있어요.</b> 운전자 모드의 경로 분석에서 월 납입금을 넣으면 카풀로 얼마를 덜 수 있는지 계산해 줘요. 실제 자동상환은 금융사와 연결된 뒤에 시작돼요.</p>
<div className="next"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 34v-7l5-3 6-9h14l7 9 4 2v8h-3M16 34h15M12 24h25"/><circle cx="12" cy="35" r="4"/><circle cx="35" cy="35" r="4"/><path d="M20 9a6 6 0 0 1 8 0M17 5a11 11 0 0 1 14 0"/></svg><div><em>모두의카풀이 추구하는 방향</em><h3>사이버캡과의 결합을 통한 새로운 수익창출 서비스가 됩니다</h3><p><b>내 차 할부금 걱정, 앞으로 모두의카풀이 풀어 가겠습니다.</b></p><p className="tiny">미래 구상이며, 테슬라와 제휴한 서비스는 아니에요.</p></div></div></div></section>

<section className="b" data-block-id="S478" data-block-name="이용 순서"><div className="w"><h2>쓰는 순서는 세 단계예요</h2>
<ol className="steps"><li><b>출퇴근 정보 등록</b><span>출발지, 도착지, 요일, 시각을 적으면 정기카풀 글로 바로 올라가요.</span></li>
<li><b>같은 길 회원 찾기</b><span>찾기 화면에서 가까운 순으로 보거나, 경로 분석으로 겹치는 길을 확인해요.</span></li>
<li><b>신청하고 대화</b><span>글쓴이가 수락하면 대화방이 열려요. 만날 곳과 시간을 정하면 끝이에요.</span></li></ol>
<p className="note"><b>신청했다고 바로 타는 게 아니에요.</b> 상대가 <b>수락</b>해야 약속을 잡을 수 있어요. 운전자와 탑승자 모드는 화면 오른쪽 위에서 바꿔요.</p></div></section>

<section className="b cost" id="cost" data-block-id="S479" data-block-name="비용 안내"><div className="w"><h2>카풀 비용은 평일 출퇴근 시간에만 받을 수 있어요</h2>
<p>가입, 글 올리기, 신청, 대화는 무료예요. 함께 타는 것도 무료가 원칙이고, 법이 허용한 시간에만 비용을 주고받아요. 그 비용이 내 차 월 납입금 부담을 덜어 줘요. 출발 시각을 골라 확인해 보세요.</p>
<CostCheck />
<div className="two"><p><b>왜 시간이 정해져 있나요?</b>자가용으로 돈을 받고 태우는 건 원칙적으로 금지예요. 여객자동차 운수사업법이 평일 출퇴근 시간의 카풀만 예외로 두고 있어요.</p>
<p><b>얼마가 적당한가요?</b>법에 정해진 금액은 없어요. 영업이 아니라 내 차에 드는 비용을 함께 부담하는 선에서 서로 정해 주세요.</p></div>
<p className="small">이해를 돕기 위한 안내이며 법률 자문이 아니에요. 비용을 받는 경우 사고 보상 범위는 가입한 자동차보험사에 확인해 주세요.</p></div></section>

<section className="b" id="which" data-block-id="S480" data-block-name="기능 구분"><div className="w"><h2>이름이 비슷해도 쓰는 때가 달라요</h2>
<ul className="pick"><li><q>매일 같은 시간에 출근해요</q><div><b>정기카풀</b>요일과 시각을 맞춰 꾸준히 함께 타요. 대화방에서 계약서로 만날 곳, 비용, 기간을 정해 둘 수 있어요.</div></li>
<li><q>오늘이나 내일, 한 번 탈 차가 필요해요</q><div><b>CALL</b>탑승자가 주변 운전자에게 “같이 가요”를 보내요. 운전자가 수락해야 이어져요.</div></li>
<li><q>내 길에 누가 있는지 먼저 보고 싶어요</q><div><b>경로 분석</b>부르는 기능이 아니라 보는 기능이에요. 내 길과 겹치는 운전자와 탑승자를 지도에서 확인해요.</div></li>
<li><q>택시를 여럿이 나눠 타고 싶어요</q><div><b>택시동승 호출</b>CALL 화면 안에 있어요. 택시를 불러 주는 게 아니라 같이 탈 사람을 찾아 줘요. 요금은 함께 타는 분끼리 나눠요.</div></li></ul>
<div className="call"><h3>CALL은 택시처럼 바로 오지 않아요</h3>
<svg className="tl l" viewBox="0 0 1080 150" role="img" aria-label="지금부터 30분 안은 부를 수 없고, 30분 뒤부터 24시간 뒤까지 출발을 고를 수 있음"><rect x="10" y="50" width="170" height="44" rx="8" fill="#e8ebf1"/><rect x="186" y="50" width="884" height="44" rx="8" fill="#00754A"/><text x="95" y="79" fontSize="18" fill="#4b566b" textAnchor="middle">너무 급해요</text><text x="628" y="79" fontSize="20" fill="#fff" textAnchor="middle">이 사이의 출발 시각을 고를 수 있어요</text><circle cx="12" cy="30" r="8" fill="#FF5A3C"/><text x="28" y="36" fontSize="18" fill="#101B33">지금</text><text x="186" y="36" fontSize="18" fill="#101B33">30분 뒤</text><text x="1070" y="36" fontSize="18" fill="#101B33" textAnchor="end">24시간 뒤</text><text x="10" y="130" fontSize="17" fill="#4b566b">출발 15분 전까지 수락한 운전자가 없으면 호출은 저절로 끝나요.</text></svg>
<svg className="tl s" viewBox="0 0 340 104" role="img" aria-label="지금부터 30분 안은 부를 수 없고, 30분 뒤부터 24시간 뒤까지 출발을 고를 수 있음"><rect y="38" width="72" height="44" rx="8" fill="#e8ebf1"/><rect x="76" y="38" width="264" height="44" rx="8" fill="#00754A"/><text x="208" y="66" fontSize="16" fill="#fff" textAnchor="middle">고를 수 있는 출발 시각</text><circle cx="7" cy="19" r="6" fill="#FF5A3C"/><text x="18" y="25" fontSize="16" fill="#101B33">지금</text><text x="76" y="25" fontSize="16" fill="#101B33">30분 뒤</text><text x="340" y="25" fontSize="16" fill="#101B33" textAnchor="end">24시간 뒤</text><text x="36" y="66" fontSize="15" fill="#4b566b" textAnchor="middle">안 돼요</text></svg>
<p className="facts"><span><b>하루 2번</b>까지</span><span><b>오전 6시~밤 10시</b>에만</span><span>연락 방법을 <b>먼저 등록</b>해야 해요</span><span>필요한 크레딧은 <b>CALL 화면</b>에서 확인해요</span></p></div></div></section>

<section className="b ct" id="contact" data-block-id="S481" data-block-name="연락처 공개"><div className="w"><h2>연락처는 수락한 상대에게만 보여요</h2>
<p>휴대폰 번호는 연락 방법으로 받지 않아요. 카카오톡, LINE 같은 메신저 아이디를 등록해요.</p>
<div className="ba"><div><h3>수락 전</h3><dl><div><dt>길과 시각</dt><dd>보여요</dd></div><div><dt>메신저 아이디</dt><dd>가려져요</dd></div><div><dt>차량번호</dt><dd>가려져요</dd></div></dl></div>
<div><h3>수락 후</h3><dl><div><dt>길과 시각</dt><dd>보여요</dd></div><div><dt>메신저 아이디</dt><dd>서로 보여요</dd></div><div><dt>차량번호</dt><dd>보여요</dd></div></dl></div></div>
<p className="note white"><b>예외가 하나 있어요.</b> 신청을 받은 글쓴이가 24시간 넘게 답하지 않으면, 신청한 분에게 글쓴이의 메신저 아이디를 비상 연락처로 알려 줘요. 원하지 않으면 내 정보에서 끌 수 있어요.</p></div></section>

<section className="b sf" id="safe" data-block-id="S482" data-block-name="안심동행"><div className="w"><h2>안심동행은 도착할 때까지 확인해 주는 기능이에요</h2>
<p>여성 회원이 수락된 카풀의 대화방에서 신청해요. 운영팀이 차에 함께 타는 것은 아니고, 앱으로 확인하고 필요하면 전화해요.</p>
<ol className="flow"><li><b>신청과 동의</b><span>프로필 사진과 알림이 있어야 신청할 수 있고, 상대가 동의해야 시작돼요.</span></li><li><b>탑승 체크</b><span>뒷자리에 탔다고 누르고 예상 도착 시각을 정해요.</span></li><li><b>10분마다 질문</b><span>불편함이 없는지 물어요. 3분 넘게 답이 없으면 운영팀 화면에 떠요.</span></li><li><b>도착했어요</b><span>버튼을 누르면 끝나요. 등록한 전화번호는 지워져요.</span></li></ol>
<p className="sos"><b>위급하면 먼저 112에 신고하세요.</b> 안심동행은 보조 장치라 안전을 완전히 보장하지는 않아요. 새로 시작할 수 있는 시간은 오전 6시부터 밤 10시까지예요.</p></div></section>

<section className="b" id="seat" data-block-id="S483" data-block-name="지하철 앉아가기"><div className="w"><h2>지하철 앉아가기는 카풀과 다른 기능이에요</h2>
<p>차가 없는 날 써요. 내가 탄 뒤 1~3정거장 안에 내리는 분을 찾아 그 자리를 이어받게 연결해 줘요. 지금은 출근 방향만 이어 줘요.</p>
<svg className="tr l" viewBox="0 0 1080 190" role="img" aria-label="내가 탄 뒤 두 정거장 뒤에 상대가 내리고 그 자리에 앉아 가는 그림"><path d="M40 90H1040" stroke="#dfe4ec" strokeWidth="16" strokeLinecap="round"/><path d="M540 90H1040" stroke="#101B33" strokeWidth="16" strokeLinecap="round"/><g fill="#fff" stroke="#101B33" strokeWidth="6"><circle cx="40" cy="90" r="14"/><circle cx="290" cy="90" r="14"/><circle cx="790" cy="90" r="14"/><circle cx="1040" cy="90" r="14"/></g><circle cx="540" cy="90" r="19" fill="#FF5A3C" stroke="#fff" strokeWidth="6"/><g fontSize="20" fill="#101B33"><text x="26" y="50">내가 타요</text><text x="540" y="50" textAnchor="middle">상대가 내려요</text><text x="1054" y="50" textAnchor="end">내가 내려요</text><text x="290" y="145" textAnchor="middle" fill="#4b566b">잠깐 서서 가요</text><text x="790" y="145" textAnchor="middle">여기부터 앉아서 가요</text></g></svg>
<svg className="tr s" viewBox="0 0 340 300" role="img" aria-label="내가 탄 뒤 상대가 내리고 그 자리에 앉아 가는 그림"><path d="M30 24V276" stroke="#dfe4ec" strokeWidth="13" strokeLinecap="round"/><path d="M30 130V276" stroke="#101B33" strokeWidth="13" strokeLinecap="round"/><g fill="#fff" stroke="#101B33" strokeWidth="5"><circle cx="30" cy="24" r="11"/><circle cx="30" cy="276" r="11"/></g><circle cx="30" cy="130" r="15" fill="#FF5A3C" stroke="#fff" strokeWidth="5"/><g fontSize="18" fill="#101B33"><text x="62" y="30">내가 타요</text><text x="62" y="82" fill="#4b566b">잠깐 서서 가요 (1~3정거장)</text><text x="62" y="136">상대가 내려요</text><text x="62" y="208">여기부터 앉아서 가요</text><text x="62" y="282">내가 내려요</text></g></svg>
<p className="note">상대가 없어도 쓸 수 있어요. <b>앉을 칸 찾기</b>가 시간대별 혼잡도로 앉기 쉬운 칸을 추정해 알려 줘요. 참고용이라 실제와 다를 수 있어요. <a href="/subway">노선별 안내 보기</a></p></div></section>

<section className="b qa" data-block-id="S484" data-block-name="짧은 질문"><div className="w"><h2>자주 나오는 말, 짧게 풀었어요</h2>
<dl><div><dt>크레딧은 돈인가요?</dt><dd>앱 안에서 쌓이는 점수예요. 가입, 출석, 카풀 글 올리기로 모으고 일부 기능에 써요. 카풀 비용과는 별개예요.</dd></div>
<div><dt>회원 번호는 뭔가요?</dt><dd>가입하면 자동으로 붙는 8자리 번호예요. 이름 대신 사진과 이 번호로 서로를 구분해요.</dd></div>
<div><dt>상대를 어떻게 믿나요?</dt><dd>프로필 사진, 운전자 등급 배지, 지난 카풀 별점을 보고 골라요. 불편한 회원은 신고하거나 차단할 수 있어요.</dd></div>
<div><dt>워프 회원이었는데요?</dt><dd>워프가 모두의카풀로 바뀌었어요. 가입할 때 워프 고유번호나 이메일을 입력하면 확인 메일이 와요. <a href="/warp">옮기는 방법</a></dd></div></dl>
<p className="go"><a href="/">모두의카풀 시작하기</a><a href="/faq">자주 묻는 질문 전체 보기</a></p></div></section>
    </main>
  );
}
