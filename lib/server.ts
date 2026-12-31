import { neon } from "@neondatabase/serverless";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { after } from "next/server";
import { alertDbDown, dbFatalKind } from "./dbAlert";
import { timingSafeEqual } from "crypto";
import { REASONS } from "./types";
import { isUniqueViolation, makeMemberCode } from "./memberCode";

export const hasDb = () => !!process.env.DATABASE_URL;
export const authEnabled = () => hasDb() && !!process.env.SESSION_SECRET;

export function db() {
  return neon(process.env.DATABASE_URL as string);
}

/** 고유코드가 없는 회원(기존 회원·테스트 회원)에게 하나씩 배정한다. 중복이면 다시 뽑는다. */
export async function backfillMemberCodes(sql: ReturnType<typeof db>) {
  for (let round = 0; round < 50; round++) {
    const rows = await sql`select id from users where member_code is null limit 200`;
    if (!rows.length) return;
    for (const r of rows) {
      for (let i = 0; i < 10; i++) {
        try {
          await sql`update users set member_code = ${makeMemberCode()} where id = ${r.id} and member_code is null`;
          break;
        } catch (e) {
          if (!isUniqueViolation(e)) throw e;
        }
      }
    }
  }
}

let ready: Promise<void> | null = null;
const SCHEMA_KEY = "schema_hash";

