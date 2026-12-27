"use client";
import { OCCUPATION_LABEL } from "@/lib/schools";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import ReportChat from "@/components/admin/ReportChat";
import AdminChats from "@/components/admin/Chats";
import MemberCode from "@/components/admin/MemberCode";
import AdminMail from "@/components/admin/Mail";
import AdminSend from "@/components/admin/Send";
import AdminSubway from "@/components/admin/Subway";
import Funnel from "@/components/admin/Funnel";
import { CONTACT_TYPES, JOIN_SOURCES } from "@/lib/types";

/** 마지막 접속을 '방금·n분 전·n시간 전'으로 */
const lastSeenText = (ms: number) => {
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  if (min < 60 * 24 * 7) return `${Math.floor(min / 60 / 24)}일 전`;
  return new Date(ms).toLocaleDateString("ko-KR");
};

const AdminOpsLog = dynamic(() => import("@/components/admin/OpsLog"), { ssr: false });
const AdminVisits = dynamic(() => import("@/components/admin/Visits"), { ssr: false });
const AdminLeaveSms = dynamic(() => import("@/components/admin/LeaveSms"), { ssr: false });
const AdminPhoneSms = dynamic(() => import("@/components/admin/PhoneSms"), { ssr: false });
const AdminSeo = dynamic(() => import("@/components/admin/Seo"), { ssr: false });
const AdminSaju = dynamic(() => import("@/components/admin/Saju"), { ssr: false });
const AdminSafety = dynamic(() => import("@/components/admin/Safety"), { ssr: false });
const Legacy = dynamic(() => import("@/components/admin/Legacy"), { ssr: false });
const Credits = dynamic(() => import("@/components/admin/Credits"), { ssr: false });
const AdminNotices = dynamic(() => import("@/components/admin/Notices"), { ssr: false });
const AdminKeywords = dynamic(() => import("@/components/admin/Keywords"), { ssr: false });
const AdminFeedback = dynamic(() => import("@/components/admin/Feedback"), { ssr: false });
const AdminHelp = dynamic(() => import("@/components/admin/Help"), { ssr: false });
const AdminStats = dynamic(() => import("@/components/admin/Stats"), { ssr: false });
const AdminDocs = dynamic(() => import("@/components/admin/Docs"), { ssr: false });
const AdminModels = dynamic(() => import("@/components/admin/Models"), { ssr: false });
const AdminRadius = dynamic(() => import("@/components/admin/Radius"), { ssr: false });
const AdminSite = dynamic(() => import("@/components/admin/Site"), { ssr: false });
const AdminBanners = dynamic(() => import("@/components/admin/Banners"), { ssr: false });
const AdminChatBanner = dynamic(() => import("@/components/admin/ChatBanner"), { ssr: false });
const AdminPopups = dynamic(() => import("@/components/admin/Popups"), { ssr: false });
const AdminRepost = dynamic(() => import("@/components/admin/Repost"), { ssr: false });
const AdminChristmas = dynamic(() => import("@/components/admin/Christmas"), { ssr: false });
const AdminRetention = dynamic(() => import("@/components/admin/Retention"), { ssr: false });
const AdminInstall = dynamic(() => import("@/components/admin/Install"), { ssr: false });
const AdminBubbles = dynamic(() => import("@/components/admin/Bubbles"), { ssr: false });
const AdminCallHistory = dynamic(() => import("@/components/admin/CallHistory"), { ssr: false });
const AdminDemo = dynamic(() => import("@/components/admin/Demo"), { ssr: false });
const AdminRequests = dynamic(() => import("@/components/admin/Requests"), { ssr: false });
// 출퇴근 지도(leaflet)는 탭을 열 때만 불러온다.
const AdminFlowMap = dynamic(() => import("@/components/admin/FlowMap"), { ssr: false });
const AdminSeatSim = dynamic(() => import("@/components/admin/SeatSim"), { ssr: false });
const AdminWarpPools = dynamic(() => import("@/components/admin/WarpPools"), { ssr: false });
const AdminWarpSync = dynamic(() => import("@/components/admin/WarpSync"), { ssr: false });
const NotifyModal = dynamic(() => import("@/components/admin/NotifyModal"), { ssr: false });
const AdminCounsel = dynamic(() => import("@/components/admin/Counsel"), { ssr: false });

/** 관리자 회원 상세의 비상연락망: 종류·아이디, 복사, 가능한 종류는 바로 열기. 전화번호 모양은 보여 주지 않는다(전화는 정기 매칭·앱 안 관리자 창에서만). */
function EmergencyContact({ type, value, open }: { type: string; value: string; open: boolean }) {
  const [copied, setCopied] = useState(false);
  const v = (value || "").trim();
  if (!v) return <span>없음</span>;
  const label = CONTACT_TYPES.find(([k]) => k === type)?.[1] || type || "연락처";
  const digits = v.replace(/\D/g, "");
  if ((digits.length >= 9 && /^[\d\s()+.-]+$/.test(v)) || /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/.test(v)) return <span>{label} · 전화번호 모양이라 여기서는 가려요 (정기 매칭 [번호 보기])</span>;
  const id = v.replace(/^@/, "");
  const href = /^https:\/\//.test(v) ? v : type === "telegram" && /^[A-Za-z0-9_]{4,}$/.test(id) ? `https://t.me/${id}` : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(v); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 복사 실패는 무시 */ }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{label}</span>
      <b className="select-all">{v}</b>
      <button type="button" onClick={copy} className="rounded-lg border border-line bg-white px-2 py-0.5 text-xs font-semibold text-sub">{copied ? "복사됨" : "복사"}</button>
      {href && <a href={href} target="_blank" rel="noreferrer" className="rounded-lg bg-brand px-2 py-0.5 text-xs font-semibold text-white">열기</a>}
      <span className={`text-xs ${open ? "text-sub" : "text-warn"}`}>{open ? "답이 늦으면 공개 동의" : "공개 동의 안 함 · 관리자만 확인"}</span>
    </span>
  );
}

