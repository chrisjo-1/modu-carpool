"use client";
import { PLACE_PICK_MSG, hasCoord } from "@/lib/placeRule";
import { useEffect, useRef, useState } from "react";
import { dayName } from "@/lib/i18n";
import { priceAllowedRegular } from "@/lib/time";
import { defaultRoleFor, type Place, type Post, type User } from "@/lib/types";
import CarGateSheet from "./CarGate";
import PhotoGateSheet from "./PhotoGate";
import { PHOTO_REQUIRED } from "@/lib/photoRequired";
import PlaceField from "./PlaceField";
import { Segment, Sheet, api, btnGhost, btnPrimary, btnRole, btnSubway, field, useLang, useT } from "./ui";
import dynamic from "next/dynamic";
import { EMPTY_PLAN, planProblem, type SubwayPlan } from "@/lib/subway";

import { TagPicker } from "./Keywords";

// 지하철 출퇴근 입력 화면은 지하철을 고를 때만 불러온다(시트 여는 속도 유지).
const SubwayPanel = dynamic(() => import("./subway/SubwayPanel"), { ssr: false, loading: () => <p className="text-sm text-sub">…</p> });

/**
 * 비용: 출발 시간으로 자동 설정한다. 평일 출퇴근 시간대(오전 7~9시, 오후 6~8시)면 금액 입력(주황색),
 * 그 밖의 시간이면 무료(초록색). 한 번짜리 등록과 정기카풀이 함께 쓴다.
 */
export function CostField({
  cost,
  price,
  setPrice,
  allowed,
}: {
  cost: "free" | "fixed";
  price: string;
  setPrice: (p: string) => void;
  allowed: boolean;
}) {
  const t = useT();
  return (
    <div className="space-y-3">
      {cost === "fixed" && (
        <>
          <label className="block text-sm text-sub">
            {t("희망금액(1회)")}
            <input data-block-id="F024" className={`${field} num mt-1`} inputMode="numeric" required maxLength={6} placeholder={t("예: 3000")} value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
          </label>
          <p className="text-[14px] leading-relaxed text-warn">{t("영리 목적의 운송은 법으로 금지되어 있습니다.")}</p>
        </>
      )}
      {!allowed && <p className="text-[13px] leading-relaxed text-sub">{t("평일 오전 7~9시, 오후 6~8시에 출발하는 출퇴근 카풀만 금액을 적을 수 있어요.")}</p>}
    </div>
  );
}

