"use client";
import SajuButton from "@/components/SajuButton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearNotifications } from "@/lib/notifyClear";
import { sendVisit } from "@/lib/visitClient";
import dynamic from "next/dynamic";
import { loadDict, translate, type Lang } from "@/lib/i18n";
import type { Post, Thread, User } from "@/lib/types";
import Home, { PostDetail, RoleSwitch } from "./Home";
import Gate from "./Gate";
import { NoticePopup } from "./Notices";
import { ConsentSheet, VerifyBanner } from "./Account";
import Splash from "./Splash";
import TopLoading from "./TopLoading";
import NoticeTicker from "./NoticeTicker";
import AlertBell from "./AlertBell";
import { creditText } from "./Credits";
import { usePush } from "./Push";
import { setPushGateState } from "@/lib/pushGate";
import { Bubble, HintContext, Icon, LangContext, PhotoZoomLayer, Sheet, SkeletonCards, api, setPhotoZoom } from "./ui";
import { defaultRoleFor, type Place } from "@/lib/types";
import { isDaumMail } from "@/lib/kakaoMailShape";
import { seasonOf, type XmasMode } from "@/lib/christmas";

type Tab = "home" | "post" | "subway" | "chat" | "me";

// 지하철 탭은 탭을 열 때만 불러온다(첫 화면 부담 없음). 기능을 뺄 때 이 줄과 아래 탭 항목을 지운다.
const SubwayTab = dynamic(() => import("./subway/SubwayTab"), { ssr: false, loading: () => <p className="px-1 pt-4 text-sm text-sub">…</p> });
// 첫 화면(찾기)에 필요 없는 화면·창은 열 때 불러온다. 첫 화면이 뜬 뒤 쉬는 시간에 미리 받아 두어 눌렀을 때 바로 열린다.
const tabBox = () => <div className="h-72 animate-pulse rounded-3xl bg-white" aria-hidden />;
const loadChat = () => import("./Chat");
const loadMe = () => import("./Me");
const loadPostForm = () => import("./PostForm");
const Chat = dynamic(loadChat, { ssr: false, loading: tabBox });
const ChatRoom = dynamic(() => loadChat().then((m) => m.ChatRoom), { ssr: false });
const Me = dynamic(loadMe, { ssr: false, loading: tabBox });
const PostForm = dynamic(loadPostForm, { ssr: false, loading: tabBox });
const CommuteSheet = dynamic(() => import("./Commute"), { ssr: false });
const MemberSheet = dynamic(() => import("./Member").then((m) => m.MemberSheet), { ssr: false });
const ReasonSheet = dynamic(() => import("./Member").then((m) => m.ReasonSheet), { ssr: false });
const ResetSheet = dynamic(() => import("./Reset"), { ssr: false });
const Withdraw = dynamic(() => import("./Withdraw"), { ssr: false });
const Counsel = dynamic(() => import("./Counsel"), { ssr: false });
const Interests = dynamic(() => import("./Interests"), { ssr: false });
const CommuteStart = dynamic(() => import("./CommuteStart"), { ssr: false });
const CommuteOnboard = dynamic(() => import("./CommuteOnboard"), { ssr: false });
// 글이 없는 회원에게만 보이는 홈 안내 카드(로그인 뒤에 불러와 첫 화면을 막지 않는다)
const PostNudge = dynamic(() => import("./PostNudge"), { ssr: false });
// 알림 꺼짐 안내 카드·알림 켜기 창(알림이 꺼진 회원에게만, 2026-11-06)
const PushGate = dynamic(() => import("./PushGate"), { ssr: false });
// 앱 접속 팝업(관리자 > 사이트). 첫 화면이 뜬 뒤에 불러온다.
const LaunchPopup = dynamic(() => import("./LaunchPopup"), { ssr: false });
const ProfileGate = dynamic(() => import("./ProfileGate"), { ssr: false });
const MailGate = dynamic(() => import("./MailGate"), { ssr: false });
const FortunePopup = dynamic(() => import("./FortunePopup"), { ssr: false });
const InstallGate = dynamic(() => import("./InstallGate"), { ssr: false });
const ChristmasLayer = dynamic(() => import("./ChristmasLayer"), { ssr: false });
const NewYearLayer = dynamic(() => import("./NewYearLayer"), { ssr: false });
const LANG_KEY = "modu.lang";
// 마지막으로 받은 카풀 목록(하루 안 것만). 앱을 열면 먼저 보여 주고, 서버 목록이 오면 바꾼다.
const POSTS_CACHE = "modu.posts";
const POSTS_CACHE_MS = 24 * 60 * 60 * 1000;
const THREADS_CACHE = "modu.threads";