type PostRow = { id: string; origin: string; dest: string; depart_at: number; role: string; kind: string; cost: string; price: number; regular: boolean; days: string; time_go: string; status: string; note: string; email: string; name: string; blocked: boolean; test: boolean };
type UserRow = {
  id: string; email: string; name: string; member_code: string; blocked: boolean; test: boolean; credits: number; created_at: number; lastSeen: number | null; lastPost: number | null; posts: number; tier: string; tier_set: string; legacy_stars: number; legacy_reviews: number; legacy_rides: number; is_warp: boolean; is_new_warp: boolean;
  bio: string; contact: string; contact_type: string; contact_open?: boolean; gender: string; role_pref: string; occupation?: string; school?: string; school_campus?: string; join_source: string; car_no: string; car_v: number; photo: string; carPhoto: string;
  interests: string[] | null; driver_posts: number; rider_posts: number;
  withdrawn: boolean; pw_reset_required: boolean;
  commute_kind: string; commute_origin: string; commute_dest: string; commute_time: string; commute_price: number;
};
const ROLE_LABEL: Record<string, string> = { driver: "운전자", rider: "탑승자", "": "미입력" };
const JOIN_LABEL: Record<string, string> = Object.fromEntries(JOIN_SOURCES);
const GENDER_LABEL: Record<string, string> = { female: "여", male: "남", "": "미입력" };
type Flag = { id: string; reason: string; detail: string; status?: string; created_at: number; target_id: string; target_name: string; target_email: string; target_blocked: boolean };
type ReportRow = Flag & { reporter_name: string; reporter_email: string };
type BlockRow = Flag & { blocker_name: string; blocker_email: string };
type Stats = {
  users: number; blocked: number; users_normal: number; users_pwreset: number; users_withdrawn: number; users_test: number;
  type_nw: number; type_nwt: number; type_ow: number; type_new: number; data_ow: number; data_nw: number;
  today_join: number; today_warp_join: number; today_leave: number; today_posts: number; today_post_del: number; today_msgs: number; today_rooms: number;
  posts: number; posts_open: number; posts_progress: number; posts_closed: number;
  requests: number; requests_pending: number; requests_declined: number; accepted: number; reports: number;
};
type DeletedPost = { id: string; post_id: string; origin: string; dest: string; role: string; regular: boolean; days: string; time_go: string; by: string; deleted_at: number; post_created_at: number | null; email: string | null; name: string | null; test: boolean | null };
type Info = { db: boolean; deletedPosts: DeletedPost[]; stats: Stats | null; userTotal: number; posts: PostRow[]; users: UserRow[]; reports: ReportRow[]; blocks: BlockRow[] };
/** 회원 필터(모두 서버에서 전체 회원 대상) */
type UserFilter = { gen: string; role: string; status: string; origin: string; from: string; to: string; seen: string; has: string; withTest: boolean };
/** 회원 타입: 신워프 명단 연결(비번 설정 전이면 임시가입) · 구워프 명단 연결 · 직접 가입 */
function memberType(u: { is_warp: boolean; is_new_warp: boolean; pw_reset_required: boolean }) {
  if (u.is_new_warp) return u.pw_reset_required ? <span className="text-sub">신워프 임시가입</span> : <span className="font-semibold text-accent">신워프 가입</span>;
  if (u.is_warp) return <span className="font-semibold">구워프 가입</span>;
  return <span>직접 가입</span>;
}

const NO_FILTER: UserFilter = { gen: "", role: "", status: "", origin: "", from: "", to: "", seen: "", has: "", withTest: false };
type TabId = "models" | "leavesms" | "phonesms" | "seo" | "saju" | "visits" | "oplog" | "safety" | "stats" | "posts" | "users" | "requests" | "flags" | "legacy" | "credits" | "notices" | "keywords" | "feedback" | "docs" | "radius" | "calls" | "site" | "demo" | "help" | "mail" | "send" | "subway" | "flows" | "simulate" | "counsel" | "chats" | "pools" | "warpsync";

/** 관리자 탭 묶음(이름표·색). 새 탭을 만들면 알맞은 묶음에 넣는다. */
const TAB_GROUPS: { label: string; text: string; soft: string; on: string; tabs: [TabId, string][] }[] = [
  { label: "현황", text: "text-accent", soft: "bg-accentSoft", on: "bg-accent border-accent", tabs: [["stats", "통계"], ["visits", "방문"], ["flows", "출퇴근 지도"], ["oplog", "운영 일지"]] },
  { label: "회원", text: "text-mint", soft: "bg-mintSoft", on: "bg-mint border-mint", tabs: [["users", "회원"], ["credits", "크레딧"], ["legacy", "구 워프 이전"]] },
  { label: "카풀", text: "text-sky-700", soft: "bg-sky-50", on: "bg-sky-700 border-sky-700", tabs: [["posts", "카풀 글"], ["requests", "신청·매칭"], ["pools", "정기 매칭"], ["warpsync", "워프동기화"], ["calls", "CALL"], ["demo", "임시글"], ["keywords", "키워드"], ["radius", "반경"]] },
  { label: "안전", text: "text-warn", soft: "bg-warnSoft", on: "bg-warn border-warn", tabs: [["chats", "채팅"], ["safety", "안심동행"], ["flags", "신고·차단"], ["feedback", "의견"], ["counsel", "상담"]] },
  { label: "소통", text: "text-violet", soft: "bg-violetSoft", on: "bg-violet border-violet", tabs: [["notices", "공지"], ["saju", "사주 문구"], ["mail", "메일"], ["send", "발송"], ["leavesms", "개인정보 문자"], ["phonesms", "휴대폰 번호"], ["models", "모델 지원"], ["help", "도움말"]] },
  { label: "설정", text: "text-sub", soft: "bg-bg", on: "bg-ink border-ink", tabs: [["site", "사이트"], ["seo", "SEO 키워드"], ["docs", "약관"], ["subway", "지하철"], ["simulate", "앉아가기 시뮬레이션"]] },
];
const REASON: Record<string, string> = { noshow: "노쇼", rude: "비매너", photo: "타인 사진", promo: "홍보성", illegal: "불법", etc: "기타" };
const TIER_NAME: Record<string, string> = { bronze: "브론즈", silver: "실버", gold: "골드" };

const fieldBase = "rounded-lg border border-line bg-white px-3 py-2 text-[15px] outline-none focus:border-accent";
const input = "w-full rounded-lg border border-line bg-white px-3 py-2 text-[15px] outline-none focus:border-accent";
const day = (ms: number) => new Date(ms).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const call = (method: string, url: string, data?: unknown) =>
  fetch(url, { method, headers: data ? { "Content-Type": "application/json" } : undefined, body: data ? JSON.stringify(data) : undefined });

