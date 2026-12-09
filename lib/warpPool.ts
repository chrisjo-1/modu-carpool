import { randomBytes } from "crypto";
import { nextOccurrence } from "./time";
import { kakaoAddress, kakaoOn, osmAddress, photonAddress } from "./placeSearch";
import { ensurePendingAccount } from "./legacy";
import { db } from "./server";
import { km, routeMatch, detourOf } from "./match";

/**
 * 워프에서 관리하던 정기카풀(2026-10-31 사용자 지시).
 * - 관리자가 워프 목록을 붙여넣으면 warp_pools에 저장(같은 코드는 덮어씀)
 * - 자택·회사 주소를 좌표로 바꿔(fillWarpGeo) 거리로만 매칭 후보를 찾는다(시간은 나중에 정함)
 * - 관리자가 고른 것만 정기카풀 글로 올린다(publishWarpPools, 자동 이전은 2026-10-31에 없앰)
 * 다른 회원에게는 보이지 않고, 관리자 '정기 매칭' 탭에서만 쓴다.
 */
export type WarpPoolRow = { code: string; active: boolean; role: "driver" | "rider"; home: string; work: string; region: string; timeGo: string; timeBack: string; warpId: string; regDate: string };

const CODE = /^[A-Z]{6,12}$/; // 워프 카풀 코드는 영문 대문자만(고유번호 0393686L과 구분)
const WARP_ID = /^[0-9]{7}[A-Z0-9]$/i;
const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (t: string) => (TIME.test(t) ? t.padStart(5, "0") : "");

/** 한 글: [코드, 사용, 역할, 주소 1~2개, (지역), 출근, 퇴근, 고유번호, 등록일, (쪽 번호…)]. 회사 주소·지역이 빠진 글도 받는다. */
function readOne(row: string[]): WarpPoolRow | null {
  let c = row;
  if (!CODE.test(c[0] ?? "") || c.length < 7) return null;
  let t = -1;
  for (let i = 3; i < c.length; i++) if (TIME.test(c[i])) { t = i; break; }
  // 출근·퇴근 시간이 비어 바로 고유번호가 오는 글도 받는다(시간은 빈칸)
  if (t < 0) {
    const w = c.findIndex((x, i) => i >= 4 && WARP_ID.test(x));
    if (w >= 4) {
      c = [...c.slice(0, w), "", "", ...c.slice(w)];
      t = w;
    }
  }
  if (t < 4 || t + 2 >= c.length) return null;
  // 고유번호가 빠지고 바로 등록일이 오는 글(워프 탈퇴 회원 등)도 받는다 — 위치 매칭에는 쓰고 연락은 못 함
  if (DATE.test(c[t + 2])) c = [...c.slice(0, t + 2), "", ...c.slice(t + 2)];
  else if (!WARP_ID.test(c[t + 2])) return null;
  const mid = c.slice(3, t);
  let region = "";
  if (mid.length >= 2 && !/\d/.test(mid[mid.length - 1])) region = mid.pop() as string;
  else if (mid.length === 1 && !/\d/.test(mid[0])) return null;
  if (!mid.length) return null;
  return {
    code: c[0],
    active: !/미사용|중지|off/i.test(c[1] ?? ""),
    role: /운전/.test(c[2] ?? "") ? "driver" : "rider",
    home: mid[0].slice(0, 120),
    work: (mid[1] ?? "").slice(0, 120),
    region: region.slice(0, 30),
    timeGo: pad(c[t]),
    timeBack: pad(c[t + 1]),
    warpId: c[t + 2].toUpperCase(),
    regDate: DATE.test(c[t + 3] ?? "") ? c[t + 3] : "",
  };
}

/**
 * 붙여넣은 글을 읽는다. 두 가지 모양을 받는다.
 * 1) 워프 관리자 화면 복사: 한 줄에 한 칸, 글 사이 빈 줄(빈 줄이 없어도 코드가 나오면 새 글)
 * 2) 엑셀·CSV 복사: 한 줄에 한 글, 탭이나 쉼표로 같은 순서
 * 머리줄(카풀 유형·자택…)과 쪽 번호는 건너뛴다.
 */
export function parseWarpPools(text: string): { rows: WarpPoolRow[]; skipped: number } {
  const lines = text.replace(/\r/g, "").split("\n");
  const records: string[][] = [];
  const tabular = lines.filter((l) => /\t/.test(l) || l.split(",").length >= 8).map((l) => l.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => x.replace(/^"|"$/g, "").trim()));
  if (tabular.some((c) => CODE.test(c[0] ?? ""))) {
    // 표: 빈 칸(회사·지역 없음)은 빼고 같은 규칙으로 읽는다
    for (const c of tabular) if (CODE.test(c[0] ?? "")) records.push(c.filter((x) => x !== ""));
  } else {
    let cur: string[] = [];
    const flush = () => {
      if (cur.length) records.push(cur);
      cur = [];
    };
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) {
        flush();
        continue;
      }
      if (CODE.test(l) && cur.some((x) => TIME.test(x))) flush();
      cur.push(l);
    }
    flush();
  }
  const rows: WarpPoolRow[] = [];
  let skipped = 0;
  for (const c of records) {
    const r = readOne(c);
    if (r) rows.push(r);
    else if (CODE.test(c[0] ?? "")) skipped += 1;
  }
  return { rows, skipped };
}

export type SaveResult = { added: number; updated: number; same: number; changed: string[]; existing: string[]; dupInPaste: string[] };

