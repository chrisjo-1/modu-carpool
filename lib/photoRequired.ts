/** 프로필 사진이 없을 때 안내(서버 응답과 화면이 같은 문장을 쓰도록 여기 둔다. 화면에서도 import하므로 DB 코드를 넣지 않는다). */
export const PHOTO_REQUIRED = "카풀을 올리거나 신청·호출하려면 프로필 사진을 먼저 등록해 주세요. 본인 사진이 원칙이며, AI로 보정한 사진이나 얼굴이 나오지 않는 전신 사진도 가능해요.";
/** 프로필 사진·연락 방법 둘 다 필수(2027-01-01 사용자 지시). 서버는 { error: PROFILE_REQUIRED, need: "profile" }로 돌려주고 화면(api())이 등록 창을 띄운다. */
export const PROFILE_REQUIRED = "프로필 사진과 연락 방법을 먼저 등록해 주세요.";
export const needProfileBody = { error: PROFILE_REQUIRED, need: "profile" };