/** 테이블·열·색인 만들기. 이 함수 내용이 바뀌면(배포 후 첫 요청에서) 한 번만 다시 돈다. */
async function buildSchema(sql: ReturnType<typeof db>) {
  await sql`create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    email text unique not null,
    pw text not null,
    created_at timestamptz not null default now())`;
  await sql`alter table users add column if not exists name text not null default ''`;
  await sql`alter table users add column if not exists bio text not null default ''`;
  await sql`alter table users add column if not exists contact text not null default ''`;
  await sql`alter table users add column if not exists contact_type text not null default ''`;
  // 고유코드(8자리): 가입 때 자동 배정, 아래 backfillMemberCodes 가 빈 회원에게 채운다.
  await sql`alter table users add column if not exists member_code text`;
  await sql`create unique index if not exists users_member_code_uniq on users (member_code)`;
  await sql`create table if not exists posts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    role text not null,
    kind text not null,
    cost text not null,
    origin text not null,
    dest text not null,
    depart_at timestamptz not null,
    seats integer not null,
    note text not null default '',
    status text not null default 'open',
    created_at timestamptz not null default now())`;
  await sql`create index if not exists posts_depart_idx on posts (status, depart_at)`;
  await sql`alter table posts add column if not exists origin_lat double precision`;
  await sql`alter table posts add column if not exists origin_lng double precision`;
  await sql`alter table posts add column if not exists dest_lat double precision`;
  await sql`alter table posts add column if not exists dest_lng double precision`;
  await sql`alter table posts add column if not exists price integer not null default 0`;
  // 정기카풀 한 쌍: 출근 글 'go'(기본), 퇴근 글 'back'(출발·도착을 바꾼 글)
  await sql`alter table posts add column if not exists leg text not null default 'go'`;
  await sql`alter table posts add column if not exists regular boolean not null default false`;
  await sql`alter table posts add column if not exists days text not null default ''`;
  await sql`alter table posts add column if not exists time_go text not null default ''`;
  await sql`alter table posts add column if not exists time_back text not null default ''`;
  // 출퇴근 정기 글은 회원당 개수 제한을 두지 않는다(출근·퇴근 여러 건 가능). 예전 규칙은 지운다.
  await sql`drop index if exists posts_regular_uniq`;
  await sql`alter table users add column if not exists photo text not null default ''`;
  await sql`alter table users add column if not exists photo_v integer not null default 0`;
  await sql`alter table users add column if not exists blocked boolean not null default false`;
  await sql`alter table users add column if not exists test boolean not null default false`;
  await sql`alter table users add column if not exists notify boolean not null default true`;
  await sql`alter table users add column if not exists pw_at timestamptz`;
  await sql`alter table users add column if not exists car_no text not null default ''`;
  // 크레딧: 잔액은 users.credits, 모든 변동은 credit_ledger 에 남긴다.
  await sql`alter table users add column if not exists credits integer not null default 0`;
  await sql`create table if not exists credit_ledger (
    id bigserial primary key,
    user_id uuid not null references users(id) on delete cascade,
    amount integer not null,
    reason text not null,
    memo text not null default '',
    day text not null default '',
    created_at timestamptz not null default now())`;
  await sql`create index if not exists credit_ledger_user_idx on credit_ledger (user_id, id desc)`;
  await sql`create unique index if not exists credit_daily_uniq on credit_ledger (user_id, reason, day) where reason in ('attend', 'post')`;
  await sql`create unique index if not exists credit_signup_uniq on credit_ledger (user_id) where reason = 'signup'`;
  await sql`create unique index if not exists credit_car_uniq on credit_ledger (user_id) where reason = 'car'`;
  await sql`create unique index if not exists credit_legacy_uniq on credit_ledger (user_id) where reason = 'legacy'`;
  await sql`create unique index if not exists credit_photo_uniq on credit_ledger (user_id) where reason = 'photo'`;
  await sql`create unique index if not exists credit_firstpost_uniq on credit_ledger (user_id) where reason = 'firstpost'`;
  await sql`create unique index if not exists credit_subway_uniq on credit_ledger (user_id) where reason = 'subway'`;
  await sql`create unique index if not exists credit_karrot_uniq on credit_ledger (user_id) where reason = 'karrot'`;
  await sql`create unique index if not exists credit_spot_uniq on credit_ledger (user_id, day) where reason = 'spot'`;
  // 손편지매칭 연결: 회원이 받은 6자리 연결 코드(해시, 10분)와 손편지매칭에서 쓴 크레딧(ref로 중복·환불 확인)
  await sql`create table if not exists penpal_links (
    user_id uuid primary key references users(id) on delete cascade,
    pin_hash text not null,
    expires_at timestamptz not null)`;
  await sql`create table if not exists penpal_spends (
    ref text primary key,
    user_id uuid not null references users(id) on delete cascade,
    amount integer not null,
    refunded boolean not null default false,
    created_at timestamptz not null default now())`;
  // 나의 당근함: 회원이 당근마켓 상품을 소개하는 진열(로그인 회원에게만 보임, 거래는 당근마켓에서)
  await sql`create table if not exists karrot_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    title text not null,
    note text not null default '',
    link text not null,
    photos text[] not null default '{}',
    created_at timestamptz not null default now())`;
  await sql`create index if not exists karrot_items_user_idx on karrot_items (user_id)`;
  // 카풀 보상: 탑승자가 같이 탄 운전자에게 당근함 물품을 골라 보내고, 운전자가 받았다고 확인한다.
  await sql`create table if not exists karrot_rewards (
    id uuid primary key default gen_random_uuid(),
    post_id uuid not null references posts(id) on delete cascade,
    rider uuid not null references users(id) on delete cascade,
    driver uuid not null references users(id) on delete cascade,
    item_id uuid references karrot_items(id) on delete set null,
    item_title text not null default '',
    item_link text not null default '',
    status text not null default 'chosen',
    created_at timestamptz not null default now(),
    confirmed_at timestamptz,
    unique (post_id, rider))`;
  await sql`create table if not exists settings (key text primary key, value text not null)`;
  // 공지 대상 고르기용: 성별, 주로 이용하는 역할(비어 있으면 글·차량·구 회원 정보로 판단)
  await sql`alter table users add column if not exists gender text not null default ''`;
  await sql`alter table posts add column if not exists tags text[] not null default '{}'`;
  // 메일 인증: 이 기능 전에 가입한 회원은 인증된 것으로 두고(기본값 true로 추가), 새 가입부터 false
  await sql`alter table users add column if not exists email_verified boolean not null default true`;
  await sql`alter table users alter column email_verified set default false`;
  await sql`create table if not exists email_verifications (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null,
    created_at timestamptz not null default now())`;
  // 약관·개인정보 동의, 선택 마케팅 수신 동의
  await sql`alter table users add column if not exists terms_at timestamptz`;
  await sql`alter table users add column if not exists marketing boolean not null default false`;
  await sql`alter table users add column if not exists marketing_at timestamptz`;
  // 경로 알림: 출발·도착이 비슷한 새 글이 올라오면 푸시
  await sql`create table if not exists route_alerts (
    id bigserial primary key,
    user_id uuid not null references users(id) on delete cascade,
    label text not null default '',
    o_lat double precision not null, o_lng double precision not null,
    d_lat double precision not null, d_lng double precision not null,
    want text not null default 'any',
    sent_day text not null default '',
    sent_count integer not null default 0,
    created_at timestamptz not null default now())`;
  await sql`create index if not exists route_alerts_user_idx on route_alerts (user_id)`;
  await sql`create table if not exists feedback (
    id bigserial primary key,
    user_id uuid references users(id) on delete set null,
    email text not null default '',
    category text not null,
    body text not null,
    status text not null default 'new',
    reply text not null default '',
    ip text not null default '',
    created_at timestamptz not null default now(),
    replied_at timestamptz)`;
  // 의견 감사 크레딧: 관리자가 한 번만 지급한다(지급액·지급 시각 기록)
  await sql`alter table feedback add column if not exists reward integer not null default 0`;
  await sql`alter table feedback add column if not exists rewarded_at timestamptz`;
  // 워프 크레딧 이관 신청(의견 종류 'credit'): 회원이 적은 워프 고유번호·메일·보유 크레딧. 같은 고유번호는 한 번만 지급.
  await sql`alter table feedback add column if not exists warp_code text not null default ''`;
  await sql`alter table feedback add column if not exists warp_email text not null default ''`;
  await sql`alter table feedback add column if not exists warp_credits integer not null default 0`;
  await sql`create unique index if not exists feedback_warp_paid_uniq on feedback (upper(warp_code)) where category = 'credit' and rewarded_at is not null and warp_code <> ''`;
  await sql`alter table users add column if not exists role_pref text not null default ''`;
  // 하는 일·소속 학교(2026-11-16): 매칭에만 쓰고 다른 회원에게 보이지 않음(관리자만 확인). school_key = 비교용 열쇠
  await sql`alter table users add column if not exists occupation text not null default ''`;
  await sql`alter table users add column if not exists school text not null default ''`;
  await sql`alter table users add column if not exists school_campus text not null default ''`;
  await sql`alter table users add column if not exists school_key text not null default ''`;
  // 역할은 운전자·탑승자 둘 중 하나만 쓴다(운전자는 탑승도 하므로 "둘 다"는 운전자로 옮긴다).
  await sql`update users set role_pref = 'driver' where role_pref = 'both'`;
  // 가입 뒤 희망 선택(복수): carpool · taxi · other. null이면 아직 고르지 않음.
  await sql`alter table users add column if not exists interests text[]`;
  // 이메일 인증 전 임시 가입 정보. 인증 링크를 누를 때 계정을 만든다.
  await sql`create table if not exists pending_signups (
    email text primary key,
    pw text not null,
    name text not null default '',
    notify boolean not null default true,
    marketing boolean not null default false,
    token_hash text not null,
    ip text not null default '',
    created_at timestamptz not null default now(),
    expires_at timestamptz not null)`;
  await sql`create unique index if not exists pending_token_uniq on pending_signups (token_hash)`;
  // 가입 때 받은 현재 위치(위치 권한 허용 필수). 인증이 끝나면 회원의 위치로 옮긴다.
  await sql`alter table pending_signups add column if not exists loc_lat double precision`;
  await sql`alter table pending_signups add column if not exists loc_lng double precision`;
  // 가입하게 된 경로(기존 회원 소개·검색·지인 추천·기타). 기존 회원은 비어 있다.
  await sql`alter table pending_signups add column if not exists join_source text not null default ''`;
  // 관리자 '인증 메일 다시 보내기'가 같은 사람에게 하루 한 번만 보내도록
  await sql`alter table pending_signups add column if not exists resent_at timestamptz`;
  await sql`alter table users add column if not exists join_source text not null default ''`;
  // 초대코드(2026-12-13): 내 코드·초대한 사람·시각. 가입 때 적은 코드는 인증이 끝날 때까지 pending_signups 에 둔다.
  await sql`alter table users add column if not exists invite_code text`;
  await sql`alter table users add column if not exists invited_by uuid`;
  await sql`alter table users add column if not exists invited_at timestamptz`;
  await sql`create unique index if not exists users_invite_code_uniq on users (invite_code) where invite_code is not null`;
  await sql`create index if not exists users_invited_by_idx on users (invited_by) where invited_by is not null`;
  await sql`alter table pending_signups add column if not exists invite_code text not null default ''`;
  await sql`create unique index if not exists credit_invite_uniq on credit_ledger (user_id, day) where reason = 'invite'`;
  await sql`create unique index if not exists credit_invited_uniq on credit_ledger (user_id) where reason = 'invited'`;
  await sql`create unique index if not exists credit_kakaomail_uniq on credit_ledger (user_id) where reason = 'kakaomail'`;
  // 워프(풀럭) 기존 회원 확인에 쓴 값(고유번호 또는 워프 이메일). 인증이 끝나면 대조해 이전 크레딧을 준다.
  await sql`alter table pending_signups add column if not exists legacy_key text not null default ''`;
  // 가입 때 입력한 출퇴근 정보(프로필). kind: commute(출퇴근) | other(기타, 주요 이동경로만)
  await sql`alter table users add column if not exists commute_kind text not null default ''`;
  await sql`alter table users add column if not exists commute_origin text not null default ''`;
  await sql`alter table users add column if not exists commute_dest text not null default ''`;
  await sql`alter table users add column if not exists commute_olat double precision`;
  await sql`alter table users add column if not exists commute_olng double precision`;
  await sql`alter table users add column if not exists commute_dlat double precision`;
  await sql`alter table users add column if not exists commute_dlng double precision`;
  await sql`alter table users add column if not exists commute_time text not null default ''`;
  await sql`alter table users add column if not exists commute_price integer not null default 0`;
  // 탑승자가 '택시 동승도 찾기'를 체크한 글
  await sql`alter table posts add column if not exists taxi_share boolean not null default false`;
  await sql`alter table posts add column if not exists demo boolean not null default false`;
  await sql`alter table posts add column if not exists demo_shown boolean not null default true`;
  await sql`create table if not exists notices (
    id bigserial primary key,
    title text not null,
    body text not null,
    roles text[] not null default '{}',
    genders text[] not null default '{}',
    active boolean not null default true,
    target_count integer not null default 0,
    push_sent integer not null default 0,
    created_at timestamptz not null default now())`;
  await sql`create table if not exists notice_reads (
    notice_id bigint not null references notices(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    at timestamptz not null default now(),
    primary key (notice_id, user_id))`;
  await sql`create table if not exists push_subs (
    endpoint text primary key,
    user_id uuid not null references users(id) on delete cascade,
    p256dh text not null,
    auth text not null,
    created_at timestamptz not null default now())`;
  await sql`create index if not exists push_subs_user_idx on push_subs (user_id)`;
  // 푸시 '끄기'는 구독을 지우지 않고 멈춤 표시만 한다. 10일 넘게 접속하지 않으면 보낼 때 다시 켠다.
  await sql`alter table push_subs add column if not exists paused_at timestamptz`;
  await sql`alter table users add column if not exists car_photo text not null default ''`;
  await sql`alter table users add column if not exists car_v integer not null default 0`;
  // 관리자가 지정한 운전자 등급('' = 자동, silver, gold)
  await sql`alter table users add column if not exists tier_set text not null default ''`;
  // 워프(구 서비스)에서 넘어온 회원의 이전 기록. 관리자가 넣는다. 프로필 별점·이용 횟수에 합쳐 보여 준다.
  await sql`alter table users add column if not exists legacy_stars real not null default 0`;
  await sql`alter table users add column if not exists legacy_reviews integer not null default 0`;
  await sql`alter table users add column if not exists legacy_rides integer not null default 0`;
  // 워프 이전 기록을 관리자가 고친 내역(근거 메모 필수)
  await sql`create table if not exists legacy_stats_log (
    id bigserial primary key,
    user_id uuid not null references users(id) on delete cascade,
    stars real not null, count integer not null, memo text not null,
    created_at timestamptz not null default now())`;
  await sql`create index if not exists legacy_stats_log_user_idx on legacy_stats_log (user_id, created_at desc)`;
  // 구 워프(이전 서비스) 회원. 탈퇴 회원은 개인정보 없이 대조용 해시만 둔다.
  await sql`create table if not exists legacy_members (
    warp_id text primary key,
    src_no text not null default '',
    name text, gender text, nickname text, kind text, joined_on text, status text,
    phone text, phone_norm text, email text, email_norm text, naver_id text, kakao_id text,
    records integer not null default 1,
    withdrawn boolean not null default false,
    email_h text, phone_h text,
    match_status text not null default '비교대기',
    matched_user uuid references users(id) on delete set null,
    matched_by text,
    marketing text not null default '미확인',
    promo text not null default '동의확인필요',
    memo text not null default '',
    imported_at timestamptz not null default now())`;
  await sql`create index if not exists legacy_email_idx on legacy_members (email_norm)`;
  await sql`create index if not exists legacy_phone_idx on legacy_members (phone_norm)`;
  await sql`create index if not exists legacy_email_h_idx on legacy_members (email_h)`;
  // 워프 명단 전체 훑기를 줄이는 색인: 고유번호(가입 때 대문자로 찾음), 메일 도메인(아이폰 메일 집계).
  // 신워프 구분(src_no)은 전체의 4분의 1이라 색인을 써도 빨라지지 않아 두지 않는다.
  await sql`create index if not exists legacy_warp_upper_idx on legacy_members (upper(warp_id))`;
  await sql`create index if not exists legacy_email_domain_idx on legacy_members (split_part(lower(email_norm), '@', 2))`;
  await sql`create index if not exists users_email_domain_idx on users (split_part(lower(email), '@', 2))`;
  await sql`create index if not exists legacy_match_idx on legacy_members (match_status)`;
  await sql`create table if not exists report_chat_access (
    id bigserial primary key,
    report_id uuid not null,
    ip text not null default '',
    at timestamptz not null default now())`;
  // 워프에서 관리하던 정기카풀(관리자가 붙여넣어 올림). 매칭 검색과 가입 뒤 자동 옮기기에 쓴다.
  await sql`create table if not exists warp_pools (
    code text primary key,
    active boolean not null default true,
    role text not null default 'rider',
    home text not null default '',
    work text not null default '',
    region text not null default '',
    time_go text not null default '',
    time_back text not null default '',
    warp_id text not null default '',
    reg_date text not null default '',
    home_lat double precision, home_lng double precision,
    work_lat double precision, work_lng double precision,
    geo_tried_at timestamptz,
    migrated_post_id uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now())`;
  await sql`create index if not exists warp_pools_warp_idx on warp_pools (upper(warp_id))`;
  // 워프동기화: 화면(사진)으로 확인한 워프 1회 카풀 글. 서버가 계정 확인 → 등록 → 메일까지 처리한다(2026-11-04 사용자 지시, 스크린샷 원본은 저장 안 함).
  // status: new(관리자 확인 전) · go(등록 진행) · hold(보류) · excluded(제외) / stage: ''(처리 전) · queued(계정 없음 대기) · posted(등록) · mailed(메일 보냄) · skip
  await sql`create table if not exists warp_sync_items (
    id bigserial primary key,
    warp_id text not null,
    role text not null default 'rider',
    home text not null default '',
    work text not null default '',
    time_go text not null default '',
    reg_date text not null default '',
    status text not null default 'new',
    added_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now())`;
  await sql`alter table warp_sync_items add column if not exists id bigserial`;
  await sql`do $$ begin
    if exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
               where c.conrelid = 'warp_sync_items'::regclass and c.contype = 'p' and a.attname = 'warp_id') then
      alter table warp_sync_items drop constraint warp_sync_items_pkey;
      alter table warp_sync_items add primary key (id);
    end if;
  end $$`;
  await sql`alter table warp_sync_items add column if not exists home_name text not null default ''`;
  await sql`alter table warp_sync_items add column if not exists work_name text not null default ''`;
  await sql`alter table warp_sync_items add column if not exists depart_at timestamptz`;
  await sql`alter table warp_sync_items add column if not exists reg_at timestamptz`;
  await sql`alter table warp_sync_items add column if not exists warp_state text not null default 'open'`;
  await sql`alter table warp_sync_items add column if not exists price integer not null default 0`;
  await sql`alter table warp_sync_items add column if not exists tags text not null default ''`;
  await sql`alter table warp_sync_items add column if not exists stage text not null default ''`;
  await sql`alter table warp_sync_items add column if not exists note text not null default ''`;
  await sql`alter table warp_sync_items add column if not exists user_id uuid`;
  await sql`alter table warp_sync_items add column if not exists post_id uuid`;
  await sql`alter table warp_sync_items add column if not exists queued_at timestamptz`;
  await sql`alter table warp_sync_items add column if not exists mailed_at timestamptz`;
  await sql`create unique index if not exists warp_sync_key_idx on warp_sync_items (warp_id, depart_at)`;
  await sql`create index if not exists warp_sync_work_idx on warp_sync_items (status, stage)`;
  // 정기카풀(출근·퇴근 시각만 있는 워프 글)도 받는다: kind = once(1회) | regular(평일 정기). 정기는 회원당 하나.
  await sql`alter table warp_sync_items add column if not exists kind text not null default 'once'`;
  await sql`alter table warp_sync_items add column if not exists time_back text not null default ''`;
  await sql`create unique index if not exists warp_sync_regular_idx on warp_sync_items (warp_id) where kind = 'regular'`;
  await sql`alter table warp_pools add column if not exists post_id uuid`;
  await sql`alter table warp_pools add column if not exists dup_count integer not null default 0`;
  await sql`alter table warp_pools add column if not exists wait_since timestamptz`;
  // 정기 매칭 일괄 게시(lib/poolJob.ts): 한 번 올리기를 시도한 시각·본인 안내 메일 보낸 시각
  await sql`alter table warp_pools add column if not exists publish_tried_at timestamptz`;
  await sql`alter table warp_pools add column if not exists mailed_at timestamptz`;
  await sql`alter table warp_pools add column if not exists last_dup_at timestamptz`;
  // 위치 출처(kakao·osm, 비면 예전 것)와 카카오로 다시 찾아본 시각(2026-11-07 카카오 키 교체 뒤 정확도 보강)
  await sql`alter table warp_pools add column if not exists home_src text`;
  await sql`alter table warp_pools add column if not exists work_src text`;
  await sql`alter table warp_pools add column if not exists geo_rechk_at timestamptz`;
  await sql`create table if not exists phone_view_log (
    id bigserial primary key, kind text not null, ref text not null, ip text not null default '', at timestamptz not null default now())`;
  // 개인정보 삭제·탈퇴 동의 안내 문자(관리자가 한 명씩 문자 앱으로 보냄): 회원(워프 고유번호)마다 보낸 시각, 같은 사람에게 두 번 보내지 않게
  await sql`create table if not exists leave_sms_sent (
    warp_id text primary key, sent_at timestamptz not null default now(), link_code text not null default '')`;
  // 휴대폰 번호 관리 탭 문자 기록(2026-12-09 사용자 지시): 워프 고유번호마다 한 줄 — sent(보냄)·failed(실패)·excluded(문자 제외). 번호는 저장하지 않는다.
  await sql`create table if not exists phone_notes (
    k text primary key, warp_id text not null default '', reason text not null default 'other', memo text not null default '',
    blocked boolean not null default true, by text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
  await sql`create table if not exists phone_sms (
    warp_id text primary key, status text not null default 'sent', channel text not null default 'app',
    link_code text not null default '', error text not null default '', provider_id text not null default '',
    sent_at timestamptz, updated_at timestamptz not null default now())`;
  // 공식 모델 지원서(2026-12-07 사용자 지시): 공개 신청 페이지 /model, 관리자 '모델 지원' 탭
  await sql`create table if not exists model_applications (
    id bigserial primary key, name text not null, age_group text not null default '', contact text not null,
    career text not null default '', link text not null default '', intro text not null default '',
    photos jsonb not null default '[]'::jsonb, status text not null default 'new', memo text not null default '',
    ip text not null default '', created_at timestamptz not null default now())`;
  await sql`create table if not exists admin_notify_log (
    id bigserial primary key, target text not null, channel text not null, title text not null, result text not null default '', at timestamptz not null default now())`;
  await sql`create table if not exists chat_access_log (
    id bigserial primary key,
    request_id uuid not null,
    reason text not null,
    ip text not null default '',
    at timestamptz not null default now())`;
  await sql`create index if not exists chat_access_log_at_idx on chat_access_log (at desc)`;
  await sql`create table if not exists legacy_access (
    id bigserial primary key, warp_id text not null, ip text not null default '', at timestamptz not null default now())`;
  await sql`create table if not exists password_resets (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    ip text not null default '',
    expires_at timestamptz not null,
    used boolean not null default false,
    created_at timestamptz not null default now())`;
  await sql`create index if not exists password_resets_user_idx on password_resets (user_id, created_at)`;
  await sql`create table if not exists blocks (
    blocker uuid not null references users(id) on delete cascade,
    blocked uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (blocker, blocked))`;
  await sql`create index if not exists blocks_blocked_idx on blocks (blocked)`;
  await sql`alter table blocks add column if not exists reason text not null default ''`;
  await sql`alter table blocks add column if not exists detail text not null default ''`;
  await sql`create table if not exists reports (
    id uuid primary key default gen_random_uuid(),
    reporter uuid not null references users(id) on delete cascade,
    target uuid not null references users(id) on delete cascade,
    reason text not null,
    detail text not null default '',
    request_id uuid,
    status text not null default 'open',
    created_at timestamptz not null default now())`;
  await sql`create index if not exists reports_created_idx on reports (created_at)`;
  await sql`create table if not exists mail_log (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    kind text not null,
    category text not null,
    to_email text not null,
    user_id uuid,
    subject text not null default '',
    status text not null,
    error text not null default '',
    provider_id text not null default '')`;
  await sql`create index if not exists mail_log_created_idx on mail_log (created_at)`;
  // 발송 작성본(이름을 붙여 저장)과 메일에 넣을 이미지(작은 파일, base64)
  await sql`create table if not exists mail_templates (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    name text not null,
    category text not null default 'transactional',
    subject text not null default '',
    body text not null default '')`;
  await sql`create table if not exists mail_images (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    content_type text not null,
    data text not null)`;
  // 중복 발송 확인(같은 제목·같은 주소·보낸 기록)을 빠르게 찾게 한다
  await sql`create index if not exists mail_log_dedupe_idx on mail_log (to_email, subject, status)`;
  await sql`alter table mail_log add column if not exists campaign_id uuid`;
  await sql`create index if not exists mail_log_campaign_idx on mail_log (campaign_id, to_email)`;
  await sql`create table if not exists mail_campaigns (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    title text not null,
    category text not null,
    segment text not null,
    only_consent boolean not null default false,
    only_driver boolean not null default false,
    subject text not null,
    body text not null,
    status text not null default 'draft',
    started_at timestamptz,
    finished_at timestamptz)`;
  // 매일 자동으로 이어 보내기(예약 실행이 하루 한도만큼 이어서 보낸다)
  await sql`alter table mail_campaigns add column if not exists auto boolean not null default false`;
  // 열람·클릭 추적(Resend 웹훅 email.opened·email.clicked → provider_id로 찾아 기록), 안 연 사람에게만 다시 보내기
  await sql`alter table mail_log add column if not exists opened_at timestamptz`;
  await sql`alter table mail_log add column if not exists clicked_at timestamptz`;
  // 반송 시각(웹훅·Resend 목록 정리). 대량 메일 자동 발송의 반송률 안전장치에 쓴다.
  await sql`alter table mail_log add column if not exists bounced_at timestamptz`;
  await sql`create index if not exists mail_log_provider_idx on mail_log (provider_id) where provider_id <> ''`;
  // 문자·알림톡 대상 계산(lib/smsTargets.ts)이 주소마다 메일 기록을 찾는다
  await sql`create index if not exists mail_log_to_lower_idx on mail_log (lower(to_email))`;
  // 알림톡(lib/kakao.ts): 발송 기록(전화번호 없음)과 회원별 짧은 주소 /s/<code>
  await sql`create table if not exists kakao_log (
    id bigserial primary key, warp_id text not null, user_id uuid, template_key text not null, grp text not null default '',
    status text not null, error text not null default '', provider_id text not null default '', created_at timestamptz not null default now())`;
  await sql`create unique index if not exists kakao_log_once_uniq on kakao_log (warp_id, template_key) where status in ('sent', 'skip')`;
  await sql`create index if not exists kakao_log_created_idx on kakao_log (created_at)`;
  await sql`create table if not exists kakao_links (
    code text primary key, user_id uuid not null references users(id) on delete cascade, warp_id text not null default '',
    template_key text not null default '', expires_at timestamptz not null, clicks integer not null default 0,
    clicked_at timestamptz, created_at timestamptz not null default now())`;
  // 링크를 누른 뒤 열 화면(credit = 크레딧 이관 신청, 2026-11-17)
  await sql`alter table kakao_links add column if not exists next text not null default ''`;
  // 방문 기록(2026-11-18 사용자 지시 '오늘 방문자 수·가입자·접속 경로를 볼 수 있는 관리자 데이터'): 날짜(한국)·기기 번호(무작위, 기기에만 저장)별 한 줄.
  // IP·이름은 남기지 않는다. 90일 뒤 지운다(maintainData).
  await sql`create table if not exists site_visits (
    day date not null, vid text not null, user_id uuid, source text not null default '', ref_host text not null default '',
    landing text not null default '', mode text not null default '', is_new boolean not null default false,
    hits int not null default 1, hours int not null default 0, first_at timestamptz not null default now(), last_at timestamptz not null default now(),
    primary key (day, vid))`;
  await sql`create index if not exists site_visits_user_idx on site_visits (user_id, day)`;
  // 관리자 'SEO 키워드' 탭(2026-11-22 사용자 지시): 키워드 안내 페이지(/guide/<slug>). 홈 제목·설명·키워드는 settings seo_home.
  await sql`create table if not exists seo_pages (
    slug text primary key, keyword text not null default '', title text not null default '', description text not null default '',
    h1 text not null default '', body text not null default '', faq jsonb not null default '[]'::jsonb,
    published boolean not null default false, published_at timestamptz,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
  // 워프 메일로 로그인이 안 돼 새 메일로 가입하며 적은 워프 고유번호(크레딧 이관 신청 창에 미리 채움, 2026-11-17)
  await sql`alter table users add column if not exists warp_claim text not null default ''`;
  // 답이 늦은 신청에 카카오톡 아이디 알려 주기(2026-12-02, 기본 켜짐) · 알려 준 시각
  await sql`alter table users add column if not exists contact_open boolean not null default true`;
  await sql`alter table requests add column if not exists contact_shown_at timestamptz`;
  // 응답 없는 신청 구하기(2026-12-27): 48시간 넘게 답이 없을 때 신청자·글쓴이에게 한 번 알린 시각
  await sql`alter table requests add column if not exists rescue_at timestamptz`;
  // 웹알림 고도화(2026-12-27): 소식·매칭 알림 종류별 켜기/끄기(신청·채팅·안전은 필수라 항목 없음), 발송·클릭 기록, 매칭 메일 중복 방지
  await sql`alter table users add column if not exists push_news boolean not null default true`;
  await sql`alter table users add column if not exists push_match boolean not null default true`;
  await sql`create table if not exists push_log (
    id uuid primary key,
    user_id uuid not null,
    cat text not null default 'essential',
    label text not null default '',
    sent integer not null default 0,
    skipped text not null default '',
    created_at timestamptz not null default now(),
    clicked_at timestamptz)`;
  await sql`create index if not exists push_log_created_idx on push_log (created_at)`;
  await sql`create index if not exists push_log_user_day_idx on push_log (user_id, created_at) where cat <> 'essential'`;
  // 삭제된 카풀 글 기록(2026-12-27 사용자 지시 '본인이 삭제한 글도 관리자 최근 글에서 표시'): 글 내용 요약만, 60일 뒤 지움(maintainData)
  await sql`create table if not exists post_deletions (
    id bigserial primary key, post_id uuid not null, user_id uuid, origin text not null default '', dest text not null default '',
    role text not null default '', regular boolean not null default false, days text not null default '', time_go text not null default '',
    depart_at timestamptz, post_created_at timestamptz, by text not null default 'owner', deleted_at timestamptz not null default now())`;
  await sql`create index if not exists post_deletions_at_idx on post_deletions (deleted_at)`;
  await sql`create table if not exists match_mail_log (
    user_id uuid not null,
    post_id uuid not null,
    created_at timestamptz not null default now(),
    primary key (user_id, post_id))`;
  await sql`create index if not exists match_mail_log_day_idx on match_mail_log (user_id, created_at)`;
  // 로그인 메일 바꾸기(2026-11-17): 새 주소로 보낸 확인 링크, 바꾼 기록(회원 본인·관리자)
  await sql`create table if not exists email_changes (
    token_hash text primary key, user_id uuid not null references users(id) on delete cascade, new_email text not null,
    expires_at timestamptz not null, used boolean not null default false, created_at timestamptz not null default now())`;
  await sql`create table if not exists email_change_log (
    id bigserial primary key, user_id uuid not null, old_email text not null, new_email text not null, by text not null default 'self',
    created_at timestamptz not null default now())`;
  await sql`alter table mail_campaigns add column if not exists followup_of uuid`;
  // 앱 설치 여부: 마지막으로 연 방식(app = 홈 화면 앱, browser = 인터넷 창)과 시각, 앱으로 처음 연 시각
  await sql`alter table users add column if not exists app_mode text not null default ''`;
  await sql`alter table users add column if not exists app_mode_at timestamptz`;
  await sql`alter table users add column if not exists app_first_at timestamptz`;
  await sql`alter table mail_campaigns add column if not exists followup_mode text not null default ''`;
  // 이 캠페인 대상에서 뺄 이전 캠페인(받은 적이 있으면 제목과 상관없이 제외, 2026-11-01 사용자 지시)
  await sql`alter table mail_campaigns add column if not exists except_ids text[] not null default '{}'`;
  await sql`alter table mail_campaigns add column if not exists resend_all boolean not null default false`;
  await sql`alter table mail_campaigns add column if not exists daily_cap int not null default 0`;
  // 안정될 때만 보내기(wait_stable)·이 도메인만(only_domains, 빈 배열 = 제한 없음): 2026-12-31 구워프 재안내
  await sql`alter table mail_campaigns add column if not exists wait_stable boolean not null default false`;
  await sql`alter table mail_campaigns add column if not exists only_domains text[] not null default '{}'`;
  // 최근 가입 n명만(워프 가입일 joined_on 기준, 2026-11-30 사용자 지시 '최근 가입자 2천 명에게 장애 안내'). 0 = 제한 없음
  await sql`alter table mail_campaigns add column if not exists recent_n int not null default 0`;
  // 자동 발송 실행 기록(매일 09시 10분·12시 10분 실행마다 한 줄, 관리자 메일 화면에 보인다)
  await sql`create table if not exists mail_runs (
    id bigserial primary key,
    created_at timestamptz not null default now(),
    source text not null default '',
    campaign_id uuid,
    campaign_title text not null default '',
    sent integer not null default 0,
    held text,
    done boolean not null default false,
    ms integer not null default 0,
    note text not null default ''
  )`;
  await sql`create index if not exists mail_runs_created_idx on mail_runs (created_at desc)`;
  await sql`create table if not exists mail_policy (
    id int primary key,
    daily_cap int not null default 100,
    quiet_on boolean not null default true,
    quiet_from int not null default 21,
    quiet_to int not null default 8,
    marketing_on boolean not null default false,
    require_consent boolean not null default true,
    updated_at timestamptz not null default now(),
    constraint mail_policy_one_row check (id = 1))`;
  await sql`insert into mail_policy (id) values (1) on conflict do nothing`;
  // 월 한도(Resend 요금제)와 결제 주기 시작일 — 하루 한도 0이면 이 값으로 매일 몫을 자동 계산
  await sql`alter table mail_policy add column if not exists monthly_cap int not null default 50000`;
  await sql`alter table mail_policy add column if not exists cycle_day int not null default 23`;
  await sql`create table if not exists mail_suppressions (
    email text primary key,
    reason text not null,
    created_at timestamptz not null default now())`;
  await sql`create table if not exists marketing_consent_log (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    user_id uuid,
    email text not null,
    action text not null,
    source text not null default '')`;
  await sql`create table if not exists admin_attempts (ip text not null, at timestamptz not null default now())`;
  await sql`create index if not exists admin_attempts_at_idx on admin_attempts (at)`;
  // 회원 로그인 실패·가입 횟수 제한용 기록(kind: login-email, login-ip, signup-ip)
  await sql`create table if not exists auth_attempts (kind text not null, key text not null, at timestamptz not null default now())`;
  await sql`create index if not exists auth_attempts_idx on auth_attempts (kind, key, at)`;
  await sql`create table if not exists requests (
    id uuid primary key default gen_random_uuid(),
    post_id uuid not null references posts(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    message text not null default '',
    status text not null default 'pending',
    created_at timestamptz not null default now(),
    unique (post_id, user_id))`;
  await sql`create table if not exists messages (
    id bigserial primary key,
    request_id uuid not null references requests(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    body text not null,
    created_at timestamptz not null default now())`;
  await sql`create index if not exists messages_req_idx on messages (request_id, id)`;
  await sql`create table if not exists contracts (
    id uuid primary key default gen_random_uuid(),
    request_id uuid not null references requests(id) on delete cascade,
    version integer not null,
    status text not null default 'proposed',
    driver_id uuid not null,
    rider_id uuid not null,
    proposed_by uuid not null,
    terms jsonb not null,
    driver_signed_at timestamptz,
    rider_signed_at timestamptz,
    driver_ip text not null default '',
    rider_ip text not null default '',
    ended_by uuid,
    ended_at timestamptz,
    created_at timestamptz not null default now(),
    unique (request_id, version))`;
  await sql`create index if not exists contracts_driver_idx on contracts (driver_id)`;
  await sql`create index if not exists contracts_rider_idx on contracts (rider_id)`;
  await sql`alter table messages add column if not exists image text not null default ''`;
  await sql`create table if not exists chat_reads (
    request_id uuid not null references requests(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    last_id bigint not null default 0,
    primary key (request_id, user_id))`;
  await sql`alter table chat_reads add column if not exists read_at timestamptz`;
  await sql`create table if not exists mail_nudges (
    request_id uuid not null references requests(id) on delete cascade,
    sender uuid not null references users(id) on delete cascade,
    at timestamptz not null default now())`;
  await sql`create index if not exists mail_nudges_idx on mail_nudges (request_id, sender, at)`;
  await sql`create table if not exists reviews (
    request_id uuid not null references requests(id) on delete cascade,
    rater uuid not null references users(id) on delete cascade,
    ratee uuid not null references users(id) on delete cascade,
    stars integer not null,
    created_at timestamptz not null default now(),
    primary key (request_id, rater))`;
  await sql`create index if not exists reviews_ratee_idx on reviews (ratee)`;
  // CALL: 호출 기록, 받은 회원 목록, 수락 기록(수락한 회원에게만 호출자의 연락 방법을 보여 준다)
  await sql`create table if not exists calls (
    id uuid primary key default gen_random_uuid(),
    caller uuid not null references users(id) on delete cascade,
    post_id uuid references posts(id) on delete set null,
    radius_km double precision not null,
    created_at timestamptz not null default now())`;
  await sql`create table if not exists call_recipients (
    call_id uuid not null references calls(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    primary key (call_id, user_id))`;
  await sql`create table if not exists call_accepts (
    call_id uuid not null references calls(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    accepted_at timestamptz not null default now(),
    primary key (call_id, user_id))`;
  // 택시동승 호출(CALL과 별도): 현재 위치 반경의 운전자·탑승자에게 보내고, 수락하면 호출자 연락처를 보여 준다.
  await sql`create table if not exists taxi_calls (
    id uuid primary key default gen_random_uuid(),
    caller uuid not null references users(id) on delete cascade,
    origin text not null, dest text not null,
    origin_lat double precision, origin_lng double precision,
    depart_at timestamptz not null, note text not null default '',
    radius_km double precision not null,
    created_at timestamptz not null default now())`;
  await sql`create table if not exists taxi_call_recipients (
    call_id uuid not null references taxi_calls(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    primary key (call_id, user_id))`;
  await sql`create table if not exists taxi_call_accepts (
    call_id uuid not null references taxi_calls(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    accepted_at timestamptz not null default now(),
    primary key (call_id, user_id))`;
  // 표시 이름을 고유코드로 바꾼다. 기존 닉네임은 old_name 에 남겨 둔다(한 번만 실행).
  await sql`alter table users add column if not exists old_name text`;
  // 워프 회원 질문에 '아니오'로 답한 회원: 다시 묻지 않는다.
  await sql`alter table users add column if not exists warp_no boolean not null default false`;
  // 워프 이메일 확인 링크: 가입 이메일과 다른 워프 이메일로 확인하면, 그 메일로 보낸 링크를 눌러야 이전 크레딧을 준다.
  await sql`create table if not exists legacy_claims (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    warp_id text not null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used boolean not null default false)`;
  await sql`create index if not exists legacy_claims_user_idx on legacy_claims (user_id)`;
  // 탈퇴: 탈퇴한 시각만 남긴다(메일 주소는 계정·워프 행에 그대로 둔다). 탈퇴 확인 메일 링크 저장소.
  await sql`alter table users add column if not exists withdrawn_at timestamptz`;
  await sql`alter table legacy_members add column if not exists withdrawn_at timestamptz`;
  await sql`alter table users add column if not exists pw_reset_required boolean not null default false`;
  await sql`create table if not exists withdraw_claims (
    token_hash text primary key,
    email_norm text not null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used boolean not null default false)`;
  await sql`alter table withdraw_claims add column if not exists kind text not null default 'withdraw'`;
  // 마지막 접속 시각(관리자 회원 목록용). 요청 때마다 쓰지 않도록 5분에 한 번만 기록한다.
  await sql`alter table users add column if not exists last_seen timestamptz`;
  // 회원이 앱을 열 때 기록하는 현재 위치(CALL 대상 찾기용). 30분이 지나면 쓰지 않는다. 화면에는 보이지 않는다.
  await sql`alter table users add column if not exists loc_lat double precision`;
  await sql`alter table users add column if not exists loc_lng double precision`;
  await sql`alter table users add column if not exists loc_at timestamptz`;
  // CALL을 보낼 때의 호출자 현위치(호출 기록용)
  await sql`alter table calls add column if not exists caller_lat double precision`;
  await sql`alter table calls add column if not exists caller_lng double precision`;
  // CALL을 보낸 원래 글(내 글 호출일 때). 원래 글에도 CALL 표시를 남기려고 쓴다. 빠른 호출은 비어 있다.
  await sql`alter table calls add column if not exists source_post_id uuid`;
  // CALL 출발 시각(2026-11-06: 카풀은 택시가 아니라 최소 30분 뒤부터)과 끝난 시각(출발 15분 전까지 수락 없으면 자동 마감)
  await sql`alter table calls add column if not exists depart_at timestamptz`;
  await sql`alter table calls add column if not exists ended_at timestamptz`;
  // 앱 안 알림함(2026-11-06): 보낸 푸시를 받는 사람별로 남긴다(기기가 못 받아도 남음). 30일·사람당 200개까지(maintainData)
  await sql`create table if not exists user_alerts (
    id bigserial primary key,
    user_id uuid not null references users(id) on delete cascade,
    title text not null, body text not null default '', url text not null default '/', tag text not null default '',
    created_at timestamptz not null default now(), read_at timestamptz)`;
  await sql`create index if not exists user_alerts_user_idx on user_alerts (user_id, created_at desc)`;
  await sql`create index if not exists user_alerts_unread_idx on user_alerts (user_id) where read_at is null`;
  // 매칭 가능성 있는 회원 열람(2026-11-06): 크레딧을 받게 되면(settings match_view_cost) 같은 글은 한 번만 낸다
  await sql`create table if not exists match_views (
    user_id uuid not null references users(id) on delete cascade,
    post_id uuid not null references posts(id) on delete cascade,
    paid int not null default 0, created_at timestamptz not null default now(),
    primary key (user_id, post_id))`;
  await sql`create index if not exists calls_post_idx on calls (post_id)`;
  await sql`create index if not exists calls_source_idx on calls (source_post_id)`;
  // 도움말(튜토리얼·자주 묻는 질문·의견 안내). 관리자 화면에서 고친다.
  await sql`create table if not exists help_items (
    id bigserial primary key,
    section text not null,
    title text not null,
    body text not null default '',
    image text not null default '',
    sort integer not null default 0,
    active boolean not null default true,
    created_at timestamptz not null default now())`;
  // 자주 묻는 질문 소분류(app 앱 사용 / law 카풀 규제)
  await sql`alter table help_items add column if not exists topic text not null default 'app'`;
  // 글 출발·도착 지역 이름("서울 마포구 공덕동"). area_key 는 계산에 쓴 좌표(좌표가 바뀌면 다시 계산)
  await sql`alter table posts add column if not exists origin_area text`;
  await sql`alter table posts add column if not exists dest_area text`;
  await sql`alter table posts add column if not exists origin_area_key text`;
  await sql`alter table posts add column if not exists geo_tried_at timestamptz`;
  await sql`alter table posts add column if not exists dest_area_key text`;
  // 다시 올리기 알림: 1회 카풀 글마다 켜고 끈다(기본 켬). 같은 회원에게 하루 한 번만 보낸 기록.
  await sql`alter table posts add column if not exists remind boolean not null default true`;
  await sql`create table if not exists repost_reminds (
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    post_id uuid,
    sent int not null default 0,
    created_at timestamptz not null default now(),
    primary key (user_id, day))`;
  // 공지 대상 계산: 회원마다 구 워프 회원을 찾는 데 쓰는 색인(없으면 회원 수 × 전체 검색이 돼 매우 느리다)
  await sql`create index if not exists legacy_matched_user_idx on legacy_members (matched_user)`;
  await sql`create index if not exists posts_user_role_idx on posts (user_id, role)`;
  // 공지 유형: notice(공지만: 팝업·띠) · push(푸시 알림만) · both(둘 다)
  await sql`alter table notices add column if not exists kind text not null default 'notice'`;
  await sql`alter table notices add column if not exists image text not null default ''`;
  await sql`create table if not exists fortunes (day text not null, sign int not null, body text not null, lucky text not null default '', src text not null default 'fixed', primary key (day, sign))`;
  // 오늘의 사주: 일간(0~9) × 기간(날짜 또는 주말 '토요일날짜w')별로 하루 한 번 만들어 모두가 같은 글을 본다(개인정보 없음)
  await sql`create table if not exists saju_fortunes2 (period text not null, stem int not null, data jsonb not null, src text not null default 'fixed', primary key (period, stem))`;
  await sql`create table if not exists saju_fortunes (period text not null, stem int not null, body text not null, lucky text not null default '', src text not null default 'fixed', primary key (period, stem))`;
  await sql`update notices set kind = 'both' where kind = 'notice' and push_sent > 0`;
  // 채팅 목록(/api/requests)에서 "내가 보낸 신청 + 내 글에 들어온 신청"을 빨리 찾기 위한 색인
  await sql`create index if not exists requests_user_idx on requests (user_id)`;
  await sql`create index if not exists posts_user_idx on posts (user_id)`;
  // 워프 고유코드로 관리자가 대신 올린 글: source='warp', warp_code=고유코드
  await sql`alter table posts add column if not exists source text not null default ''`;
  await sql`alter table posts add column if not exists warp_code text`;
  await sql`create index if not exists chat_reads_req_idx on chat_reads (request_id, user_id)`;
  // 쪽지(2026-11-29 사용자 지시): 신청·채팅을 할 수 없을 때도 첫 연락. 보낼 때 크레딧(기본 500), 7일 답이 없으면 절반 환불.
  // status: sent(답 기다림)·replied(답장 → 수락된 대화방 request_id)·declined(거절)·expired(7일 무응답, 절반 환불)
  await sql`create table if not exists notes (
    id uuid primary key default gen_random_uuid(),
    post_id uuid references posts(id) on delete set null,
    from_user uuid not null references users(id) on delete cascade,
    to_user uuid not null references users(id) on delete cascade,
    body text not null,
    status text not null default 'sent',
    cost int not null default 0,
    refunded int not null default 0,
    request_id uuid,
    created_at timestamptz not null default now(),
    answered_at timestamptz)`;
  await sql`create index if not exists notes_to_idx on notes (to_user, status)`;
  await sql`create index if not exists notes_from_idx on notes (from_user, created_at desc)`;
  await sql`create index if not exists notes_sent_idx on notes (created_at) where status = 'sent'`;
  // 탑승자 글 → 근처 운전자 메일(lib/riderMail.ts, 2026-11-30): 처리한 시각·보낸 수
  await sql`alter table posts add column if not exists rider_mail_at timestamptz`;
  await sql`alter table posts add column if not exists rider_mail_sent int`;
  await sql`create index if not exists posts_rider_mail_idx on posts (created_at desc) where role = 'rider' and rider_mail_at is null`;
  // 자동 등록(2026-12-01 사용자 지시 '지정한 요일·시간에 자동으로 게시물이 등록되고 가능한 운전자에게 알림')
  await sql`create table if not exists auto_posts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    role text not null, kind text not null default 'commute', price int not null default 0,
    origin text not null, dest text not null,
    origin_lat double precision, origin_lng double precision, dest_lat double precision, dest_lng double precision,
    seats int not null default 1, note text not null default '', tags text[] not null default '{}',
    days text not null, time_go text not null, lead_hours int not null default 0,
    until date not null, active boolean not null default true,
    last_for date, last_post_id uuid, asked_at timestamptz,
    created_at timestamptz not null default now())`;
  await sql`create index if not exists auto_posts_active_idx on auto_posts (active) where active`;
  await sql`alter table posts add column if not exists auto_id uuid`;
  // 마음 상담 예약. 응답 원문은 저장하지 않고 지수·단계만. 상담 시각이 지나고 180일 뒤 지운다(maintainData).
  await sql`create table if not exists ops_log (
    id bigserial primary key,
    at timestamptz not null default now(),
    category text not null default 'admin',
    actor text not null default '',
    action text not null,
    detail text not null default ''
  )`;
  await sql`create index if not exists ops_log_at_idx on ops_log (at desc)`;
  // 운전자 연락처(여성 탑승자 카풀 안전용). 데이터로 보관하지 않고 카풀이 끝나면 지운다.
  await sql`create table if not exists ride_contacts (
    request_id uuid primary key references requests(id) on delete cascade,
    phone text not null,
    created_at timestamptz not null default now()
  )`;
  await sql`create table if not exists safety_sessions (
    id uuid primary key default gen_random_uuid(),
    request_id uuid not null,
    requester_id uuid not null,
    partner_id uuid not null,
    rider_id uuid not null,
    requester_phone text not null default '',
    partner_phone text not null default '',
    requester_consent_at timestamptz,
    partner_consent_at timestamptz,
    status text not null default 'pending',
    result text not null default '',
    started_at timestamptz,
    closed_at timestamptz,
    pending_since timestamptz,
    last_answer text not null default '',
    last_answer_at timestamptz,
    created_at timestamptz not null default now()
  )`;
  await sql`create index if not exists safety_request_idx on safety_sessions (request_id, created_at desc)`;
  await sql`alter table safety_sessions add column if not exists urgent_at timestamptz`;
  await sql`alter table safety_sessions add column if not exists overdue_mailed_at timestamptz`;
  await sql`create index if not exists safety_status_idx on safety_sessions (status, created_at desc)`;
  // 안심동행(2026-11-06): 탑승자의 '뒷자리에 탔어요' 확인 시각, 예상 도착 시각, 도착 지연 알림 시각
  await sql`alter table safety_sessions add column if not exists boarded_at timestamptz`;
  await sql`alter table safety_sessions add column if not exists rear_seat boolean not null default false`;
  await sql`alter table safety_sessions add column if not exists eta_at timestamptz`;
  await sql`alter table safety_sessions add column if not exists late_at timestamptz`;
  // 안심 체크를 서버가 푸시로 보낸다(2026-11-06): 마지막 질문 시각, 무응답 다시 알림 시각
  await sql`alter table safety_sessions add column if not exists last_ask_at timestamptz`;
  await sql`alter table safety_sessions add column if not exists reminded_at timestamptz`;
  await sql`create table if not exists counsel_bookings (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    topic text not null,
    scale text not null,
    score integer not null,
    max_score integer not null,
    mind_index integer not null,
    level text not null,
    crisis boolean not null default false,
    slot_at timestamptz not null,
    method text not null,
    contact text not null default '',
    note text not null default '',
    status text not null default 'pending',
    admin_memo text not null default '',
    consent_at timestamptz not null,
    created_at timestamptz not null default now())`;
  // 회원가입 없이도 예약할 수 있다(user_id 없음 = 비회원, 메일로 연락받을 때만 guest_email)
  await sql`alter table counsel_bookings alter column user_id drop not null`;
  await sql`alter table counsel_bookings add column if not exists guest_email text not null default ''`;
  // 직접 적은 글(가장 힘들었던 일·떠오르는 생각). 상담을 '완료'로 바꾸면 바로 지운다.
  await sql`alter table counsel_bookings add column if not exists hard text not null default ''`;
  await sql`alter table counsel_bookings add column if not exists thoughts text not null default ''`;
  // 한 시각에 여러 명 예약할 수 있다(시각당 1명 제한 없음)
  await sql`drop index if exists counsel_slot_uniq`;
  await sql`create index if not exists counsel_user_idx on counsel_bookings (user_id)`;
  await sql`create index if not exists counsel_slot_idx on counsel_bookings (slot_at)`;
}

/** 매번 가볍게 확인하는 자료 정리(고유코드 없는 회원 채우기, 표시 이름을 고유코드로). 할 일이 없으면 쿼리 2번. */
async function maintainData(sql: ReturnType<typeof db>) {
  // 알림함: 30일 지난 것, 사람당 최근 200개 밖의 것은 지운다
  await sql`delete from user_alerts where created_at < now() - interval '30 days'`;
  await sql`delete from push_log where created_at < now() - interval '60 days'`;
  await sql`delete from post_deletions where deleted_at < now() - interval '60 days'`;
  await sql`delete from match_mail_log where created_at < now() - interval '60 days'`;
  await sql`delete from user_alerts a using (select id, row_number() over (partition by user_id order by created_at desc) as n from user_alerts) x
    where a.id = x.id and x.n > 200`;
  // 이메일 대기열 워프 글: 30일 안에 계정 이메일이 안 채워지면 지운다(사용자 지시 2026-11-04).
  await sql`delete from warp_pools where post_id is null and wait_since is not null and wait_since < now() - interval '30 days'`;
  // 운전자 연락처 안전망: 신청이 취소·거절됐거나, 일회성 카풀이 출발한 지 2일 지나면 지운다.
  await sql`delete from ride_contacts rc using requests r join posts p on p.id = r.post_id
    where rc.request_id = r.id and (r.status <> 'accepted' or (not p.regular and p.depart_at < now() - interval '2 days'))`;
  await sql`delete from repost_reminds where day < current_date - 30`;
  await sql`delete from site_visits where day < current_date - 90`;
  await backfillMemberCodes(sql);
  await sql`update users set old_name = name, name = member_code where member_code is not null and name <> member_code and old_name is null`;
  // Resend 유료 전환(2026-10-23): 대량 메일 하루 한도를 100 → 500으로 한 번만 올린다(관리자가 바꾼 값은 건드리지 않음).
  // 2026-10-23 11:10~13:30(KST) 무료 한도 초과로 Resend가 접수 후 모두 실패시킨 캠페인 발송분을 한 번만 '다시 보낼 대상'으로 되돌린다
  await sql`with flag as (insert into settings (key, value) values ('mail_fix_20261023', '1') on conflict (key) do nothing returning 1)
    update mail_log set status = 'failed', error = '429 Resend 한도 초과로 실패 — 다시 보낼 대상'
    where status = 'sent' and campaign_id is not null
      and created_at >= '2026-10-23T02:10:00Z' and created_at < '2026-10-23T04:30:00Z' and exists (select 1 from flag)`;
  // Resend Pro 결제 주기는 매월 23일 시작(2026-10-23 결제) — 처음 기본값 3일을 한 번 23일로 고친다
  await sql`with flag as (insert into settings (key, value) values ('mail_cycle_23', '1') on conflict (key) do nothing returning 1)
    update mail_policy set cycle_day = 23, updated_at = now() where id = 1 and cycle_day = 3 and exists (select 1 from flag)`;
  // 하루 한도를 '자동(월 한도 기준)'(0)으로 한 번 바꾼다(관리자가 나중에 다시 정하면 그 값 유지).
  await sql`with flag as (insert into settings (key, value) values ('mail_cap_unlimited', '1') on conflict (key) do nothing returning 1)
    update mail_policy set daily_cap = 0, updated_at = now() where id = 1 and daily_cap in (100, 500) and exists (select 1 from flag)`;
  // 마음 상담 기록(민감정보)은 상담 시각이 지나고 180일 뒤 지운다
  await sql`delete from counsel_bookings where slot_at < now() - interval '180 days'`;
}

function textHash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length.toString(36);
}