/** 저장 + 중복 보고: 이미 있던 코드(내용 바뀜/같음)와 붙여넣은 글 안에서 겹친 코드. 이미 있던 코드는 dup_count를 1 올린다. */
export async function saveWarpPools(input: WarpPoolRow[]): Promise<SaveResult> {
  const sql = db();
  const seen = new Map<string, number>();
  for (const r of input) seen.set(r.code, (seen.get(r.code) ?? 0) + 1);
  const dupInPaste = [...seen].filter(([, n]) => n > 1).map(([c]) => c);
  // 같은 코드가 여러 번 붙어 오면 마지막 것만(한 번에 200개씩 묶어 저장 — 수천 건도 1분 안에)
  const rows = [...new Map(input.map((r) => [r.code, r])).values()];
  const res: SaveResult = { added: 0, updated: 0, same: 0, changed: [], existing: [], dupInPaste };
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200);
    const col = <K extends keyof WarpPoolRow>(k: K) => part.map((r) => r[k]);
    const before = await sql`select code, active, role, home, work, time_go, time_back, warp_id from warp_pools where code = any(${col("code")}::text[])`;
    const old = new Map(before.map((r) => [String(r.code), r]));
    await sql`
      insert into warp_pools (code, active, role, home, work, region, time_go, time_back, warp_id, reg_date)
      select * from unnest(${col("code")}::text[], ${col("active")}::boolean[], ${col("role")}::text[], ${col("home")}::text[], ${col("work")}::text[],
                           ${col("region")}::text[], ${col("timeGo")}::text[], ${col("timeBack")}::text[], ${col("warpId")}::text[], ${col("regDate")}::text[])
      on conflict (code) do update set active = excluded.active, role = excluded.role,
        home = excluded.home, work = excluded.work, region = excluded.region, time_go = excluded.time_go, time_back = excluded.time_back,
        warp_id = excluded.warp_id, reg_date = case when excluded.reg_date = '' then warp_pools.reg_date else excluded.reg_date end, updated_at = now(),
        dup_count = warp_pools.dup_count + 1, last_dup_at = now(),
        -- 주소가 바뀌면 위치를 다시 찾는다
        home_lat = case when warp_pools.home = excluded.home then warp_pools.home_lat end,
        home_lng = case when warp_pools.home = excluded.home then warp_pools.home_lng end,
        work_lat = case when warp_pools.work = excluded.work then warp_pools.work_lat end,
        work_lng = case when warp_pools.work = excluded.work then warp_pools.work_lng end,
        geo_tried_at = case when warp_pools.home = excluded.home and warp_pools.work = excluded.work then warp_pools.geo_tried_at end`;
    for (const r of part) {
      const o = old.get(r.code);
      if (!o) {
        res.added += 1;
        continue;
      }
      res.existing.push(r.code);
      const diff = o.active !== r.active || o.role !== r.role || o.home !== r.home || o.work !== r.work || o.time_go !== r.timeGo || o.time_back !== r.timeBack || String(o.warp_id) !== r.warpId;
      if (diff) {
        res.updated += 1;
        res.changed.push(r.code);
      } else res.same += 1;
    }
  }
  return res;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 주소 → 좌표. 카카오(켜져 있으면) → OSM 원래 주소 → 번지 뺀 도로명 → 읍·면·동까지 순서로 줄여 가며 찾는다.
 * OSM은 결과 주소에 시·군·구 이름이 들어 있을 때만 쓴다(엉뚱한 곳 방지). OSM은 1초에 1번만 묻는다.
 */
export type Geo = { lat: number; lng: number; src?: "kakao" | "osm" };
/** 시·도 낱말(서울·인천·경기·충청북도·전남광주통합특별시 …) */
const PROVINCE = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청북|충청남|전라북|전라남|경상북|경상남|전남광주)(특별시|광역시|특별자치시|특별자치도|통합특별시|도|시)?$/;
/**
 * "계양3동 행정복지센터 인천 계양구 동양동 607-2"처럼 장소 이름 뒤에 주소가 붙은 글자에서 주소 부분(시·도 낱말부터)만 떼어 낸다.
 * 워프동기화 붙여넣기 줄이 이 모양이라, 통째로 찾으면 못 찾거나 엉뚱한 지역(경북 경산시 계양동)으로 갔다(2026-12-01 사용자 지적).
 */
export function addressPart(s: string): string {
  const parts = s.split(" ");
  const i = parts.findIndex((p) => PROVINCE.test(p));
  return i > 0 ? parts.slice(i).join(" ") : s;
}

export async function geocodeAddress(addr: string, deadline = Infinity): Promise<Geo | null | "late"> {
  const late = () => Date.now() > deadline;
  const a = addressPart(addr.replace(/\s*지하\s*/g, " ").replace(/\s+/g, " ").trim());
  if (a.length < 4) return null;
  const parts = a.split(" ");
  const must = (parts.find((p, i) => i > 0 && /(시|군|구)$/.test(p)) ?? "").replace(/(특별|광역|특별자치)?시$|군$|구$/, "");
  const k = await kakaoAddress(a, must);
  if (k) return { ...k, src: "kakao" };
  const tries = [a, parts.filter((p) => !/^\d/.test(p)).join(" "), parts.slice(0, Math.min(parts.length, 3)).join(" ")];
  const qs = [...new Set(tries)].filter((q) => q.split(" ").length >= 2);
  // Photon은 여러 개를 동시에 물어도 된다(먼저), OSM은 1초에 1번씩 줄 세운다
  // deadline: 위치 채우기 한 번이 서버 제한(60초)을 넘지 않게, 시간이 지나면 묻지 않고 "late"(다음 실행 때 다시)
  for (const q of qs.slice(0, 2)) {
    if (late()) return "late";
    const r = await photonAddress(q, must).catch(() => null);
    if (r) return { ...r, src: "osm" };
  }
  for (const q of qs) {
    if (late()) return "late";
    const r = await osmThrottled(q, must, deadline);
    if (r === "late") return "late";
    if (r) return { ...r, src: "osm" };
  }
  return null;
}
let osmChain: Promise<unknown> = Promise.resolve();
function osmThrottled(q: string, must: string, deadline = Infinity) {
  type R = { lat: number; lng: number } | null | "late";
  const run: Promise<R> = osmChain.then((): R | Promise<R> => (Date.now() > deadline ? "late" : osmAddress(q, must).catch(() => null)));
  osmChain = run.then(() => sleep(1100));
  return run;
}

