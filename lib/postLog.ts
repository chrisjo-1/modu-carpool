import { db } from "./server";

/** 글을 지우기 전에 요약을 남긴다(관리자 '최근 카풀 글'에 삭제됨으로 표시). by: owner 본인 · admin 관리자. 실패해도 삭제는 막지 않는다. */
export async function logPostDeletion(postId: string, by: "owner" | "admin"): Promise<void> {
  try {
    await db()`insert into post_deletions (post_id, user_id, origin, dest, role, regular, days, time_go, depart_at, post_created_at, by)
      select p.id, p.user_id, p.origin, p.dest, p.role, p.regular, coalesce(p.days, ''), coalesce(p.time_go, ''), p.depart_at, p.created_at, ${by} from posts p where p.id = ${postId}`;
  } catch (e) {
    console.error("[post-log]", e);
  }
}