export default function Admin() {
  const [state, setState] = useState<"loading" | "gate" | "in">("loading");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [msg, setMsg] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [tab, setTab] = useState<TabId>("posts");
  const [q, setQ] = useState("");
  const [uf, setUf] = useState<UserFilter>(NO_FILTER);
  const [reqStatus, setReqStatus] = useState("");
  const [member, setMember] = useState<UserRow | null>(null);
  const [notifyUser, setNotifyUser] = useState<UserRow | null>(null);
  const [edit, setEdit] = useState<PostRow | null>(null);
  const [testName, setTestName] = useState("");
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);
  const [sort, setSort] = useState("joined");
  const sortRef = useRef("joined");
  const filterRef = useRef<UserFilter>(NO_FILTER);

  const refresh = useCallback(async (query = "") => {
    const f = filterRef.current;
    const qs = new URLSearchParams({ q: query, sort: sortRef.current, gender: f.gen, role: f.role, status: f.status, origin: f.origin, from: f.from, to: f.to, seen: f.seen, has: f.has, withTest: f.withTest ? "1" : "" });
    const a = await fetch(`/api/admin?${qs}`).then((r) => r.json()).catch(() => ({ admin: false }));
    if (!a.admin) return setState("gate");
    setInfo({ db: !!a.db, deletedPosts: a.deletedPosts ?? [], stats: a.stats ?? null, userTotal: Number(a.userTotal ?? 0), posts: a.posts ?? [], users: a.users ?? [], reports: a.reports ?? [], blocks: a.blocks ?? [] });
    setState("in");
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  // 이 기기 기억하기: 지난 선택을 따르고, 처음이면 휴대폰(터치 화면)만 켠다
  useEffect(() => {
    try {
      const v = localStorage.getItem("modu.adminRemember");
      setRemember(v === null ? window.matchMedia("(pointer: coarse)").matches : v === "1");
    } catch {}
  }, []);
  /** 회원 필터를 바꾸고 다시 불러온다 */
  const setFilter = (patch: Partial<UserFilter>, query = q) => {
    const next = { ...filterRef.current, ...patch };
    filterRef.current = next;
    setUf(next);
    refresh(query);
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await call("POST", "/api/admin", { password, remember });
    try { localStorage.setItem("modu.adminRemember", remember ? "1" : "0"); } catch {}
    if (!res.ok) return setMsg((await res.json()).error ?? "실패");
    setPassword("");
    refresh();
  };

  const act = async (res: Promise<Response>, done: string) => {
    const r = await res;
    setMsg(r.ok ? done : (await r.json().catch(() => ({}))).error ?? "처리하지 못했습니다.");
    refresh(q);
  };

  const removePost = (p: PostRow) => {
    if (window.confirm(`"${p.origin} → ${p.dest}" 글을 삭제할까요? 신청과 대화도 함께 지워집니다.`)) act(call("DELETE", `/api/admin?post=${p.id}`), "글을 삭제했습니다.");
  };
  const blockTarget = async (f: Flag) => {
    if (!window.confirm(`${f.target_name || f.target_email} 회원을 이용 정지할까요? 로그인과 글쓰기가 막힙니다. 회원에게 정지 안내 메일이 발송됩니다.`)) return;
    const r = await call("PATCH", "/api/admin", { userId: f.target_id, blocked: true, notify: true, reason: REASON[f.reason] ?? "" });
    const d = await r.json().catch(() => ({}));
    setMsg(!r.ok ? d.error ?? "처리하지 못했습니다." : d.mailed === false ? "이용을 정지했습니다. 안내 메일은 보내지 못했어요(메일 설정 확인)." : "이용을 정지하고 안내 메일을 보냈습니다.");
    refresh(q);
  };
  const removeTargetPhoto = (f: Flag) => {
    if (window.confirm(`${f.target_name || f.target_email} 회원의 프로필 사진을 삭제할까요?`)) act(call("PATCH", "/api/admin", { userId: f.target_id, removePhoto: true }), "프로필 사진을 삭제했습니다.");
  };
  const who = (name: string, email: string) => (<>{name || "—"} <span className="block text-xs text-sub">{email}</span></>);
  const why = (f: Flag) => (<><b>{REASON[f.reason] ?? (f.reason || "사유 없음")}</b>{f.detail && <span className="block max-w-[280px] whitespace-pre-wrap text-xs text-sub">{f.detail}</span>}</>);
  const stop = (f: Flag) => (
    <span className="flex flex-wrap gap-x-3">
      {f.reason === "photo" && <button data-block-id="B096" data-block-name="신고 사진 삭제" className="min-h-0 text-sub underline" onClick={() => removeTargetPhoto(f)}>사진 삭제</button>}
      {f.target_blocked ? <span className="text-warn">정지됨</span> : <button data-block-id="B095" data-block-name="이용 정지" className="min-h-0 text-warn underline" onClick={() => blockTarget(f)}>이용 정지</button>}
    </span>
  );
  const makeTest = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(call("POST", "/api/admin", { action: "testUser", name: testName }), "테스트 회원을 만들었습니다.");
    setTestName("");
  };
  const enter = async (u: UserRow) => {
    const r = await call("POST", "/api/admin", { action: "enter", userId: u.id });
    if (r.ok) window.location.href = "/";
    else setMsg((await r.json().catch(() => ({}))).error ?? "들어가지 못했습니다.");
  };
  const removeUser = (u: UserRow) => {
    const label = u.name || u.email;
    const msg = u.test
      ? `테스트 회원 ${label}을(를) 삭제할까요?`
      : `${label} 회원을 삭제할까요? 회원의 글·신청·대화·크레딧 기록이 모두 지워지며 되돌릴 수 없어요.`;
    if (window.confirm(msg)) act(call("DELETE", `/api/admin?user=${u.id}`), "회원을 삭제했습니다.").then(() => setMember((m) => (m?.id === u.id ? null : m)));
  };
  const toggleBlock = (u: UserRow) => {
    const next = !u.blocked;
    if (window.confirm(next ? `${u.name || u.email} 회원을 차단할까요? 로그인과 글쓰기가 막히고 올린 글이 목록에서 사라집니다.` : `${u.name || u.email} 회원의 차단을 풀까요?`))
      act(call("PATCH", "/api/admin", { userId: u.id, blocked: next }), next ? "차단했습니다." : "차단을 풀었습니다.");
  };
  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    await act(call("PATCH", "/api/admin", { postId: edit.id, origin: edit.origin, dest: edit.dest, note: edit.note, status: edit.status }), "글을 수정했습니다.");
    setEdit(null);
  };

  if (state === "loading") return <main className="p-8 text-sub">불러오는 중…</main>;

  if (state === "gate")
    return (
      <main className="mx-auto max-w-sm px-5 py-16">
        <h1 className="text-2xl font-bold">모두의카풀 관리자</h1>
        <form onSubmit={login} className="mt-6 space-y-3" data-block-id="S090" data-block-name="관리자 로그인">
          <label className="block text-sm text-sub">
            관리자 비밀번호
            <input className={`${input} mt-1 py-3`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <label className="flex items-center gap-2 text-sm text-sub" data-block-id="F476" data-block-name="관리자 이 기기 기억하기">
            <input type="checkbox" className="h-4 w-4" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            이 기기에서 자동 로그인 (90일, 내 폰만 켜 주세요)
          </label>
          {msg && <p role="alert" className="text-sm text-warn">{msg}</p>}
          <button className="w-full rounded-xl bg-accent py-3 font-semibold text-white">들어가기</button>
        </form>
        <a href="/" className="mt-6 flex items-center text-sm text-sub underline">← 모두의카풀로 돌아가기</a>
      </main>
    );

  const s = info?.stats;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">모두의카풀 관리자</h1>
        <div className="flex gap-2">
          <a href="/" className="flex items-center rounded-xl bg-white px-4 text-sm text-sub shadow-card">사이트 보기</a>
          <button className="rounded-xl bg-white px-4 text-sm text-sub shadow-card" onClick={async () => { await call("DELETE", "/api/admin"); setState("gate"); }}>나가기</button>
        </div>
      </div>

      <section data-block-id="S091" data-block-name="현황" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {([
          ["가입 회원", s ? `${s.users.toLocaleString()}명` : "—", s ? `정상 ${s.users_normal.toLocaleString()} · 비번 미설정 ${s.users_pwreset.toLocaleString()} · 차단 ${(s.users - s.users_normal - s.users_pwreset - s.users_withdrawn - s.users_test).toLocaleString()} · 탈퇴 ${s.users_withdrawn.toLocaleString()} · 테스트 ${s.users_test.toLocaleString()}` : "", () => { setQ(""); setTab("users"); setFilter({ ...NO_FILTER, withTest: true }, ""); }],
          ["차단 회원", s ? `${s.blocked.toLocaleString()}명` : "—", "", () => { setQ(""); setTab("users"); setFilter({ ...NO_FILTER, status: "blocked", withTest: true }, ""); }],
          ["카풀 글", s ? `${s.posts.toLocaleString()}건` : "—", s ? `모집 중 ${s.posts_open.toLocaleString()} · 진행 중 ${s.posts_progress.toLocaleString()} · 마감 ${s.posts_closed.toLocaleString()}` : "", () => { setTab("posts"); refresh(q); }],
          ["신청", s ? `${s.requests.toLocaleString()}건` : "—", s ? `대기 ${s.requests_pending.toLocaleString()} · 수락 ${s.accepted.toLocaleString()} · 거절 ${s.requests_declined.toLocaleString()}` : "", () => { setReqStatus(""); setTab("requests"); }],
          ["수락된 매칭", s ? `${s.accepted.toLocaleString()}건` : "—", "", () => { setReqStatus("accepted"); setTab("requests"); }],
        ] as [string, string, string, () => void][]).map(([k, v, sub, go]) => (
          <button key={k} type="button" data-block-id="B090" data-block-name={`현황 ${k}`} onClick={go} className="flex flex-col justify-start rounded-2xl border border-line bg-white p-4 text-left shadow-card transition hover:border-accent">
            <p className="flex items-center justify-between text-sm text-sub">{k}<span aria-hidden className="text-xs text-accent">목록 →</span></p>
            <p className="num mt-1 text-xl font-bold">{v}</p>
            {sub && <p className="num mt-1 text-xs leading-snug text-sub">{sub}</p>}
          </button>
        ))}
      </section>

      {s && (
        <section data-block-id="S474" data-block-name="오늘 현황" className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {([
            ["오늘 가입", `${(s.today_join ?? 0).toLocaleString()}명`, `워프 회원 비번 설정 ${(s.today_warp_join ?? 0).toLocaleString()}명 별도`],
            ["오늘 탈퇴", `${(s.today_leave ?? 0).toLocaleString()}명`, "개인정보만 삭제는 제외"],
            ["오늘 등록 글", `${(s.today_posts ?? 0).toLocaleString()}건`, `테스트·임시글 제외${(s.today_post_del ?? 0) > 0 ? ` · 삭제됨 ${s.today_post_del}건 별도` : ""}`],
            ["오늘 채팅", `${(s.today_msgs ?? 0).toLocaleString()}건`, `대화방 ${(s.today_rooms ?? 0).toLocaleString()}개 · 메시지 기준`],
          ] as [string, string, string][]).map(([k, v, sub]) => (
            <div key={k} data-block-id="C512" data-block-name={`오늘 ${k}`} className="rounded-2xl border border-line bg-white p-4 shadow-card">
              <p className="text-sm text-sub">{k}</p>
              <p className="num mt-1 text-xl font-bold text-accent">{v}</p>
              <p className="num mt-1 text-xs leading-snug text-sub">{sub}</p>
            </div>
          ))}
        </section>
      )}

      {s && (
        <section data-block-id="S401" data-block-name="회원 타입별 인원" className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3 text-sm shadow-card">
          <span className="mr-1 text-xs font-semibold text-sub">회원 타입</span>
          {([
            ["nw", "신워프 가입", s.type_nw],
            ["nwt", "신워프 임시가입", s.type_nwt],
            ["ow", "구워프 가입", s.type_ow],
            ["new", "직접 가입", s.type_new],
          ] as [string, string, number][]).map(([k, label, v]) => (
            <button key={k} type="button" data-block-id="B401" data-block-name={`회원 타입 ${label}`} onClick={() => { setQ(""); setTab("users"); setFilter({ ...NO_FILTER, origin: k }, ""); }} className="min-h-0 rounded-full border border-line px-3 py-1 hover:border-accent">
              {label} <b className="num">{(v ?? 0).toLocaleString()}</b>
            </button>
          ))}
          <button type="button" data-block-id="B402" data-block-name="워프 데이터 보기" onClick={() => setTab("legacy")} className="min-h-0 rounded-full border border-dashed border-line px-3 py-1 text-sub hover:border-accent">
            계정 없는 데이터 · 구워프 <b className="num">{(s.data_ow ?? 0).toLocaleString()}</b> · 신워프(메일 없음) <b className="num">{(s.data_nw ?? 0).toLocaleString()}</b>
          </button>
          <span className="w-full text-xs text-sub">임시가입은 신워프 명단(고유코드 있는 회원)을 올릴 때 자동으로 만든 계정이에요. 메일이 없는 회원은 계정을 못 만들어, 가입할 때 고유코드로 연결돼요. 회원이 접속해 비밀번호를 새로 정하면 자동으로 &lsquo;신워프 가입&rsquo;으로 바뀝니다. 탈퇴·테스트 제외.</span>
        </section>
      )}
      {info?.db && <Funnel />}
      {!info?.db && <p className="rounded-xl bg-warnSoft px-4 py-3 text-sm text-warn">DB가 아직 연결되지 않았습니다. 연결 전에는 현황과 관리 기능이 동작하지 않습니다.</p>}

      {/* 탭 23개를 6묶음으로(2026-10-30 사용자 지시). 묶음마다 이름표와 색. */}
      <nav data-block-id="S414" data-block-name="관리자 탭 묶음" className="space-y-2 rounded-2xl border border-line bg-white p-3 shadow-card">
        {TAB_GROUPS.map((g) => (
          <div key={g.label} className="flex flex-wrap items-center gap-1.5">
            <span className={`w-12 shrink-0 text-[13px] font-bold ${g.text}`}>{g.label}</span>
            {g.tabs.map(([id, label]) => (
              <button key={id} type="button" onClick={() => { setTab(id); refresh(q); }} aria-pressed={tab === id}
                className={`min-h-0 rounded-lg border px-3 py-1.5 text-[14px] ${tab === id ? `${g.on} font-semibold text-white` : `${g.soft} ${g.text} border-transparent`}`}>
                {id === "flags" && s?.reports ? `${label} (${s.reports})` : label}
              </button>
            ))}
          </div>
        ))}
      </nav>

      {tab === "posts" && (
        <section data-block-id="S092" data-block-name="글 관리" className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <h2 className="text-lg font-semibold">최근 카풀 글</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="text-sub">
                <tr>{["경로", "일정", "구분", "상태", "작성자", ""].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(info?.posts ?? []).map((p) => (
                  <tr key={p.id} className={p.blocked ? "opacity-50" : ""}>
                    <td className="px-2 py-2">{p.origin} → {p.dest}{p.note && <span className="block max-w-[260px] truncate text-xs text-sub">{p.note}</span>}</td>
                    <td className="num px-2 py-2">{p.regular ? `정기 ${p.days} ${p.time_go}` : day(p.depart_at)}</td>
                    <td className="px-2 py-2">{p.role === "driver" ? "운전자" : "탑승자"} · {p.cost === "fixed" ? `${p.price.toLocaleString()}원` : p.cost === "meter" ? "비용 나눔" : "무료"}</td>
                    <td className="px-2 py-2">{p.status === "open" ? "모집 중" : p.status === "progress" ? "카풀 진행 중" : "마감"}{!p.regular && p.depart_at < Date.now() - 2 * 3600_000 && <span className="ml-1 text-xs text-sub">(출발 지남)</span>}</td>
                    <td className="px-2 py-2">{p.name} <span className="text-sub">{p.email}</span>{p.blocked && <span className="ml-1 text-warn">차단됨</span>}{p.test && <span className="ml-1 rounded-full bg-accentSoft px-2 py-0.5 text-xs font-semibold text-accent">테스트 · 실제 회원에게 안 보임</span>}</td>
                    <td className="whitespace-nowrap px-2 py-2">
                      <button data-block-id="B091" data-block-name="글 수정" className="mr-3 min-h-0 text-accent underline" onClick={() => setEdit({ ...p })}>수정</button>
                      <button data-block-id="B092" data-block-name="글 삭제" className="min-h-0 text-warn underline" onClick={() => removePost(p)}>삭제</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(info?.posts ?? []).length === 0 && <p className="py-6 text-center text-sub">글이 없습니다.</p>}
          </div>
          {(info?.deletedPosts ?? []).length > 0 && (
            <div data-block-id="C513" data-block-name="삭제된 글" className="mt-6">
              <h3 className="text-sm font-semibold">삭제된 글 · 최근 60일 <span className="font-normal text-sub">(본인 또는 관리자가 지운 글, 내용 요약만 보관)</span></h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm text-sub">
                  <tbody className="divide-y divide-line">
                    {(info?.deletedPosts ?? []).map((d) => (
                      <tr key={d.id}>
                        <td className="px-2 py-2">{d.origin} → {d.dest}</td>
                        <td className="num px-2 py-2">{d.regular ? `정기 ${d.days} ${d.time_go}` : "1회"}</td>
                        <td className="px-2 py-2">{d.role === "driver" ? "운전자" : "탑승자"}</td>
                        <td className="px-2 py-2">{d.name ?? "—"} <span>{d.email ?? ""}</span>{d.test && <span className="ml-1 text-xs">(테스트)</span>}</td>
                        <td className="num whitespace-nowrap px-2 py-2"><span className="rounded-full bg-warnSoft px-2 py-0.5 text-xs font-semibold text-warn">{d.by === "admin" ? "관리자 삭제" : "본인 삭제"}</span> {day(d.deleted_at)}{d.post_created_at ? ` · 등록 ${day(d.post_created_at)}` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "users" && (() => {
        const rows = info?.users ?? [];
        const total = info?.userTotal ?? 0;
        const filtered = JSON.stringify(uf) !== JSON.stringify(NO_FILTER) || !!q;
        return (
        <section data-block-id="S093" data-block-name="회원 관리" className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">회원 <span className="text-sm font-normal text-sub">조건에 맞는 회원 <b className="num text-ink">{total.toLocaleString()}명</b>{total > rows.length ? ` · ${rows.length}명 표시` : ""}</span></h2>
            <form onSubmit={(e) => { e.preventDefault(); refresh(q); }} className="flex gap-2">
              <input data-block-id="F090" className={`${input} w-72`} type="search" placeholder="이메일·닉네임·회원번호·차량번호·연락처" aria-label="회원 검색" value={q} onChange={(e) => setQ(e.target.value)} />
              <button className="rounded-lg bg-bg px-4 text-sm">검색</button>
              <label className="flex items-center gap-1.5 whitespace-nowrap text-sm text-sub"><input type="checkbox" checked={uf.withTest} onChange={(e) => setFilter({ withTest: e.target.checked })} />테스트 회원 포함</label>
            </form>
          </div>
          <div data-block-id="A205" data-block-name="회원 필터" className="mt-3 flex flex-wrap gap-2 text-sm">
            <select
              data-block-id="F094"
              aria-label="회원 정렬"
              className={`${fieldBase} font-semibold`}
              value={sort}
              onChange={(e) => {
                sortRef.current = e.target.value;
                setSort(e.target.value);
                refresh(q);
              }}
            >
              <option value="joined">정렬: 가입일순</option>
              <option value="seen">최근 접속순</option>
              <option value="post">최근 작성순</option>
              <option value="credits">크레딧 많은순</option>
              <option value="posts">글 많은순</option>
            </select>
            <select data-block-id="F092" aria-label="성별 필터" className={fieldBase} value={uf.gen} onChange={(e) => setFilter({ gen: e.target.value })}>
              <option value="">성별: 전체</option>
              <option value="female">여</option>
              <option value="male">남</option>
            </select>
            <select data-block-id="F093" aria-label="역할 필터" className={fieldBase} value={uf.role} onChange={(e) => setFilter({ role: e.target.value })}>
              <option value="">역할: 전체</option>
              <option value="driver">운전자</option>
              <option value="rider">탑승자</option>
              <option value="none">미입력</option>
            </select>
            <select data-block-id="F095" aria-label="상태 필터" className={fieldBase} value={uf.status} onChange={(e) => setFilter({ status: e.target.value })}>
              <option value="">상태: 전체</option>
              <option value="normal">정상</option>
              <option value="pwreset">비번 미설정</option>
              <option value="blocked">차단</option>
              <option value="withdrawn">탈퇴</option>
              <option value="test">테스트</option>
            </select>
            <select data-block-id="F096" aria-label="회원 구분 필터" className={fieldBase} value={uf.origin} onChange={(e) => setFilter({ origin: e.target.value })}>
              <option value="">회원 타입: 전체</option>
              <option value="nw">신워프 가입</option>
              <option value="nwt">신워프 임시가입</option>
              <option value="ow">구워프 가입</option>
              <option value="new">모두의카풀 직접 가입</option>
              <option value="warp">워프 전체(신·구)</option>
            </select>
            <select data-block-id="F097" aria-label="최근 접속 필터" className={fieldBase} value={uf.seen} onChange={(e) => setFilter({ seen: e.target.value })}>
              <option value="">최근 접속: 전체</option>
              <option value="7">7일 이내</option>
              <option value="30">30일 이내</option>
              <option value="90">90일 이내</option>
              <option value="old">90일 넘음</option>
              <option value="never">접속 기록 없음</option>
            </select>
            <select data-block-id="F098" aria-label="등록 정보 필터" className={fieldBase} value={uf.has} onChange={(e) => setFilter({ has: e.target.value })}>
              <option value="">등록 정보: 전체</option>
              <option value="photo">프로필 사진 있음</option>
              <option value="car">차량 등록</option>
              <option value="commute">출퇴근 정보 있음</option>
            </select>
            <label className="flex items-center gap-1 whitespace-nowrap text-sub">가입일
              <input data-block-id="F099" type="date" aria-label="가입일 시작" className={fieldBase} value={uf.from} max={uf.to || undefined} onChange={(e) => setFilter({ from: e.target.value })} />
              ~
              <input data-block-id="F100" type="date" aria-label="가입일 끝" className={fieldBase} value={uf.to} min={uf.from || undefined} onChange={(e) => setFilter({ to: e.target.value })} />
            </label>
            {filtered && <button data-block-id="B099" className="rounded-lg bg-bg px-3 text-sub" onClick={() => { setQ(""); setFilter(NO_FILTER, ""); }}>필터 해제</button>}
          </div>
          {zoom && (
            <div role="dialog" aria-modal="true" aria-label="사진 크게 보기" className="fixed inset-0 z-50 grid place-items-center bg-ink/70 p-4" onClick={() => setZoom(null)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" decoding="async" src={zoom.src} alt={zoom.alt} className="max-h-[85vh] max-w-[92vw] rounded-2xl bg-white object-contain" />
            </div>
          )}
          {member && (
            <div data-block-id="C231" data-block-name="회원 상세" className="mt-4 rounded-xl border border-line bg-bg p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="text-base font-semibold">{member.name || "—"} <span className="font-normal text-sub">{member.email}</span></p>
                <button data-block-id="B240" className="text-sub underline" onClick={() => setMember(null)}>닫기</button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <p className="mb-1 text-xs text-sub">프로필 사진</p>
                  {member.photo ? <img loading="lazy" decoding="async" src={member.photo} alt="프로필 사진" onClick={() => setZoom({ src: member.photo, alt: "프로필 사진" })} className="h-28 w-28 cursor-zoom-in rounded-xl border border-line object-cover" /> : <p className="grid h-28 w-28 place-items-center rounded-xl border border-dashed border-line text-xs text-sub">없음</p>}
                </div>
                <div>
                  <p className="mb-1 text-xs text-sub">차량 사진</p>
                  {member.carPhoto ? <img loading="lazy" decoding="async" src={member.carPhoto} alt="차량 사진" onClick={() => setZoom({ src: member.carPhoto, alt: "차량 사진" })} className="h-28 w-40 cursor-zoom-in rounded-xl border border-line object-cover" /> : <p className="grid h-28 w-40 place-items-center rounded-xl border border-dashed border-line text-xs text-sub">없음</p>}
                </div>
                <dl className="col-span-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 self-start">
                  <dt className="text-sub">최근 접속</dt><dd>{member.lastSeen ? lastSeenText(member.lastSeen) : "없음"}</dd>
                  <dt className="text-sub">희망 역할</dt><dd>{ROLE_LABEL[member.role_pref] ?? "미입력"}</dd>
                  <dt className="text-sub">가입 경로</dt><dd>{JOIN_LABEL[member.join_source] ?? "미입력"}</dd>
                  <dt className="text-sub">출퇴근 정보</dt><dd className="break-words">{member.commute_kind === "commute" ? `${member.commute_origin} → ${member.commute_dest} · ${member.commute_time} · ${member.commute_price.toLocaleString("ko-KR")}원` : member.commute_kind === "other" ? `기타 · ${member.commute_origin} → ${member.commute_dest}` : "미입력"}</dd>
                  <dt className="text-sub">글 기준</dt><dd>운전자 글 {member.driver_posts} · 탑승자 글 {member.rider_posts}</dd>
                  <dt className="text-sub">성별</dt><dd>{GENDER_LABEL[member.gender] ?? "미입력"}</dd>
                  <dt className="text-sub">하는 일</dt><dd>{OCCUPATION_LABEL[member.occupation ?? ""] ?? "미입력"}{member.school ? ` · ${member.school}${member.school_campus ? ` ${member.school_campus}` : ""}` : ""}</dd>
                  <dt className="text-sub">차량번호</dt><dd>{member.car_no || "미등록"}</dd>
                  <dt className="text-sub">비상연락망</dt><dd className="break-words"><EmergencyContact type={member.contact_type} value={member.contact} open={member.contact_open !== false} /></dd>
                  <dt className="text-sub">소개</dt><dd className="break-words">{member.bio || "없음"}</dd>
                  <dt className="text-sub">관심사</dt><dd>{member.interests?.length ? member.interests.join(", ") : "미선택"}</dd>
                </dl>
              </div>
              {member.is_warp && (
                <LegacyStats
                  key={member.id}
                  member={member}
                  onSaved={(v) => {
                    setMember((m) => (m ? { ...m, legacy_stars: v.stars, legacy_reviews: v.reviews, legacy_rides: v.rides } : m));
                    setMsg("워프 이전 기록을 저장했습니다.");
                    refresh(q);
                  }}
                />
              )}
              {!member.is_warp && <p className="mt-3 text-xs text-sub">워프 이전 기록(별점·이용 횟수)은 구 워프 회원과 대조된 회원만 넣을 수 있어요.</p>}
              <MemberCode
                userId={member.id}
                current={member.member_code}
                onApplied={(code) => {
                  setMember((m) => (m ? { ...m, member_code: code, name: m.name === m.member_code ? code : m.name } : m));
                  setMsg("고유코드를 바꿨습니다.");
                  refresh(q);
                }}
              />
            </div>
          )}
          <form onSubmit={makeTest} data-block-id="S097" data-block-name="테스트 회원 만들기" className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-bg p-3">
            <span className="text-sm font-semibold">테스트 회원</span>
            <input data-block-id="F091" className={`${fieldBase} w-48`} maxLength={20} placeholder="닉네임 (비우면 자동)" aria-label="테스트 회원 닉네임" value={testName} onChange={(e) => setTestName(e.target.value)} />
            <button data-block-id="B096" data-block-name="테스트 회원 만들기" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">만들기</button>
            <span className="text-xs text-sub">테스트 회원의 글도 실제 회원에게 그대로 보입니다.</span>
          </form>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-sub">
                <tr>{["가입일", "프로필 사진", "최근 접속", "고유코드", "차량", "차량 사진", "이메일", "역할", "성별", "운전자 등급", "글", "크레딧", "회원 타입", "상태", ""].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td className="num px-2 py-2">{new Date(u.created_at).toLocaleDateString("ko-KR")}</td>
                    <td className="px-2 py-2">{u.photo ? <img src={u.photo} alt="" loading="lazy" onClick={() => setZoom({ src: u.photo, alt: u.name })} className="h-9 w-9 cursor-zoom-in rounded-full border border-line object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-bg text-xs text-sub">없음</span>}</td>
                    <td className="num whitespace-nowrap px-2 py-2">{u.lastSeen ? lastSeenText(u.lastSeen) : <span className="text-sub">없음</span>}</td>
                    <td className="px-2 py-2 font-medium">{u.name || "—"}{u.test && <span className="ml-2 rounded-full bg-accentSoft px-2 py-0.5 text-xs font-semibold text-accent">테스트</span>}</td>
                    <td className="px-2 py-2">{u.car_no ? <span className="text-accent">{u.car_no}</span> : <span className="text-sub">미등록</span>}</td>
                    <td className="px-2 py-2">{u.carPhoto ? <img src={u.carPhoto} alt="" loading="lazy" onClick={() => setZoom({ src: u.carPhoto, alt: `${u.name} 차량` })} className="h-9 w-12 cursor-zoom-in rounded-lg border border-line object-cover" /> : <span className="grid h-9 w-12 place-items-center rounded-lg bg-bg text-xs text-sub">없음</span>}</td>
                    <td className="px-2 py-2">
                      <span className="break-all">{u.email}</span>
                      <button
                        type="button"
                        data-block-id="B509"
                        data-block-name="회원 로그인 메일 수정"
                        className="mt-1 block text-xs font-semibold text-accent"
                        onClick={() => {
                          const next = window.prompt(`${u.name || u.email} 회원의 새 로그인 메일 (본인 확인을 마친 경우만)`, "");
                          if (!next) return;
                          const memo = window.prompt("확인 근거 메모 (예: 문자로 고유코드·전화 확인)", "");
                          if (!memo) return;
                          act(call("PATCH", "/api/admin", { userId: u.id, newEmail: next.trim(), memo }), "로그인 메일을 바꿨습니다.");
                        }}
                      >
                        메일 수정
                      </button>
                    </td>
                    <td className="px-2 py-2">
                      <span className="block">희망 {ROLE_LABEL[u.role_pref] ?? "미입력"}</span>
                      <span className="block text-xs text-sub">운전자 {u.driver_posts} · 탑승자 {u.rider_posts}</span>
                    </td>
                    <td className="px-2 py-2">{GENDER_LABEL[u.gender] ?? "미입력"}{u.occupation && <span className="block text-xs text-sub">{OCCUPATION_LABEL[u.occupation] ?? ""}{u.school ? ` · ${u.school}` : ""}</span>}</td>
                    <td className="whitespace-nowrap px-2 py-2">
                      <span className="block">{u.tier ? <span className="font-semibold text-accent">{TIER_NAME[u.tier] ?? u.tier}</span> : <span className="text-sub">미부여</span>}</span>
                      <select
                        data-block-id="F150"
                        aria-label={`${u.name || u.email} 운전자 등급 지정`}
                        className="mt-1 rounded-lg border border-line bg-white px-1.5 py-1 text-xs"
                        value={u.tier_set || ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          const label = v ? TIER_NAME[v] : "자동(브론즈 조건)";
                          if (window.confirm(`${u.name || u.email} 회원의 운전자 등급을 '${label}'(으)로 바꿀까요?`)) act(call("PATCH", "/api/admin", { userId: u.id, tierSet: v }), "운전자 등급을 바꿨습니다.");
                        }}
                      >
                        <option value="">자동</option>
                        <option value="silver">실버 지정</option>
                        <option value="gold">골드 지정</option>
                      </select>
                    </td>
                    <td className="num whitespace-nowrap px-2 py-2">{u.posts}{u.lastPost && <span className="block text-xs text-sub">{lastSeenText(u.lastPost)}</span>}</td>
                    <td className="num px-2 py-2">{(u.credits ?? 0).toLocaleString("ko-KR")}</td>
                    <td className="whitespace-nowrap px-2 py-2">{memberType(u)}</td>
                    <td className="whitespace-nowrap px-2 py-2">{u.withdrawn ? <span className="text-sub">탈퇴</span> : u.blocked ? <span className="font-semibold text-warn">차단됨</span> : u.pw_reset_required ? <span className="text-sub">{u.is_new_warp ? "임시가입" : "비번 미설정"}</span> : "정상"}</td>
                    <td className="whitespace-nowrap px-2 py-2">
                      <button data-block-id="B241" data-block-name="회원 상세 보기" className="mr-3 min-h-0 font-semibold text-accent underline" onClick={() => setMember(u)}>상세</button>
                      {u.test && <button data-block-id="B097" data-block-name="이 회원으로 들어가기" className="mr-3 min-h-0 font-semibold text-accent underline" onClick={() => enter(u)}>이 회원으로 들어가기</button>}
                      {!u.withdrawn && <button data-block-id="B444" data-block-name="이 회원에게만 알림" className="mr-3 min-h-0 font-semibold text-accent underline" onClick={() => setNotifyUser(u)}>알림</button>}
                      <button data-block-id="B098" data-block-name="회원 삭제" className="mr-3 min-h-0 text-sub underline" onClick={() => removeUser(u)}>삭제</button>
                      <button data-block-id="B093" data-block-name="차단" className={`min-h-0 underline ${u.blocked ? "text-accent" : "text-warn"}`} onClick={() => toggleBlock(u)}>{u.blocked ? "차단 해제" : "차단"}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="py-6 text-center text-sub">회원이 없습니다.</p>}
            <p className="mt-3 text-xs text-sub">고른 정렬 순서로 200명까지 보입니다. 검색과 모든 필터는 전체 회원에서 찾고, 위 숫자는 조건에 맞는 전체 인원입니다. 테스트 회원은 '테스트 회원 포함'을 켜거나 상태를 '테스트'로 골라야 보입니다. 운전자 = 희망 역할 운전자·차량번호 등록·운전자 글 작성, 탑승자 = 희망 역할 탑승자·탑승자 글 작성.</p>
          </div>
        </section>
        );
      })()}

      {tab === "requests" && <AdminRequests initial={reqStatus} />}
      {tab === "legacy" && <Legacy />}
      {tab === "credits" && <Credits />}
      {tab === "mail" && <AdminMail />}
      {tab === "send" && <AdminSend />}
      {tab === "subway" && <AdminSubway />}
      {tab === "simulate" && <AdminSeatSim />}
      {tab === "flows" && <AdminFlowMap />}
      {tab === "notices" && <AdminNotices />}
      {tab === "keywords" && <AdminKeywords />}
      {tab === "feedback" && <AdminFeedback />}
      {tab === "counsel" && <AdminCounsel />}
      {tab === "help" && <AdminHelp />}
      {tab === "stats" && <AdminStats />}
      {tab === "calls" && <AdminCallHistory />}
      {tab === "chats" && <AdminChats />}
      {tab === "safety" && <AdminSafety />}
      {tab === "oplog" && <AdminOpsLog />}
      {tab === "visits" && <AdminVisits />}
      {tab === "seo" && <AdminSeo />}
      {tab === "saju" && <AdminSaju />}
      {tab === "leavesms" && <AdminLeaveSms />}
      {tab === "phonesms" && <AdminPhoneSms />}
      {tab === "pools" && <AdminWarpPools />}
      {tab === "warpsync" && <AdminWarpSync />}
      {notifyUser && <NotifyModal target={{ userId: String(notifyUser.id), label: `${notifyUser.name || "-"} · ${notifyUser.email}` }} onClose={() => setNotifyUser(null)} />}
      {tab === "site" && <><AdminSite /><AdminInstall /><AdminRepost /><AdminChristmas /><AdminRetention /><AdminPopups /><AdminBanners /><AdminChatBanner /><AdminBubbles /></>}
      {tab === "docs" && <AdminDocs />}
      {tab === "radius" && <AdminRadius />}
      {tab === "models" && <AdminModels />}
      {tab === "demo" && <AdminDemo />}

      {tab === "flags" && (
        <>
          <section data-block-id="S095" data-block-name="신고 내역" className="rounded-2xl border border-line bg-white p-5 shadow-card">
            <h2 className="text-lg font-semibold">신고 내역</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="text-sub"><tr>{["신고한 회원", "신고당한 회원", "사유", "일시", "상태", ""].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {(info?.reports ?? []).map((r) => (
                    <tr key={r.id} className={r.status === "done" ? "opacity-60" : ""}>
                      <td className="px-2 py-2">{who(r.reporter_name, r.reporter_email)}</td>
                      <td className="px-2 py-2">{who(r.target_name, r.target_email)}</td>
                      <td className="px-2 py-2">{why(r)}</td>
                      <td className="num px-2 py-2">{day(r.created_at)}</td>
                      <td className="px-2 py-2">{r.status === "done" ? "처리 완료" : <span className="font-semibold text-warn">확인 필요</span>}</td>
                      <td className="whitespace-nowrap px-2 py-2">
                        <button data-block-id="B094" data-block-name="신고 처리" className="mr-3 min-h-0 text-accent underline" onClick={() => act(call("PATCH", "/api/admin", { reportId: r.id, status: r.status === "done" ? "open" : "done" }), "신고 상태를 바꿨습니다.")}>{r.status === "done" ? "다시 열기" : "처리 완료"}</button>
                        <ReportChat reportId={r.id} />
                        {stop(r)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(info?.reports ?? []).length === 0 && <p className="py-6 text-center text-sub">신고가 없습니다.</p>}
            </div>
          </section>
          <section data-block-id="S096" data-block-name="회원 간 차단" className="rounded-2xl border border-line bg-white p-5 shadow-card">
            <h2 className="text-lg font-semibold">회원 간 차단</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-sub"><tr>{["차단한 회원", "차단당한 회원", "사유", "일시", ""].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {(info?.blocks ?? []).map((k, i) => (
                    <tr key={k.id ?? i}>
                      <td className="px-2 py-2">{who(k.blocker_name, k.blocker_email)}</td>
                      <td className="px-2 py-2">{who(k.target_name, k.target_email)}</td>
                      <td className="px-2 py-2">{why(k)}</td>
                      <td className="num px-2 py-2">{day(k.created_at)}</td>
                      <td className="px-2 py-2">{stop(k)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(info?.blocks ?? []).length === 0 && <p className="py-6 text-center text-sub">차단 내역이 없습니다.</p>}
            </div>
          </section>
        </>
      )}

      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30 p-4" role="dialog" aria-modal="true" aria-label="글 수정">
          <form onSubmit={saveEdit} data-block-id="S094" data-block-name="글 수정" className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-card">
            <h2 className="text-lg font-semibold">글 수정</h2>
            <label className="block text-sm text-sub">출발지<input className={`${input} mt-1`} required minLength={2} maxLength={60} value={edit.origin} onChange={(e) => setEdit({ ...edit, origin: e.target.value })} /></label>
            <label className="block text-sm text-sub">도착지<input className={`${input} mt-1`} required minLength={2} maxLength={60} value={edit.dest} onChange={(e) => setEdit({ ...edit, dest: e.target.value })} /></label>
            <label className="block text-sm text-sub">남긴 말<textarea className={`${input} mt-1`} rows={3} maxLength={300} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
            <label className="block text-sm text-sub">
              상태
              <select className={`${input} mt-1`} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                <option value="open">모집 중</option>
                {edit.status === "progress" && <option value="progress">카풀 진행 중</option>}
                <option value="closed">마감</option>
              </select>
            </label>
            <div className="flex gap-2 pt-1">
              <button type="button" className="flex-1 rounded-xl bg-bg py-3" onClick={() => setEdit(null)}>취소</button>
              <button className="flex-1 rounded-xl bg-accent py-3 font-semibold text-white">저장</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

/** 회원 상세: 워프(구 서비스) 이전 기록 수정. 별점(평균)·횟수(n회)와 근거 메모를 넣고, 고친 내역을 보여 준다. */
function LegacyStats({ member, onSaved }: { member: { id: string; legacy_stars: number; legacy_reviews: number; legacy_rides: number }; onSaved: (v: { stars: number; reviews: number; rides: number }) => void }) {
  const [stars, setStars] = useState(member.legacy_stars ? String(member.legacy_stars) : "");
  const [count, setCount] = useState(member.legacy_reviews ? String(member.legacy_reviews) : "");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [log, setLog] = useState<{ stars: number; count: number; memo: string; at: number }[]>([]);
  const loadLog = useCallback(async () => {
    const r = await fetch(`/api/admin?legacyLog=${member.id}`);
    const j = await r.json().catch(() => ({}));
    if (r.ok) setLog(j.log ?? []);
  }, [member.id]);
  useEffect(() => {
    loadLog();
  }, [loadLog]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = { stars: Number(stars) || 0, count: Math.floor(Number(count) || 0), memo: memo.trim() };
    if (v.stars < 0 || v.stars > 5) return setErr("별점은 0~5 사이로 넣어 주세요.");
    if (v.memo.length < 5) return setErr("근거 메모를 5자 이상 적어 주세요.");
    setBusy(true);
    setErr("");
    const r = await fetch("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: member.id, legacyStats: v }) });
    setBusy(false);
    if (!r.ok) return setErr((await r.json().catch(() => ({}))).error ?? "저장하지 못했습니다.");
    setMemo("");
    loadLog();
    const st = Math.round(v.stars * 10) / 10;
    onSaved({ stars: st, reviews: v.count, rides: v.count });
  };
  const box = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm";
  return (
    <form onSubmit={save} data-block-id="S098" data-block-name="워프 이전 기록" className="mt-4 space-y-2 rounded-xl border border-line bg-white p-3">
      <p className="text-sm font-semibold">
        워프 이전 기록 <span className="font-normal text-sub">— 지금 {member.legacy_reviews ? `${member.legacy_stars.toFixed(1)}점 · ${member.legacy_reviews}회` : "없음"} · 프로필 별점·이용 횟수에 합쳐 보여요</span>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-sub">별점(평균 0~5)<input className={`${box} mt-1 block w-24`} type="number" inputMode="decimal" step="0.1" min="0" max="5" value={stars} onChange={(e) => setStars(e.target.value)} placeholder="5.0" /></label>
        <label className="text-xs text-sub">횟수(n회)<input className={`${box} mt-1 block w-24`} type="number" inputMode="numeric" min="0" value={count} onChange={(e) => setCount(e.target.value)} placeholder="13" /></label>
        <label className="min-w-[220px] flex-1 text-xs text-sub">근거 메모(필수)<input className={`${box} mt-1 block w-full`} maxLength={200} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 워프 앱 프로필 캡처 확인 10/18" required /></label>
        <button data-block-id="B242" disabled={busy || memo.trim().length < 5} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "저장 중…" : "저장"}</button>
      </div>
      {err && <p role="alert" className="text-xs text-warn">{err}</p>}
      {log.length > 0 && (
        <div className="space-y-1 border-t border-line pt-2">
          <p className="text-xs font-semibold text-sub">수정 기록</p>
          <ul className="space-y-0.5 text-xs">
            {log.map((l, i) => (
              <li key={i} className="flex gap-2">
                <span className="num shrink-0 text-sub">{new Date(l.at).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" })}</span>
                <span className="num shrink-0 font-semibold">{l.stars.toFixed(1)}점 · {l.count}회</span>
                <span className="min-w-0 break-words text-sub">{l.memo}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