/**
 * 위치 채우기: 주소 글자를 지도 좌표(위도·경도)로 바꾼다. 좌표가 있어야 거리 매칭·지도에 들어간다.
 * 시간 예산 안에서 4건씩 동시에, 같은 주소는 이미 찾은 좌표를 다시 쓴다. 이번에 찾은 수·못 찾은 수·남은 수를 돌려준다.
 */
export async function fillWarpGeo(budgetMs = 20_000, only?: string[]): Promise<{ done: number; found: number; failed: number; left: number }> {
  const sql = db();
  // 선택한 글만 채울 때(only): 전체 대기 2시간 대신 고른 글만 찾는다(2026-11-04 사용자 요청)
  const onlyOn = !!only?.length;
  const onlyCodes = only ?? [];
  const start = Date.now();
  let done = 0;
  let found = 0;
  // 주소 찾기 안쪽까지 마감 시각을 넘긴다(묶음 하나가 늦어져 60초를 넘기던 문제, 2026-11-07)
  const deadline = start + budgetMs;
  const known = async (addr: string): Promise<Geo | null | "late"> => {
    if (!addr) return null;
    // 같은 주소를 이미 찾았으면 그 좌표를 쓴다(카카오로 찾은 것 먼저)
    const k = await sql`select lat, lng, src from (
        select home_lat as lat, home_lng as lng, home_src as src from warp_pools where home = ${addr} and home_lat is not null
        union all select work_lat, work_lng, work_src from warp_pools where work = ${addr} and work_lat is not null) t
      order by (src = 'kakao') desc nulls last limit 1`;
    if (k.length && (k[0].src === "kakao" || !kakaoOn())) return { lat: Number(k[0].lat), lng: Number(k[0].lng), src: (k[0].src as Geo["src"]) ?? undefined };
    const g = await geocodeAddress(addr, deadline);
    if (!g && k.length) return { lat: Number(k[0].lat), lng: Number(k[0].lng), src: (k[0].src as Geo["src"]) ?? undefined };
    return g;
  };
  while (Date.now() - start < budgetMs - 8000) {
    const rows = await sql`select code, home, work, home_lat, work_lat from warp_pools
      where geo_tried_at is null and (home_lat is null or (work_lat is null and work <> ''))
        and (${onlyOn} = false or code = any(${onlyCodes}::text[])) order by reg_date desc, code limit 4`;
    if (!rows.length) break;
    await Promise.all(rows.map(async (x) => {
      const h = x.home_lat == null ? await known(String(x.home)) : null;
      const w = x.work_lat == null && String(x.work) ? (String(x.work) === String(x.home) && h ? h : await known(String(x.work))) : null;
      // 시간이 모자라 못 물어본 글은 '시도함'으로 남기지 않고 다음 실행 때 다시(찾은 좌표는 먼저 저장)
      if (h === "late" || w === "late") {
        const hh = h === "late" ? null : h;
        const ww = w === "late" ? null : w;
        if (hh || ww) await sql`update warp_pools set
            home_src = case when home_lat is null then ${hh?.src ?? null} else home_src end,
            work_src = case when work_lat is null then ${ww?.src ?? null} else work_src end,
            home_lat = coalesce(home_lat, ${hh?.lat ?? null}), home_lng = coalesce(home_lng, ${hh?.lng ?? null}),
            work_lat = coalesce(work_lat, ${ww?.lat ?? null}), work_lng = coalesce(work_lng, ${ww?.lng ?? null})
          where code = ${x.code}`;
        return;
      }
      await sql`update warp_pools set geo_tried_at = now(),
          home_src = case when home_lat is null then ${h?.src ?? null} else home_src end,
          work_src = case when work_lat is null then ${w?.src ?? null} else work_src end,
          home_lat = coalesce(home_lat, ${h?.lat ?? null}), home_lng = coalesce(home_lng, ${h?.lng ?? null}),
          work_lat = coalesce(work_lat, ${w?.lat ?? null}), work_lng = coalesce(work_lng, ${w?.lng ?? null})
        where code = ${x.code}`;
      done += 1;
      if ((x.home_lat != null || h) && (!String(x.work) || x.work_lat != null || w)) found += 1;
    }));
  }
  const left = await sql`select count(*)::int as n from warp_pools where geo_tried_at is null and (home_lat is null or (work_lat is null and work <> ''))
    and (${onlyOn} = false or code = any(${onlyCodes}::text[]))`;
  return { done, found, failed: done - found, left: Number(left[0].n) };
}


export type PoolPoint = {
  kind: "warp" | "post";
  ref: string; // 워프 코드 또는 글 id
  role: "driver" | "rider";
  home: string;
  work: string;
  homeLat: number | null; homeLng: number | null;
  workLat: number | null; workLng: number | null;
  timeGo: string; timeBack: string;
  warpId: string; // 워프 고유번호(글이면 회원번호)
  userId: string | null; // 모두의카풀 계정
  name: string;
  active: boolean;
  /** 바로 연락 가능: 비밀번호를 정한 회원이거나 최근 30일 안에 접속(모두의카풀 글은 늘 참) */
  live: boolean;
  /** 주소 확인 필요: 자택과 회사 주소가 같음(매칭·글 올리기에서 뺀다) */
  badAddr: boolean;
  /** 앱 카드와 같은 표시: 짧은 이름 + 작은 지역 글씨 */
  homeShort: string; workShort: string; homeArea: string; workArea: string;
  /** 지역 검색용 시·도(서울·경기…)와 시·군·구 */
  homeSido: string; homeSgg: string; workSido: string; workSgg: string;
};

