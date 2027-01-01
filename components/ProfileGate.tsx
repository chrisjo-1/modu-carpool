"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { shrinkProfile } from "@/lib/profilePhoto";
import { CONTACT_TYPES, type User } from "@/lib/types";
import { Avatar, Sheet, api, btnPrimary, field, useT } from "./ui";

const SEEN = "modu.profile.gate";
/** 카풀을 쓰려면 꼭 있어야 하는 것: 프로필 사진·연락 방법(2027-01-01 사용자 지시). 성별·역할은 비어 있을 때만 함께 받는다. */
const must = (u: User) => !u.photo || !u.contactType || !u.contact;
const incomplete = (u: User) => must(u) || !u.gender || !u.rolePref;

/**
 * 필수 프로필 등록 창(S446). 여는 때 두 가지:
 * 1) 앱을 열었는데 빠진 칸이 있으면(접속마다 한 번) — [먼저 둘러볼게요]로 닫고 구경은 할 수 있다.
 * 2) 글 등록·신청·수락·CALL·쪽지를 서버가 need:"profile"로 막았을 때 — ui.tsx api()가 modu:need-profile을 보내고,
 *    여기서 저장을 마치면 막혔던 요청을 그대로 다시 보낸다(다시 누르지 않아도 됨).
 */
