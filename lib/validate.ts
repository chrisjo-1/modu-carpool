import { z } from "zod";

/** 요청 본문 검증 공용 도구(2026-12-18). 스키마에 맞으면 값을, 아니면 null 을 돌려준다. 이 파일은 서버에서만 쓴다. */
export { z };

/** 기존 isUuid 와 같은 규칙(버전 숫자를 따지지 않음). */
export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export function parseBody<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> | null {
  const r = schema.safeParse(data);
  return r.success ? r.data : null;
}