const SIDO: [RegExp, string][] = [
  [/^서울/, "서울"], [/^부산/, "부산"], [/^대구/, "대구"], [/^인천/, "인천"], [/^광주/, "광주"], [/^대전/, "대전"], [/^울산/, "울산"], [/^세종/, "세종"],
  [/^경기/, "경기"], [/^강원/, "강원"], [/^(충북|충청북)/, "충북"], [/^(충남|충청남)/, "충남"], [/^(전북|전라북)/, "전북"], [/^(전남|전라남)/, "전남"],
  [/^(경북|경상북)/, "경북"], [/^(경남|경상남)/, "경남"], [/^제주/, "제주"],
];
/** 주소 글자에서 시·도(짧은 이름)와 시·군·구("성남시 분당구"처럼 둘일 수 있음)를 뽑는다. 앱의 지역 글씨처럼 "경기 성남시 분당구". */
export function regionOf(addr: string): { sido: string; sgg: string; label: string } {
  const parts = addr.replace(/\s+/g, " ").trim().split(" ");
  let i = 0;
  let sido = "";
  const hit = SIDO.find(([re]) => re.test(parts[0] ?? ""));
  if (hit) {
    sido = hit[1];
    i = 1;
  }
  const sgg: string[] = [];
  while (i < parts.length - 1 && sgg.length < 2 && /(시|군|구)$/.test(parts[i])) sgg.push(parts[i++]);
  return { sido, sgg: sgg.join(" "), label: [sido, ...sgg].join(" ") };
}
/** posts.origin_area("서울 마포구 공덕동")에서 시·도와 시·군·구 */
function regionOfArea(area: string, name: string) {
  if (!area) return regionOf(name);
  const r = regionOf(area);
  return { ...r, label: area };
}

/** 주소 비교용: 띄어쓰기·'지하'를 뺀 글자 */
export const addrKey = (a: string) => a.replace(/지하/g, "").replace(/[\s,()]/g, "");
export const sameAddr = (a: string, b: string) => !!a && !!b && addrKey(a) === addrKey(b);

function view(home: string, work: string) {
  const h = regionOf(home);
  const w = regionOf(work);
  return {
    homeShort: shortPlace(home), workShort: work ? shortPlace(work) : "", homeArea: h.label, workArea: work ? w.label : "",
    homeSido: h.sido, homeSgg: h.sgg, workSido: work ? w.sido : "", workSgg: work ? w.sgg : "",
  };
}
function viewPost(origin: string, dest: string, oa: string, da: string) {
  const h = regionOfArea(oa, origin);
  const w = regionOfArea(da, dest);
  return { homeShort: origin, workShort: dest, homeArea: oa, workArea: da, homeSido: h.sido, homeSgg: h.sgg, workSido: w.sido, workSgg: w.sgg };
}

/** 매칭 대상 전체(워프 정기카풀 + 모두의카풀 진행 중 정기카풀 글) */
export async function allPoints(): Promise<PoolPoint[]> {
  const sql = db();
  const [w, p] = await Promise.all([
    sql`select w.*, l.matched_user, u.name, (u.id is not null and u.withdrawn_at is null and (not coalesce(u.pw_reset_required, false) or u.last_seen > now() - interval '30 days')) as live
        from warp_pools w
        left join legacy_members l on upper(l.warp_id) = upper(w.warp_id)
        left join users u on u.id = l.matched_user`,
    sql`select p.id, p.role, p.origin, p.dest, p.origin_area, p.dest_area, p.origin_lat, p.origin_lng, p.dest_lat, p.dest_lng, p.time_go, p.time_back, p.user_id, u.name, u.member_code
        from posts p join users u on u.id = p.user_id
        where p.regular and p.status <> 'closed' and not coalesce(p.demo, false) and not u.test and u.withdrawn_at is null
          and not exists (select 1 from warp_pools wp where wp.post_id = p.id)`,
  ]);
  const n = (v: unknown) => (v == null ? null : Number(v));
  return [
    ...w.map((x) => ({
      kind: "warp" as const, ref: String(x.code), role: (x.role === "driver" ? "driver" : "rider") as "driver" | "rider",
      home: String(x.home), work: String(x.work), homeLat: n(x.home_lat), homeLng: n(x.home_lng), workLat: n(x.work_lat), workLng: n(x.work_lng),
      timeGo: String(x.time_go ?? ""), timeBack: String(x.time_back ?? ""), warpId: String(x.warp_id), userId: x.matched_user ? String(x.matched_user) : null,
      name: String(x.name ?? ""), active: x.active === true, live: x.live === true, badAddr: sameAddr(String(x.home), String(x.work)),
      ...view(String(x.home), String(x.work)),
    })),
    ...p.map((x) => ({
      kind: "post" as const, ref: String(x.id), role: (x.role === "driver" ? "driver" : "rider") as "driver" | "rider",
      home: String(x.origin), work: String(x.dest), homeLat: n(x.origin_lat), homeLng: n(x.origin_lng), workLat: n(x.dest_lat), workLng: n(x.dest_lng),
      timeGo: String(x.time_go ?? ""), timeBack: String(x.time_back ?? ""), warpId: String(x.member_code ?? ""), userId: String(x.user_id),
      name: String(x.name ?? ""), active: true, live: true, badAddr: false,
      ...viewPost(String(x.origin), String(x.dest), String(x.origin_area ?? ""), String(x.dest_area ?? "")),
    })),
  ];
}