/**
 * 스키마 준비(인스턴스당 1회). 예전에는 서버가 새로 뜰 때마다 DDL 150여 개를 순서대로 보내 첫 요청이 느렸다.
 * 이제 settings.schema_hash 가 지금 코드와 같으면 DDL을 건너뛴다(조회 1번 + 자료 정리 2번).
 */
export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const sql = db();
      const want = textHash(buildSchema.toString());
      let have = "";
      try {
        const r = await sql`select value from settings where key = ${SCHEMA_KEY}`;
        have = r.length ? String(r[0].value) : "";
      } catch {
        /* 처음 설치라 settings 표가 없다 */
      }
      if (have !== want) {
        await buildSchema(sql);
        await sql`insert into settings (key, value) values (${SCHEMA_KEY}, ${want}) on conflict (key) do update set value = excluded.value`;
      }
      await maintainData(sql);
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET as string);
const USER_COOKIE = "modu_session";
const ADMIN_COOKIE = "modu_admin";

async function setCookie(name: string, payload: Record<string, string>, maxAge: number) {
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(secret());
  (await cookies()).set(name, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge });
}

async function readCookie(name: string): Promise<Record<string, unknown> | null> {
  if (!process.env.SESSION_SECRET) return null;
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    return (await jwtVerify(token, secret())).payload;
  } catch {
    return null;
  }
}

