import { OG_BASE } from "@/lib/ogMeta";
import type { Metadata } from "next";
import DocView from "@/components/DocView";
import { hasDb, ensureSchema } from "@/lib/server";
import { DEFAULT_DOCS, DOC_TITLE, getDoc, type DocKey } from "@/lib/terms";

export const docMeta = (k: DocKey): Metadata => ({
  title: DOC_TITLE[k],
  description: k === "terms" ? "모두의카풀 서비스 이용 조건, 회원의 권리와 의무, 크레딧과 책임의 한계를 안내합니다." : "모두의카풀이 수집하는 개인정보 항목과 이용 목적, 보유 기간, 처리 위탁과 회원의 권리를 안내합니다.",
  alternates: { canonical: `/${k}` },
  openGraph: { ...OG_BASE, title: `${DOC_TITLE[k]} | 모두의카풀`, url: `/${k}` },
});

/** /terms, /privacy 공용 화면 */
export default async function DocPage({ k }: { k: DocKey }) {
  let body = DEFAULT_DOCS[k];
  if (hasDb()) {
    try {
      await ensureSchema();
      body = (await getDoc(k)).body;
    } catch {
      /* DB 오류 시 초안 표시 */
    }
  }
  const other: DocKey = k === "terms" ? "privacy" : "terms";
  return (
    <main data-block-id={k === "terms" ? "S202" : "S203"} data-block-name={DOC_TITLE[k]} className="mx-auto max-w-2xl bg-white px-5 pb-16 pt-6">
      <nav className="mb-6 flex items-center justify-between text-[14px]">
        <a href="/" className="font-semibold text-accent">← 모두의카풀</a>
        <a href={`/${other}`} className="text-sub underline">{DOC_TITLE[other]}</a>
      </nav>
      <DocView body={body} />
    </main>
  );
}