export default function ProfileGate({ user }: { user: User }) {
  const t = useT();
  const [open, setOpen] = useState<"visit" | "action" | null>(null);
  const waiting = useRef<((ok: boolean) => void)[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const [type, setType] = useState(user.contactType || "");
  const [contact, setContact] = useState(user.contact || "");
  const [gender, setGender] = useState(user.gender || "");
  const [role, setRole] = useState(user.rolePref || "");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  // 처음 열 때 비어 있던 칸만 보여 준다(적는 동안 칸이 사라지지 않게)
  const [ask, setAsk] = useState({ contact: false, gender: false, role: false });
  const need = incomplete(user) && !user.test;

  const show = (how: "visit" | "action") => {
    setType(user.contactType || "");
    setContact(user.contact || "");
    setGender(user.gender || "");
    setRole(user.rolePref || "");
    setAsk({ contact: !user.contactType || !user.contact, gender: !user.gender, role: !user.rolePref });
    setErr("");
    setOpen(how);
  };
  const finish = (ok: boolean) => {
    setOpen(null);
    waiting.current.splice(0).forEach((f) => f(ok));
  };

  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      waiting.current.push((e as CustomEvent<(ok: boolean) => void>).detail);
      show("action");
    };
    window.addEventListener("modu:need-profile", on);
    return () => window.removeEventListener("modu:need-profile", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  useEffect(() => () => waiting.current.splice(0).forEach((f) => f(false)), []);

  useEffect(() => {
    if (!need) return;
    try { if (sessionStorage.getItem(SEEN)) return; } catch { /* 저장소를 못 쓰면 매번 안내 */ }
    let alive = true;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // 다른 창(가입 단계·동의·공지 등)이 열려 있으면 닫힐 때까지 기다린다(최대 1분)
    const tryOpen = () => {
      if (!alive) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') && tries++ < 30) { timer = setTimeout(tryOpen, 2000); return; }
      if (tries > 30) return;
      try { sessionStorage.setItem(SEEN, "1"); } catch { /* 무시 */ }
      show("visit");
    };
    timer = setTimeout(tryOpen, 2500);
    return () => { alive = false; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need, user.id]);

  const update = (u: User) => window.dispatchEvent(new CustomEvent("moducarpool:user", { detail: u }));
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy("photo");
    setErr("");
    try {
      const r = await api<{ user: User }>("/api/auth", "PUT", { photo: await shrinkProfile(f) });
      if (!r.ok) setErr(t(r.error));
      else update(r.data.user);
    } catch {
      setErr(t("사진을 읽지 못했어요. 다른 사진으로 시도해 주세요."));
    } finally {
      setBusy("");
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.photo) return setErr(t("프로필 사진을 등록해 주세요."));
    if (!type || contact.trim().length < 2) return setErr(t("연락 방법과 아이디를 입력해 주세요."));
    if (!gender) return setErr(t("성별을 선택해 주세요."));
    if (!role) return setErr(t("역할(운전자 또는 탑승자)을 선택해 주세요."));
    setErr("");
    if (ask.contact || ask.gender || ask.role) {
      setBusy("save");
      const r = await api<{ user: User }>("/api/auth", "PATCH", {
        bio: user.bio, contact: contact.trim(), contactType: type, gender, rolePref: role, contactOpen: user.contactOpen !== false,
        occupation: user.occupation, school: user.school, schoolCampus: user.schoolCampus,
      });
      setBusy("");
      if (!r.ok) return setErr(t(r.error));
      update(r.data.user);
    }
    finish(true);
  };

  if (!open) return null;
  const chip = (on: boolean) => `min-h-[44px] flex-1 rounded-xl border px-3 text-[15px] ${on ? "border-accent bg-accentSoft font-semibold text-accent" : "border-line bg-white text-ink"}`;
  return createPortal(
    <div className="relative z-[60]">
      <Sheet title={t("프로필을 등록해 주세요")} onClose={() => finish(false)} blockId="S446">
        <form onSubmit={save} className="space-y-4">
          <p data-block-id="C482" data-block-name="프로필 필수 안내" className="text-[15px] leading-relaxed text-ink">
            {open === "action" ? t("서로 믿고 탈 수 있도록 프로필 사진과 연락 방법이 꼭 필요해요. 저장하면 하던 일이 바로 이어져요.") : t("서로 믿고 탈 수 있도록 프로필 사진과 연락 방법이 꼭 필요해요. 등록해야 카풀을 올리거나 신청·수락할 수 있어요.")}
          </p>
          <div data-block-id="C529" data-block-name="필수 프로필 사진" className="flex items-center gap-3 rounded-2xl border border-line p-3">
            <Avatar src={user.photo} name={user.name} size={56} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{t("프로필 사진 (필수)")}</p>
              <p className="text-[13px] leading-snug text-sub">{user.photo ? t("등록했어요") : t("본인 사진이 원칙이에요. 보정한 사진이나 얼굴이 안 나온 전신 사진도 괜찮아요.")}</p>
            </div>
            <button type="button" data-block-id="B629" data-block-name="필수 사진 올리기" aria-busy={busy === "photo"} disabled={!!busy} onClick={() => file.current?.click()}
              className={`min-h-[44px] shrink-0 rounded-xl px-3.5 text-[14px] font-semibold ${user.photo ? "border border-line bg-white text-ink" : "bg-brand text-white"}`}>{user.photo ? t("바꾸기") : t("사진 올리기")}</button>
            <input ref={file} type="file" accept="image/*" className="hidden" aria-label={t("프로필 사진")} onChange={pick} />
          </div>
          {ask.contact && (
            <div className="space-y-2">
              <label htmlFor="F501" className="block text-[15px] font-semibold">{t("연락 방법 (필수)")}</label>
              <select id="F501" data-block-id="F501" className={field} value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">{t("선택")}</option>
                {CONTACT_TYPES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
              </select>
              <input data-block-id="F502" className={field} maxLength={60} disabled={!type} aria-label={t("아이디 입력")} placeholder={t(type ? "아이디를 입력하세요" : "연락 방법을 먼저 선택하세요")} autoCapitalize="none" autoCorrect="off" value={contact} onChange={(e) => setContact(e.target.value)} />
              <p className="text-[13px] text-sub">{t("신청이 수락된 상대에게만 보이고, 답이 늦을 땐 비상연락망으로 신청자에게도 알려 드려요.")}</p>
            </div>
          )}
          {ask.gender && (
            <div role="group" aria-label={t("성별")} className="space-y-2">
              <p className="text-[15px] font-semibold">{t("성별 (필수)")}</p>
              <div className="flex gap-2">{[["female", "여성"], ["male", "남성"]].map(([k, l]) => <button key={k} type="button" aria-pressed={gender === k} onClick={() => setGender(k)} className={chip(gender === k)}>{t(l)}</button>)}</div>
            </div>
          )}
          {ask.role && (
            <div role="group" aria-label={t("역할")} className="space-y-2">
              <p className="text-[15px] font-semibold">{t("역할 (필수)")}</p>
              <div className="flex gap-2">{[["driver", "운전자"], ["rider", "탑승자"]].map(([k, l]) => <button key={k} type="button" aria-pressed={role === k} onClick={() => setRole(k)} className={chip(role === k)}>{t(l)}</button>)}</div>
            </div>
          )}
          {err && <p role="alert" className="rounded-xl bg-warnSoft px-3 py-2 text-[14px] font-semibold text-warn">{err}</p>}
          <button type="submit" data-block-id="B546" data-block-name="필수 프로필 저장" aria-busy={busy === "save"} disabled={!!busy} className={`${btnPrimary} w-full`}>{open === "action" ? t("저장하고 계속하기") : t("저장하기")}</button>
          {open === "visit" && <button type="button" data-block-id="B547" data-block-name="먼저 둘러보기" onClick={() => finish(false)} className="w-full py-2 text-[14px] text-sub underline">{t("먼저 둘러볼게요")}</button>}
        </form>
      </Sheet>
    </div>,
    document.body,
  );
}