export const setUserSession = (id: string) => setCookie(USER_COOKIE, { sub: id, role: "user" }, 60 * 60 * 24 * 30);
/** 관리자 로그인 유지. remember(이 기기 기억하기)이면 90일, 아니면 8시간. 기억한 기기는 쓸 때마다 늘려 준다(refreshAdminSession). */
export const ADMIN_REMEMBER_SEC = 60 * 60 * 24 * 90;
export const setAdminSession = (remember = false) =>
  setCookie(ADMIN_COOKIE, remember ? { role: "admin", rm: "1" } : { role: "admin" }, remember ? ADMIN_REMEMBER_SEC : 60 * 60 * 8);
/** 기억한 기기의 관리자 로그인이 7일 넘게 지났으면 90일로 다시 늘린다(자주 쓰는 폰은 계속 로그인 상태). */
export async function refreshAdminSession() {
  const p = await readCookie(ADMIN_COOKIE);
  if (!p || p.role !== "admin" || p.rm !== "1") return;
  if (typeof p.iat === "number" && Date.now() / 1000 - p.iat > 60 * 60 * 24 * 7) await setAdminSession(true);
}
export async function clearCookie(which: "user" | "admin") {
  (await cookies()).delete(which === "user" ? USER_COOKIE : ADMIN_COOKIE);
}