/** 기준 한 건의 후보: 자택끼리·회사끼리 모두 반경 안. 가까운 순(두 거리 합). 시간은 보지 않는다. */
export function candidatesFor(me: PoolPoint, all: PoolPoint[], radiusKm: number, opposite: boolean) {
  if (me.homeLat == null || me.homeLng == null) return [];
  const out: (PoolPoint & { homeKm: number; workKm: number })[] = [];
  for (const o of all) {
    if (o.kind === me.kind && o.ref === me.ref) continue;
    if (me.userId && o.userId === me.userId) continue;
    if (!o.active || o.badAddr || o.homeLat == null || o.homeLng == null) continue;
    if (opposite && o.role === me.role) continue;
    const homeKm = km(me.homeLat, me.homeLng, o.homeLat, o.homeLng);
    // 회사 주소가 없는 글(워프에 주소 하나만 적은 글)은 자택만 비교한다
    const both = me.workLat != null && me.workLng != null && o.workLat != null && o.workLng != null;
    const workKm = both ? km(me.workLat as number, me.workLng as number, o.workLat as number, o.workLng as number) : -1;
    if (homeKm <= radiusKm && workKm <= radiusKm) out.push({ ...o, homeKm: Math.round(homeKm * 10) / 10, workKm: workKm < 0 ? -1 : Math.round(workKm * 10) / 10 });
  }
  const score = (x: { homeKm: number; workKm: number }) => x.homeKm + (x.workKm < 0 ? radiusKm : x.workKm);
  return out.sort((a, b) => score(a) - score(b)).slice(0, 50);
}

export type PairMember = PoolPoint & {
  homeKm: number; workKm: number; sumKm: number; goDiff: number | null; backDiff: number | null; detourKm: number | null;
  /** 거리 점수(%): 출발지 거리+도착지 거리 합으로 */
  distPct: number;
  /** 경로 일치율(%): 탑승자가 가는 길 중 운전자 길과 겹치는 비율(옆으로 떨어진 만큼 깎음). 위치가 모자라면 null */
  routePct: number | null;
  /** 종합 가능성(%) = 거리 점수 50% + 경로 일치율 50%(경로를 못 재면 거리 점수만). 시간은 넣지 않는다. */
  chance: number;
  /** 집·회사는 반경 밖이지만 운전자 가는 길 위(돌아가는 거리가 반경 안)라 들어온 후보 */
  onRoute: boolean;
};
export type PairGroup = { driver: PoolPoint; riders: PairMember[]; best: number };
export type Pair = { driver: PoolPoint; rider: PairMember };
export type PairSort = "score" | "sum" | "detour" | "route" | "time";

const mins = (t: string) => (/^\d{1,2}:\d{2}$/.test(t) ? Number(t.split(":")[0]) * 60 + Number(t.split(":")[1]) : null);
/** 두 시각의 차(분). 하나라도 비어 있으면 null. 자정을 넘는 차는 짧은 쪽으로 잰다. */
function timeDiff(a: string, b: string) {
  const x = mins(a);
  const y = mins(b);
  if (x == null || y == null) return null;
  const d = Math.abs(x - y);
  return Math.min(d, 1440 - d);
}




/**
 * 운전자 한 명과 탑승자 한 명. 후보 = 출발지·도착지가 모두 반경 안이거나, 돌아가는 거리가 반경 안(가는 길 위)인 쌍.
 * 도착지가 없는 글은 출발지 거리만으로(합에는 출발지 거리를 두 번 센다).
 */
function measure(d: PoolPoint, r: PoolPoint, radiusKm: number): PairMember | null {
  if (d.userId && r.userId === d.userId) return null;
  const homeKm = km(d.homeLat as number, d.homeLng as number, r.homeLat as number, r.homeLng as number);
  const both = d.workLat != null && d.workLng != null && r.workLat != null && r.workLng != null;
  const workKm = both ? km(d.workLat as number, d.workLng as number, r.workLat as number, r.workLng as number) : -1;
  const near = homeKm <= radiusKm && workKm <= radiusKm;
  if (!near && homeKm > radiusKm * 6) return null; // 너무 먼 쌍은 계산하지 않는다
  const detourKm = both ? detourOf(d, r) : null;
  if (!near && (detourKm == null || detourKm > radiusKm)) return null;
  const sum = homeKm + (workKm < 0 ? homeKm : workKm);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  // 거리 점수: 합이 0이면 100, 둘 다 반경 끝(합 = 2×반경)이면 0. 가는 길 위 후보는 돌아가는 거리로 대신 잰다.
  const distRaw = near ? 1 - sum / (2 * radiusKm) : 1 - (detourKm as number) / radiusKm;
  const distPct = Math.max(1, Math.round(100 * distRaw));
  const rm = routeMatch(d, r, radiusKm);
  const routePct = rm == null ? null : Math.round(100 * rm);
  const chance = Math.max(1, routePct == null ? distPct : Math.round((distPct + routePct) / 2));
  return {
    ...r, homeKm: r1(homeKm), workKm: workKm < 0 ? -1 : r1(workKm), sumKm: r1(sum), detourKm,
    goDiff: timeDiff(d.timeGo, r.timeGo), backDiff: timeDiff(d.timeBack, r.timeBack), distPct, routePct, chance, onRoute: !near,
  };
}
const usable = (p: PoolPoint) => p.active && !p.badAddr && p.homeLat != null && p.homeLng != null;

/** 정렬 기준값(작을수록 앞) */
function sortKey(m: PairMember, sort: PairSort): number {
  switch (sort) {
    case "sum": return m.sumKm;
    case "detour": return m.detourKm ?? 999;
    case "route": return -(m.routePct ?? -1) * 1000 - m.chance;
    case "time": return (m.goDiff ?? 9999) * 1000 + (m.backDiff ?? 999);
    default: return -m.chance * 1000 + m.sumKm;
  }
}

