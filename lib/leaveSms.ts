import { blockedPhones } from "./contactBlock";
import { db } from "./server";

/**
 * 개인정보 삭제·탈퇴 동의 안내 문자 명단(2026-12-07 사용자 지시 '관리자에서 보낼 수 있게, 보내면 보낸 체크로 중복 방지, 서울·경기·인천 우선').
 * 대상 = 워프(풀럭) 명단 중 탈퇴 안 함 + 휴대폰 번호(010…) 있음 + 연락 금지 번호 아님 + 묶인 계정이 탈퇴·정지 아님.
 * 지역 = 워프 정기카풀 자택 주소 → 그 회원이 올린 글 출발지 지역 → 워프동기화 출발 주소 순으로 찾은 첫 값의 시·도.
 * 순서 = 서울 → 경기 → 인천 → 지역 모름 → 그 밖 지역(사용자가 지역 모름 순서를 정하지 않아 수도권 다음에 둠).
 * 보낸 기록은 leave_sms_sent(고유번호마다 한 줄). 문자 앱은 관리자가 한 명씩 연다(문자 업체 연결 전).
 */
export type LeaveGroup = "metro" | "unknown" | "other";
export const LEAVE_GROUP_LABEL: Record<LeaveGroup, string> = { metro: "서울·경기·인천", unknown: "지역 모름", other: "그 밖 지역" };

/** 문자 문구 기본값. {링크}가 회원별 링크로 바뀐다. */
import { PRIVACY_NOTICE } from "./privacyNotice";
export const LEAVE_SMS_TEXT = `[모두의카풀] 워프(풀럭) 회원님의 휴대폰 번호를 지워 드릴게요.

워프(풀럭) 후속 플랫폼 모두의카풀은 개인정보 최소화 정책에 따라 꼭 필요하지 않은 휴대폰 번호 등을 삭제하려 합니다. 보관 기간(5년) 때문에 회원님의 삭제 동의가 있어야 지울 수 있어요.

▶ 아래 링크로 접속해 로그인(처음이면 비밀번호 설정)하시면 바로 고르실 수 있어요
{링크}

· 계속 이용하며 개인정보만 삭제: 계정·크레딧은 그대로, 번호 등만 삭제
· 탈퇴: 모든 정보 삭제

※ ${PRIVACY_NOTICE}`;

type Opts = { group?: LeaveGroup | ""; sent?: "no" | "yes" | ""; warp?: "nw" | "ow" | ""; page?: number };
const PAGE = 50;

/** 명단(쪽마다 50명)과 묶음별 인원·보낸 수. 번호는 끝 4자리만. */
export async function leaveSmsList(o: Opts) {
  const blocked = [...(await blockedPhones())];
  const rows = await db()`
    with t as (
      select l.warp_id, l.src_no like '신워프%' as nw, l.phone_norm, l.matched_user,
             u.pw_reset_required, u.last_seen, u.id as uid, pn.reason as n_reason, pn.memo as n_memo, pn.blocked as n_blocked, pn.updated_at as n_at
      from legacy_members l left join users u on u.id = l.matched_user
        left join lateral (select reason, memo, blocked, updated_at from phone_notes n
          where n.k = regexp_replace(coalesce(l.phone_norm, ''), '\\D', '', 'g') or n.k = 'w:' || upper(l.warp_id) order by blocked desc limit 1) pn on true
      where not coalesce(l.withdrawn, false)
        and coalesce(l.phone_norm, '') ~ '^01[0-9]{8,9}$'
        and not (regexp_replace(l.phone_norm, '\\D', '', 'g') = any(${blocked}::text[]))
        and (u.id is null or (u.withdrawn_at is null and not u.blocked and not u.test))
    ),
    -- 주소는 표마다 한 번만 모아 붙인다(사람마다 찾으면 warp_pools 색인이 없어 30초 가까이 걸림)
    wp as (select distinct on (warp_id) warp_id, home from warp_pools where coalesce(home, '') <> '' order by warp_id),
    po as (select distinct on (user_id) user_id, origin_area from posts where coalesce(origin_area, '') <> '' order by user_id, created_at desc),
    ws as (select distinct on (warp_id) warp_id, home from warp_sync_items where coalesce(home, '') <> '' order by warp_id),
    a as (
      select t.*, coalesce(wp.home, po.origin_area, ws.home) as addr
      from t left join wp on wp.warp_id = t.warp_id left join po on po.user_id = t.matched_user left join ws on ws.warp_id = t.warp_id
    ), r as (
      select a.*, s.sent_at,
        case when addr ~ '^\\s*서울' then 1 when addr ~ '^\\s*경기' then 2 when addr ~ '^\\s*인천' then 3 when addr is null then 4 else 5 end as rk
      from a left join leave_sms_sent s on s.warp_id = a.warp_id
    )
    select warp_id, nw, right(phone_norm, 4) as tail, uid is not null as account, coalesce(pw_reset_required, true) as temp, last_seen,
           split_part(trim(addr), ' ', 1) || ' ' || split_part(trim(addr), ' ', 2) as area, rk, sent_at, n_reason, n_memo, n_blocked, n_at
    from r order by rk, nw desc, warp_id`;
  const groupOf = (rk: number): LeaveGroup => (rk <= 3 ? "metro" : rk === 4 ? "unknown" : "other");
  const all = rows.map((x) => ({
    warpId: String(x.warp_id),
    newWarp: !!x.nw,
    tail: String(x.tail),
    state: !x.account ? "계정 없음" : x.temp ? "가입 미완료" : "가입 완료",
    seen: x.last_seen ? new Date(x.last_seen as string).toISOString() : null,
    area: x.rk === 4 ? "" : String(x.area ?? "").trim(),
    group: groupOf(Number(x.rk)),
    sentAt: x.sent_at ? new Date(x.sent_at as string).toISOString() : null,
    note: x.n_reason ? { reason: x.n_reason as "invalid" | "nosend" | "other", memo: String(x.n_memo ?? ""), blocked: !!x.n_blocked, at: new Date(x.n_at as string).toISOString() } : null,
  }));
  const counts = (Object.keys(LEAVE_GROUP_LABEL) as LeaveGroup[]).map((g) => {
    const list = all.filter((x) => x.group === g);
    return { group: g, label: LEAVE_GROUP_LABEL[g], total: list.length, sent: list.filter((x) => x.sentAt).length };
  });
  const filtered = all.filter((x) =>
    (!o.group || x.group === o.group) &&
    (!o.sent || (o.sent === "yes" ? !!x.sentAt : !x.sentAt)) &&
    (!o.warp || (o.warp === "nw" ? x.newWarp : !x.newWarp)));
  const page = Math.max(0, o.page ?? 0);
  return { counts, total: filtered.length, page, pageSize: PAGE, rows: filtered.slice(page * PAGE, page * PAGE + PAGE) };
}