/** 출퇴근 정보를 받아 정기카풀로 게시한다. 가입 직후(onboarding)와 수정에 함께 쓴다. */
export default function CommuteSheet({
  user,
  initial,
  prefill,
  onboarding,
  startMode,
  onClose,
  onDone,
  toast,
}: {
  user?: User | null;
  initial: Post | null;
  /** 출발지·도착지를 미리 채운 값(등록 탭에서 먼저 고른 경로) */
  prefill?: { origin: Place; dest: Place };
  onboarding: boolean;
  /** 처음 열 때 선택해 둘 칸(지하철 메뉴에서 "설정으로 이동"으로 열 때 subway) */
  startMode?: "subway";
  onClose: () => void;
  onDone: () => void;
  toast: (m: string) => void;
}) {
  const t = useT();
  const lang = useLang();
  // 운전자·탑승자는 카풀 글의 입장이고, 지하철은 지하철 출퇴근(앉아가기) 등록이다.
  // 지하철을 골라도 마지막으로 고른 운전자·탑승자 입장(role)은 그대로 둔다.
  // 안내(앉아갈 정보)와 매칭은 하단 '지하철' 메뉴에서 본다.
  // 처음 고르는 칸은 지금 앱의 모드(상단 알약)와 같게 맞춘다.
  const [role, setRole] = useState<"driver" | "rider">(defaultRoleFor(user));
  const [mode, setMode] = useState<"driver" | "rider" | "subway">(startMode ?? role);
  const subwayOpen = mode === "subway";
  const pickMode = (m: "driver" | "rider" | "subway") => {
    setMode(m);
    if (m !== "subway") setRole(m);
  };
  const [plan, setPlan] = useState<SubwayPlan>(EMPTY_PLAN);
  const [hasPlan, setHasPlan] = useState(false);
  const [seatOn, setSeatOn] = useState(false);
  const [seatLoaded, setSeatLoaded] = useState(false);
  const [origin, setOrigin] = useState<Place>(prefill?.origin ?? { name: initial?.origin ?? "", lat: initial?.originLat ?? null, lng: initial?.originLng ?? null });
  const [dest, setDest] = useState<Place>(prefill?.dest ?? { name: initial?.dest ?? "", lat: initial?.destLat ?? null, lng: initial?.destLng ?? null });
  const [days, setDays] = useState(initial?.days || "12345");
  const [timeGo, setTimeGo] = useState(initial?.timeGo || "07:30");

  // 앉아가기 열림 여부와 내 기존 등록은 지하철을 처음 고를 때 한 번만 불러온다.
  useEffect(() => {
    if (mode !== "subway" || seatLoaded) return;
    setSeatLoaded(true);
    api<{ enabled: boolean }>("/api/seat/config").then((r) => setSeatOn(r.ok && !!r.data.enabled));
    api<{ plan: SubwayPlan | null; days: string }>("/api/seat/plan").then((r) => {
      if (r.ok && r.data.plan) {
        setPlan(r.data.plan);
        setHasPlan(true);
      }
    });
  }, [mode, seatLoaded]);

  const saveSubway = async () => {
    if (!seatOn) return;
    setBusy(true);
    const r = await api<{ plan: SubwayPlan; days: string; credit?: number }>("/api/seat/plan", "PUT", { ...plan, days: "0123456" });
    setBusy(false);
    if (!r.ok) return toast(t(r.error));
    setHasPlan(true);
    toast(r.data.credit
      ? `${t("지하철 정보를 저장했어요.")} ${r.data.credit.toLocaleString("ko-KR")}${t("크레딧을 드렸어요.")}`
      : t("지하철 정보를 저장했어요. 지하철 메뉴에서 앉아갈 정보와 매칭을 볼 수 있어요."));
  };

  const cancelSubway = async () => {
    setBusy(true);
    const r = await api("/api/seat/plan", "DELETE");
    setBusy(false);
    if (!r.ok) return toast(t(r.error));
    setPlan(EMPTY_PLAN);
    setHasPlan(false);
    toast(t("앉아가기 등록을 해제했어요."));
  };
  // 올릴 길: 출근만 · 출근·퇴근 · 퇴근만(퇴근만이면 출근 글은 숨김 상태로 남아 있다)
  const [legs, setLegs] = useState<"go" | "both" | "back">(initial ? (initial.status === "hidden" ? "back" : initial.timeBack ? "both" : "go") : "both");
  const back = legs !== "go";
  const goOn = legs !== "back";
  const [timeBack, setTimeBack] = useState(initial?.timeBack || "18:30");
  const [price, setPrice] = useState(initial?.price ? String(initial.price) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tagIds ?? []);
  const [busy, setBusy] = useState(false);
  // 운전자 글은 차량번호와 차량 사진이 있어야 올릴 수 있다.
  const [carGate, setCarGate] = useState(false);
  const carOk = !!user?.carNo && !!user?.carPhoto;
  // 프로필 사진이 없으면 팝업에서 바로 올리고, 올린 뒤 등록을 이어서 보낸다.
  const [photoGate, setPhotoGate] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const allowed = priceAllowedRegular(days, goOn ? timeGo : timeBack, goOn && back ? timeBack : "");
  // 비용은 출발 시간으로 자동 정해진다(시간대 안 = 금액 입력, 밖 = 무료).
  const cost: "free" | "fixed" = allowed ? "fixed" : "free";
  const toggleDay = (i: number) => setDays((d) => (d.includes(String(i)) ? d.replace(String(i), "") : [...d, String(i)].sort().join("")));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // 지하철은 아래 '앉아가기 저장' 버튼으로 따로 저장한다.
    if (subwayOpen) return;
    if (!hasCoord(origin) || !hasCoord(dest)) {
      document.getElementById(!hasCoord(origin) ? "F060" : "F061")?.focus();
      return toast(t(PLACE_PICK_MSG));
    }
    if (role === "driver" && !carOk) return setCarGate(true);
    setBusy(true);
    const r = await api<{ updated: boolean; credit?: number; both?: boolean; legs?: string }>("/api/posts", "PUT", {
      role,
      origin: origin.name,
      dest: dest.name,
      originLat: origin.lat,
      originLng: origin.lng,
      destLat: dest.lat,
      destLng: dest.lng,
      days,
      timeGo: goOn ? timeGo : "",
      timeBack: back ? timeBack : "",
      legs,
      seats: 1,
      cost: cost === "fixed" && !allowed ? "free" : cost,
      price: Number(price),
      note,
      tags,
    });
    setBusy(false);
    if (!r.ok) return r.error === PHOTO_REQUIRED ? setPhotoGate(true) : toast(t(r.error));
    toast(t(r.data.updated ? "출퇴근 정보를 고쳤어요." : r.data.both ? "출근·퇴근 카풀 2개를 게시했어요." : r.data.legs === "back" ? "퇴근 카풀을 게시했어요." : "정기카풀로 게시했어요.") + (r.data.credit ? ` +${r.data.credit.toLocaleString("ko-KR")} ${t("크레딧")}` : ""));
    onDone();
  };

  return (
    <Sheet title={t("내 출퇴근 정보")} blockId="S060" onClose={onClose} locked={onboarding}>
      <form ref={formRef} onSubmit={submit} className="space-y-4">
        {carGate && <CarGateSheet onClose={() => setCarGate(false)} user={user ?? null} toast={toast} />}
        {photoGate && <PhotoGateSheet onClose={() => setPhotoGate(false)} onSaved={() => formRef.current?.requestSubmit()} toast={toast} />}
        {onboarding && (
          <div>
            <h2 className="text-2xl font-bold leading-snug">{t("출퇴근 정보를 알려 주세요")}</h2>
            <p className="mt-1 text-[15px] text-sub">{t("입력하면 정기카풀로 바로 게시되어 같은 방향 이웃이 찾을 수 있어요.")}</p>
          </div>
        )}
        <div className="space-y-1.5">
          <p className="text-sm text-sub">{t("나는")}</p>
          <Segment
            label={t("모드")}
            value={mode}
            onChange={pickMode}
            options={[["driver", t("운전자")], ["rider", t("탑승자")], ["subway", t("지하철")]]}
            accents={{ driver: "accent", rider: "mint", subway: "line" }}
          />
          <p className="text-[13px] leading-relaxed text-sub">
            {mode === "driver" && t("운전자 모드: 차량으로 태워 주는 글이에요. 차량 등록이 필요해요.")}
            {mode === "rider" && t("탑승자 모드: 같이 탈 차를 찾는 글이에요.")}
            {mode === "subway" && t("지하철: 탑승 방면 정보를 등록해요. 앉아갈 정보와 매칭은 지하철 메뉴에서 볼 수 있어요.")}
          </p>
        </div>
        {!subwayOpen && (
          <>
            <PlaceField blockId="F060" label={t("집 (출발지)")} placeholder={t("예: 수원 영통역")} value={origin} onChange={setOrigin} locate toast={toast} />
            <PlaceField blockId="F061" label={t("회사 (도착지)")} placeholder={t("예: 강남역")} value={dest} onChange={setDest} toast={toast} />
          </>
        )}

        {!subwayOpen && <div className="space-y-1.5">
          <p className="text-sm text-sub">{t("출퇴근 요일")}</p>
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t("출퇴근 요일")}>
            {[1, 2, 3, 4, 5, 6, 0].map((i) => {
              const on = days.includes(String(i));
              return (
                <button key={i} type="button" aria-pressed={on} onClick={() => toggleDay(i)} className={`rounded-xl border text-[15px] ${on ? "border-accent bg-accentSoft font-semibold text-accent" : "border-line bg-white text-sub"}`}>
                  {dayName(lang, i)}
                </button>
              );
            })}
          </div>
        </div>}

        {subwayOpen ? (
          <SubwayPanel plan={plan} setPlan={setPlan} days={days} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className={`block text-sm text-sub ${goOn ? "" : "opacity-40"}`}>
                {t("출근 출발 시각")}
                <input data-block-id="F062" className={`${field} num mt-1`} type="time" required={goOn} disabled={!goOn} value={timeGo} onChange={(e) => setTimeGo(e.target.value)} />
              </label>
              <label className={`block text-sm text-sub ${back ? "" : "opacity-40"}`}>
                {t("퇴근 출발 시각")}
                <input data-block-id="F063" className={`${field} num mt-1`} type="time" required={back} disabled={!back} value={timeBack} onChange={(e) => setTimeBack(e.target.value)} />
              </label>
            </div>
            <div data-block-id="F064" data-block-name="올릴 길" className="space-y-1.5">
              <p className="text-sm text-sub">{t("올릴 길")}</p>
              <Segment
                label={t("올릴 길")}
                value={legs}
                onChange={setLegs}
                options={[["go", t("출근만")], ["both", t("출근·퇴근")], ["back", t("퇴근만")]]}
              />
              {legs === "back" && <p className="text-[13px] text-sub">{t("퇴근길은 회사에서 집으로 올라가요.")}</p>}
            </div>

            <div className="space-y-1.5">
              <p className="text-sm text-sub">{t("비용")}</p>
              <CostField cost={cost} price={price} setPrice={setPrice} allowed={allowed} />
            </div>
            <TagPicker role={role} cost={cost === "fixed" && !allowed ? "free" : cost} value={tags} onChange={setTags} />

            <label className="block text-sm text-sub">
              {t("남길 말 (선택)")}
              <textarea data-block-id="F065" className={`${field} mt-1`} rows={2} maxLength={300} placeholder={t("타는 곳, 짐, 분위기 등을 적어 주세요.")} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </>
        )}

        <div className="space-y-2">
          {subwayOpen ? (
            <>
              <button type="button" data-block-id="B061" data-block-name="앉아가기 저장" className={btnSubway} disabled={busy || !seatOn || !!planProblem(plan)} onClick={saveSubway}>
                {busy ? t("처리 중…") : seatOn ? t("앉아가기 저장") : t("준비 중")}
              </button>
              {planProblem(plan) && <p className="text-center text-[13px] text-sub">{t(planProblem(plan) as string)}</p>}
              {hasPlan && (
                <button type="button" className={btnGhost} disabled={busy} onClick={cancelSubway}>
                  {t("앉아가기 등록 해제")}
                </button>
              )}
            </>
          ) : (
            <button data-block-id="B060" data-block-name="정기카풀 게시" className={btnRole(mode)} disabled={busy}>{busy ? t("처리 중…") : initial ? t("저장") : t("정기카풀로 게시하기")}</button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