export type RegionFilter = { from?: string; fromGu?: string; to?: string; toGu?: string };
const inRegion = (sido: string, sgg: string, want?: string, gu?: string) => (!want || sido === want) && (!gu || sgg.includes(gu));
/** 지역 조건: 출발 지역은 집, 도착 지역은 회사 기준. 운전자·탑승자 둘 중 한 명이라도 맞으면 보여 준다. */
function pairInRegion(d: PoolPoint, r: PoolPoint, f: RegionFilter) {
  const ok = (p: PoolPoint) => inRegion(p.homeSido, p.homeSgg, f.from, f.fromGu) && inRegion(p.workSido, p.workSgg, f.to, f.toGu);
  return ok(d) || ok(r);
}
const hasRegion = (f: RegionFilter) => !!(f.from || f.fromGu || f.to || f.toGu);

function allPairs(all: PoolPoint[], radiusKm: number, f: RegionFilter) {
  const drivers = all.filter((p) => usable(p) && p.role === "driver");
  const riders = all.filter((p) => usable(p) && p.role === "rider");
  const out: Pair[] = [];
  const reg = hasRegion(f);
  for (const d of drivers) for (const r of riders) {
    if (reg && !pairInRegion(d, r, f)) continue;
    const m = measure(d, r, radiusKm);
    if (m) out.push({ driver: d, rider: m });
  }
  return out;
}

/**
 * 매칭 묶음: 운전자마다 고른 기준으로 가장 좋은 탑승자 1~2명, 묶음은 그 첫 탑승자 기준 순.
 * 위치가 있는 사용 중 글만, 같은 계정끼리는 제외. 시간은 점수에 넣지 않고 차이만 함께 돌려준다.
 */
export function pairGroups(all: PoolPoint[], radiusKm: number, perDriver = 2, sort: PairSort = "score", f: RegionFilter = {}, limit = 150): PairGroup[] {
  const by = new Map<string, { driver: PoolPoint; list: PairMember[] }>();
  for (const p of allPairs(all, radiusKm, f)) {
    const k = `${p.driver.kind}:${p.driver.ref}`;
    const g = by.get(k);
    if (g) g.list.push(p.rider);
    else by.set(k, { driver: p.driver, list: [p.rider] });
  }
  const groups: PairGroup[] = [];
  for (const { driver, list } of by.values()) {
    list.sort((a, b) => sortKey(a, sort) - sortKey(b, sort));
    const top = list.slice(0, perDriver);
    groups.push({ driver, riders: top, best: top[0].chance });
  }
  return groups.sort((a, b) => sortKey(a.riders[0], sort) - sortKey(b.riders[0], sort)).slice(0, limit);
}

/** 전체 쌍: 후보가 되는 모든 운전자·탑승자 쌍을 고른 기준으로. */
export function pairList(all: PoolPoint[], radiusKm: number, sort: PairSort = "score", f: RegionFilter = {}, limit = 500): Pair[] {
  return allPairs(all, radiusKm, f).sort((a, b) => sortKey(a.rider, sort) - sortKey(b.rider, sort)).slice(0, limit);
}

/** 지역 고르는 칸에 보여 줄 인원: 사용 중·위치 있는 글의 집(출발)·회사(도착) 시·도별, 시·군·구별 */
export function regionCounts(all: PoolPoint[]) {
  const from: Record<string, Record<string, number>> = {};
  const to: Record<string, Record<string, number>> = {};
  const add = (m: Record<string, Record<string, number>>, sido: string, sgg: string) => {
    if (!sido) return;
    m[sido] ??= { "": 0 };
    m[sido][""] += 1;
    if (sgg) m[sido][sgg] = (m[sido][sgg] ?? 0) + 1;
  };
  for (const p of all) {
    if (!usable(p)) continue;
    add(from, p.homeSido, p.homeSgg);
    add(to, p.workSido, p.workSgg);
  }
  return { from, to };
}

export type Workplace = { place: string; n: number; drivers: number; riders: number; members: PoolPoint[] };

/** 같은 회사 묶음: 사용 중 워프 글을 회사 주소(띄어쓰기·'지하' 무시)가 같은 것끼리. 많은 순. */
export function workplaces(all: PoolPoint[], min = 2): Workplace[] {
  const map = new Map<string, PoolPoint[]>();
  for (const p of all) {
    if (p.kind !== "warp" || !p.active || p.badAddr || !p.work) continue;
    const k = addrKey(p.work);
    const list = map.get(k);
    if (list) list.push(p);
    else map.set(k, [p]);
  }
  const out: Workplace[] = [];
  for (const list of map.values()) {
    if (list.length < min) continue;
    const drivers = list.filter((x) => x.role === "driver").length;
    list.sort((a, b) => (a.role === b.role ? Number(b.live) - Number(a.live) : a.role === "driver" ? -1 : 1));
    out.push({ place: list[0].work, n: list.length, drivers, riders: list.length - drivers, members: list });
  }
  return out.sort((a, b) => b.n - a.n || a.drivers - b.drivers);
}

/** 지금 글 표시 방식에 맞춘 짧은 장소 이름: 시·도와 시·군·구를 빼고 읍·면·도로명만("서울 송파구 송파대로 345" → "송파대로 345"). 지역 글씨는 위치로 따로 붙는다. */
export function shortPlace(addr: string): string {
  const parts = addr.replace(/\s*지하\s+/g, " ").replace(/\s+/g, " ").trim().split(" ");
  let i = 0;
  if (parts.length > 2 && /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)|(도|특별시|광역시|특별자치시|통합특별시)$/.test(parts[0])) i = 1;
  while (i < parts.length - 2 && /(시|군|구)$/.test(parts[i])) i += 1;
  return parts.slice(i).join(" ").slice(0, 60) || addr.slice(0, 60);
}

