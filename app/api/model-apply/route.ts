import { deliver } from "@/lib/mail";
import { SITE_URL } from "@/lib/site";
import { body, clientIp, db, ensureSchema, fail, hasDb, json, overLimit, recordAttempt } from "@/lib/server";

export const dynamic = "force-dynamic";

/** 공식 모델 지원서 접수(로그인 없이). 같은 접속처 하루 3번, 사진 최대 3장(브라우저에서 줄여 보냄). 접수되면 ADMIN_EMAILS로 알림. */
export async function POST(req: Request) {
  if (!hasDb()) return json({ error: "지금은 접수할 수 없어요." }, 503);
  try {
    await ensureSchema();
    const b = await body(req);
    const ip = clientIp(req);
    if (await overLimit("model-apply", ip, 3, 1440)) return json({ error: "오늘은 더 접수할 수 없어요. 내일 다시 시도해 주세요." }, 429);
    const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
    const name = s(b.name, 40), contact = s(b.contact, 120);
    if (!name || !contact) return json({ error: "이름과 연락처를 적어 주세요." }, 400);
    if (b.agree !== true) return json({ error: "개인정보 수집·이용에 동의해 주세요." }, 400);
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 3).map((p) => String(p)).filter((p) => /^data:image\/(jpeg|png|webp);base64,/.test(p) && p.length < 700_000);
    const link = s(b.link, 300);
    if (link && !/^https?:\/\//i.test(link)) return json({ error: "포트폴리오 링크는 http(s)://로 시작해 주세요." }, 400);
    await recordAttempt("model-apply", ip);
    const r = await db()`insert into model_applications (name, age_group, contact, career, link, intro, photos, ip)
      values (${name}, ${s(b.ageGroup, 20)}, ${contact}, ${s(b.career, 20)}, ${link}, ${s(b.intro, 1500)}, ${JSON.stringify(photos)}::jsonb, ${ip}) returning id`;
    const to = (process.env.ADMIN_EMAILS ?? "").split(",").map((v) => v.trim()).filter(Boolean);
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
    for (const addr of to) {
      await deliver({ kind: "model-apply-admin", category: "transactional", to: addr, subject: `[모델 지원] ${name}님이 지원했어요`,
        html: `<p>공식 모델 지원서가 접수됐어요.</p><p>${esc(name)} · ${esc(s(b.career, 20))}</p><p><a href="${SITE_URL}/admin">관리자 > 소통 > 모델 지원</a>에서 확인하세요.</p>`,
        text: `모델 지원서 접수: ${name}\n${SITE_URL}/admin` }).catch(() => false);
    }
    return json({ ok: true, id: String(r[0].id) });
  } catch (e) {
    return fail(e);
  }
}