/** 로그인한 회원의 id. 로그인하지 않았거나 차단·삭제된 회원이면 null. */
export async function currentUserId(): Promise<string | null> {
  if (!authEnabled()) return null;
  const p = await readCookie(USER_COOKIE);
  const id = p && p.role === "user" && typeof p.sub === "string" ? p.sub : null;
  if (!id) return null;
  try {
    await ensureSchema();
    const rows = await db()`select blocked, withdrawn_at, extract(epoch from pw_at)::bigint as pw_at from users where id = ${id}`;
    if (!rows.length || rows[0].blocked || rows[0].withdrawn_at) return null;
    // 비밀번호를 바꾼 뒤에는 그 전에 만들어진 로그인(다른 기기 포함)을 모두 끊는다.
    if (rows[0].pw_at != null && typeof p?.iat === "number" && p.iat < Number(rows[0].pw_at)) return null;
    await db()`update users set last_seen = now() where id = ${id} and (last_seen is null or last_seen < now() - interval '5 minutes')`;
    return id;
  } catch (e) {
    console.error("[auth]", e);
    return null;
  }
}

export async function isAdmin(): Promise<boolean> {
  const p = await readCookie(ADMIN_COOKIE);
  return !!p && p.role === "admin";
}

/** 관리자 메일(Vercel 환경변수 ADMIN_EMAILS)로 로그인한 회원이거나 관리자 화면에 로그인했는지(앱 안 관리자 기능, 2026-11-23) */
export async function isAdminMember(userId: string | null): Promise<boolean> {
  if (await isAdmin()) return true;
  if (!userId) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return false;
  const r = await db()`select lower(email) as email from users where id = ${userId}`;
  return !!r.length && list.includes(String(r[0].email));
}

