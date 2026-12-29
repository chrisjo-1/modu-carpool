"use client";
import { HOME_FILTER_KEY } from "@/lib/homeFilterKey";
import { SAFETY_DISCLAIMER } from "@/lib/safety";
import { OCCUPATIONS, SCHOOLS, SCHOOL_CAMPUSES } from "@/lib/schools";
import { PUSH_LOCK_TEXT, PUSH_PAUSE_ALLOWED } from "@/lib/pushPolicy";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { LANGS, type Lang } from "@/lib/i18n";
import { CONTACT_TYPES, HIDDEN_TEXT, METER_URL, SHOW_METER, defaultRoleFor, type Post, type User } from "@/lib/types";
import AuthForm from "./AuthForm";
import { NoticeList } from "./Notices";
import FeedbackSheet from "./Feedback";
import { HelpSheet } from "./Help";
import CreditCard from "./Credits";
import MyCallHistory from "./CallHistory";
import { KarrotRewards, KarrotShowcase } from "./Karrot";
import { pushHint, UnsupportedNotice, type usePush } from "./Push";
import RouteAlerts from "./RouteAlerts";
import { DocLinks } from "./Account";
import ChangePassword from "./ChangePassword";
import ChangeEmail from "./ChangeEmail";
import { isDaumMail } from "@/lib/kakaoMailShape";
const Withdraw = dynamic(() => import("./Withdraw"), { ssr: false });
const InviteCard = dynamic(() => import("./Invite"), { ssr: false });
const ContractSheet = dynamic(() => import("./Contract"), { ssr: false });
const MyContracts = dynamic(() => import("./Contract").then((m) => m.MyContracts), { ssr: false });
const AutoPostList = dynamic(() => import("./AutoPosts").then((m) => m.AutoPostList), { ssr: false });
import { Avatar, TierBadge, Card, Icon, Segment, Sheet, Tag, api, btnGhost, btnPrimary, field, scheduleText, useLang, useT } from "./ui";
import { shrinkCar } from "./CarInput";
import { shrinkProfile } from "@/lib/profilePhoto";

/** 고른 사진을 가운데 정사각형으로 잘라 240px JPEG로 줄인다. */
/** 차량 사진: 긴 변 800px JPEG */


/** 내 글이 다른 회원 목록에 보이지 않는 이유 */

const shrink = shrinkProfile;

const FOLD_KEY = "modu.me.open"; // 내 정보에서 펼쳐 둔 칸(이 기기)

/** 내 정보 묶음 제목 */
/**
 * 프로필 완성도(2026-11-29 사용자 지시): 받아 둔 내 정보로만 계산(추가 요청 없음). 다 채우면 숨긴다.
 * 운전자(역할 운전자 또는 차량번호 있음)는 차량번호·차량 사진도 센다(운전자 브론즈 배지 조건과 같음).
 * 알림은 이 기기가 지원할 때만 센다.
 */
/** 프로필 완성도 항목(버튼의 채움 %와 아래 체크 목록이 같은 계산을 쓴다) */
function profileItems(user: User, hasCommute: boolean, pushState: string, t: (s: string) => string) {
  const driver = user.rolePref === "driver" || !!user.carNo;
  const items: { k: string; label: string; ok: boolean }[] = [
    { k: "photo", label: t("프로필 사진"), ok: !!user.photo },
    { k: "contact", label: t("연락 방법"), ok: !!user.contact && !!user.contactType },
    { k: "gender", label: t("성별"), ok: !!user.gender },
    { k: "commute", label: t("출퇴근 정보"), ok: hasCommute },
    ...(driver ? [{ k: "car", label: t("차량번호"), ok: !!user.carNo }, { k: "carPhoto", label: t("차량 사진"), ok: !!user.carPhoto }] : []),
    ...(pushState === "on" || pushState === "off" || pushState === "disabled" ? [{ k: "push", label: t("알림 켜기"), ok: pushState === "on" }] : []),
  ];
  const done = items.filter((x) => x.ok).length;
  // 버튼의 %는 프로필 정보만 센다(알림은 기기 상태가 늦게 바뀌어 채움이 켜졌다 꺼지는 깜빡임이 생김)
  const info = items.filter((x) => x.k !== "push");
  const infoDone = info.filter((x) => x.ok).length;
  return { driver, items, done, pct: info.length ? Math.round((100 * infoDone) / info.length) : 100 };
}

/**
 * 프로필 완성도(2026-11-29 사용자 지시): 받아 둔 내 정보로만 계산(추가 요청 없음). 다 채우면 숨긴다.
 * 2026-12-13 사용자 지시로 %는 [프로필 수정] 버튼 채움에 표시하고, 이 칸은 빈 항목 안내만 남긴다.
 */
function ProfileDone({ user, hasCommute, pushState, onFix }: { user: User; hasCommute: boolean; pushState: string; onFix: (k: string) => void }) {
  const t = useT();
  const { driver, items, done } = profileItems(user, hasCommute, pushState, t);
  if (done === items.length) return null;
  return (
    <div data-block-id="C465" data-block-name="프로필 완성도" className="space-y-2 rounded-xl bg-bg px-4 py-3">
      <span className="text-[14px] font-semibold text-ink">{t("아직 비어 있는 항목")}</span>
      <ul className="flex flex-wrap gap-1.5 pt-0.5">
        {items.map((x) => (
          <li key={x.k}>
            {x.ok ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] text-sub">✓ {x.label}</span>
            ) : (
              <button type="button" data-block-id="B525" data-block-name="프로필 완성도 채우기" onClick={() => onFix(x.k === "car" || x.k === "carPhoto" ? "car" : x.k)}
                className="min-h-0 rounded-full border border-accent bg-white px-2.5 py-1 text-[12px] font-semibold text-accent">+ {x.label}</button>
            )}
          </li>
        ))}
      </ul>
      {driver && <p className="text-[12px] text-sub">{t("프로필 사진·차량번호·차량 사진을 모두 올리면 브론즈 배지가 붙어요.")}</p>}
    </div>
  );
}

function GroupTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="px-1 pt-2 text-[13px] font-semibold tracking-wide text-sub">{children}</h2>;
}