/**
 * 관리자가 고른 워프 정기카풀만 정기카풀 글로 올린다(2026-10-31 사용자 지시: 자동 이전 대신 골라서 등록).
 * 계정이 이어진 회원 · 사용 중 · 출발·도착 주소와 위치가 모두 있는 글만. 이미 올린 것은 건너뛴다.
 */
export async function publishWarpPools(codes: string[], cost: "free" | "fixed", price: number) {
  const sql = db();
  const rows = await sql`select w.*, l.matched_user, l.email_norm, l.nickname, l.name as warp_name, u.withdrawn_at, u.blocked from warp_pools w
      left join legacy_members l on upper(l.warp_id) = upper(w.warp_id) and w.warp_id <> ''
      left join users u on u.id = l.matched_user
      where w.code = any(${codes}::text[])`;
  const out = { posted: 0, accounts: 0, skipped: [] as { code: string; why: string }[] };
  for (const w of rows) {
    const code = String(w.code);
    const why = w.post_id ? "이미 올림"
      : !w.matched_user && !String(w.email_norm ?? "").trim() && !String(w.warp_id ?? "").trim() ? "이메일·고유번호 없음(계정을 만들 수 없음)"
      : w.withdrawn_at || w.blocked ? "탈퇴·정지 회원"
      : !w.active ? "워프에서 미사용"
      : !String(w.work) ? "목적지(회사) 주소 없음"
      : sameAddr(String(w.home), String(w.work)) ? "출발·도착 주소 같음(주소 확인 필요)"
      : w.home_lat == null || w.work_lat == null ? "위치를 아직 못 찾음" : "";
    if (why) {
      // 이메일이 없는 최근 가입자 등 계정을 아직 못 만드는 글은 대기열에 둔다(30일 보관). 명단 업로드 때 다시 시도한다.
      if (why.startsWith("이메일·고유번호 없음")) await sql`update warp_pools set wait_since = coalesce(wait_since, now()) where code = ${code}`;
      out.skipped.push({ code, why });
      continue;
    }
    // 계정이 없으면 고유코드 고객에게 만든다(신워프 명단과 같은 방식: 비밀번호는 아무도 모르는 값, 회원이 비밀번호 찾기로 정함)
    let userId = w.matched_user ? String(w.matched_user) : "";
    if (!userId && !String(w.email_norm ?? "").trim()) {
      // 명단에 메일이 없어도 고유번호가 있으면 '명단 대기 임시 계정'으로 먼저 올린다(2026-12-09 사용자 지시). 명단이 올라오면 reconcilePendingAccounts가 실제 회원에 이음
      const pa = await ensurePendingAccount(String(w.warp_id), String(w.nickname || w.warp_name || ""));
      if (!pa || pa.withdrawn_at || pa.blocked) {
        out.skipped.push({ code, why: pa ? "기존 계정이 탈퇴·정지 상태" : "고유번호 형식이 올바르지 않음" });
        continue;
      }
      userId = pa.id;
      out.accounts += 1;
    }
    if (!userId) {
      const email = String(w.email_norm).trim().toLowerCase();
      const ins = await sql`insert into users (email, pw, name, contact, contact_type, member_code, pw_reset_required, email_verified)
        values (${email}, ${`unset:${randomBytes(32).toString("hex")}`}, ${String(w.nickname || w.warp_name || "").slice(0, 40)}, '', '', ${code}, true, true)
        on conflict do nothing returning id`;
      let uid = ins[0]?.id ? String(ins[0].id) : "";
      if (!uid) {
        const ex = await sql`select id, withdrawn_at, blocked from users where lower(email) = ${email} limit 1`;
        if (!ex.length || ex[0].withdrawn_at || ex[0].blocked) {
          out.skipped.push({ code, why: "기존 계정이 탈퇴·정지 상태" });
          continue;
        }
        uid = String(ex[0].id);
      }
      // 명단의 matched_user는 건드리지 않는다(구워프 미가입자 메일 대상 판정에 쓰임). 다음 게시 때는 이메일로 같은 계정을 찾는다.
      userId = uid;
      out.accounts += 1;
    }
    const timeGo = String(w.time_go || "08:00");
    const days = "12345";
    const next = new Date(nextOccurrence(days, timeGo)).toISOString();
    const ins = await sql`
      insert into posts (user_id, role, kind, cost, price, origin, dest, depart_at, seats, note, origin_lat, origin_lng, dest_lat, dest_lng,
                         regular, days, time_go, time_back, tags, source, warp_code)
      values (${userId}, ${w.role === "driver" ? "driver" : "rider"}, 'commute', ${cost}, ${cost === "fixed" ? price : 0},
              ${shortPlace(String(w.home))}, ${shortPlace(String(w.work))}, ${next}, 1, '',
              ${w.home_lat}, ${w.home_lng}, ${w.work_lat}, ${w.work_lng}, true, ${days}, ${timeGo}, ${String(w.time_back ?? "")}, '{}'::text[],
              'warp', ${code})
      returning id`;
    await sql`update warp_pools set post_id = ${ins[0].id}, wait_since = null where code = ${code}`;
    out.posted += 1;
  }
  return out;
}

/**
 * 대기열(이메일 없어서 못 올린 워프 글)을 다시 올려 본다. 명단(legacy_members) 업로드·워프 목록 업로드 뒤에 부른다.
 * 이메일이 채워진 것만 올라가고, 나머지는 대기열에 그대로 남는다. 대기열 글은 무료로 올린다.
 */
