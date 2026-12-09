import { isPhoneBlocked, blockedPhones } from "@/lib/contactBlock";
import { ensureAccount, makeLink } from "@/lib/kakao";
import {
  PHONE_BATCH_MAX, PHONE_DAILY_CAP, PHONE_SMS_TEXT, phoneSmsConfig, phoneSmsList, smsQuietNow, solapiSms, todayApiSent,
  type PhoneGroup,
} from "@/lib/phoneSms";
import { body, clientIp, db, ensureSchema, fail, hasDb, isAdmin, json } from "@/lib/server";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const VALID = /^01[0-9]{8,9}$/;

/**
 * 관리자 '휴대폰 번호' 탭(lib/phoneSms.ts, 2026-12-09 사용자 지시).
 * GET ?group=bounce|unread|opened&sms=no|sent|excluded|failed&phone=ok|no&q=&page= → 묶음별 인원·요약 + 명단(번호는 끝 4자리만) + 발송 설정 상태.
 * POST {action:'reveal', warpId} → 번호 보기(phone_view_log kind 'phonesms').
 * POST {action:'prepare', warpId, again?} → 문자 앱으로 보낼 번호·회원별 링크(/s/코드, 14일)·'보냄' 기록(channel app). 이미 보냈으면 409.
 * POST {action:'unmark'|'exclude', warpId, on?} → 보냄 기록 지우기 / 문자 제외 켜기·끄기.
 * POST {action:'send', warpIds[], text} → 솔라피 문자 자동 발송(키·발신번호가 있을 때만, 한 번에 50명, 하루 300명, 밤 9시~아침 8시 금지).
 * POST {action:'test', to, text} → 입력한 번호로 시험 발송 1건(기록 없음).
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  if (!hasDb()) return json({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    await ensureSchema();
    const p = new URL(req.url).searchParams;
    const group = ["bounce", "unread", "opened"].includes(p.get("group") ?? "") ? (p.get("group") as PhoneGroup) : "";
    const sms = ["no", "sent", "excluded", "failed"].includes(p.get("sms") ?? "") ? (p.get("sms") as "no" | "sent" | "excluded" | "failed") : "";
    const phone = p.get("phone") === "ok" ? "ok" : p.get("phone") === "no" ? "no" : "";
    const page = Math.min(2000, Math.max(0, Number(p.get("page")) || 0));
    const q = String(p.get("q") ?? "").slice(0, 20);
    const cfg = phoneSmsConfig();
    return json({
      ...(await phoneSmsList({ group, sms, phone, q, page })),
      text: PHONE_SMS_TEXT,
      config: { ...cfg, quiet: smsQuietNow(), todaySent: await todayApiSent(), dailyCap: PHONE_DAILY_CAP, batchMax: PHONE_BATCH_MAX },
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return json({ error: "관리자 로그인이 필요합니다." }, 401);
  try {
    await ensureSchema();
    const b = await body(req);
    const action = String(b.action ?? "");
    const sql = db();

    if (action === "test") {
      const to = digits(b.to);
      const text = String(b.text ?? "").slice(0, 900);
      if (!VALID.test(to)) return json({ error: "휴대폰 번호를 확인해 주세요." }, 400);
      if (await isPhoneBlocked(to)) return json({ error: "연락 금지로 지정된 번호예요." }, 403);
      if (!phoneSmsConfig().ready) return json({ error: "솔라피 키·발신번호가 없어 시험 발송을 할 수 없어요." }, 400);
      const r = await solapiSms([{ to, text: text.replace("{링크}", `${SITE_URL}/s/TEST0000`) }]);
      const failed = r.failed.get(to);
      if (!r.ok || failed) return json({ error: r.error || failed || "발송하지 못했어요." }, 502);
      return json({ ok: true });
    }

    if (action === "send") {
      const cfg = phoneSmsConfig();
      if (!cfg.ready) return json({ error: "솔라피 키·발신번호가 아직 없어 자동 발송은 꺼져 있어요. 지금은 [문자 앱 열기]로 보내 주세요." }, 400);
      if (smsQuietNow()) return json({ error: "밤 9시~아침 8시에는 문자를 보내지 않아요. 아침 8시 뒤에 보내 주세요." }, 400);
      const template = String(b.text ?? PHONE_SMS_TEXT).slice(0, 900);
      if (!template.includes("{링크}")) return json({ error: "문구에 {링크} 자리가 있어야 해요." }, 400);
      const ids = [...new Set((Array.isArray(b.warpIds) ? b.warpIds : []).map((x: unknown) => String(x).trim()).filter(Boolean))].slice(0, PHONE_BATCH_MAX);
      if (!ids.length) return json({ error: "보낼 회원을 골라 주세요." }, 400);
      const room = PHONE_DAILY_CAP - (await todayApiSent());
      if (room <= 0) return json({ error: `오늘 자동 발송 한도(${PHONE_DAILY_CAP}명)를 다 썼어요. 내일 이어서 보내 주세요.` }, 429);
      const pick = ids.slice(0, room);
      const legacy = await sql`select warp_id, phone_norm, withdrawn from legacy_members where warp_id = any(${pick}::text[])`;
      const prev = new Map((await sql`select warp_id, status from phone_sms where warp_id = any(${pick}::text[])`).map((x) => [String(x.warp_id), String(x.status)]));
      const blocked = await blockedPhones();
      const skipped: { warpId: string; why: string }[] = [];
      const seen = new Set<string>();
      const out: { to: string; text: string; warpId: string; userId: string }[] = [];
      for (const l of legacy) {
        const warpId = String(l.warp_id);
        const phone = digits(l.phone_norm);
        const st = prev.get(warpId);
        if (l.withdrawn) { skipped.push({ warpId, why: "탈퇴 회원" }); continue; }
        if (st === "sent") { skipped.push({ warpId, why: "이미 보냄" }); continue; }
        if (st === "excluded") { skipped.push({ warpId, why: "문자 제외" }); continue; }
        if (!VALID.test(phone)) { skipped.push({ warpId, why: "번호 없음·형식 오류" }); continue; }
        if (blocked.has(phone)) { skipped.push({ warpId, why: "연락 금지 번호" }); continue; }
        if (seen.has(phone)) { skipped.push({ warpId, why: "같은 번호 중복" }); continue; }
        const twin = await sql`select 1 from phone_sms p join legacy_members l2 on l2.warp_id = p.warp_id where p.status = 'sent' and l2.phone_norm = ${String(l.phone_norm)} limit 1`;
        if (twin.length) { skipped.push({ warpId, why: "같은 번호로 이미 보냄" }); continue; }
        const acc = await ensureAccount(warpId);
        if (!acc) { skipped.push({ warpId, why: "계정을 만들 수 없음(메일 없음·정지)" }); continue; }
        seen.add(phone);
        const link = await makeLink(acc.userId, warpId, "phone-sms", "");
        out.push({ to: phone, text: template.replace("{링크}", link), warpId, userId: acc.userId });
      }
      if (!out.length) return json({ ok: true, sent: 0, failed: 0, skipped });
      const r = await solapiSms(out.map((m) => ({ to: m.to, text: m.text })));
      if (!r.ok) return json({ error: `솔라피 오류: ${r.error}`, skipped }, 502);
      let sent = 0;
      for (const m of out) {
        const f = r.failed.get(m.to);
        await sql`insert into phone_sms (warp_id, status, channel, error, provider_id, sent_at, updated_at)
          values (${m.warpId}, ${f ? "failed" : "sent"}, 'api', ${f ?? ""}, ${r.groupId}, ${f ? null : new Date().toISOString()}, now())
          on conflict (warp_id) do update set status = excluded.status, channel = 'api', error = excluded.error, provider_id = excluded.provider_id,
            sent_at = excluded.sent_at, updated_at = now()`;
        if (!f) sent += 1;
      }
      await sql`insert into phone_view_log (kind, ref, ip) values ('phonesms-send', ${`${out.length}건`}, ${clientIp(req)})`;
      return json({ ok: true, sent, failed: out.length - sent, skipped, todaySent: await todayApiSent() });
    }

    const warpId = String(b.warpId ?? "").trim();
    if (!warpId) return json({ error: "고유번호가 없어요." }, 400);

    if (action === "unmark") {
      await sql`delete from phone_sms where warp_id = ${warpId} and status <> 'excluded'`;
      return json({ ok: true });
    }
    if (action === "exclude") {
      if (b.on === false) await sql`delete from phone_sms where warp_id = ${warpId} and status = 'excluded'`;
      else
        await sql`insert into phone_sms (warp_id, status, channel, updated_at) values (${warpId}, 'excluded', '', now())
          on conflict (warp_id) do update set status = 'excluded', updated_at = now()`;
      return json({ ok: true });
    }

    const l = (await sql`select warp_id, phone_norm, withdrawn from legacy_members where warp_id = ${warpId}`)[0];
    if (!l || l.withdrawn) return json({ error: "탈퇴했거나 명단에 없는 회원이에요." }, 400);
    const phone = digits(l.phone_norm);
    if (!VALID.test(phone)) return json({ error: "휴대폰 번호가 없거나 형식이 맞지 않아요." }, 400);
    if (await isPhoneBlocked(phone)) return json({ error: "연락 금지 번호예요." }, 403);

    if (action === "reveal") {
      await sql`insert into phone_view_log (kind, ref, ip) values ('phonesms', ${warpId}, ${clientIp(req)})`;
      return json({ ok: true, phone });
    }

    if (action === "prepare") {
      const prev = (await sql`select status, sent_at from phone_sms where warp_id = ${warpId}`)[0];
      if (prev?.status === "excluded") return json({ error: "문자 제외로 표시된 회원이에요. 제외를 풀고 보내 주세요." }, 400);
      if (prev?.status === "sent" && !b.again) return json({ error: "이미 보낸 회원이에요.", sentAt: prev.sent_at ? new Date(prev.sent_at as string).toISOString() : null }, 409);
      const acc = await ensureAccount(warpId);
      if (!acc) return json({ error: "계정을 준비하지 못했어요(메일 주소가 없거나 정지·탈퇴 계정)." }, 400);
      const link = await makeLink(acc.userId, warpId, "phone-sms", "");
      const code = link.split("/s/")[1] ?? "";
      await sql`insert into phone_sms (warp_id, status, channel, link_code, sent_at, updated_at) values (${warpId}, 'sent', 'app', ${code}, now(), now())
        on conflict (warp_id) do update set status = 'sent', channel = 'app', link_code = excluded.link_code, error = '', sent_at = now(), updated_at = now()`;
      await sql`insert into phone_view_log (kind, ref, ip) values ('phonesms', ${warpId}, ${clientIp(req)})`;
      return json({ ok: true, phone, link, sentAt: new Date().toISOString() });
    }

    return json({ error: "잘못된 요청입니다." }, 400);
  } catch (e) {
    return fail(e);
  }
}