/**
 * 접는 칸. 제목 줄에 요약을 보여 주고, 누르면 내용을 펼친다. 펼친 칸은 이 기기에 기억한다.
 * 안쪽 부품(경로 알림·CALL 이력·당근함)의 자기 제목은 .fold-body 규칙으로 숨긴다(제목 줄과 겹치지 않게).
 */
function Fold({ id, title, summary, warn, blockId, forget, children }: { id: string; title: string; summary?: string; warn?: boolean; blockId?: string; forget?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (forget) return; // 기억하지 않는 칸은 들어올 때마다 접힌 채로 시작
    try {
      setOpen((JSON.parse(localStorage.getItem(FOLD_KEY) ?? "[]") as string[]).includes(id));
    } catch {
      /* 무시 */
    }
  }, [id, forget]);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (forget) return;
    try {
      const cur = new Set(JSON.parse(localStorage.getItem(FOLD_KEY) ?? "[]") as string[]);
      if (next) cur.add(id);
      else cur.delete(id);
      localStorage.setItem(FOLD_KEY, JSON.stringify([...cur]));
    } catch {
      /* 무시 */
    }
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
      <button type="button" data-block-id={blockId} data-block-name={title} aria-expanded={open} aria-controls={`fold-${id}`} onClick={toggle} className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3 text-left">
        <span className="shrink-0 text-[16px] font-semibold text-ink">{title}</span>
        <span className={`min-w-0 flex-1 truncate text-right text-[14px] ${warn ? "font-semibold text-warn" : "text-sub"}`}>{summary}</span>
        <span className={`shrink-0 text-sub motion-safe:transition-transform ${open ? "rotate-90" : ""}`}>{Icon.arrow()}</span>
      </button>
      {open && <div id={`fold-${id}`} className="fold-body border-t border-line bg-bg p-3">{children}</div>}
    </div>
  );
}