export async function publishQueuedWarp() {
  const sql = db();
  const rows = await sql`select code from warp_pools where post_id is null and wait_since is not null limit 300`;
  if (!rows.length) return { tried: 0, posted: 0, accounts: 0 };
  const r = await publishWarpPools(rows.map((x) => String(x.code)), "free", 0);
  return { tried: rows.length, posted: r.posted, accounts: r.accounts };
}

/** 올린 글 내리기: 신청이 없으면 지우고, 있으면 마감으로 바꾼다. */
export async function unpublishWarpPools(codes: string[]) {
  const sql = db();
  const rows = await sql`select code, post_id from warp_pools where code = any(${codes}::text[]) and post_id is not null`;
  let removed = 0;
  let closed = 0;
  for (const r of rows) {
    const has = await sql`select 1 from requests where post_id = ${r.post_id} limit 1`;
    if (has.length) {
      await sql`update posts set status = 'closed' where id = ${r.post_id}`;
      closed += 1;
    } else {
      await sql`delete from posts where id = ${r.post_id}`;
      removed += 1;
    }
    await sql`update warp_pools set post_id = null where code = ${r.code}`;
  }
  return { removed, closed };
}

let geoJobTry = 0;
/**
 * 정기 매칭 위치를 저절로(2026-11-07 사용자 지시 "알아서 계속 돌아가게", "필요한 곳에 모두 카카오로").
 * GET /api/posts 응답 뒤(after)에 부른다. 인스턴스마다 3분에 한 번, 전체로도 3분에 한 번(settings warp_geo_job_at), 한 번에 25초.
 * 1) 아직 못 찾은 글 채우기 2) 시간이 남으면 예전에 무료 지도로 찾은 위치·못 찾은 위치를 카카오로 다시 찾기
 */
export async function maybeFillWarpGeo() {
  if (Date.now() - geoJobTry < 180_000) return;
  geoJobTry = Date.now();
  const sql = db();
  const claim = await sql`insert into settings (key, value) values ('warp_geo_job_at', ${String(Date.now())})
    on conflict (key) do update set value = excluded.value
    where settings.value::bigint < ${Date.now() - 170_000} returning value`;
  if (!claim.length) return;
  const start = Date.now();
  // 카카오가 켜진 뒤 한 번: 카풀 글 지역 글씨를 카카오(법정동) 기준으로 다시 계산하게 한다(fillPostAreas가 조금씩 채움)
  if (process.env.KAKAO_REST_KEY && kakaoOn()) {
    const once = await sql`insert into settings (key, value) values ('area_kakao_redo', ${new Date().toISOString()}) on conflict (key) do nothing returning key`;
    if (once.length) await sql`update posts set origin_area_key = null, dest_area_key = null where origin_area_key is not null or dest_area_key is not null`;
  }
  const wait = await sql`select 1 from warp_pools where geo_tried_at is null and (home_lat is null or (work_lat is null and work <> '')) limit 1`;
  if (wait.length) await fillWarpGeo(25_000);
  const left = 25_000 - (Date.now() - start);
  if (left > 5_000) await recheckWarpGeoKakao(left);
}

const cleanAddr = (addr: string) => addr.replace(/\s*지하\s*/g, " ").replace(/\s+/g, " ").trim();

/**
 * 카카오로 다시 찾기: 출처가 카카오가 아닌 좌표(예전 OSM·동 단위로 줄여 찾은 것)와 한 번 못 찾은 주소를 카카오 주소 검색으로 다시 찾는다.
 * 찾으면 좌표를 바꾸고 출처 kakao, 못 찾으면 원래 좌표를 그대로 둔다. 글마다 한 번(geo_rechk_at). 카카오가 꺼져 있으면 하지 않는다.
 */
export async function recheckWarpGeoKakao(budgetMs = 20_000): Promise<{ checked: number; improved: number }> {
  if (!process.env.KAKAO_REST_KEY || !kakaoOn()) return { checked: 0, improved: 0 };
  const sql = db();
  const start = Date.now();
  let checked = 0;
  let improved = 0;
  while (Date.now() - start < budgetMs - 4000 && kakaoOn()) {
    const rows = await sql`select code, home, work, home_src, work_src, home_lat, work_lat from warp_pools
      where geo_rechk_at is null and geo_tried_at is not null
        and ((home <> '' and (home_lat is null or coalesce(home_src, '') <> 'kakao'))
          or (work <> '' and (work_lat is null or coalesce(work_src, '') <> 'kakao')))
      order by reg_date desc, code limit 8`;
    if (!rows.length) break;
    await Promise.all(rows.map(async (x) => {
      const needH = !!String(x.home) && (x.home_lat == null || x.home_src !== "kakao");
      const needW = !!String(x.work) && (x.work_lat == null || x.work_src !== "kakao");
      const h = needH ? await kakaoAddress(cleanAddr(String(x.home))).catch(() => null) : null;
      const w = needW ? (String(x.work) === String(x.home) && h ? h : await kakaoAddress(cleanAddr(String(x.work))).catch(() => null)) : null;
      if (!kakaoOn()) return; // 도중에 카카오가 막히면 표시하지 않고 다음에 다시
      await sql`update warp_pools set geo_rechk_at = now(),
          home_lat = coalesce(${h?.lat ?? null}, home_lat), home_lng = coalesce(${h?.lng ?? null}, home_lng),
          home_src = case when ${h ? "kakao" : null}::text is not null then 'kakao' else home_src end,
          work_lat = coalesce(${w?.lat ?? null}, work_lat), work_lng = coalesce(${w?.lng ?? null}, work_lng),
          work_src = case when ${w ? "kakao" : null}::text is not null then 'kakao' else work_src end
        where code = ${x.code}`;
      checked += 1;
      if (h || w) improved += 1;
    }));
  }
  return { checked, improved };
}