export function checkAdminPassword(input: string): boolean {
  const real = process.env.ADMIN_PASSWORD;
  if (!real || !process.env.SESSION_SECRET) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export const body = async (req: Request) =>
  ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

/** 앞뒤 공백을 지우고 길이를 제한한 문자열. */
export const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** 서버 로그에 원인을 남기고 사용자에게는 일반 안내만 보낸다. */
export const fail = (e?: unknown) => {
  if (e) console.error("[api]", e);
  // DB 한도 초과·연결 불가 같은 전체 장애면 관리자에게 경고 메일(2026-11-25 사용자 지시)
  if (e && dbFatalKind(e)) {
    try {
      after(() => alertDbDown(e, "api").then(() => undefined));
    } catch {
      void alertDbDown(e, "api");
    }
  }
  return json({ error: "일시적인 오류입니다. 잠시 후 다시 시도해 주세요." }, 500);
};
export const needLogin = () => json({ error: "로그인이 필요합니다." }, 401);

/** 프로필 사진 주소. 사진이 없으면 빈 문자열. v는 캐시를 새로 고치기 위한 번호다. */
export const photoUrl = (userId: unknown, v: unknown) => (Number(v) > 0 ? `/api/photo?u=${userId}&v=${Number(v)}` : "");
export const carPhotoUrl = (userId: unknown, v: unknown) => (Number(v) > 0 ? `/api/photo?u=${userId}&car=1&v=${Number(v)}` : "");
export const clientIp = (req: Request) => req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

/** 신고·차단 사유를 검사한다. "기타"는 내용을 직접 적어야 한다. */
export function reasonOf(b: Record<string, unknown>): { reason: string; detail: string } | { error: string } {
  const reason = REASONS.some(([k]) => k === b.reason) ? String(b.reason) : "";
  const detail = text(b.detail, 300);
  if (!reason) return { error: "사유를 선택해 주세요." };
  if (reason === "etc" && detail.length < 2) return { error: "기타 사유를 적어 주세요." };
  return { reason, detail };
}

/** 최근 minutes 분 동안 같은 kind·key 기록이 max 번 이상이면 true (요청 횟수 제한) */
export async function overLimit(kind: string, key: string, max: number, minutes: number) {
  const r = await db()`select count(*)::int as n from auth_attempts where kind = ${kind} and key = ${key} and at > now() - make_interval(mins => ${minutes})`;
  return (r[0].n as number) >= max;
}
export async function recordAttempt(kind: string, key: string) {
  const sql = db();
  await sql`insert into auth_attempts (kind, key) values (${kind}, ${key})`;
  // 하루 지난 기록은 가끔 정리한다.
  if (Math.random() < 0.05) await sql`delete from auth_attempts where at < now() - interval '1 day'`;
}