/** seo: 홈 아래 서비스 소개(서버에서 그린 내용, 찾기 탭에서만 보임) */
export default function App({ seo }: { seo?: React.ReactNode } = {}) {
  const [tab, setTab] = useState<Tab>("home");
  // 채팅 탭 안 칸: 대화·받은 신청·보낸 신청(2026-12-01 신청 관리)
  const [chatView, setChatView] = useState<"chat" | "received" | "sent">("chat");
  // 지하철 탭을 보여 줄지(앉아가기 열림 또는 관리자). 첫 화면을 막지 않도록 뒤에서 불러온다.
  const [seatVisible, setSeatVisible] = useState(false);
  useEffect(() => {
    fetch("/api/seat/config")
      .then((r) => r.json())
      .then((j) => {
        const visible = !!j.visible;
        setSeatVisible(visible);
        // 새로고침 때 지하철 탭을 복원했는데 메뉴가 꺼져 있으면 빈 화면 대신 홈으로 보낸다.
        if (!visible) setTab((cur) => (cur === "subway" ? "home" : cur));
      })
      .catch(() => {});
  }, []);
  // 홈 상단 주제목(관리자 > 사이트에서 바꾼 문구). 못 받으면 기본 문구.
  const [slogan, setSlogan] = useState("같은 방향, 같이 가요");
  useEffect(() => {
    fetch("/api/site")
      .then((r) => r.json())
      .then((j) => { if (typeof j.slogan === "string" && j.slogan) setSlogan(j.slogan); })
      .catch(() => null);
  }, []);
  const [lang, setLangState] = useState<Lang>("ko");
  // 화면에 실제로 쓰는 언어. 한국어가 아니면 번역 사전을 다 불러온 뒤에 바꾼다.
  const [shownLang, setShownLang] = useState<Lang>("ko");
  const [posts, setPosts] = useState<Post[]>([]);
  const [sample, setSample] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // 새로고침 때 열어 둔 글을 복원했는지: 복원이 끝나기 전에는 로딩 화면을 내리지 않는다.
  const [screenRestored, setScreenRestored] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  // 내가 신청한 글 → 신청 상태(홈 목록 카드에 '신청함·수락됨' 표시)
  const myReqs = useMemo(() => Object.fromEntries(threads.filter((th) => !th.iAmOwner).map((th) => [th.postId, th.status])), [threads]);
  const [open, setOpen] = useState<Post | null>(null);
  /** 글 하나를 앱 안에서 연다(매칭 목록·알림함·?p= 링크). 목록에 없으면 서버에서 그 글만 받는다. */
  const openPostById = useCallback(async (id: string) => {
    const r = await api<{ posts: Post[] }>(`/api/posts?id=${encodeURIComponent(id)}`);
    const found = r.ok ? r.data.posts.find((p) => p.id === id) : undefined;
    if (found) {
      setTab("home");
      setOpen(found);
    } else setToastMsg(translate(langNow(), "글을 찾을 수 없어요. 마감됐거나 내려간 글일 수 있어요."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const on = (e: Event) => { const id = (e as CustomEvent<string>).detail; if (id) void openPostById(id); };
    window.addEventListener("modu:open-post", on);
    return () => window.removeEventListener("modu:open-post", on);
  }, [openPostById]);
  const [room, setRoom] = useState<Thread | null>(null);
  const [editing, setEditing] = useState<Post | null>(null);
  const [member, setMember] = useState<string | null>(null);
  const [why, setWhy] = useState<{ mode: "report" | "block"; userId: string; name: string; requestId?: string } | null>(null);
  const [commute, setCommute] = useState<{ post: Post | null; onboarding: boolean; prefill?: { origin: Place; dest: Place }; startMode?: "subway" } | null>(null);

  // 로그인한 회원의 현재 위치를 앱을 열 때 기록한다(CALL 대상 찾기용).
  // 위치 권한이 이미 허용된 경우에만 조용히 보내고, 권한 창은 띄우지 않는다. 5분에 한 번만 보낸다.
  const lastPing = useRef(0);
  useEffect(() => {
    if (!user) return;
    const ping = () => {
      if (Date.now() - lastPing.current < 5 * 60_000) return;
      if (!("geolocation" in navigator) || !navigator.permissions) return;
      navigator.permissions
        .query({ name: "geolocation" })
        .then((s) => {
          if (s.state !== "granted") return;
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              lastPing.current = Date.now();
              void api("/api/location", "POST", { lat: pos.coords.latitude, lng: pos.coords.longitude });
            },
            () => {},
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
          );
        })
        .catch(() => {});
    };
    ping();
    const onVisible = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [user]);
  const [commuteStart, setCommuteStart] = useState(false);
  // CALL에서 지하철로 갈 때 처음 열 화면(매칭·앉을 칸 찾기). n은 같은 화면을 다시 눌러도 바뀌게 하는 값.
  const [subwayStart, setSubwayStart] = useState<{ view: "seat" | "match" | "edit"; n: number } | null>(null);
  // 가입 직후 필수 등록 흐름(희망 선택 → 출퇴근 출발·도착지 → 정기카풀 게시). 끝날 때까지 닫을 수 없다.
  const [joinFlow, setJoinFlow] = useState(false);
  // 차량 등록 시트 등에서 회원 정보가 바뀌면 여기서도 같은 값을 쓰도록 맞춘다.
  useEffect(() => {
    const onUser = (e: Event) => setUser((e as CustomEvent<User>).detail);
    window.addEventListener("moducarpool:user", onUser);
    return () => window.removeEventListener("moducarpool:user", onUser);
  }, []);
  const [pickInterests, setPickInterests] = useState(false);
  // 첫 화면 로딩: 로그인 확인과 글 목록이 끝나면 사라진다. 8초가 지나도 안 끝나면 그냥 넘어간다.
  const [splashGone, setSplashGone] = useState(false);
  const [splashTimedOut, setSplashTimedOut] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [withdrawToken, setWithdrawToken] = useState("");
  // 메일의 '개인정보 삭제 신청' 링크(?leave=1): 로그인 없이 탈퇴 여부 확인 창을 연다.
  const [leaveOpen, setLeaveOpen] = useState(false);
  // 마음 상담 창: 내 정보 버튼 또는 앱 접속 팝업 링크(?counsel=1)로 연다.
  const [counselOpen, setCounselOpen] = useState(false);
  // 다시 올리기: 지난 1회 카풀을 채운 등록 화면. 알림 링크(?repost=글ID)는 로그인 확인 뒤 연다.
  const [repostFrom, setRepostFrom] = useState<Post | null>(null);
  const [repostId, setRepostId] = useState<string | null>(null);
  // 관리자가 '정책 적용'을 눌러야 다시 올리기 버튼·알림 링크가 보인다.
  const [repostOn, setRepostOn] = useState(false);
  // 앱 설치 안내(관리자 설정): off · nudge(권유) · require(필수)
  const [installGate, setInstallGate] = useState<"off" | "nudge" | "require">("off");
  const [xmasMode, setXmasMode] = useState<XmasMode>("auto");
  // 메일 링크(비밀번호 재설정·인증 등)로 들어온 창에서는 설치 안내를 띄우지 않는다
  const [linkVisit, setLinkVisit] = useState(false);
  const startRepost = (p: Post) => { setOpen(null); setRepostFrom(p); setTab("post"); };
  useEffect(() => {
    if (!repostId || !user || !repostOn) return;
    setRepostId(null);
    api<{ posts: Post[] }>("/api/posts?mine=1").then((r) => {
      const p = r.ok && r.data.posts.find((x) => x.id === repostId && !x.regular);
      if (p) startRepost(p);
    });
  }, [repostId, user, repostOn]);
  useEffect(() => {
    if (tab !== "post") setRepostFrom(null);
  }, [tab]);
  // 앱(홈 화면 설치)으로 열었는지 인터넷 창인지 창마다 한 번 기록한다(관리자 통계용)
  // 방문 기록(관리자 '방문' 탭, 2026-11-18): 창을 열 때 한 번, 로그인하면 한 번 더(회원 연결). 앱·인터넷 창·PC 기록도 함께.
  useEffect(() => {
    sendVisit(false);
  }, []);
  useEffect(() => {
    if (user) sendVisit(true);
  }, [user]);
  const [bubbleTexts, setBubbleTexts] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch("/api/bubbles").then((r) => r.json()).then((j) => setBubbleTexts(j.texts ?? {})).catch(() => {});
  }, []);
  const [wantRoom, setWantRoom] = useState("");
  // 로그인 확인이 끝났는지, 로그인 없이 둘러보는 중인지(이 탭에서만 기억)
  const [checked, setChecked] = useState(false);
  const [preview, setPreviewState] = useState(false);
  const [sharedPost, setSharedPost] = useState("");
  const [noticeFocus, setNoticeFocus] = useState(0);
  const [nextCredit, setNextCredit] = useState(false);
  // 개인정보 삭제·탈퇴 동의 문자 링크(/s/코드 → ?next=leave, 2026-12-07): 비번 설정·로그인을 마치면 탈퇴 창을 연다
  const [nextLeave, setNextLeave] = useState(false);
  // 쪽지 메일 링크(/s/코드 → ?next=note, 2026-12-29): 비번 설정을 마치면 내 정보 대신 채팅 탭(쪽지함)으로
  const nextNote = useRef(false);
  useEffect(() => {
    if (!nextLeave || !user) return;
    setNextLeave(false);
    setLeaveOpen(true);
  }, [nextLeave, user]);
  const [feedbackFirst, setFeedbackFirst] = useState<boolean | "credit">(false);
  // 크레딧 이관 안내 링크로 들어온 회원: 로그인(또는 비번 설정)이 끝나면 내 정보 › 크레딧 이관 신청 창을 바로 연다
  useEffect(() => {
    if (!nextCredit || !user) return;
    setNextCredit(false);
    setFeedbackFirst("credit");
    setTab("me");
  }, [nextCredit, user]);
  const [consentLater, setConsentLater] = useState(false);
  const setPreview = (v: boolean) => {
    setPreviewState(v);
    try {
      // 로그인 없이 목록부터 보여 준다(2026-11-05 외부 진단 반영). 로그인 화면을 직접 부르면 "0"으로 남겨 이 창에서는 로그인 화면을 유지한다.
      sessionStorage.setItem("modu.preview", v ? "1" : "0");
    } catch {
      /* 무시 */
    }
  };
  const push = usePush(!!user);
  // 신청·CALL 전에 알림이 켜져 있는지 묻는 곳(lib/pushGate.ts)에 이 기기 상태를 알려 둔다
  useEffect(() => {
    setPushGateState(user ? push.state : "loading");
  }, [user, push.state]);
  const [version, setVersion] = useState(0);
  const t = (ko: string) => translate(shownLang, ko);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* 무시 */
    }
  };

  const langNow = (): Lang => {
    try {
      const l = localStorage.getItem(LANG_KEY) as Lang | null;
      return l && ["ko", "en", "ja", "zh"].includes(l) ? l : "ko";
    } catch {
      return "ko";
    }
  };

  const loadPosts = useCallback(async () => {
    const r = await api<{ posts: Post[]; sample: boolean }>("/api/posts");
    if (r.ok) {
      setPosts(r.data.posts);
      setSample(!!r.data.sample);
      // 다음에 열 때 바로 보여 줄 수 있게 마지막 목록을 이 기기에 저장한다(예시 글은 저장하지 않음).
      try {
        const raw = JSON.stringify({ at: Date.now(), posts: r.data.posts });
        if (!r.data.sample && raw.length < 400_000) localStorage.setItem(POSTS_CACHE, raw);
      } catch {
        /* 저장 공간이 없거나 막혀 있으면 넘어간다 */
      }
    }
    setLoaded(true);
    return r.ok ? r.data.posts : [];
  }, []);

  // 서버에서 채팅 목록을 한 번이라도 받았는지(저장해 둔 목록만으로는 알림을 지우지 않는다)
  const [threadsFresh, setThreadsFresh] = useState(false);
  const loadThreads = useCallback(async () => {
    const r = await api<{ threads: Thread[] }>("/api/requests");
    if (r.ok) {
      setThreads(r.data.threads);
      setThreadsFresh(true);
      // 채팅 목록을 이 창(sessionStorage)에 두었다가 새로고침 때 바로 보여 준다. 창을 닫으면 지워진다.
      try {
        sessionStorage.setItem(THREADS_CACHE, JSON.stringify(r.data.threads));
      } catch {
        /* 무시 */
      }
    }
  }, []);

  // 새로고침해도 보던 화면을 유지한다: 탭과 열어 둔 글을 이 창의 sessionStorage에 저장한다.
  const screenReady = useRef(false);
  useEffect(() => {
    if (!screenReady.current) return;
    try {
      sessionStorage.setItem("modu.tab", tab);
    } catch {
      /* 무시 */
    }
  }, [tab]);
  useEffect(() => {
    if (!screenReady.current) return;
    try {
      if (open) sessionStorage.setItem("modu.open", open.id);
      else sessionStorage.removeItem("modu.open");
    } catch {
      /* 무시 */
    }
  }, [open]);

  // 첫 진입: 언어 복원, 글 목록, 로그인 상태, 공유 링크(?p=)
  useEffect(() => {
    try {
      const savedTab = sessionStorage.getItem("modu.tab") as Tab | null;
      // 지하철은 설정 확인 뒤에 꺼져 있으면 홈으로 돌린다(아래 seat/config 처리).
      if (savedTab === "chat" || savedTab === "me" || savedTab === "subway") setTab(savedTab);
    } catch {
      /* 무시 */
    }
    screenReady.current = true;
    try {
      const saved = localStorage.getItem(LANG_KEY) as Lang | null;
      // 번역을 다 넣기 전까지는 브라우저 언어를 따르지 않고 한국어로 시작한다(직접 고른 언어는 그대로).
      const pick = saved ?? "ko";
      if (["ko", "en", "ja", "zh"].includes(pick)) setLangState(pick);
    } catch {
      /* 무시 */
    }
    loadPosts().then((list) => {
      const q = new URLSearchParams(location.search);
      const reset = q.get("reset");
      if (reset) setResetToken(reset);
      // 크레딧 이관 안내 링크(/s/코드·/credit): 비번 설정·로그인을 마치면 크레딧 이관 신청 창을 연다(2026-11-17)
      if (q.get("next") === "credit") {
        setNextCredit(true);
        if (!reset) history.replaceState(null, "", location.pathname);
      }
      if (q.get("next") === "leave") {
        setNextLeave(true);
        if (!reset) history.replaceState(null, "", location.pathname);
      }
      if (q.get("next") === "note") {
        nextNote.current = true;
        if (!reset) {
          setTab("chat");
          history.replaceState(null, "", location.pathname);
        }
      }
      // 탈퇴 확인 링크: 메일의 링크로 들어오면 탈퇴를 완료한다.
      if (q.get("leave")) {
        history.replaceState(null, "", location.pathname);
        setLeaveOpen(true);
      }
      const rp = q.get("repost");
      if (rp) {
        history.replaceState(null, "", location.pathname);
        setRepostId(rp);
      }
      if (q.get("counsel")) {
        history.replaceState(null, "", location.pathname);
        setCounselOpen(true);
      }
      const withdraw = q.get("withdraw");
      if (withdraw) {
        history.replaceState(null, "", location.pathname);
        setWithdrawToken(withdraw);
      }
      // 워프 이메일 확인 링크: 누른 회원에게 연결하고 이전 축하 크레딧을 한 번 준다.
      const legacyToken = q.get("legacy");
      if (legacyToken) {
        history.replaceState(null, "", location.pathname);
        api<{ ok: boolean; legacy?: number }>("/api/auth", "POST", { action: "legacyConfirm", token: legacyToken }).then((r) => {
          if (!r.ok) return setToastMsg(translate(langNow(), r.error));
          setToastMsg(`${translate(langNow(), "워프 회원 확인이 끝났어요.")}${r.data.legacy ? ` +${creditText(r.data.legacy, langNow())} ${translate(langNow(), "크레딧")}` : ""}`);
          setTab("me");
        });
      }
      // 로그인 메일 바꾸기 확인 링크(2026-11-17)
      const emailChange = q.get("emailchange");
      if (emailChange) {
        history.replaceState(null, "", location.pathname);
        api<{ user: User; kakao?: number }>("/api/auth", "POST", { action: "confirmEmailChange", token: emailChange }).then((r) => {
          if (!r.ok) return setToastMsg(translate(langNow(), r.error));
          setUser(r.data.user);
          setPreview(false);
          setTab("me");
          setToastMsg(`${translate(langNow(), "로그인 메일을 바꿨어요.")} ${r.data.user.email}${r.data.kakao ? ` · ${translate(langNow(), "카카오메일 보너스")} +${creditText(r.data.kakao, langNow())}` : ""}`);
        });
      }
      const verify = q.get("verify");
      if (verify) {
        history.replaceState(null, "", location.pathname);
        api<{ user: User; legacy?: number; welcome?: number; kakao?: number; created?: boolean; legacyPending?: boolean; warpTransfer?: string }>("/api/auth", "POST", { action: "verify", token: verify }).then((r) => {
          if (!r.ok) return setToastMsg(translate(langNow(), r.error));
          // 워프 고유번호를 적고 새 메일로 가입한 회원: 크레딧 이관 신청 창을 그 번호로 바로 연다(2026-11-17)
          if (r.data.warpTransfer) setNextCredit(true);
          setUser(r.data.user);
          setPreview(false);
          setTab("me");
          // 인증 링크로 가입이 끝난 경우: 가입 축하 크레딧과 워프 이전 크레딧을 함께 알린다.
          const msg = translate(langNow(), r.data.created ? "가입을 마쳤어요. 환영합니다!" : "이메일 인증을 마쳤어요. 이제 글쓰기와 카풀 신청을 할 수 있어요.");
          const bonus = [r.data.welcome ? `${translate(langNow(), "가입 축하 크레딧이 적립됐어요.")} +${creditText(r.data.welcome, langNow())}` : "", r.data.kakao ? `${translate(langNow(), "카카오메일 보너스")} +${creditText(r.data.kakao, langNow())}` : "", r.data.legacy ? `${translate(langNow(), "워프 회원 이전 축하")} +${creditText(r.data.legacy, langNow())}` : ""].filter(Boolean).join(" · ");
          const pendingMsg = r.data.legacyPending ? translate(langNow(), "워프 회원 확인 메일을 보냈어요. 메일의 링크를 누르면 이전 축하 크레딧을 드려요.") : "";
          setToastMsg([bonus ? `${msg} ${bonus}` : msg, pendingMsg].filter(Boolean).join(" "));
        });
      }
      // 푸시·메일 알림에서 들어온 경우: ?tab=chat 이면 채팅 탭, ?room=신청ID 면 그 대화방
      if (q.get("tab") === "chat" || q.get("room")) setTab("chat");
      if (q.get("view") === "received" || q.get("view") === "sent") setChatView(q.get("view") as "received" | "sent");
      if (q.get("tab") === "me") setTab("me");
      if (q.get("tab") === "subway") setTab("subway");
      if (q.get("room")) setWantRoom(q.get("room") as string);
      if (q.get("notice")) setNoticeFocus(Number(q.get("notice")) || 0);
      if (q.get("feedback")) {
        setFeedbackFirst(true);
        setTab("me");
      }
      if (q.get("tab") || q.get("room") || q.get("notice") || q.get("feedback")) history.replaceState(null, "", location.pathname);
      const id = new URLSearchParams(location.search).get("p");
      const hit = id && list.find((p) => p.id === id);
      if (hit) setOpen(hit);
      else if (id) void openPostById(id); // 목록(최근 300개) 밖의 글은 그 글 하나만 받아 연다
      if (id) {
        // 링크로 한 번 열었으면 주소에서 글 번호를 지운다(앱을 다시 열 때마다 같은 글이 뜨던 문제, 2026-12-04 사용자 지적)
        const u = new URL(location.href);
        u.searchParams.delete("p");
        history.replaceState(null, "", u.pathname + u.search);
      }
      // 열어 둔 글 다시 띄우기는 새로고침했을 때만(앱을 새로 열 때는 띄우지 않음)
      let reloaded = false;
      try {
        reloaded = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload";
      } catch {
        /* 무시 */
      }
      if (!id && reloaded) {
        let savedOpen: string | null = null;
        try {
          savedOpen = sessionStorage.getItem("modu.open");
        } catch {
          /* 무시 */
        }
        const restored = savedOpen && !q.get("tab") && !q.get("room") && !q.get("feedback") ? list.find((p) => p.id === savedOpen) : null;
        if (restored) setOpen(restored);
      }
      setScreenRestored(true);
    });
    try {
      if (sessionStorage.getItem("modu.preview") !== "0") setPreviewState(true);
    } catch {
      /* 무시 */
    }
    try {
      const c = JSON.parse(localStorage.getItem(POSTS_CACHE) || "null") as { at: number; posts: Post[] } | null;
      if (c && Array.isArray(c.posts) && Date.now() - c.at < POSTS_CACHE_MS) {
        setPosts((cur) => (cur.length ? cur : c.posts));
        setLoaded(true);
      }
    } catch {
      /* 무시 */
    }
    setSharedPost(new URLSearchParams(location.search).get("p") ?? "");
    if (/[?&](reset|verify|withdraw|leave|legacy|counsel|unsub|emailchange)=/.test(location.search)) setLinkVisit(true);
    api<{ enabled: boolean; user: User | null; repostOn?: boolean; installGate?: "off" | "nudge" | "require"; christmas?: XmasMode }>("/api/auth").then((r) => {
      setEnabled(!!r.data.enabled);
      setRepostOn(r.data.repostOn === true);
      setInstallGate(r.data.installGate ?? "off");
      setXmasMode(r.data.christmas ?? "auto");
      setUser(r.data.user ?? null);
      setChecked(true);
    });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, [loadPosts]);

  useEffect(() => {
    document.documentElement.lang = lang;
    if (lang === "ko") return setShownLang("ko");
    let alive = true;
    loadDict().then(() => alive && setShownLang(lang));
    return () => {
      alive = false;
    };
  }, [lang]);

  // 첫 화면이 뜬 뒤 브라우저가 한가할 때 자주 여는 탭을 미리 받아 둔다(첫 화면은 막지 않음).
  useEffect(() => {
    const go = () => {
      void loadPostForm();
      void loadChat();
      void loadMe();
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(go, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(go, 2500);
    return () => clearTimeout(id);
  }, []);

  // 관리자 메일 회원은 모든 화면의 프로필 사진을 전체화면으로 볼 수 있다.
  useEffect(() => {
    setPhotoZoom(!!user?.photoZoom);
  }, [user]);

  // 로그인 중에는 신청 상태를 주기적으로 새로 받는다.
  useEffect(() => {
    if (!user) {
      try {
        sessionStorage.removeItem(THREADS_CACHE);
        // 로그아웃하면 이 창에 남긴 대화 내용도 지운다.
        for (const k of Object.keys(sessionStorage)) if (k.startsWith("modu.chat.")) sessionStorage.removeItem(k);
      } catch {
        /* 무시 */
      }
      return setThreads([]);
    }
    try {
      const c = JSON.parse(sessionStorage.getItem(THREADS_CACHE) || "null") as Thread[] | null;
      if (Array.isArray(c)) setThreads((cur) => (cur.length ? cur : c));
    } catch {
      /* 무시 */
    }
    loadThreads();
    loadPosts();
    const id = setInterval(() => document.visibilityState === "visible" && loadThreads(), 60000); // 2026-11-25 DB 사용량 줄이기: 30초 → 1분
    return () => clearInterval(id);
  }, [user, loadThreads, loadPosts]);

  // 다른 사람이 새로 올린 글이 보이도록, 화면이 켜져 있으면 60초마다, 앱으로 돌아오면 바로 목록을 새로 받는다.
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && loadPosts();
    const id = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [loadPosts]);

  useEffect(() => {
    if (!wantRoom) return;
    const th = threads.find((x) => x.id === wantRoom && x.status === "accepted");
    if (th) {
      setRoom(th);
      setWantRoom("");
    }
  }, [wantRoom, threads]);

  useEffect(() => {
    if (!toastMsg) return;
    // 글자가 길수록 오래 보여 준다(최소 3.4초)
    const id = setTimeout(() => setToastMsg(""), Math.max(3400, toastMsg.length * 80));
    return () => clearTimeout(id);
  }, [toastMsg]);

  // 로딩 화면은 짧게 보인다: 최소 0.8초, 준비가 늦어도 최대 3초 뒤에는 넘어간다.
  const [splashMinDone, setSplashMinDone] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSplashMinDone(true), 800);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => setSplashTimedOut(true), 3000);
    return () => clearTimeout(id);
  }, []);
  const booted = checked && loaded && screenRestored;
  // 크리스마스 꾸밈: 기간(한국 날짜) 안이거나 관리자가 켰을 때만. 끝나면 저절로 꺼진다.
  const season = checked ? seasonOf(xmasMode) : null;
  const xmas = season === "xmas";
  const newYear = season === "newyear";
  useEffect(() => {
    if (xmas) document.documentElement.dataset.xmas = "1";
    else if (newYear) document.documentElement.dataset.xmas = "2";
    else delete document.documentElement.dataset.xmas;
  }, [xmas, newYear]);
  // 본문을 보여도 되는 시점: 준비가 끝났거나 3초가 지났을 때. 같은 탭에서 처음 본 뒤에는 표시 기록을 남긴다.
  useEffect(() => {
    if (!(booted || splashTimedOut)) return;
    document.documentElement.setAttribute("data-ready", "1");
    if (!booted) return;
    try {
      sessionStorage.setItem("modu.seen", "1");
    } catch {
      /* 무시 */
    }
  }, [booted, splashTimedOut]);
  useEffect(() => {
    if (booted && splashMinDone) setSplashGone(true);
  }, [booted, splashMinDone]);

  // 희망 선택을 아직 하지 않은 회원(가입 직후 포함)에게 한 번 묻는다.
  useEffect(() => {
    if (user && !user.test && user.interests == null) setPickInterests(true);
  }, [user]);


  const refresh = async () => {
    const list = await loadPosts();
    if (user) await loadThreads();
    setVersion((v) => v + 1);
    const cur = open;
    if (!cur) return;
    let next = list.find((p) => p.id === cur.id) ?? null;
    if (!next && cur.mine) {
      // 마감한 내 글은 전체 목록에 없으므로 내 글 목록에서 다시 찾는다.
      const r = await api<{ posts: Post[] }>("/api/posts?mine=1");
      next = (r.ok && r.data.posts.find((p) => p.id === cur.id)) || null;
    }
    setOpen((now) => (now && now.id === cur.id ? next : now));
  };

  /** 등록 탭에서 정기카풀(출퇴근)을 고르면, 이미 올린 정기카풀이 있는지 확인해 입력 창을 연다. */
  const openRegular = async () => {
    const r = await api<{ posts: Post[] }>("/api/posts?mine=1");
    const reg = (r.ok && r.data.posts.find((p) => p.regular && p.leg !== "back")) || null;
    // 이미 정기카풀이 있으면 바로 고치는 창, 없으면 출발지·도착지부터 묻는다.
    if (reg) setCommute({ post: reg, onboarding: false });
    else setCommuteStart(true);
  };
  /** 출발지·도착지를 고른 뒤 전체 출퇴근 창을 연다. */
  const commuteNext = (origin: Place, dest: Place) => {
    setCommuteStart(false);
    setCommute({ post: null, onboarding: joinFlow, prefill: { origin, dest } });
  };

  /** 사유 창에서 제출: 신고는 접수만 하고, 차단은 관련 창을 닫고 목록을 새로 받는다. */
  const submitWhy = async (reason: string, detail: string) => {
    if (!why) return;
    const r = await api(why.mode === "report" ? "/api/reports" : "/api/blocks", "POST", { userId: why.userId, reason, detail, requestId: why.requestId });
    if (!r.ok) return setToastMsg(t(r.error));
    setToastMsg(t(why.mode === "report" ? "신고를 접수했어요. 운영자가 확인합니다." : "차단했어요."));
    if (why.mode === "block") {
      setMember(null);
      setRoom(null);
      setOpen(null);
      await refresh();
    }
    setWhy(null);
  };

  // 둘러보다가 로그인이 필요한 동작을 하면 첫 화면(로그인·가입)을 다시 띄운다. 보던 글은 그대로 둔다.
  const goLogin = () => {
    if (enabled) setPreview(false);
    else {
      setOpen(null);
      setTab("me");
    }
  };
  const openChat = (th: Thread) => {
    setOpen(null);
    setRoom(th);
  };

  // 채팅 아이콘 뱃지: 안 읽은 메시지 + 아직 답하지 않은 받은 신청
  const pending = threads.reduce((n, th) => n + (th.unread ?? 0) + (th.iAmOwner && th.status === "pending" ? 1 : 0), 0);
  // 휴대폰 알림창에 남은 채팅 알림 정리(앱 아이콘 숫자): 대화방을 열면 그 방 알림, 읽을 것이 없으면 채팅·신청 알림 모두.
  const roomId = room?.id;
  useEffect(() => {
    if (roomId) void clearNotifications((tag) => tag === `chat-${roomId}`);
  }, [roomId]);
  useEffect(() => {
    if (user && threadsFresh && pending === 0) void clearNotifications((tag) => tag.startsWith("chat-") || tag.startsWith("req-"));
  }, [pending, user, threadsFresh]);
  const tabs: { id: Tab; label: string; icon: (w?: number) => React.ReactNode; block: string }[] = [
    { id: "home", label: t("찾기"), icon: Icon.home, block: "N001" },
    { id: "post", label: t("등록"), icon: Icon.plus, block: "N002" },
    { id: "subway", label: t("지하철"), icon: Icon.train, block: "N005" },
    { id: "chat", label: t("채팅"), icon: Icon.chat, block: "N003" },
    { id: "me", label: t("내 정보"), icon: Icon.user, block: "N004" },
  ];
  const navTabs = tabs.filter((x) => x.id !== "subway" || seatVisible);

  return (
    <LangContext.Provider value={shownLang}>
      <HintContext.Provider value={{ on: !!user, texts: bubbleTexts }}>
      <div id="app-shell" className="mx-auto flex min-h-[var(--vh100)] max-w-md flex-col">
        {user?.test && (
          <p data-block-id="C090" data-block-name="테스트 회원 안내" className="flex items-center justify-between gap-3 border-b border-line bg-accentSoft px-5 py-2 text-[13px] text-ink">
            <span>테스트 회원 <b>{user.name}</b> 화면으로 보는 중</span>
            <a href="/admin" className="shrink-0 font-semibold text-accent underline">관리자로 돌아가기</a>
          </p>
        )}
        {xmas && <ChristmasLayer />}
        {newYear && <NewYearLayer />}
        {user && <VerifyBanner user={user} toast={setToastMsg} />}
        <header className="flex items-start gap-3 px-5 pb-2 pt-5">
          <span aria-hidden className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand">
            <svg viewBox="8 12 180 92" className="w-7" fill="none"><path d="M24 84V56a30 30 0 0 1 60 0v8a12 12 0 0 0 24 0v-8a30 30 0 0 1 60 0v28" className="stroke-white" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" /><circle cx="168" cy="78" r="13" className="fill-coral" /></svg>
            {xmas && (
              <svg data-block-id="C505" data-block-name="로고 산타모자" viewBox="0 0 40 30" className="absolute -right-2 -top-3 w-6 rotate-[14deg]" aria-hidden>
                <path d="M4 24C6 10 16 3 28 5c-4 3-4 8-2 12l6 7z" fill="#C8352E" />
                <rect x="3" y="22" width="30" height="7" rx="3.5" fill="#FFFFFF" stroke="#E3E8F0" />
                <circle cx="29" cy="6" r="4" fill="#FFFFFF" stroke="#E3E8F0" />
              </svg>
            )}
            {newYear && <span data-block-id="C508" data-block-name="로고 새해 표시" aria-hidden className="absolute -right-3 -top-2 rounded-full bg-newyear px-1.5 py-px text-[10px] font-bold leading-none text-white">2027</span>}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold leading-tight">{t("모두의카풀")}</p>
            <p className={`text-[13px] leading-tight ${xmas ? "font-semibold text-xmas" : newYear ? "font-semibold text-newyear" : "text-sub"}`}>{xmas ? `🎄 ${t("메리 크리스마스, 따뜻한 카풀 되세요")}` : newYear ? `🎆 ${t("2027 새해 복 많이 받으세요")}` : t(slogan)}</p>
          </div>
          {tab === "home" && user && !user.test && <SajuButton />}
          {user && <AlertBell toast={setToastMsg} />}
          {(tab === "home" || tab === "post") && <RoleSwitch user={user ?? null} onUser={setUser} toast={setToastMsg} onGoProfile={() => { setOpen(null); setTab("me"); }} />}
        </header>
        {tab === "home" && !!user && (
          <div className="px-4">
            <NoticeTicker
              enabled={!!user}
              onOpen={(id) => {
                // 같은 공지를 다시 눌러도 열리도록 한 번 비웠다가 넣는다.
                setNoticeFocus(0);
                setTimeout(() => setNoticeFocus(id), 0);
              }}
            />
          </div>
        )}
        {user && push.state !== "loading" && push.state !== "on" && <PushGate push={push} toast={setToastMsg} card={tab === "home"} />}
        {/* 홈 위 카드는 한 번에 하나: 알림 켜기 카드(필수, 닫기 없음)가 떠 있으면 글 올리기 안내는 뒤로 미룬다(2026-12-25) */}
        {tab === "home" && user && !user.test && !commuteStart && !commute && !(push.state === "off" || push.state === "denied" || push.state === "ios-install") && <PostNudge user={user} toast={setToastMsg} onCommute={() => setCommute({ post: null, onboarding: false })} onGoMe={() => { setOpen(null); setTab("me"); }} onPosted={refresh} />}
        {tab === "home" && <div className="flex justify-end px-5 pb-1 empty:hidden"><Bubble blockId="C930" align="right">{t("지금 내 기본 역할이에요. 누르면 운전자와 탑승자가 바뀌고, 카풀을 올릴 때 기본값이 돼요.")}</Bubble></div>}

        <main className="flex-1 px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-2">
          {tab === "home" &&
            (loaded ? <Home posts={posts} sample={sample} myReqs={myReqs} driverMode={!!user && defaultRoleFor(user) === "driver"} onOpen={setOpen} toast={setToastMsg} onRefresh={refresh} onGoProfile={() => { setOpen(null); setTab("me"); }} onPost={() => setTab("post")} onSubway={(v) => { setSubwayStart({ view: v, n: Date.now() }); setTab("subway"); }} onSubwaySetup={() => setCommute({ post: null, onboarding: false, startMode: "subway" })} /> : <SkeletonCards />)}
          {tab === "home" && seo}
          {tab === "post" && <PostForm key={repostFrom?.id ?? "new"} copy={repostFrom ?? undefined} onCopy={(p) => setRepostFrom(p)} user={user} enabled={enabled} goLogin={goLogin} toast={setToastMsg} onRegular={openRegular} onDone={async (id) => { setRepostFrom(null); await refresh(); setTab("home"); if (!id) return; const r = await api<{ posts: Post[] }>("/api/posts?mine=1"); const made = r.ok && r.data.posts.find((p) => p.id === id); if (made) setOpen(made); }} />}
          {tab === "subway" && seatVisible && <SubwayTab user={user ?? null} toast={setToastMsg} start={subwayStart} onSettings={() => setCommute({ post: null, onboarding: false, startMode: "subway" })} />}
          {tab === "chat" && <Chat view={chatView} onView={setChatView} user={user} enabled={enabled} threads={threads} onChanged={loadThreads} openRoom={(id) => { setWantRoom(id); loadThreads(); }} goLogin={goLogin} openChat={openChat} openPost={async (postId) => {
            // 받은 신청: 내 글 목록에서 찾아 글 상세(수락·거절 버튼)를 연다.
            // 보낸 신청(남의 글)은 내 글 목록에 없으니 그 글 하나를 받아 연다(2026-11-25 '그런 글이 없다고 나와' 수정).
            const r = await api<{ posts: Post[] }>("/api/posts?mine=1");
            const hit = r.ok ? r.data.posts.find((p) => p.id === postId) : undefined;
            if (hit) setOpen(hit);
            else await openPostById(postId);
          }} push={push} toast={setToastMsg} />}
          {tab === "me" && <Me user={user} enabled={enabled} setUser={(u) => { setUser(u); if (!u) { setPreview(false); setTab("home"); } }} setLang={setLang} onOpen={setOpen} version={version} toast={setToastMsg} onCommute={(post, onboarding) => setCommute({ post, onboarding })} onChanged={refresh} onProfile={setMember} feedbackFirst={feedbackFirst} onEdit={(p) => (p.regular ? setCommute({ post: p, onboarding: false }) : setEditing(p))} onRepost={repostOn ? startRepost : undefined} push={push} onCounsel={() => setCounselOpen(true)} onRequests={(v) => { setChatView(v); setTab("chat"); loadThreads(); }} reqCounts={{ received: threads.filter((x) => x.iAmOwner && x.status === "pending").length, sent: threads.filter((x) => !x.iAmOwner && x.status === "pending").length }} />}
        </main>

        <nav aria-label={t("하단 메뉴")} className="safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur">
          <ul className={`mx-auto grid max-w-md ${navTabs.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}>
            {navTabs.map((x) => {
              const on = tab === x.id;
              return (
                <li key={x.id}>
                  <button data-block-id={x.block} data-block-name={x.label} aria-current={on ? "page" : undefined} onClick={() => { setTab(x.id); if (x.id === "home") loadPosts(); if (x.id === "chat" && user) loadThreads(); }} className={`relative flex w-full flex-col items-center gap-0.5 py-2.5 text-xs ${on ? "font-semibold text-accent" : "text-sub"}`}>
                    <span className="relative">
                      {x.icon(on ? 1.9 : 1.5)}
                      {x.id === "chat" && pending > 0 && (
                        <span data-block-id="C035" data-block-name="채팅 뱃지" aria-label={`${t("새 알림")} ${pending}`} className="num absolute -right-3 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-warn px-1 text-[11px] font-bold leading-none text-white">{pending > 99 ? "99+" : pending}</span>
                      )}
                    </span>
                    {x.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {open && <PostDetail post={open} user={user} sample={sample} threads={threads} onClose={() => setOpen(null)} onChanged={refresh} goLogin={goLogin} openChat={openChat} toast={setToastMsg} onEditCommute={(p) => { setOpen(null); setCommute({ post: p, onboarding: false }); }} onEdit={(p) => { setOpen(null); setEditing(p); }} onRepost={repostOn ? startRepost : undefined} onProfile={setMember} onBlock={(userId, name) => setWhy({ mode: "block", userId, name })} />}
        {editing && (
          <Sheet title={t("글 수정")} blockId="S070" onClose={() => setEditing(null)}>
            <PostForm initial={editing} user={user} enabled={enabled} goLogin={goLogin} toast={setToastMsg} onRegular={openRegular} onDone={() => { setEditing(null); refresh(); }} />
          </Sheet>
        )}
        {pickInterests && user && (
          <Interests
            onSaved={(u, picked) => {
              setUser(u);
              setPickInterests(false);
              // 다음은 출퇴근 정보 선택: 출퇴근이면 경로·시간·금액을 받고, 아니면 기타로 끝낸다.
              setJoinFlow(true);
              setCommuteStart(true);
            }}
          />
        )}
        {commuteStart && joinFlow && <CommuteOnboard user={user} toast={setToastMsg} onDone={(msg) => { setCommuteStart(false); setJoinFlow(false); setToastMsg(msg); refresh(); setTab("home"); }} />}
        {commuteStart && !joinFlow && <CommuteStart onNext={commuteNext} onClose={() => setCommuteStart(false)} toast={setToastMsg} />}
        {commute && <CommuteSheet user={user} initial={commute.post} prefill={commute.prefill} startMode={commute.startMode} onboarding={commute.onboarding} onClose={() => setCommute(null)} toast={setToastMsg} onDone={() => { setCommute(null); setJoinFlow(false); refresh(); setTab("home"); }} />}
        {room && <ChatRoom thread={room} onClose={() => { setRoom(null); loadThreads(); }} toast={setToastMsg} onChanged={refresh} onProfile={setMember} onReport={(userId, name, requestId) => setWhy({ mode: "report", userId, name, requestId })} onBlock={(userId, name) => setWhy({ mode: "block", userId, name })} />}
        {member && <MemberSheet userId={member} onClose={() => setMember(null)} toast={setToastMsg} onReport={(userId, name) => setWhy({ mode: "report", userId, name })} onBlock={(userId, name) => setWhy({ mode: "block", userId, name })} />}
        {/* 상담 창·탈퇴 확인 창을 링크로 연 비회원에게는 첫 화면(로그인 안내)을 그 창이 닫힐 때까지 띄우지 않는다(위에 덮이지 않게) */}
        {enabled && checked && !user && !preview && !resetToken && !withdrawToken && !counselOpen && !leaveOpen && (
          <Gate
            setUser={(u) => {
              setUser(u);
              setPreview(false);
            }}
            toast={setToastMsg}
            onCommute={() => setCommute({ post: null, onboarding: true })}
            push={push}
            onPreview={() => setPreview(true)}
            setLang={setLang}
            sharedPost={sharedPost}
          />
        )}
        {!splashTimedOut && !splashGone && <Splash />}
        {!booted && !splashTimedOut && <TopLoading />}
        <NoticePopup userId={user?.id ?? null} focus={noticeFocus} />
        {booted && !preview && <LaunchPopup />}
        {/* preview는 로그인한 회원도 앱을 새로 열면 켜져 있어서(둘러보기 기본값) 여기서는 보지 않는다 */}
        {booted && user && user.consented !== false && <ProfileGate user={user} />}
        {booted && !preview && user && user.consented !== false && !user.test && isDaumMail(user.email) && <MailGate user={user} onGo={() => setTab("me")} />}
        {user && !user.test && <FortunePopup auto={booted && !preview && user.consented !== false} />}
        {booted && installGate !== "off" && !linkVisit && !resetToken && !withdrawToken && !counselOpen && !leaveOpen && <InstallGate mode={installGate} />}
        {user && user.consented === false && !user.test && !consentLater && <ConsentSheet setUser={setUser} onClose={() => setConsentLater(true)} toast={setToastMsg} />}
        {withdrawToken && <Withdraw token={withdrawToken} onClose={() => setWithdrawToken("")} />}
        {leaveOpen && !withdrawToken && <Withdraw initialEmail={user?.email ?? ""} self={!!user} onClose={() => setLeaveOpen(false)} />}
        {counselOpen && <Counsel toast={setToastMsg} onClose={() => setCounselOpen(false)} />}
        {resetToken && (
          <ResetSheet
            token={resetToken}
            onClose={() => {
              setResetToken("");
              history.replaceState(null, "", location.pathname);
            }}
            onDone={(u) => {
              setUser(u);
              setResetToken("");
              history.replaceState(null, "", location.pathname);
              setTab(nextNote.current ? "chat" : "me");
              setToastMsg(t("새 비밀번호로 바꾸고 로그인했어요."));
            }}
            toast={setToastMsg}
          />
        )}
        {why && <ReasonSheet mode={why.mode} name={why.name} onClose={() => setWhy(null)} onSubmit={submitWhy} />}
        <PhotoZoomLayer />
        {toastMsg && (
          <div role="status" aria-live="polite" data-block-id="C099" data-block-name="알림 문구" className="fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-line border-l-[6px] border-l-accent bg-white px-5 py-4 text-left text-[16px] font-semibold leading-snug text-ink shadow-[0_14px_40px_rgba(21,35,61,0.28)]">
            {/* 파란 버튼 위에 떠도 잘 보이도록 흰 바탕 + 진한 글자 + 진한 그림자 */}
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" fill="#EAF1FF" stroke="none" /><path d="M12 11v5.5" /><path d="M12 7.5h.01" /></svg>
            <span className="min-w-0 flex-1 break-keep">{toastMsg}</span>
          </div>
        )}
      </div>
      </HintContext.Provider>
    </LangContext.Provider>
  );
}