export default function Me({
  user,
  enabled,
  setUser,
  setLang,
  onOpen,
  version,
  toast,
  onCommute,
  onChanged,
  onEdit,
  onRepost,
  push,
  onProfile,
  feedbackFirst = false,
  onCounsel,
  onRequests,
  reqCounts,
}: {
  user: User | null;
  enabled: boolean;
  setUser: (u: User | null) => void;
  setLang: (l: Lang) => void;
  onOpen: (p: Post) => void;
  version: number;
  toast: (m: string) => void;
  /** 출퇴근 정보 입력 창을 연다. 가입 직후면 onboarding 이 true. */
  onCommute: (post: Post | null, onboarding: boolean) => void;
  /** 차단을 풀어 글 목록을 다시 받아야 할 때 */
  onChanged: () => void;
  onEdit: (p: Post) => void;
  /** 같은 요일·시간으로 다시 올리기 */
  onRepost?: (p: Post) => void;
  push: ReturnType<typeof usePush>;
  onProfile: (id: string) => void;
  /** 답변 알림을 눌러 들어온 경우 의견 창을 바로 연다 */
  feedbackFirst?: boolean | "credit";
  /** 마음 상담 창 열기 */
  onCounsel?: () => void;
  /** 채팅 탭의 받은 신청·보낸 신청 칸으로 이동(신청 관리) */
  onRequests?: (v: "received" | "sent") => void;
  reqCounts?: { received: number; sent: number };
}) {
  const t = useT();
  const lang = useLang();
  const [carNo, setCarNo] = useState("");
  const carFile = useRef<HTMLInputElement>(null);
  const [bio, setBio] = useState("");
  const [contact, setContact] = useState("");
  const [contactType, setContactType] = useState("");
  const [contactOpen, setContactOpen] = useState(true);
  const [gender, setGender] = useState("");
  const [rolePref, setRolePref] = useState("");
  // 하는 일·소속 학교(2026-11-16): 매칭에만 쓰고 다른 회원에게 보이지 않음
  const [occupation, setOccupation] = useState("");
  const [school, setSchool] = useState("");
  const [schoolCampus, setSchoolCampus] = useState("");
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(!!feedbackFirst);
  // 크레딧 이관 안내 링크로 들어와 로그인한 직후 등, 화면이 이미 열려 있을 때도 창을 연다
  useEffect(() => {
    if (feedbackFirst) setFeedbackOpen(true);
  }, [feedbackFirst]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Post[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [contractReq, setContractReq] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [blocks, setBlocks] = useState<{ id: string; name: string; photo: string }[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pushPrefs, setPushPrefs] = useState<{ news: boolean; match: boolean } | null>(null);
  useEffect(() => {
    if (!settingsOpen || !user) return;
    api<{ news: boolean; match: boolean }>("/api/push/prefs").then((r) => r.ok && setPushPrefs(r.data));
  }, [settingsOpen, user]);
  const [mailOpen, setMailOpen] = useState(false);
  // 다음·한메일 안내 창의 [메일 바꾸기]나 아래 카드가 메일 바꾸기 창을 바로 연다
  useEffect(() => {
    const open = () => setMailOpen(true);
    try { if (sessionStorage.getItem("modu.mailchange.go")) { sessionStorage.removeItem("modu.mailchange.go"); setMailOpen(true); } } catch { /* 무시 */ }
    window.addEventListener("modu:change-email", open);
    return () => window.removeEventListener("modu:change-email", open);
  }, []);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // 정기카풀 한 쌍 중 출근 글을 기준으로 연다(퇴근 글은 목록에 따로 보인다).
  const regular = mine.find((p) => p.regular && p.leg !== "back") ?? null;
  // 퇴근만 등록한 회원의 숨긴 출근 글은 '내가 올린 카풀' 목록에 보이지 않는다.
  const shownMine = mine.filter((p) => p.status !== "hidden");

  const savePhoto = async (photo: string) => {
    // 삭제는 크레딧이 차감되므로 금액을 알리고 확인받는다. 변경(다른 사진으로 바꾸기)은 차감 없음.
    let amount = 0;
    if (!photo) {
      const c = await api<{ rules: { photo?: number } }>("/api/credits", "GET");
      amount = c.ok ? (c.data.rules.photo ?? 0) : 0;
      if (amount > 0 && !window.confirm(`${t("사진을 삭제하면 크레딧이 차감돼요.")} (-${amount.toLocaleString("ko-KR")}) ${t("계속할까요?")}`)) return;
    }
    setBusy(true);
    const r = await api<{ user: User; credit?: number }>("/api/auth", "PUT", { photo });
    setBusy(false);
    if (!r.ok) return toast(t(r.error));
    setUser(r.data.user);
    if (photo && r.data.credit) return toast(`${t("사진을 등록했어요.")} ${t("프로필 사진 등록 축하 크레딧이 적립됐어요.")} +${r.data.credit.toLocaleString("ko-KR")}`);
    if (!photo && r.data.credit) return toast(`${t("사진을 삭제했어요.")} ${r.data.credit.toLocaleString("ko-KR")}`);
    toast(t(photo ? "사진을 등록했어요." : "사진을 삭제했어요."));
  };

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      await savePhoto(await shrink(f));
    } catch {
      toast(t("사진을 읽지 못했어요. 다른 사진으로 시도해 주세요."));
    }
  };

  const saveCarPhoto = async (photo: string) => {
    setBusy(true);
    const r = await api<{ user: User; credit?: number }>("/api/auth", "PUT", { photo, kind: "car" });
    setBusy(false);
    if (!r.ok) return toast(t(r.error));
    setUser(r.data.user);
    toast(t(photo ? "차량 사진을 등록했어요." : "차량 사진을 삭제했어요.") + (r.data.credit ? ` ${t("차량 등록 축하 크레딧이 적립됐어요.")} +${r.data.credit.toLocaleString("ko-KR")}` : ""));
  };
  const saveCarNo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ user: User; credit?: number }>("/api/auth", "PATCH", { carNo });
    setBusy(false);
    if (!r.ok) return toast(t(r.error));
    setUser(r.data.user);
    toast(t(r.data.user.carNo ? "차량번호를 저장했어요." : "차량번호를 지웠어요.") + (r.data.credit ? ` ${t("차량 등록 축하 크레딧이 적립됐어요.")} +${r.data.credit.toLocaleString("ko-KR")}` : ""));
  };

  useEffect(() => {
    setCarNo(user?.carNo ?? "");
    setBio(user?.bio ?? "");
    setContact(user?.contact ?? "");
    setContactType(user?.contactType ?? "");
    setContactOpen(user?.contactOpen !== false);
    setGender(user?.gender ?? "");
    setRolePref(user?.rolePref || defaultRoleFor(user));
    setOccupation(user?.occupation ?? "");
    setSchool(user?.school ?? "");
    setSchoolCampus(user?.schoolCampus ?? "");
  }, [user]);

  useEffect(() => {
    if (!user) return setMine([]);
    api<{ posts: Post[] }>("/api/posts?mine=1").then((r) => r.ok && setMine(r.data.posts));
  }, [user, version]);

  const loadBlocks = () => api<{ blocks: { id: string; name: string; photo: string }[] }>("/api/blocks").then((r) => r.ok && setBlocks(r.data.blocks));
  useEffect(() => {
    if (!user) return setBlocks([]);
    loadBlocks();
  }, [user, version]);

  const unblock = async (id: string) => {
    const r = await api(`/api/blocks?u=${id}`, "DELETE");
    if (!r.ok) return toast(t(r.error));
    toast(t("차단을 풀었어요."));
    loadBlocks();
    onChanged();
  };

  const needProfile = !!user && (!user.photo || !user.contact || !user.contactType || !user.gender);
  const prof = { pct: user ? profileItems(user, !!regular, push.state, t).pct : 100 };
  useEffect(() => {
    // 필수 칸(연락 방법·성별)이 비어 있으면 프로필 수정 칸을 펼쳐 둔다.
    if (user && (!user.contact || !user.contactType || !user.gender)) setEditOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ user: User }>("/api/auth", "PATCH", { bio, contact, contactType, gender, rolePref, occupation, school, schoolCampus, contactOpen });
    setBusy(false);
    if (!r.ok) return toast(t(r.error));
    setUser(r.data.user);
    toast(t("프로필을 저장했어요."));
  };

  return (
    <section data-block-id="S004" data-block-name="내 정보" className="space-y-5">
      <header className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold">{t("내 정보")}</h1>
        <button type="button" data-block-id="B070" data-block-name="설정 열기" aria-label={t("설정")} onClick={() => setSettingsOpen(true)} className="grid h-11 w-11 min-h-0 place-items-center rounded-full text-ink active:bg-bg">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
        </button>
      </header>

      {zoom && user?.photo && (
        <div role="dialog" aria-label={t("프로필 사진")} data-block-id="C097" data-block-name="프로필 사진 확대" className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setZoom(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img loading="lazy" decoding="async" src={user.photo} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
          <button type="button" data-block-id="B293" className="absolute right-4 top-4 rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-ink" onClick={() => setZoom(false)}>{t("닫기")}</button>
        </div>
      )}
      {user ? (
        <>
          {/* 프로필 요약: 사진·이름·등급·고유코드를 한눈에. 고치는 칸은 [프로필 수정]을 눌러야 펼친다. */}
          <Card data-block-id="C040" data-block-name="계정" className="space-y-4 p-5">
            <div className="flex items-center gap-4">
              <button type="button" data-block-id="B294" data-block-name="프로필 사진 크게 보기" disabled={!user.photo} onClick={() => setZoom(true)} className="min-h-0 shrink-0 rounded-full disabled:cursor-default">
                <Avatar src={user.photo} name={user.name} size={64} />
              </button>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="flex items-center gap-1.5 text-[18px] font-bold text-ink"><span className="truncate">{user.name}</span>{user.tier && <TierBadge tier={user.tier} />}</p>
                <p className="truncate text-[13px] text-sub">{user.email}</p>
                <p className="text-[13px] text-sub">{t("고유코드")} <b className="font-mono font-semibold tracking-wider text-ink">{user.memberCode || "-"}</b></p>
              </div>
            </div>
            {needProfile && (
              <p data-block-id="C096" data-block-name="사진 등록 안내" className="rounded-xl bg-warnSoft px-4 py-3 text-[14px] leading-relaxed text-[#7C2D12]">
                {!user.photo ? t("카풀을 올리거나 신청·호출하려면 프로필 사진이 필요해요. 본인 사진이 원칙이며, AI로 보정한 사진이나 얼굴이 나오지 않는 전신 사진도 가능해요.") : t("연락 방법과 성별을 입력해 주세요.")}
              </p>
            )}
            {isDaumMail(user.email) && (
              <div data-block-id="C495" data-block-name="다음·한메일 변경 필수 카드" className="space-y-2 rounded-xl bg-warnSoft px-4 py-3">
                <p className="text-[14px] font-semibold leading-relaxed text-[#7C2D12]">{t("다음·한메일은 알림 메일이 잘 닿지 않아요. 카카오메일 등 다른 메일로 꼭 바꿔 주세요.")}</p>
                <button type="button" data-block-id="B574" data-block-name="메일 바꾸기 카드 버튼" onClick={() => setMailOpen(true)} className={btnPrimary}>{t("로그인 메일 바꾸기")}</button>
              </div>
            )}
            {mailOpen && <ChangeEmail email={user.email} toast={toast} standalone onClose={() => setMailOpen(false)} />}
            <ProfileDone user={user} hasCommute={!!regular} pushState={push.state} onFix={(k) => {
              if (k === "commute") return onCommute(regular, false);
              if (k === "push") return void push.turnOn().then((err) => err && toast(t(err)));
              if (k === "car") {
                // '내 차량' 접는 칸을 펼치고 그 자리로
                const b = document.querySelector<HTMLButtonElement>('[data-block-id="C047"]');
                if (b && b.getAttribute("aria-expanded") !== "true") b.click();
                return b?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
              setEditOpen(true);
            }} />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-block-id="B403" data-block-name="프로필 수정 펼치기" aria-expanded={editOpen} aria-controls="profile-edit" onClick={() => setEditOpen((v) => !v)} className={`relative overflow-hidden rounded-xl border px-3 py-3 text-[15px] font-semibold ${editOpen ? "border-accent bg-accentSoft text-accent" : "border-line bg-white text-ink"}`}>
                {!editOpen && <span aria-hidden className="absolute inset-y-0 left-0 bg-accent/20 motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${prof.pct}%` }} />}
                <span className="relative">{editOpen ? t("수정 닫기") : `${t("프로필 수정")} · ${prof.pct}%${prof.pct >= 100 ? " ✓" : ""}`}</span>
              </button>
              <button type="button" data-block-id="B050" data-block-name="내 프로필" onClick={() => onProfile(user.id)} className="rounded-xl border border-line bg-white px-3 py-3 text-[15px] font-semibold text-ink">
                {t("별점 · 지난 카풀")}
              </button>
            </div>
            {editOpen && (
              <form id="profile-edit" onSubmit={saveProfile} className="space-y-3 border-t border-line pt-4">
                <div data-block-id="C042" data-block-name="프로필 사진" className="space-y-1">
                  <div className="flex flex-wrap gap-x-4">
                    <button type="button" data-block-id="B044" data-block-name="사진 등록" disabled={busy} className="min-h-0 py-1 text-[15px] font-semibold text-accent" onClick={() => file.current?.click()}>{user.photo ? t("사진 변경") : t("사진 등록")}</button>
                    {user.photo && <button type="button" data-block-id="B045" data-block-name="사진 삭제" disabled={busy} className="min-h-0 py-1 text-[15px] text-sub underline" onClick={() => savePhoto("")}>{t("사진 삭제")}</button>}
                  </div>
                  <p data-block-id="C058" data-block-name="사진 안내" className="text-[13px] leading-relaxed text-sub">{t("본인 사진이 원칙이며, AI로 보정한 사진이나 얼굴이 나오지 않는 전신 사진도 가능해요.")}</p>
                </div>
                <label className="block text-sm text-sub">
                  {t("자기소개")}
                  <textarea data-block-id="F041" className={`${field} mt-1`} rows={2} maxLength={200} placeholder={t("예: 판교로 출퇴근해요. 영어 조금 합니다.")} value={bio} onChange={(e) => setBio(e.target.value)} />
                </label>
                <div className="space-y-1">
                  <label htmlFor="F045" className="block text-sm text-sub">{t("연락 방법 (필수)")}</label>
                  <select id="F045" data-block-id="F045" required className={field} value={contactType} onChange={(e) => setContactType(e.target.value)}>
                    <option value="">{t("선택")}</option>
                    {CONTACT_TYPES.map(([k, label]) => (
                      <option key={k} value={k}>{t(label)}</option>
                    ))}
                  </select>
                  <input data-block-id="F042" className={`${field} mt-2`} maxLength={60} required disabled={!contactType} aria-label={t("아이디 입력")} placeholder={t(contactType ? "아이디를 입력하세요" : "연락 방법을 먼저 선택하세요")} autoCapitalize="none" autoCorrect="off" value={contact} onChange={(e) => setContact(e.target.value)} />
                  <p className="text-[13px] text-sub">{t("연락 수단은 신청이 수락된 상대에게 보이고, 답이 늦을 땐 비상연락망으로 신청자에게도 알려 드려요.")}</p>
                  {!!contactType && (
                    <label data-block-id="F464" className="mt-1 flex items-start gap-2 text-[13px] text-sub">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={contactOpen} onChange={(e) => setContactOpen(e.target.checked)} />
                      <span>{t("답이 늦으면 연락처 알려 주기 (비상연락망)")} <span className="block">{t("받은 신청에 24시간 넘게 답하지 못하면 그 신청자에게만 위 아이디를 알려 드려요.")}</span></span>
                    </label>
                  )}
                </div>
                <div className="flex gap-2">
                  <label className="block w-1/2 text-sm text-sub">
                    {t("성별 (필수)")}
                    <select data-block-id="F053" required className={`${field} mt-1`} value={gender} onChange={(e) => setGender(e.target.value)}>
                      <option value="" disabled>{t("선택해 주세요")}</option>
                      <option value="female">{t("여성")}</option>
                      <option value="male">{t("남성")}</option>
                    </select>
                  </label>
                  <label className="block w-1/2 text-sm text-sub">
                    {t("역할 (필수)")}
                    <select data-block-id="F054" required className={`${field} mt-1`} value={rolePref} onChange={(e) => setRolePref(e.target.value)}>
                      <option value="" disabled>{t("선택해 주세요")}</option>
                      <option value="driver">{t("운전자")}</option>
                      <option value="rider">{t("탑승자")}</option>
                    </select>
                  </label>
                </div>
                <p className="text-[13px] leading-relaxed text-sub">{t("운전과 탑승을 모두 하신다면 운전자를 선택해 주세요.")} {t("성별과 이용 역할은 공개되지 않고, 맞춤 공지를 보낼 때만 써요.")}</p>
                <fieldset data-block-id="F447" data-block-name="하는 일" className="space-y-2">
                  <legend className="text-sm text-sub">{t("하는 일 (선택)")}</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {OCCUPATIONS.map(([k, label]) => (
                      <button key={k} type="button" aria-pressed={occupation === k} onClick={() => setOccupation(occupation === k ? "" : k)}
                        className={`min-h-[40px] rounded-full border px-3 text-[14px] ${occupation === k ? "border-accent bg-accentSoft font-semibold text-accent" : "border-line bg-white text-ink"}`}>
                        {t(label)}
                      </button>
                    ))}
                  </div>
                  {occupation === "student" && (
                    <div data-block-id="F448" data-block-name="소속 학교" className="space-y-2 rounded-xl bg-bg p-3">
                      <label className="block text-sm text-sub">
                        {t("소속 학교")}
                        <input className={`${field} mt-1`} list="school-list" maxLength={40} placeholder={t("학교 이름을 입력해 고르세요")} value={school}
                          onChange={(e) => { setSchool(e.target.value); setSchoolCampus(""); }} />
                        <datalist id="school-list">{SCHOOLS.map((n) => <option key={n} value={n} />)}</datalist>
                      </label>
                      {SCHOOL_CAMPUSES[school] && (
                        <label className="block text-sm text-sub">
                          {t("캠퍼스")}
                          <select className={`${field} mt-1`} value={schoolCampus} onChange={(e) => setSchoolCampus(e.target.value)}>
                            <option value="">{t("선택해 주세요")}</option>
                            {SCHOOL_CAMPUSES[school].map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                      )}
                      <p className="text-[13px] font-semibold text-mint">{t("같은 학교 학생과 카풀할 수 있게 연결해요.")}</p>
                    </div>
                  )}
                  <p className="text-[13px] leading-relaxed text-sub">{t("하는 일과 학교는 다른 회원에게 보이지 않고, 같은 길 카풀을 찾아 연결할 때만 써요.")}</p>
                </fieldset>
                {gender === "female" && (
                  <div className="rounded-xl border border-warn/30 bg-warnSoft p-3 text-[14px] leading-relaxed text-ink">
                    <p className="font-semibold text-warn">{t("🛡 안심동행 안내")}</p>
                    <p className="mt-1 text-sub">{t("카풀 대화방에서 ‘안심동행’을 신청할 수 있어요. 탑승하면 [뒷자리에 탔어요]와 예상 도착 시각을 정하고, 도착하면 [도착했어요]를 눌러 주세요. 도착할 때까지 운영팀이 함께 지켜보고, 답이 없거나 늦어지면 등록된 번호로 연락해요.")}</p>
                    <p className="mt-1 text-sub">{t(SAFETY_DISCLAIMER)}</p>
                  </div>
                )}
                <button data-block-id="B040" data-block-name="프로필 저장" className={btnPrimary} disabled={busy}>{t("저장")}</button>
              </form>
            )}
            <input ref={file} data-block-id="F046" type="file" accept="image/*" className="hidden" aria-label={t("프로필 사진")} onChange={pickPhoto} />
          </Card>

          <CreditCard toast={toast} version={version} />

          <GroupTitle>{t("카풀 정보")}</GroupTitle>
          <div className="space-y-2">
            <Fold id="commute" blockId="C043" title={t("내 출퇴근 정보")} summary={regular ? (regular.status === "hidden" ? `${t("퇴근만")} · ${regular.dest} → ${regular.origin}` : `${regular.origin} → ${regular.dest}`) : t("미입력")} warn={!regular}>
              <Card className="space-y-3 p-5">
                {regular ? (
                  <div>
                    <p className="font-semibold">{regular.status === "hidden" ? `${regular.dest} → ${regular.origin}` : `${regular.origin} → ${regular.dest}`}</p>
                    <p className="num text-[14px] text-sub">{regular.status === "hidden" ? `${t("퇴근만")} · ${scheduleText({ ...regular, timeGo: regular.timeBack, timeBack: "" }, lang)}` : scheduleText({ ...regular, pairedBack: false }, lang)}</p>
                  </div>
                ) : (
                  <p className="text-[15px] text-sub">{t("아직 출퇴근 정보를 입력하지 않았어요.")}</p>
                )}
                <button type="button" data-block-id="B046" data-block-name="출퇴근 정보" className={`${btnGhost} py-3 text-[15px]`} onClick={() => onCommute(regular, false)}>{regular ? t("출퇴근 정보 수정") : t("출퇴근 정보 입력")}</button>
              </Card>
            </Fold>
            <Fold id="car" blockId="C047" title={t("내 차량")} summary={user.carNo || t("미등록")}>
              <Card className="space-y-4 p-5">
                <div className="flex items-center gap-4">
                  {user.carPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" src={user.carPhoto} alt={t("내 차량 사진")} className="h-20 w-28 shrink-0 rounded-xl border border-line object-cover" />
                  ) : (
                    <span className="grid h-20 w-28 shrink-0 place-items-center rounded-xl border border-dashed border-line text-sub">{Icon.car(1.4)}</span>
                  )}
                  <div className="flex flex-wrap gap-x-4">
                    <button type="button" data-block-id="B055" data-block-name="차량 사진 등록" disabled={busy} className="min-h-0 py-1 text-[15px] font-semibold text-accent" onClick={() => carFile.current?.click()}>{user.carPhoto ? t("사진 변경") : t("차량 사진 등록")}</button>
                    {user.carPhoto && <button type="button" data-block-id="B056" data-block-name="차량 사진 삭제" disabled={busy} className="min-h-0 py-1 text-[15px] text-sub underline" onClick={() => saveCarPhoto("")}>{t("사진 삭제")}</button>}
                    <input ref={carFile} data-block-id="F048" type="file" accept="image/*" className="hidden" aria-label={t("차량 사진")} onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      try {
                        await saveCarPhoto(await shrinkCar(f));
                      } catch {
                        toast(t("사진을 읽지 못했어요. 다른 사진으로 시도해 주세요."));
                      }
                    }} />
                  </div>
                </div>
                <form onSubmit={saveCarNo} className="flex gap-2">
                  <input data-block-id="F049" className={field} maxLength={14} placeholder={t("차량번호 (예: 12가3456)")} aria-label={t("차량번호")} value={carNo} onChange={(e) => setCarNo(e.target.value)} />
                  <button data-block-id="B057" data-block-name="차량번호 저장" disabled={busy || carNo.replace(/\s/g, "") === (user.carNo ?? "")} className="shrink-0 rounded-xl bg-accent px-5 font-semibold text-white disabled:opacity-40">{t("저장")}</button>
                </form>
                <div data-block-id="C057" data-block-name="운전자 등급" className="space-y-1 rounded-xl bg-bg px-4 py-3 text-[13px] leading-relaxed text-sub">
                  <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">{t("운전자 등급")}: {user.tier ? <TierBadge tier={user.tier} size="md" /> : t("미부여")}</p>
                  {!user.tier && <p>{t("차량 번호와 차량 사진, 프로필 사진을 모두 등록하면 브론즈 등급이 자동으로 부여돼요.")}</p>}
                  {user.tier && <p>{t("운전자로 글을 올리거나 신청하면 상대방에게 등급 배지가 보여요. 실버·골드는 운영팀이 지정해요.")}</p>}
                  <p>{t("타인의 사진으로 신고되면 확인 후 이용이 정지될 수 있어요.")}</p>
                </div>
                <p className="text-[13px] leading-relaxed text-sub">{t("차량 사진은 내 운전자 글과 프로필에 보이고, 차량번호는 신청을 수락한 상대에게만 보여요. 사진에는 번호판이 보이지 않게 찍어 주세요.")}</p>
              </Card>
            </Fold>
            <Fold id="alerts" blockId="C203" title={t("경로 알림")} summary={t("새 글 알림")}>
              <RouteAlerts regular={regular} toast={toast} push={push} />
            </Fold>
          </div>

          <GroupTitle>{t("내 카풀")}</GroupTitle>
          <div className="space-y-2">
            {onRequests && (
              <div data-block-id="C472" data-block-name="신청 관리" className="grid grid-cols-2 gap-2">
                <button type="button" data-block-id="B531" data-block-name="받은 신청 관리" onClick={() => onRequests("received")} className="flex min-h-[56px] items-center justify-between gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-left shadow-card">
                  <span className="text-[15px] font-semibold">{t("받은 신청")}</span>
                  <span className={`num text-[14px] ${reqCounts?.received ? "font-bold text-accent" : "text-sub"}`}>{reqCounts?.received ? `${t("대기")} ${reqCounts.received}` : "›"}</span>
                </button>
                <button type="button" data-block-id="B532" data-block-name="보낸 신청 관리" onClick={() => onRequests("sent")} className="flex min-h-[56px] items-center justify-between gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-left shadow-card">
                  <span className="text-[15px] font-semibold">{t("보낸 신청")}</span>
                  <span className={`num text-[14px] ${reqCounts?.sent ? "font-semibold text-ink" : "text-sub"}`}>{reqCounts?.sent ? `${t("대기")} ${reqCounts.sent}` : "›"}</span>
                </button>
              </div>
            )}
            <Fold id="mine" forget blockId="B292" title={t("내가 올린 카풀")} summary={`${shownMine.length.toLocaleString("ko-KR")}${t("건")}`}>
              {shownMine.length === 0 ? (
                <Card className="px-6 py-8 text-center text-sub">{t("아직 올린 글이 없어요.")}</Card>
              ) : (
                <Card id="my-posts" className="divide-y divide-line">
                  {shownMine.map((p) => (
                    <div key={p.id} data-block-id="C045" data-block-name="내 글">
                      <button onClick={() => onOpen(p)} className="flex w-full items-center justify-between gap-3 px-5 pb-1 pt-4 text-left">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{p.origin} → {p.dest}</p>
                          <p className="num text-[13px] text-sub">{p.regular ? `${t("정기카풀")} · ` : ""}{scheduleText(p, lang)}</p>
                        </div>
                        {/* 상태(2026-11-13 사용자 지시: 지난 글이 '모집 중'으로 보이던 것 고침) — 종료(출발 지남)·마감·진행 중·정기카풀·게시 중 */}
                        <Tag tone={p.ended || p.status === "closed" ? "plain" : p.regular ? "mint" : "accent"}>{p.ended ? t("종료") : p.status === "closed" ? t("마감") : p.status === "progress" ? t("카풀 진행 중") : p.regular ? t("정기카풀 게시 중") : t("게시 중")}</Tag>
                      </button>
                      {p.hidden && <p data-block-id="C051" data-block-name="노출 안 됨 안내" className="mx-5 mb-2 rounded-lg bg-warnSoft px-3 py-2 text-[13px] text-warn">{t(HIDDEN_TEXT[p.hidden])}</p>}
                      <div className="flex gap-4 px-5 pb-3 text-[14px]">
                        <button data-block-id="B051" data-block-name="글 수정" className="min-h-0 py-1 font-semibold text-accent underline" onClick={() => onEdit(p)}>{t("수정")}</button>
                        {!p.regular && onRepost && <button data-block-id="B402" data-block-name="내 글 다시 올리기" className={`min-h-0 py-1 font-semibold underline ${p.role === "driver" ? "text-accent" : "text-mint"}`} onClick={() => onRepost(p)}>{t("다시 올리기")}</button>}
                        <button data-block-id="B052" data-block-name="글 삭제" className="min-h-0 py-1 text-warn underline" onClick={async () => {
                          if (!window.confirm(t("이 글을 삭제할까요?"))) return;
                          const r = await api(`/api/posts?id=${p.id}`, "DELETE");
                          toast(t(r.ok ? "삭제했어요." : r.error));
                          onChanged();
                        }}>{t("삭제")}</button>
                      </div>
                    </div>
                  ))}
                </Card>
              )}
            </Fold>
            <Fold id="auto" blockId="B536" title={t("자동 등록")} summary={t("정한 요일마다 자동으로")}>
              <AutoPostList toast={toast} />
            </Fold>
            <Fold id="contracts" blockId="C417" title={t("내 계약서")} summary={t("정기카풀")}>
              <MyContracts onOpen={setContractReq} />
            </Fold>
            <Fold id="calls" blockId="C098" title={t("내 CALL 이력")}>
              <MyCallHistory />
            </Fold>
            {blocks.length > 0 && (
              <Fold id="blocks" blockId="C044" title={t("차단한 회원")} summary={`${blocks.length}${t("명")}`}>
                <Card className="divide-y divide-line">
                  {blocks.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className="flex min-w-0 items-center gap-3"><Avatar src={b.photo} name={b.name} size={36} /><span className="truncate font-semibold">{b.name}</span></span>
                      <button data-block-id="B049" data-block-name="차단 해제" className="shrink-0 text-[14px] text-accent underline" onClick={() => unblock(b.id)}>{t("차단 해제")}</button>
                    </div>
                  ))}
                </Card>
              </Fold>
            )}
          </div>

          <GroupTitle>{t("당근 · 보상")}</GroupTitle>
          <div className="space-y-2">
            <Fold id="invite" blockId="C491" title={t("친구 초대")} summary={t("초대코드 · 서로 크레딧")}>
              <InviteCard toast={toast} />
            </Fold>
            <Fold id="karrot" blockId="C110" title={t("나의 당근함")}>
              <KarrotShowcase toast={toast} />
            </Fold>
            <KarrotRewards toast={toast} />
          </div>
        </>
      ) : (
        <div>
          <h2 className="mb-2 px-1 text-sm font-semibold text-sub">{t("계정")}</h2>
          <Card data-block-id="C040" data-block-name="계정" className="p-5">
            {!enabled ? (
              <p className="text-[15px] leading-relaxed text-sub">{t("회원 기능은 준비 중입니다. 곧 열립니다.")}</p>
            ) : (
              <AuthForm setUser={setUser} toast={toast} onCommute={() => onCommute(null, true)} push={push} />
            )}
          </Card>
        </div>
      )}
      {contractReq && <ContractSheet requestId={contractReq} toast={toast} onClose={() => setContractReq(null)} />}
      {noticesOpen && <NoticeList onClose={() => setNoticesOpen(false)} />}
      {withdrawOpen && user && <Withdraw initialEmail={user.email} onClose={() => setWithdrawOpen(false)} />}
      {feedbackOpen && <FeedbackSheet loggedIn={!!user} toast={toast} initialCat={feedbackFirst === "credit" ? "credit" : undefined} onClose={() => setFeedbackOpen(false)} />}
      {helpOpen && <HelpSheet onClose={() => setHelpOpen(false)} onOpenFeedback={() => { setHelpOpen(false); setFeedbackOpen(true); }} />}
      {settingsOpen && (
        <Sheet title={t("설정")} blockId="S005" onClose={() => setSettingsOpen(false)}>
          <div className="space-y-6">
            <div>
              <h3 className="mb-2 px-1 text-sm font-semibold text-sub">{t("언어")}</h3>
              <Segment label={t("언어")} value={lang} onChange={setLang} options={LANGS} />
            </div>
            {user && (
              <div className="space-y-3">
                <h3 className="px-1 text-sm font-semibold text-sub">{t("알림")}</h3>
              <label data-block-id="F059" data-block-name="메일 알림" className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-line px-4 text-[15px]">
                <span>{t("메일 알림")}<span className="block text-[13px] text-sub">{t("카풀 신청, 수락, 첫 메시지를 가입 메일로 알려 드려요.")}</span></span>
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#2F6BFF]" checked={user.notify !== false} onChange={async (e) => {
                  const r = await api<{ user: User }>("/api/auth", "PATCH", { notify: e.target.checked });
                  if (!r.ok) return toast(t(r.error));
                  setUser(r.data.user);
                  toast(t(r.data.user.notify ? "메일 알림을 켰어요." : "메일 알림을 껐어요."));
                }} />
              </label>
              <div data-block-id="F050" data-block-name="푸시 알림" className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-line px-4 py-2 text-[15px]">
                <span>{t("푸시 알림")}<span className="block text-[13px] text-sub">{pushHint[push.state] ? t(pushHint[push.state] as string) : push.state === "off" ? t(PUSH_PAUSE_ALLOWED ? "꺼 두어도 10일 넘게 접속하지 않으면 다시 켜져요." : "알림을 켜 주세요. 카풀 신청과 채팅을 바로 알려 드려요.") : t("카풀 신청과 채팅 메시지를 이 기기로 바로 알려 드려요.")}</span></span>
                <input type="checkbox" aria-label={t("푸시 알림")} className="h-5 w-5 shrink-0 accent-[#2F6BFF]" disabled={push.state !== "on" && push.state !== "off"} checked={push.state === "on"} onChange={async (e) => {
                  if (e.target.checked) {
                    const err = await push.turnOn();
                    toast(t(err || "푸시 알림을 켰어요."));
                  } else if (!PUSH_PAUSE_ALLOWED) {
                    toast(t(PUSH_LOCK_TEXT)); // 끄기는 당분간 막아 둠(스위치는 켜진 채로)
                  } else {
                    await push.turnOff();
                    toast(t("알림을 잠시 껐어요. 10일 넘게 접속하지 않으면 다시 켜져요."));
                  }
                }} />
              </div>
              <div data-block-id="C511" data-block-name="알림 종류 설정" className="space-y-2 rounded-xl border border-line px-4 py-3">
                <p className="text-[13px] text-sub">{t("카풀 신청·수락, 채팅, 안심동행 알림은 항상 받아요. 아래 소식은 골라서 받을 수 있어요.")}</p>
                {([["news", "F480", "소식 알림", "오늘의 사주, 주간 요약, 다시 올리기 안내"], ["match", "F481", "같은 길 매칭 알림", "내 길과 맞는 새 카풀이 올라올 때"]] as const).map(([k, id, title, desc]) => (
                  <label key={k} data-block-id={id} data-block-name={title} className="flex min-h-[44px] items-center justify-between gap-3 text-[15px]">
                    <span>{t(title)}<span className="block text-[13px] text-sub">{t(desc)}</span></span>
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#2F6BFF]" disabled={!pushPrefs} checked={pushPrefs ? pushPrefs[k] : true} onChange={async (e) => {
                      const r = await api<{ news: boolean; match: boolean }>("/api/push/prefs", "PATCH", { [k]: e.target.checked });
                      if (!r.ok) return toast(t(r.error));
                      setPushPrefs(r.data);
                      toast(t(e.target.checked ? "알림을 켰어요." : "알림을 껐어요."));
                    }} />
                  </label>
                ))}
              </div>
              {push.state === "unsupported" && <UnsupportedNotice />}
              <label data-block-id="F208" data-block-name="마케팅 수신" className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-line px-4 text-[15px]">
                <span>{t("이벤트·혜택 정보 받기")}<span className="block text-[13px] text-sub">{t("선택 사항이에요. 언제든 끌 수 있어요.")}</span></span>
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#2F6BFF]" checked={user.marketing === true} onChange={async (e) => {
                  const r = await api<{ user: User }>("/api/auth", "PATCH", { marketing: e.target.checked });
                  if (!r.ok) return toast(t(r.error));
                  setUser(r.data.user);
                  toast(t(r.data.user.marketing ? "이벤트·혜택 정보 수신에 동의했어요." : "이벤트·혜택 정보 수신을 철회했어요."));
                }} />
              </label>
              </div>
            )}
            {user && (
              <div className="space-y-2">
              <h3 className="px-1 text-sm font-semibold text-sub">{t("계정")}</h3>
              <ChangeEmail email={user.email} toast={toast} />
              <ChangePassword toast={toast} />
              <button type="button" data-block-id="B069" data-block-name="탈퇴 신청 열기" className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left shadow-card" onClick={() => { setSettingsOpen(false); setWithdrawOpen(true); }}>
                <span><b>{t("탈퇴 신청")}</b><span className="block text-[13px] text-sub">{t("탈퇴하거나, 계속 이용하며 개인정보만 지울 수 있어요.")}</span></span>
                <span className="text-sub">{Icon.arrow()}</span>
              </button>
              </div>
            )}
            {user && (
              <div className="space-y-2">
              <button type="button" data-block-id="B041" data-block-name="로그아웃" className={btnGhost} onClick={async () => { await api("/api/auth", "DELETE"); try { localStorage.removeItem(HOME_FILTER_KEY); } catch { /* 저장소 없음 */ } setUser(null); }}>{t("로그아웃")}</button>
              </div>
            )}
            <div className="space-y-2">
              <h3 className="px-1 text-sm font-semibold text-sub">{t("안내")}</h3>
              {user && (
          <button data-block-id="B061" data-block-name="공지사항" className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left font-semibold shadow-card" onClick={() => { setSettingsOpen(false); setNoticesOpen(true); }}>
            {t("공지사항")} <span className="text-sub">{Icon.arrow()}</span>
          </button>
              )}
      <button data-block-id="B062" data-block-name="의견 보내기" className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left shadow-card" onClick={() => { setSettingsOpen(false); setFeedbackOpen(true); }}>
        <span><b>{t("의견 보내기")}</b><span className="block text-[13px] text-sub">{t("건의, 협업 문의, 아이디어를 들려주세요.")}</span></span>
        <span className="text-sub">{Icon.arrow()}</span>
      </button>
      <button data-block-id="B063" data-block-name="도움말 · 튜토리얼" className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left shadow-card" onClick={() => { setSettingsOpen(false); setHelpOpen(true); }}>
        <span><b>{t("도움말 · 튜토리얼")}</b><span className="block text-[13px] text-sub">{t("처음 쓰는 방법과 자주 묻는 질문")}</span></span>
        <span className="text-sub">{Icon.arrow()}</span>
      </button>
            </div>
            {/* 모카 미터기: 회원이 늘면 내 정보 화면으로 다시 꺼낸다. 지금은 설정 맨 아래 구석에 둔다. */}
            {SHOW_METER && (
              <a data-block-id="B043" data-block-name="미터기 열기" href={METER_URL} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-1 text-[13px] text-sub underline-offset-4 hover:underline">
                {t("모카 미터기 (카풀 비용 계산)")} <span aria-hidden>↗</span>
              </a>
            )}
            <div className="space-y-2">
      <a data-block-id="B048" data-block-name="관리자 페이지" href="/admin" className="flex items-center justify-between rounded-2xl border border-line bg-white px-5 text-[15px] text-sub">
        {t("관리자 페이지")} {Icon.arrow()}
      </a>
            </div>
            <div className="space-y-3 text-[13px] leading-relaxed text-sub">
      <p className="px-1 text-[13px] leading-relaxed text-sub">
        {t("모두의카풀은 무료 운행을 원칙으로 하며, 출퇴근 카풀에 한해 실비 분담을 돕습니다. 영리 목적의 유상운송은 「여객자동차 운수사업법」에 따라 금지되어 있습니다. 만남과 이동에 대한 책임은 당사자에게 있으니 공개된 장소에서 만나 주세요.")}
      </p>
      <DocLinks />
            </div>
            {/* 마음 상담: 설정 화면 맨 아래(사용자 지시). 앱 접속 팝업 링크 /?counsel=1 로도 열린다. */}
            {onCounsel && (
              <button type="button" data-block-id="B376" data-block-name="마음 상담 열기" onClick={() => { setSettingsOpen(false); onCounsel(); }} className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left shadow-card">
                <span><b>{t("마음 상담")}</b><span className="block text-[13px] text-sub">{t("나의 스트레스 지수 체크 · 무료 상담 예약")}</span></span>
                <span className="text-sub">{Icon.arrow()}</span>
              </button>
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}
