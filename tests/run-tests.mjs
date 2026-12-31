import assert from "node:assert/strict";
import { createServer } from "node:http";
import { access, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import vm from "node:vm";

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const routes = [
  "splash",
  "onboarding",
  "onb-1",
  "onb-2",
  "onb-3",
  "login",
  "email-auth",
  "nickname",
  "profile-image",
  "profile-basic",
  "prof-1",
  "prof-2",
  "prof-3",
  "prof-4",
  "profile-taste",
  "profile-taste-edit",
  "terms",
  "terms-detail",
  "terms-privacy",
  "terms-marketing",
  "terms-settings",
  // 설정 › 개인정보는 **처리방침**(PRIVACY_POLICY)이지 가입 때 받는 수집·이용 동의서가 아니다.
  // 그 둘을 제목 문자열로 섞어 열던 것이 QA BE-03 이라, 설정 쪽 두 경로도 렌더 대상에 넣는다.
  "privacy-settings",
  "marketing-settings",
  "place-search",
  "place-detail",
  "home",
  "explore",
  "explore-map",
  "search",
  "search-results",
  "notifications",
  "removal-reason",
  "course",
  "trip",
  "apply",
  "create",
  "custom-course",
  "create-schedule",
  "create-people",
  "create-people-small",
  "create-people-large",
  "create-detail",
  "create-meet",
  "create-summary",
  "create-summary-linked",
  "course-edit",
  "course-edit-linked",
  "course-edit-locked",
  "course-edit-custom",
  "meetings",
  "chat-list",
  "chat-list-applied",
  "chat",
  "chat-menu",
  "member-actions",
  "member-remove",
  "chat-attach",
  "attach-photo",
  "attach-place",
  "attach-map",
  "attach-poll",
  "attach-settlement",
  "attach-notice",
  "notice-history",
  "notice-edit",
  "room-notif",
  "leave-alert",
  "leave-member",
  "password-reset",
  "kick-history",
  "trip-status",
  "meeting-edit",
  "apply-cancel",
  "favorite-rooms",
  "course-rating",
  "friend-manage",
  "unblock-confirm",
  "account-providers",
  "messages",
  "feed",
  "feed-detail",
  "feed-write",
  "feed-write-1",
  "feed-write-2",
  "feed-write-3",
  "feed-write-4",
  "feed-write-5",
  "profile",
  "profile-back",
  "my",
  "dex",
  "profile-edit",
  "settings",
  "auth-methods",
  "oss-licenses",
  "oss-license-detail",
  "friends",
  "trip-message",
  "report",
  "blocked",
  "course-publish",
  "trip-confirmed",
  "trip-day",
  "notif-detail",
  "account-delete",
  "system-maintenance",
  "system-error",
  "feed-comments",
  "auth",
  "special-messages",
];

const expectedTexts = {
  home: ["모여트립 in 경북", "이번 주말, 어디로 떠나 볼까요?", "지금 떠나기 좋은 코스", "인기 코스 TOP 3", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  explore: ["탐색", "어디로 떠나고 싶나요?", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "explore-map": ["지도 탐색", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  meetings: ["모임", "진행중", "확정", "종료", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  feed: ["피드", "발견", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  // 목 여행 카드는 없다 — 미로그인 마이는 로그인 안내만 남는다 (찜한 코스 탭도 조회 API 가 없어 지웠다)
  my: ["내 여행", "0개", "진행중", "지난여행", "로그인하면 모집 중인 모임을 볼 수 있어요.", "친구 도감"],
  // 2026-09-14 결정 ③: 로그인 버튼 문구는 「○○ 로그인」으로 통일했다 (ROUND-2026-09-14-DECISIONS ③).
  login: ["모여트립에 오신 걸", "환영해요", "카카오 로그인", "이메일 로그인", "Google 로그인", "Apple 로그인"],
  "email-auth": ["이메일로 시작하기", "비밀번호", "비밀번호를 잊으셨나요?", "계속하기"],
  // 후보는 서버에서만 온다 — 받지 못하면 예시 닉네임 대신 오류 안내가 남는다
  nickname: ["프로필 설정", "어떤 친구로", "시작할까요?", "다른 이름 추천받기", "새 이름을 불러오지 못했어요."],
  "profile-image": ["프로필 설정", "내 친구를 골라 주세요", "새 후보 만들기", "이 친구로 시작하기"],
  // 생년월일은 고르기 전까지 비어 있다 — 미리 채우면 사용자가 고르지 않은 날짜가 저장되고
  // 연령 확인이 무의미해진다. 진입 상태에서는 안내 문구가 보여야 한다.
  "profile-basic": ["프로필 설정", "생년월일", "성별", "생년월일을 선택해 주세요", "이전", "다음"],
  "prof-4": ["프로필 설정", "7/8", "어떤 여행을 좋아하세요?", "여행 스타일", "관심 지역", "다음"],
  "profile-edit": ["프로필 수정", "여행 취향", "탭해서 바로 수정", "여행 스타일", "관심 지역"],
  "profile-taste-edit": ["여행 취향 편집", "여행 스타일과 관심 지역은 함께 저장돼요.", "취소", "저장"],
  terms: ["약관", "동의"],
  // 약관 본문은 **서버 원장에만** 있다 — 클라이언트에 사본이 없으므로 본문 문자열로는 계약을 걸 수 없다.
  // (예전에는 `최소 인원(3명)`·`보관 기간` 같은 하드코딩 사본 문장을 기대해 두어, 사본이 서버와
  //  달라져도 테스트는 초록이었다.) 대신 **종류(code)가 제자리에 열리는지**를 본다 —
  //  제목 매칭으로 처리방침 자리에 가입 동의서가 열리던 것이 QA BE-03 이었다.
  //  본문 유무에 따라 바뀌지 않는 표식만 기대한다: 화면 표식·code·화면 이름·고지 문구.
  "terms-detail": ['data-testid="terms-detail-screen"', 'data-term-code="SERVICE"', "약관이 바뀌면 시행 7일 전에"],
  "terms-privacy": ['data-term-code="PRIVACY_COLLECTION"', "약관이 바뀌면 시행 7일 전에"],
  "terms-marketing": ['data-term-code="MARKETING"', "약관이 바뀌면 시행 7일 전에"],
  "terms-settings": ['data-term-code="SERVICE"', "이용약관", "약관이 바뀌면 시행 7일 전에"],
  "privacy-settings": ['data-term-code="PRIVACY_POLICY"', "개인정보 처리방침"],
  "marketing-settings": ['data-term-code="MARKETING"', "마케팅 정보 수신 동의"],
  "place-search": ["방문지 검색", "관광지", "코스에 반영"],
  // 표본 상세를 지웠으므로 contentId 없이 열면 오류 상태만 남는다
  "place-detail": ["방문지", "불러오지 못했어요."],
  splash: ["모여트립 in 경북"],
  "onb-1": ["온보딩", "1/8", "고민 없이 고르는", "경북 코스"],
  "onb-2": ["온보딩", "2/8", "3명이 모이면", "채팅방이 열려요"],
  "onb-3": ["온보딩", "3/8", "여행 뒤엔", "자연스럽게 친구로"],
  "feed-write": ["피드 글쓰기", "STEP 3"],
  // 24-1 후보는 GET /chat-rooms/my (ended · CONFIRMED) 다 — 미로그인이면 후보가 없고
  // 경로 지도·멤버 칩도 그릴 근거가 없다. 예전엔 "경로 (자동)" 빈 카드를 늘 그려서
  // 데이터가 없어도 있는 것처럼 보였다.
  "feed-write-1": ["피드 글쓰기", "STEP 1 · 코스 확인", "기록할 코스", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  // 2026-09-15 결정 ⑪ (FEED-PHOTO-CANON) — 피드에는 「대표 사진」이라는 개념이 없다.
  // 서버 `FeedImage` 에 대표 플래그가 없어 고를 대상 자체가 없으므로, 그 낱말이 **다시 생기면**
  // 이 계약이 깨져야 한다. 「대표」가 있는지가 아니라 **없는지**를 지킨다.
  "feed-write-2": ["피드 글쓰기", "STEP 2 · 사진 선택", "사진을 골라요", "최대 10장까지, 고른 순서대로 보여요.", "사진 추가"],
  "feed-write-3": ["피드 글쓰기", "STEP 3 · 사진 &amp; 메모", "여행 어땠어요?"],
  "feed-write-4": ["피드 글쓰기", "STEP 4 · 공개 설정", "공개 범위", "친구만"],
  "feed-write-5": ["피드 글쓰기", "STEP 5 · 최종 확인", "게시하기"],
  "feed-detail": ["로그인하면 모집 중인 모임을 볼 수 있어요."],
  notifications: ["알림", "모두 읽음", "안읽음 0", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "removal-reason": ["내보내기 안내", "로그인하면 모집 중인 모임을 볼 수 있어요.", "확인"],
  "member-actions": ["친구 요청하기", "내보내기", "내보내기는 호스트에게만 보여요"],
  "member-remove": ["멤버 내보내기", "내보내는 사유", "0/200", "취소", "내보내기", "이미 남긴 대화는 채팅방에 그대로 남아요"],
  // 추천 검색 결과 섹션은 화면기획에 없어 삭제했다. 인기 검색어는 조회 API 가 없어 섹션 자체를 두지 않는다.
  search: ["최근 검색어가 없어요."],
  course: ["코스 상세", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  // 기획 25는 커버·이름·지표 3칸·소개·메뉴 3줄로 끝난다 — "최근 여행" 섹션은 기획에 없어 삭제했다
  // 25 는 프로필 카드다. 관리 진입점(차단한 사용자 등)은 마이로 옮겼다.
  // DM 기획이 없어 프로필 카드에는 "메시지" 버튼을 두지 않는다.
  profile: ["프로필", "불러오지 못했어요."],
  "profile-back": ["프로필", "불러오지 못했어요."],
  "auth-methods": ["로그인 방식", "카카오", "Google", "이메일", "Apple"],
  create: ["모집 만들기 (1/5)", "코스 선택", "등록된 코스로 떠나기", "코스 직접 만들기", "이 코스로 다음"],
  // 「최소 2개 · 최대 20개」는 17 코스 만들기 안내(`ScreenCreateReview`)의 문장이고,
  // 17-4 에디터는 담긴 수를 세는 「N개 방문지 · 최소 2개」다 — 기획·iOS·안드로이드도 같다.
  // 여기에 안내 문장을 기대해 두어 **에디터가 깨진 것처럼** 읽혔다 (2026-09-10 바로잡음).
  "custom-course": ["코스 직접 만들기", "방문지 검색", "개 방문지 · 최소 2개", "여행이 확정되기 전까지"],
  "create-schedule": ["모집 만들기 (2/5)", "일정 정하기", "당일치기", "1박 이상", "집합 장소 · 집합 시간", "이전", "다음"],
  // 나이대 제한 기본이 「제한 없음」으로 바뀌었다 — 호스트가 정한 적 없는 값으로 제약을 걸지 않는다
  // (2026-09-13). 「20~100세」 안내는 「직접 정하기」를 골라야 나오므로 기본 화면 계약에서 뺐다.
  "create-people": ["모집 만들기 (3/5)", "몇 명이 모이면 좋을까요?", "최소 인원", "최대 인원", "나이와 상관없이 누구나 신청할 수 있어요.", "성별 제한", "이전", "다음"],
  // 17-4a · 17-4b — 인원수별 멘트 3단계 중 양 끝. 기본값(17-4)은 위 단체 사진 멘트다.
  "create-people-small": ["모집 만들기 (3/5)", "4명", "3 / 4명 · 최소 충족", "말 트기 좋은 작은 그룹이에요"],
  "create-people-large": ["모집 만들기 (3/5)", "10명", "3 / 10명 · 최소 충족", "9명 이상은 친목이 쉽지 않을 수 있어요"],
  "create-detail": ["모집 만들기 (4/5)", "어떤 여행인지 알려 주세요", "모집 이름 (채팅방 이름)", "신청 승인 방식", "이전", "다음"],
  // 위경도 표시와 「근처 모집 추천」 안내는 **사용자 결정(2026-09-09)으로 화면에서 뺐다** —
  // 값은 그대로 저장돼 채팅방 지도 카드·길 찾기에 쓰인다(`screens-additions.jsx` 주석).
  // 네 표면 모두 지운 문구를 여기만 기대하고 있었다.
  "create-meet": ["모집 만들기 (2/5)", "집합 장소 정하기", "검색하거나 지도의 핀을 움직여 정확한 위치를 알려 주세요.", "상세 안내", "집합 시간", "이전", "이 위치로 지정"],
  "create-summary": ["모집 만들기 (5/5)", "이대로 모집을 열까요?", "호스트 직접 코스", "여행이 확정되기 전까지", "이전", "모집 열기"],
  "create-summary-linked": ["모집 만들기 (5/5)", "이대로 모집을 열까요?", "등록된 코스", "경로(방문지·순서)는 수정할 수 없고", "이전", "모집 열기"],
  "course-edit": ["여행 경로", "마감 전까지 경로를 바꿀 수 있어요", "저장하고 멤버에게 알리기"],
  "course-edit-linked": ["여행 경로", "등록된 코스라 경로는 고정이에요", "집합 정보 수정"],
  "course-edit-locked": ["여행 경로", "여행이 확정돼 경로가 잠겼어요", "공지로 알리기"],
  "notice-history": ["공지 이력", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "chat-list-applied": ["신청중", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  chat: ["로그인하면 모집 중인 모임을 볼 수 있어요."],
  "leave-alert": ["호스트가 나가면", "이 모임은 종료돼요", "모임 종료"],
  "chat-menu": ["모임 정보", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "chat-attach": ["무엇을 공유할까요?", "사진", "장소", "지도", "투표"],
  // 첨부 작성 6종은 방이 정해져야 열린다 — 미로그인은 §2 정본 문구만 남는다.
  "attach-photo": ["사진 보내기", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "attach-place": ["장소 카드 보내기", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "attach-map": ["만날 위치 보내기", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "attach-poll": ["투표 만들기", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "attach-settlement": ["정산 메모", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "attach-notice": ["공지 작성", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "search-results": ["코스", "모집", "로그인하면 모임을 검색할 수 있어요."],
  // ATTACH-COMPOSER-CANON §6 신설 화면 — 대상(방·친구·공지)이 정해져야 열리므로
  // 미로그인에서는 §2 정본 문구만 남는다. 08-H 만 세션 없이도 쓰는 화면이다.
  "password-reset": ["비밀번호 재설정", "가입하신 이메일을 알려 주세요", "재설정 링크 보내기"],
  "course-rating": ["코스 평가", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "trip-status": ["여행 확정하기", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "meeting-edit": ["집합 정보 수정", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "room-notif": ["이 모임 알림", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "notice-edit": ["공지 수정", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "favorite-rooms": ["찜한 모집", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "apply-cancel": ["참가 신청 취소", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "unblock-confirm": ["차단 해제", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "friend-manage": ["로그인하면 모집 중인 모임을 볼 수 있어요."],
  "kick-history": ["내보내진 기록", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  // 31-1 참가자 나가기 — 31(호스트)과 문구가 갈린다 (정본 §6-5)
  "leave-member": ["이 모임에서", "나갈까요?", "나가기"],
  "account-providers": ["로그인 방식", "카카오", "Google", "이메일", "Apple"],
  friends: ["친구 관리", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  "trip-message": ["여행 마무리", "아직 함께 여행한 친구가 없어요.", "도감 보기"],
  // 30-2 는 **피드 전용 실제 접수**다 (정본 REPORT-CANON §2). 사유 6종을 서버에서 받고
  // 대상 피드가 정해져야 열리므로, 미로그인에서는 §2 정본 문구만 남는다 —
  // 예전 기대값(신고하기·차단)은 하드코딩 사유와 차단 전용 시트의 잔재였다.
  report: ["신고 사유", "로그인하면 모집 중인 모임을 볼 수 있어요."],
  // 「차단 해제」 버튼은 **차단 목록이 있을 때만** 그려진다(목데이터 금지 · 정본 R1).
  // 이 묶음은 로그인하지 않은 상태로 도는 화면이라 목록이 비어 버튼이 없다 —
  // 버튼 자체는 QA 의 SOCIAL 모듈에서 실계정으로 본다.
  blocked: ["차단한 사용자", "상대방에게는 알려지지 않아요"],
  "course-publish": ["코스 공개", "한 번 공개한 코스는", "코스 공개하기"],
  "trip-confirmed": ["여행이 확정됐어요!", "확정된 여행", "채팅방으로 가기"],
  "trip-day": ["로그인하면 모집 중인 모임을 볼 수 있어요."],
  "notif-detail": ["채팅 알림", "방해금지", "멘션·답글만"],
  "account-delete": ["계정 탈퇴", "30일", "탈퇴"],
  // 「10분마다 자동으로 다시 확인해요」는 **타이머가 없는데 있다고 말하는 문구**였고,
  // 「예상 종료 · 오늘 오전 4:00」도 근거 없이 박힌 시각이었다 (W-94). 둘 다 없앴다 —
  // 서버가 예상 종료 시각을 주면 그때만 그린다. 남는 재시도 수단은 「지금 확인」 하나다.
  "system-maintenance": ["잠시 점검 중이에요", "지금 확인", "점검 중에는 모집·채팅이 열리지 않아요"],
  "system-error": ["무언가 살짝", "잘못됐어요", "새로고침"],
  "feed-comments": ["댓글", "로그인하면 모집 중인 모임을 볼 수 있어요."],
};

const requiredAssets = [
  "login-welcome.webp",
  "login-welcome-night.webp",
  "splash-generated.webp",
  "splash-generated-night.webp",
  "weather-sunny-cheomseongdae.webp",
  "weather-sunny-cheomseongdae-night.webp",
  "weather-cloudy-bulguksa.webp",
  "weather-cloudy-bulguksa-night.webp",
  "weather-rain-hahoe.webp",
  "weather-rain-hahoe-night.webp",
  "weather-snow-buseoksa.webp",
  "weather-snow-buseoksa-night.webp",
  "weather-fog-seokguram.webp",
  "weather-fog-seokguram-night.webp",
  "weather-wind-homigot.webp",
  "weather-wind-homigot-night.webp",
  "weather-heavy-rain-woljeonggyo.webp",
  "weather-heavy-rain-woljeonggyo-night.webp",
  "weather-heatwave-dosan.webp",
  "weather-heatwave-dosan-night.webp",
  "weather-dust-donggung-wolji.webp",
  "weather-dust-donggung-wolji-night.webp",
  "kakao-login-ko-official.png",
  "google-g-official.png",
  "apple-continue-black-ko-official.png",
  "apple-continue-white-ko-official.png",
  "kakao-mark-official.png",
  "google-g-light-official.png",
  "google-g-dark-official.png",
  "apple-mark-black-official.png",
  "apple-mark-white-official.png",
  "onboarding-1.webp",
  "onboarding-1-night.webp",
  "onboarding-2.webp",
  "onboarding-2-night.webp",
  "onboarding-3.webp",
  "onboarding-3-night.webp",
  "celebration/trip-confirmed-light.webp",
  "celebration/trip-confirmed-dark.webp",
  "fonts/LINESeedKR-Rg.woff2",
  "fonts/LINESeedKR-Bd.woff2",
  "licenses/LINESeedSansKR-OFL.txt",
  "licenses/Lucide-ISC.txt",
  "vendor/lucide.js",
];

async function fileExists(relativePath) {
  await access(path.join(root, relativePath));
}

async function read(relativePath) {
  return readFile(path.join(root, relativePath), "utf8");
}

// vm 컨텍스트가 만든 배열/객체는 realm 이 달라 deepStrictEqual 이 실패한다 — 값만 비교한다.
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function assertIncludes(source, snippets, label) {
  for (const snippet of snippets) {
    assert.ok(source.includes(snippet), `${label} should include ${snippet}`);
  }
}

// 목데이터를 지운 자리를 지킨다 — 폴백이 슬그머니 돌아오면 여기서 걸린다.
function assertExcludes(source, snippets, label) {
  for (const snippet of snippets) {
    assert.ok(!source.includes(snippet), `${label} must not include ${snippet}`);
  }
}

function assertScriptOrder(html) {
  const expected = [
    "src/tokens.jsx",
    "src/shared.jsx",
    "src/cached-image.jsx",
    // 탭 보관소는 화면 모듈보다 먼저 로드돼야 한다 (TAB-STATE-CANON R1).
    "src/tab-cache.js",
    "src/push-notifications.js",
    "src/auth-api.jsx",
    "src/tourism-api.js",
    "src/screens-onboarding.jsx",
    "src/screens-extra.jsx",
    "src/screens-extra2.jsx",
    "src/screens-refined.jsx",
    "src/screens-additions.jsx",
    "src/screens-additions2.jsx",
    "src/screens-additions3.jsx",
    "src/screens-additions4.jsx",
    "src/screens-attach.jsx",
    "src/screens-gaps.jsx",
    "src/prototype.jsx",
    "src/mobile-app.jsx",
  ];
  let cursor = -1;
  for (const item of expected) {
    const next = html.indexOf(item);
    assert.ok(next > cursor, `${item} should be loaded after previous screen modules`);
    cursor = next;
  }
}

async function staticTests() {
  await Promise.all([
    fileExists("index.html"),
    fileExists("404.html"),
    fileExists("package.json"),
    fileExists("README.md"),
    fileExists(".nojekyll"),
    fileExists(".github/workflows/deploy-pages.yml"),
    // 라이브 캡처 세션 파일의 형식 예시. 실제 토큰 파일(.local.js)은 gitignore 라 없을 수 있다.
    fileExists("src/capture-session.example.js"),
  ]);

  // 라이브 캡처 세션 파일은 절대 커밋되지 않아야 한다 (토큰이 리포에 남는다).
  const gitignore = await read(".gitignore");
  assertIncludes(gitignore, ["src/runtime-config.local.js", "src/capture-session.local.js"], ".gitignore");
  const captureSessionExample = await read("src/capture-session.example.js");
  assertIncludes(captureSessionExample, ["window.MOYEO_CAPTURE_SESSION", "accessToken", "liveData=1"], "capture session example");
  assert.ok(
    !/^\s*refreshToken\s*:/m.test(captureSessionExample),
    "예시 파일은 refreshToken 필드를 넣지 않는다 (refresh 응답이 localStorage 로 새는 경로를 막는다)",
  );

  const [html, mobileApp, refined, additions, additions2, additions3, additions4, attach, gaps, api, shared, cachedImage, pushNotifications, serviceWorker, prototype, onboarding, authApi, tourismApi, extra, extra2, readme, standaloneWorkflow, devServer, observability] = await Promise.all([
    read("index.html"),
    read("src/mobile-app.jsx"),
    read("src/screens-refined.jsx"),
    read("src/screens-additions.jsx"),
    read("src/screens-additions2.jsx"),
    read("src/screens-additions3.jsx"),
    read("src/screens-additions4.jsx"),
    read("src/screens-attach.jsx"),
    read("src/screens-gaps.jsx"),
    read("src/moyeo-api.js"),
    read("src/shared.jsx"),
    read("src/cached-image.jsx"),
    read("src/push-notifications.js"),
    read("firebase-messaging-sw.js"),
    read("src/prototype.jsx"),
    read("src/screens-onboarding.jsx"),
    read("src/auth-api.jsx"),
    read("src/tourism-api.js"),
    read("src/screens-extra.jsx"),
    read("src/screens-extra2.jsx"),
    read("README.md"),
    read(".github/workflows/deploy-pages.yml"),
    read("scripts/dev-server.mjs"),
    read("src/observability.js"),
  ]);

  assertScriptOrder(html);
  assertIncludes(additions, [
    "function ScreenCreateSchedule",
    "function ScreenCreatePeople",
    "function ScreenCreateMeetPoint",
    "function ScreenCustomCourse",
    "function ScreenNoticeHistory",
    "function ScreenCreateSummary",
    "function ScreenCourseEdit",
    "data-testid={`segment-${o.id}`}",
    // 좌표 칸(`meeting-latitude`·`meeting-longitude`)은 **없앴다** — 위경도 숫자는
    // 사용자가 읽을 값이 아니다(사용자 결정 2026-09-09, 17-3). 값 자체는 지도 핀이 잡아
    // 그대로 저장되고 채팅방 지도 카드·길 찾기에 쓰인다. 그래서 이 두 표식도 함께 지운다.
    "tourapi-place-search",
    "custom-course-count",
    "move-stop-up-",
    "move-stop-down-",
    "stops.length >= 20",
    // 공지 작성 시트는 20-2f 공지 작성 화면으로 옮겼다 (ATTACH-COMPOSER-CANON §2·R5-1) —
    // 작성 화면이 두 벌이면 문구·고정 규칙이 갈린다.
    "nav.go('attach-notice')",
    "create-summary-${resolvedSource}",
    "course-edit-${mode}",
    "window.__moyeoCourseSource || 'custom'",
    "nav.go('create-people')",
  ], "changeLog01 additions");
  assertIncludes(
    additions2,
    ["nav.go((window.__moyeoCourseSource || 'custom') === 'linked' ? 'create-summary-linked' : 'create-summary')"],
    "linked summary routing"
  );
  assertIncludes(additions2, [
    "function ScreenCreatePeople",
    "function ScreenCreateDetail",
    "function ScreenChatMenu",
    "function ScreenFriends",
    "function ScreenTripMessage",
    "function ScreenCoursePublish",
  ], "changeLog02-03 additions");
  assertIncludes(additions3, [
    "function ScreenTripConfirmed",
    "moyeo-confetti-piece",
    "trip-confirmed-${themeMode}.webp",
    "new MutationObserver(syncTheme)",
    "function ScreenTripDay",
    "function ScreenNotifDetail",
    "function ScreenAccountDelete",
    // 안드로이드·iOS 와 글자 그대로 같은 확인 문구를 쓴다
    "삭제 범위와 30일 대기 정책을 확인했어요",
    "disabled={!reason || !deleteAcknowledged}",
    "function ScreenFeedComments",
  ], "changeLog04 additions");
  assertIncludes(additions4, [
    "function ScreenPlaceSearch",
    "function ScreenPlaceDetail",
    "function ScreenTermsDetail",
    // 17-1a "지도에서 보기" — 안드로이드와 같은 실지도 순번 마커. 예전엔 버튼만 있고 지도가 없었다.
    "ariaLabel=\"지도에서 보기\"",
    "place-search-map",
    "<MiniMap height={150} markers={mapMarkers}/>",
    "code=\"MARKETING\"",
    "from=\"settings\"",
    // 설정 › 개인정보 처리방침은 PRIVACY_POLICY 다. 가입 동의서(PRIVACY_COLLECTION)와 다른 문서라
    // 둘 다 화면에 있어야 하고, 서로 바뀌면 안 된다 (QA BE-03).
    "code=\"PRIVACY_POLICY\" from=\"settings\"",
    "code=\"PRIVACY_COLLECTION\"",
    "current.postalCode",
    "메뉴판 탭은 음식점 콘텐츠에서만",
    // W-86: 약관 본문을 못 받으면 **빈 화면으로 두지 않고** 이유와 다시 시도를 주고, 동의를 잠근다.
    // 법적 문서라 「무엇에 동의했는지」가 확정되지 않은 채로 동의를 받으면 안 된다.
    // 로딩·실패·빈 상태 세 가지가 모두 그려져야 한다.
    "terms-detail-loading",
    "terms-detail-offline-notice",
    "terms-detail-retry",
    "terms-detail-empty",
    "disabled={state !== 'ready'} testId=\"terms-detail-agree\"",
    // 본문은 종류(code)로 받는다. termId 는 판본마다 새로 발급돼 종류를 가리킬 수 없다.
    "window.MoyeoApi.termLatest(code)",
  ], "changeLog06-07 additions");
  // 약관 본문 사본이 다시 들어오면 서버 원장과 어긋난다 — 실제로 사본은 「탈퇴 시 30일간 보관」,
  // 서버 원장은 「탈퇴 시 지체 없이 파기」로 **서로 다른 말을 하고 있었다**. 사본은 되살리지 않는다.
  assertExcludes(additions4, [
    "TERMS_DOCUMENTS",
    "탈퇴 시 30일간 보관",
    "제6조 (계정과 닉네임)",
    "2026년 7월 10일 시행",
    "v1.4",
    "title.includes",
  ], "설정 약관 화면에 하드코딩 사본이 없다");
  // 제목 문자열로 약관을 찾지 않는다 — 그게 처리방침 자리에 가입 동의서를 열던 원인이다 (QA BE-03).
  assertIncludes(api, [
    "termLatest: (code) => request(apiPath`/api/v1/terms/latest/${code}`, { authenticated: false })",
  ], "약관은 종류(code)로 현재 판본을 받는다");
  // 모집 이름·소개글·참가비는 사용자가 채우는 빈 폼이다 — 값을 미리 넣어 두면 목데이터다.
  assertIncludes(additions2, [
    "모집 이름 (채팅방 이름)",
    // 조건 하한은 **가입 최소 연령에서 파생한다**(`ROOM_MIN_CONDITION_AGE = MINIMUM_SIGNUP_AGE`).
    // 2026-09-14 BE-06 으로 20 → 19 가 됐다 — 숫자를 그대로 박지 않고 유도식을 지킨다.
    "const ROOM_MIN_CONDITION_AGE = MINIMUM_SIGNUP_AGE;",
    "${ROOM_MIN_CONDITION_AGE}~${ROOM_MAX_CONDITION_AGE}세",
    "create-detail-title",
    "create-detail-intro",
    "create-detail-fee",
  ], "changeLog06 recruitment details");
  assertExcludes(additions2, ["1인 45,000원", "45,000원", "30대끼리 느긋하게 힐링 여행가요~"], "17-5 has no prefilled mock values");
  // 약관은 서버 목록(GET /api/v1/terms)으로 그린다 — 항목을 클라가 하드코딩하지 않는다.
  // 동의한 termId 는 회원가입 요청의 agreedTermIds 로 나가야 한다(없으면 서버가 400 40012).
  assertIncludes(extra, [
    "terms-open-${testId}",
    "window.MoyeoApi.terms()",
    "agreedTermIds: [...agreedIds]",
    // go 는 opts.params 만 화면에 넘긴다 — 최상위로 실으면 termId 가 undefined 가 되어
    // 세 약관 중 무엇을 눌러도 「이용약관」만 열렸다 (W-76).
    "nav.go('terms-detail', { params: { termId: term.termId } })",
  ], "server-driven terms agreement");
  assertIncludes(extra2, ["privacy-settings", "terms-settings"], "settings terms entries");
  assertIncludes(prototype, ["'place-search': window.ScreenPlaceSearch", "'terms-marketing': window.ScreenTermsMarketing"], "changeLog06-07 routes");
  assertIncludes(mobileApp, ["'onb-1': 'onboarding'", "'place-detail': 'place-detail'", "'terms-settings': 'terms-settings'"], "design artboard route aliases");
  assertIncludes(refined, [
  ], "changeLog01 refined screens");
  assert.ok(!refined.includes("'추천시기','봄-가을'"), "course detail must remove recommendation season metric");
  // 코스 상세·모집 상세·채팅방의 기획 목데이터는 지웠다 — 서버 값이 없으면 빈 상태만 남는다.
  assertExcludes(refined, [
    // 09 날씨 히어로의 지명은 **서버 `locationName` 만** 쓴다. 이 폴백이 되살아나면
    // 서버가 지명을 안 줬을 때 시안 랜드마크 9종이 예보 지점인 척 찍힌다 (NO-MOCK R1).
    "place || item.place",
  ], "refined screens have no planning mock data");
  assertIncludes(refined, [
    "course.distanceKm != null ? ['map', '이동거리'",
  ], "14 코스 상세는 서버가 준 수치만 적는다");
  assert.ok(!refined.includes("<div style={{ fontSize: 15, fontWeight: 900, marginTop: 24, marginBottom: 10 }}>코스 일정</div>"), "course detail must not duplicate the itinerary already represented by the route preview");
  assert.ok(!refined.includes("<div style={{ fontSize: 15, fontWeight: 900, marginTop: 24, marginBottom: 10 }}>함께 보면 좋은 곳</div>"), "course detail must not add planning-only nearby recommendations");
  assert.ok(!refined.includes("영주 부석사 눈길은 조용해서 더 좋았어요"), "feed mock data must stay aligned with the six planning feed cards");
  assert.ok(!refined.includes("울진 금강송 숲길에서 쉬어간 오후"), "feed mock data must stay aligned with the six planning feed cards");
  // ── 알림 설정 조회 실패를 「내 설정」으로 그리지 않는다 (NO-MOCK-CANON R1 · 2026-09-15) ──
  // 36 알림 세부 설정은 조회 전·실패 시 켜짐·월~금·22:30~07:00 을 그대로 그렸고,
  // 29 설정의 토글 셋도 `: true` 로 켜져 있었다. iOS 가 같은 결함을 고쳤고 웹도 맞춘다.
  assertExcludes(additions3, [
    "React.useState(true)",
    "React.useState(['월', '화', '수', '목', '금'])",
    "{ start: '22:30', end: '07:00' }",
    "실패 시 목데이터 유지",
  ], "36 알림 세부 설정에 기본값 목데이터가 없다");
  assertIncludes(additions3, [
    "notif-detail-failed",
    "notif-detail-retry",
    "불러오지 못했어요.",
    "const canEdit = loadStatus === 'ready'",
  ], "36 알림 세부 설정은 실패를 실패라고 말하고 다시 시도를 준다");
  assertExcludes(extra2, [
    "serverProfile ? serverProfile.recruitmentDeadlineEnabled : true",
    "serverProfile ? serverProfile.socialActivityEnabled : true",
    "dndSummary || '방해금지 22:30~07:00'",
  ], "29 설정의 알림 토글에 근거 없는 기본값이 없다");
  assertIncludes(extra2, [
    "settings-notif-failed",
    "settings-notif-retry",
  ], "29 설정은 알림 조회 실패에 다시 시도를 준다");
  assertIncludes(extra, [
    "host-course-edit",
    "data-testid={`meeting-tab-${id}`}",
    // 목 배열의 인덱스가 아니라 서버 방 id 가 기준이다.
    "data-testid={`application-room-${item.roomId}`}",
    "function ScreenChatListApplied",
  ], "changeLog01 extra screens");
  // 위 화면들의 값은 이제 서버 응답에서 온다 — 목 문자열이 되살아나면 여기서 걸린다.
  assertExcludes(extra, [
    "숲속여행자",
    "주왕산 & 주산지 힐링 트레킹",
    "청송 시외버스터미널",
    "36.435612, 129.057214",
    "id: 'waiting'",
    "id: 'queued'",
  ], "changeLog01 extra screens have no mock data");
  assertIncludes(prototype, [
    "'chat-list-applied': window.ScreenChatListApplied",
    "'course-edit-custom': window.ScreenCourseEdit",
    "'leave-alert': window.ScreenLeaveAlert",
  ], "changeLog01 routes");
  assert.ok(!refined.includes("회원가입 로그인 체험"), "home must not restore the removed auth experience button");
  assert.ok(!refined.includes("회원가입 · 로그인 체험"), "home must not restore the removed auth experience entry");
  assert.ok(!prototype.includes("system-update"), "forced update route must stay removed");
  assert.ok(!mobileApp.includes("ScreenOffline"), "web must not render the native full-screen offline states");
  assertIncludes(readme, [
    "방문지는 최소 2개, 최대 20개",
    "여행 확정 뒤에는 출처와 관계없이 경로가 잠깁니다",
    "호스트가 모임을 나가면 다른 멤버에게 권한을 넘기지 않고 모임이 즉시 종료됩니다",
  ], "changeLog01 README policy");
  assertIncludes(cachedImage, [
    "moyeo-images-v2",
    "MOYEO_IMAGE_MAX_ATTEMPTS = 3",
    "moyeoImageKey",
    "clear: clearMoyeoImages",
    "cache.match",
    "cache.put",
    "force-cache",
    "function CachedImage",
    "preloadMoyeoImages",
    "moyeoThemeImageSource",
  ], "cached image loader");
  assertIncludes(pushNotifications, [
    "Notification.requestPermission",
    "firebase.messaging",
    "instance.getToken({",
    "vapidKey: config().firebaseVapidKey",
    "serviceWorkerRegistration: registration",
    "moyeo:push-message",
    "moyeo:push-state",
    "moyeo:push-token",
    "setTokenRegistrar",
    "syncToken",
    "document.baseURI",
    "STATUS.DENIED",
    "STATUS.UNSUPPORTED",
    "notification-center",
  ], "FCM browser client");
  assertIncludes(serviceWorker, [
    "firebase-messaging-compat.js",
    "onBackgroundMessage",
    "notificationclick",
    "clients.openWindow",
    "self.registration.scope",
  ], "FCM service worker");
  assertIncludes(devServer, [
    "runtime-config.local.js",
    "FIREBASE_WEB_API_KEY",
    "FIREBASE_WEB_VAPID_KEY",
    "MOYEO_FCM_TOKEN_REGISTRATION_PATH",
    "KAKAO_JAVASCRIPT_KEY",
    "KAKAO_REDIRECT_URI",
    "http.server",
  ], "development server");
  assertIncludes(html, ["react@18.3.1", "@babel/standalone", "firebasejs/12.16.0", "firebase-auth-compat", "firebase-messaging-compat", "push-notifications.js", "kakao_js_sdk/2.8.1", "runtime-config.js", "src/capture-session.local.js", "LINE Seed Sans KR", "LINESeedKR-Rg.woff2", "LINESeedKR-Bd.woff2", "assets/vendor/lucide.js", "observability.js"], "index.html");
  // 아이폰 Safari 는 16px 보다 작은 입력칸을 누르면 확대해 아래 탭을 가린다 (QA A-39·A-40).
  assert.match(html, /@supports \(-webkit-touch-callout: none\) \{\s*input[^{]*\{\s*font-size: 16px !important;/);
  assertIncludes(authApi, [
    "/api/v1/auth/login",
    "/api/v1/auth/signup",
    "/api/v1/auth/refresh",
    "/api/v1/auth/firebase/kakao/authorization-code/custom-token",
    "/api/v1/auth/providers",
    "/api/v1/users/me/profile-images",
    "/api/v1/users/me/profile-image",
    "nicknameSelectionToken",
    "window.MOYEO_MOCK_AUTH_BACKEND === true",
    "timeoutMs: 180000",
    "restoreAuthState",
    "signInWithRedirect",
    "getRedirectResult",
    "loginBody.fcmToken",
    "currentFcmToken",
    "pushTokenRegistrationPath",
    "setTokenRegistrar",
    // W-85: 토큰 등록은 서버 계약대로 PUT 이고, 로그아웃은 DELETE 로 기기 토큰을 떼어낸다.
    // 예전에는 경로가 빈 문자열이라 등록 훅이 아예 설치되지 않았다.
    "const PUSH_TOKEN_PATH = '/api/v1/notifications/fcm-token'",
    "method: 'PUT',",
    "return { route: 'onboarding' };",
    // 가입 게이트 (docs/alignment/SIGNUP-GATE-CANON.md R1·R2·R4·R6)
    "SIGNUP_GATE_STATES",
    "40902",
    "40918",
    "PROFILE_IMAGE_ALREADY_SET = '40919'",
    "moyeo:signup-gate",
    "body.travelStyleIds = travelStyleIds",
    "body.interestedRegionIds = interestedRegionIds",
    "normalizeFcmToken",
  ], "auth-api.jsx");
  // 게이트 판정이 401 판정 뒤로 밀리면 40902·40918 이 재발급 경로로 새어 무한 재시도가 된다.
  assert.ok(
    authApi.indexOf("const gateState = signupGateState(error);") < authApi.indexOf("error?.status !== 401"),
    "가입 게이트 판정은 401 재발급 판정보다 먼저 와야 한다",
  );
  assertIncludes(prototype, ["moyeo:signup-gate"], "가입 게이트 이벤트를 라우터가 받는다");
  assert.ok(!authApi.includes("/api/v1/auth/login/${"), "auth login must not use provider-specific URLs");
  assert.ok(!authApi.includes("/api/v1/auth/signup/${"), "auth signup must not use provider-specific URLs");
  assertIncludes(tourismApi, [
    "/api/v1/tourism-contents",
    "normalizeListItem",
    "normalizeDetail",
    "thumbnailUrl",
    "postalCode",
    "menuImages",
    "contentImages",
    "parseHomepage",
    "totalElements",
    "SCHEMA_MISMATCH",
  ], "tourism API client");
  // 관광 표본과 캡처 분기는 지웠다 — 서버 응답만이 근거다.
  assertExcludes(tourismApi, [
    "SAMPLE_PLACES",
    "SAMPLE_DETAIL",
    "samplePlaces",
    "sampleDetail",
    "usesDeterministicSamples",
  ], "tourism API client has no samples");

  // 집합 장소는 고르기 전(지도 첫 중심)에는 저장되지 않는다.
  assertIncludes(additions, [
    "const canConfirm = placeChosen && editStatus === 'ready';",
    "if (!canConfirm) return;",
    "disabled={saving || !canConfirm} testId=\"meeting-confirm\"",
    "meeting-confirm-reason",
  ], "meeting point must be chosen before saving");
  // 설정 이름은 사용자가 읽는 오류 문구에 나오지 않는다.
  assertExcludes(`${authApi}\n${shared}\n${tourismApi}`, [
    "Firebase Console에서",
    "Firebase 승인 도메인",
    "Firebase 인증 SDK를",
    "Firebase Web 앱 설정",
    "Firebase Messaging 설정",
    "카카오 JavaScript 키 설정",
    "HTTPS 환경에서만",
    "응답 형식을 확인할 수 없어요",
  ], "user-facing errors have no developer wording");
  assertIncludes(additions4, [
    "window.MoyeoTourism.list({ keyword, contentTypeId: typeFilter, size: 30 })",
    "window.MoyeoTourism.detail(selectedId)",
    "PlaceImage",
    // TourAPI 원본 이미지 호스트는 CORS 를 안 줘서 CachedImage(fetch) 로는 못 읽는다
    "function RemotePlaceImage",
    // 빈 상태 문구는 docs/alignment/NO-MOCK-CANON.md §2 정본을 글자 그대로 쓴다
    "불러오는 중이에요…",
    "불러오지 못했어요.",
    "검색 결과가 없어요",
  ], "live tourism screens");
  // 17-1a·17-1b 는 표본 폴백 없이 빈 상태로 끝낸다.
  assertExcludes(additions4, [
    "예시 장소를 대신 보여 드려요",
    "예시 상세를 대신 보여 드려요",
    "MoyeoTourism.samplePlaces",
    "MoyeoTourism.sampleDetail",
    "usesDeterministicSamples",
  ], "tourism screens have no sample fallback");
  // 17-1a 검색은 서버 keyword 로만 거른다 — 클라이언트 제목/주소 재필터는 이중 필터라 금지
  assert.ok(
    !additions4.includes("const matchesQuery ="),
    "place search must not re-filter live results on the client",
  );
  assertIncludes(extra, [
    "auth-login-${provider}",
    "auth-login-welcome-image",
    "assets/login-welcome.webp",
    "assets/login-welcome-night.webp",
    "fetchpriority=\"high\"",
    "provider=\"kakao\"",
    "provider=\"email\"",
    "provider=\"google\"",
    "provider=\"apple\"",
    "ScreenEmailAuth",
    // 로그인/새 계정 만들기를 사용자가 먼저 고르지 않는다 — 한 번 시도하고 계정이 없으면 만든다.
    // (Firebase Email Enumeration Protection 때문에 계정 없음과 비밀번호 오류가 구분되지 않아,
    //  가입 시도의 EMAIL_EXISTS 로 가린다. auth-api 의 signInOrCreateEmailUser)
    "'계속하기'",
    // 재설정 메일은 08-H(screens-gaps.jsx)가 보낸다 — 08-A 는 그 화면으로 보내기만 한다.
    "nav.go('password-reset')",
    "회원 생성 중",
    "MoyeoAuth.signup",
    "KoreanBirthDatePicker",
    "auth-birth-date-dialog",
    "연도 · 월 · 일 순서",
  ], "auth screens");
  assertIncludes(gaps, ["MoyeoAuth.resetEmailPassword", "password-reset-sent"], "08-H 비밀번호 재설정");
  assertIncludes(authApi, [
    "signInOrCreateEmailUser",
    "auth/email-already-in-use",
    "agreedTermIds",
  ], "email sign-in falls back to account creation");
  assertIncludes(html, ["scrollbar-width: none", "::-webkit-scrollbar", "box-sizing: border-box"], "index CSS");

  // 클라이언트 전용 기능 — 최근 검색어(12) · 테마 3상태(29) · 앱 버전(29) · 오픈소스 라이선스(29-4)
  const [clientPrefs, ossLicenses, additions5, tokens] = await Promise.all([
    read("src/client-prefs.js"),
    read("src/oss-licenses.js"),
    read("src/screens-additions5.jsx"),
    read("src/tokens.jsx"),
  ]);
  assertIncludes(html, [
    "src/client-prefs.js",
    "src/oss-licenses.js",
    "src/screens-additions5.jsx",
    "src/screens-attach.jsx",
  ], "client-only modules are loaded");
  // client-prefs 는 tokens.jsx 보다 먼저 실행돼야 첫 페인트 전에 테마가 적용된다
  assert.ok(
    html.indexOf("src/client-prefs.js") < html.indexOf("src/tokens.jsx"),
    "client-prefs.js should load before tokens.jsx",
  );
  assertIncludes(clientPrefs, [
    "moyeo-trip-recent-searches",
    "RECENT_SEARCHES_LIMIT = 10",
    "moyeo-trip-theme",
    "['system', 'light', 'dark']",
    "moyeo:theme-mode",
    "function cycleMoyeoThemeMode",
    "function watchMoyeoThemeMode",
    // 버전은 캡처에서도 실제 배포 버전이다 — 화면기획 값(1.0.4)을 덮어씌우지 않는다.
    "const APP_VERSION =",
  ], "client-only preferences");
  assert.ok(
    !tokens.includes("localStorage?.setItem(MOYEO_THEME_STORAGE_KEY"),
    "tokens.jsx must not persist the resolved system theme (that bug locked the app out of OS changes)",
  );
  assertIncludes(tokens, ["window.applyMoyeoTheme(window.getInitialMoyeoThemeMode())"], "theme applied before first paint");
  assertIncludes(extra, [
    "MoyeoRecentSearches",
    "data-testid=\"search-input\"",
    "data-testid=\"search-submit\"",
    "data-testid=\"search-clear\"",
    "data-testid=\"search-recent-clear\"",
    // 검색어를 확정하면 12-1 검색 결과 화면으로 간다 (ATTACH-COMPOSER-CANON §3)
    "window.MoyeoApi?.selectSearchKeyword?.(text)",
    "nav.go('search-results')",
  ], "12 search hands the keyword to 12-1");
  // 목데이터는 남아 있으면 안 된다 — 검색 결과·최근 검색어 모두 실제 근거만 쓴다.
  assertExcludes(extra, [
    "SEARCH_CAPTURE_RECENT",
    "SEARCH_POPULAR",
    "MOYEO_EXPLORE_ROOMS",
    "ExploreRoomCard",
  ], "12 search has no mock fallback");
  assert.ok(!extra.includes("<div style={{ fontSize: 14, color: T.text900 }}>경주 단풍</div>"), "12 search must not keep the static search field");
  // 인기 검색어 — 서버 집계 API 가 생겨 되살린 섹션 (BE 회신 반영 정본 §2-1).
  // 검색 횟수(`searchCount`)는 **감췄다** — QA 검색이 만든 숫자(「주왕산 326」)가 그대로
  // 보여 실제 인기와 무관해 보였다(사용자 결정). 등락은 서버가 열어줬다(2026-09-09):
  // `rankTrend`(UP·DOWN·SAME·NEW) · `rankChange`(변동 폭, 신규는 null), 기준은 **전일 순위**.
  assertIncludes(extra, [
    "window.MoyeoApi.popularKeywords(10)",
    "popular.length > 0 &&",
    "search-popular",
    "{row.rank}",
    "{row.keyword}",
  ], "12 인기 검색어는 서버가 준 rank·keyword 를 그린다");
  // 등락은 **서버 필드에서만** 나와야 한다. 화살표 글자가 있는 것으로는 부족하다 —
  // 예전에는 이 자리를 클라가 지어낸 `up: true` 목데이터가 채웠다(R1 위반).
  assertIncludes(extra, [
    "row.rankTrend",
    "row.rankChange",
    "case 'UP':",
    "case 'DOWN':",
    "case 'SAME':",
    "case 'NEW':",
    // 낡은 응답(등락 없음)에서는 아무것도 그리지 않는다
    "default: return null;",
    "popularRankTrend(row)",
    "전일 대비",
  ], "12 인기 검색어의 등락은 서버 rankTrend·rankChange 에서만 나온다");
  // 0건이면 빈 상태 문구가 아니라 섹션이 사라진다. 그리는 블록만 떼어 본다.
  const popularStart = extra.indexOf('data-testid="search-popular"');
  const popularBlock = extra.slice(popularStart, extra.indexOf("</React.Fragment>", popularStart));
  assert.ok(popularBlock.length > 200, "인기 검색어 블록을 찾지 못했다");
  assertExcludes(popularBlock, ["인기 검색어가 없어요", "up: true", "up: false"], "12 인기 검색어에 지어낸 순위 변동·빈 상태 문구가 없다");
  // ── 07 취향 · 28 취향 편집 (SIGNUP-GATE-CANON R4·R5) ──
  // 06-1 은 **가입 전에도** 후보 API 를 부른다 — profile/options 는 토큰 없이 200 이다(2026-08-30 확인).
  // 고른 id 는 그대로 가입 요청까지 들고 간다.
  assertIncludes(extra, [
    "window.MoyeoApi.profileOptions()",
    "window.__moyeoSignupTaste = { travelStyleIds: [...styleIds], interestedRegionIds: [...regionIds] }",
    "travelStyleIds: taste.travelStyleIds",
    "interestedRegionIds: taste.interestedRegionIds",
    "불러오는 중이에요…",
    "불러오지 못했어요.",
  ], "07 취향은 서버 후보를 받아 서버 id 를 가입 요청까지 나른다");
  // 서버 목록과 어긋난 옛 후보(앱이 지어낸 8종·8곳)도, 서버 시드를 옮겨 적은 거울 표도 없다.
  assertExcludes(extra, [
    "TASTE_STYLES",
    "TASTE_REGIONS",
    "SIGNUP_TRAVEL_STYLES",
    "SIGNUP_INTERESTED_REGIONS",
  ], "07 취향에 지어낸 후보도 하드코딩 거울 표도 없다");
  // 28 은 로그인 뒤라 서버 후보만 쓴다 — 못 받으면 빈 상태로 끝낸다(§2 정본 문구).
  assertIncludes(extra2, [
    "window.MoyeoApi.profileOptions()",
    "불러오는 중이에요…",
    "불러오지 못했어요.",
  ], "28 취향 편집은 서버 후보만 쓴다");
  assertExcludes(extra2, [
    "const STYLES = [",
    "const REGIONS = [",
    "React.useState(['자연', '사진'])",
  ], "28 취향 편집에 목 후보·목 선택이 없다");
  // 로그아웃·만료 뒤 로그인에는 가입 진행 표시(4/8)를 두지 않는다.
  assertIncludes(extra, ["returningLogin(nav.stack)", "!== 'onboarding'"], "08 재로그인에는 진행 표시가 없다");
  // K-04 생년월일·성별은 한 번 정하면 잠긴다. K-17 확정된 모임의 집합 장소는 참가자에게만.
  assertIncludes(extra2, ["profile-edit-locked-hint"], "28 은 생년월일·성별이 잠긴 까닭을 알린다");
  // 변경 기록 32 — 닉네임·캐릭터는 공개 프로필에, 비공개 정보에는 생년월일·성별만.
  const profileOrder = [">공개 프로필</div>", 'label="닉네임"', 'label="캐릭터"', ">자기소개</div>", ">여행 취향</div>", ">비공개 정보</div>", 'label="생년월일"', 'label="성별"', "생년월일과 성별은 공개 프로필에 표시되지 않아요."]
    .map((text) => extra2.indexOf(text));
  assert.ok(profileOrder.every((at, index) => at > (profileOrder[index - 1] ?? -1)), `28 의 항목 순서 ${profileOrder}`);
  assertIncludes(refined, ["room.detailHidden ?", "참가자에게만 공개돼요"], "11 은 가려진 집합 장소를 빈칸으로 두지 않는다");
  // 24 피드 글쓰기 — 제목·내용이 **둘 다** 비면 막는다 (2026-09-14 결정 ⑧).
  // 하나만 채우면 그대로 게시된다: 둘 중 하나를 필수로 만들면 안 된다.
  assertIncludes(extra2, [
    "feedContentWithTitle(feedTitle, content).length === 0",
    "'제목이나 내용 중 하나는 써 주세요.'",
  ], "24 는 제목·내용이 둘 다 빌 때만 막는다");
  assertExcludes(extra2, ["공백일 수 없습니다"], "서버 원문을 화면에 적지 않는다");
  assertIncludes(refined, ["function ExploreServerRoomCard"], "explore uses the server card only");
  assertExcludes(refined, ["MOYEO_EXPLORE_ROOMS", "function ExploreRoomCard"], "10 explore has no mock room list");
  assertIncludes(extra2, [
    "testId=\"settings-theme\"",
    "testId=\"settings-version\"",
    "testId=\"settings-contact\"",
    "testId=\"settings-rate\"",
    "testId=\"settings-oss-licenses\"",
    // 문의 문구는 "고객센터로 이어져요" 에서 바뀌었다 — 고객센터가 없는 개념이라
    // GitHub 이슈·이메일 두 갈래로 갈랐다(screens-extra2 infoDialogs.contact).
    // 이 단언이 옛 문구에 남아 있어 화면 쪽 결정과 어긋나 있었다.
    "버그 제보나 기능 제안은 GitHub 이슈로, 그 밖의 문의는 이메일로 보내 주세요.",
    "스토어 평가로 이동하기 전, 모여트립 사용 경험을 한 번 더 확인해요.",
    "window.cycleMoyeoThemeMode",
  ], "29 settings client-only rows");
  assert.ok(!extra2.includes('<Row label="버전" value="1.0.4 (최신)"/>'), "version row must read the real build version outside capture mode");
  // 29 정보 섹션 순서: 앱 평가하기 → 오픈소스 라이선스 → 로그아웃 (changeLog17 §2)
  assert.ok(
    extra2.indexOf('label="앱 평가하기"') < extra2.indexOf('label="오픈소스 라이선스"')
      && extra2.indexOf('label="오픈소스 라이선스"') < extra2.indexOf('label="로그아웃"'),
    "오픈소스 라이선스 row must sit between 앱 평가하기 and 로그아웃",
  );
  assertIncludes(additions5, [
    "function ScreenOssLicenses",
    "function ScreenOssLicenseDetail",
    "모여트립은 아래 오픈소스 소프트웨어의 도움을 받아 만들었어요.",
    "사용 중인 오픈소스",
    "오픈소스 라이선스가 아닌 자체 배포 SDK는 해당 사업자의 약관을 따라요.",
    "원문 확인 · ",
    "window.MoyeoOssLicenses",
  ], "29-4 · 29-4a screens");
  assertIncludes(ossLicenses, ["카카오 지도 SDK 이용약관", "Apache License", "moyeo.selectedOssLicense"], "embedded OSS data");
  assertIncludes(prototype, [
    "'oss-licenses': window.ScreenOssLicenses",
    "'oss-license-detail': window.ScreenOssLicenseDetail",
  ], "changeLog17 routes");
  assertIncludes(mobileApp, ["'oss-licenses': 'oss-licenses'", "'oss-license-detail': 'oss-license-detail'"], "changeLog17 route aliases");

  // ── 17-4a · 17-4b 인원수별 멘트 변형 ──
  // 라우트는 prototype(화면 표) 과 mobile-app(?screen= 별칭) 두 곳에 다 있어야 한다.
  // 한 곳만 있으면 캔버스에는 보이는데 캡처·PDF 에서 조용히 빠진다.
  assertIncludes(additions2, ["function ScreenCreatePeople({ initialMax = 5 })"], "17-4a·b 초기 최대 인원 prop");
  assertIncludes(prototype, [
    "'create-people-small': () => React.createElement(window.ScreenCreatePeople, { initialMax: 4 })",
    "'create-people-large': () => React.createElement(window.ScreenCreatePeople, { initialMax: 10 })",
  ], "17-4a·17-4b routes");
  assertIncludes(mobileApp, [
    "'create-people-small': 'create-people-small'",
    "'create-people-large': 'create-people-large'",
  ], "17-4a·17-4b route aliases");

  // ── 목데이터 → 실데이터: 20-2 첨부 · 투표 · 방별 알림 · 집합 정보 · 동행자 · 승인/거절 ──
  assertIncludes(refined, [
    "chat-card-poll-",
    "chat-card-location-",
    "chat-card-tourism-",
    "chat-card-settlement-",
    "poll-option-",
    "MoyeoApi.cancelPollVote(roomId, message.messageId)",
    "MoyeoApi.votePollOption(roomId, message.messageId, option.optionId)",
    "MoyeoApi.pollPercent(poll, option)",
  ], "20 채팅방 특수 메시지 카드·투표 참여");
  // ── 21 특수 메시지 6종은 20 과 **같은 카드 컴포넌트**로 그린다 ──
  // 예전 21 은 `대응 API 가 없다` 는 틀린 주석과 함께 하드코딩된 빈 화면이었다.
  // 6종 전부 API 가 있다 — 다시 비워 두거나 예시 카드를 지어내면 안 된다.
  assertIncludes(refined, [
    // roomId·mine·onReport 는 정산 카드의 신고 진입점이 쓴다 (2026-09-14).
    // 21 견본 화면은 그 셋을 넘기지 않아 기본값으로 신고 버튼이 그려지지 않는다.
    "function SpecialMessageCard({ message, voting = false, onVote = null, roomId = null, mine = false, onReport = null, onPhotoReady = null })",
    "function SystemMessageNote({ message, style })",
    "function isSpecialMessageCard(message)",
    "  SpecialMessageCard,",
    "  SystemMessageNote,",
  ], "20 · 21 공용 특수 메시지 카드");
  assertIncludes(extra, [
    "const SPECIAL_MESSAGE_KINDS = [",
    "{ type: 'TOURISM_CONTENT', label: '장소' }",
    "{ type: 'LOCATION', label: '지도 · 만남' }",
    "{ type: 'POLL', label: '투표' }",
    "{ type: 'SETTLEMENT_MEMO', label: '정산 메모' }",
    "{ type: 'IMAGE', label: '사진' }",
    "{ type: 'SYSTEM', label: '시스템' }",
    "MoyeoApi.roomMessages(roomId, { limit: 50 })",
    "<SpecialMessageCard",
    "<SystemMessageNote",
    "data-testid={`msgs-sample-${kind.type}`}",
  ], "21 특수 메시지 6종은 실제 서버 메시지로 그린다");
  assert.ok(
    !extra.includes("20-2 특수 메시지 6종은 대응 API 가 없다"),
    "21 특수 메시지에 `대응 API 가 없다` 는 틀린 주석이 되돌아오면 안 된다",
  );
  // 캡처 스크롤 대상은 **실제 스크롤 컨테이너**여야 한다. 카카오 지도 내부 div 를 고르면
  // 2페이지째가 1페이지와 똑같이 찍혀 아래 카드가 조용히 빠진다.
  assertIncludes(mobileApp, [
    "['auto', 'scroll'].includes(window.getComputedStyle(el).overflowY)",
    "!el.closest('[data-moyeo-map]')",
  ], "캡처 스크롤 대상 선택");
  // 사진·장소·지도 전송은 20-2a~20-2c 작성 화면으로 옮겼다 (미리보기 없이 바로 나가면 정본 R2 위반).
  assertIncludes(additions2, [
    "MoyeoApi.roomNotificationSetting(roomId)",
    "MoyeoApi.updateRoomNotificationSetting(roomId, next)",
    "chat-menu-room-alarm",
    "MoyeoApi.roomCompanions(roomId)",
    "MoyeoApi.kickRoomMember(roomId, member.userId, reason)",
    "MoyeoApi.reviewCompanion(roomId, item.userId",
    "companion-review-",
  ], "20-2 첨부 전송 · 20-1 방별 알림 · 27-1 동행자");
  // 20-2 첨부 메뉴의 타일 6개는 전부 자기 작성 화면으로 간다 (ATTACH-COMPOSER-CANON §0).
  // 예전에는 여섯 개가 전부 21(특수 메시지 견본)로 갔고, 투표·정산은 입력 자리 자체가 없었다.
  assertIncludes(additions2, [
    "route: 'attach-photo'",
    "route: 'attach-place'",
    "route: 'attach-map'",
    "route: 'attach-poll'",
    "route: 'attach-settlement'",
    "route: 'attach-notice'",
    "onClick={() => nav.go(it.route)}",
  ], "20-2 첨부 타일 6개는 각자의 작성 화면으로 간다");
  assert.ok(
    !additions2.includes("nav.go('msgs')"),
    "첨부 타일이 21 특수 메시지 견본으로 되돌아가면 안 된다 (ATTACH-COMPOSER-CANON §0)",
  );
  // 작성 화면 6종 — 전송은 전부 서버 엔드포인트로 간다 (목 전송 없음).
  assertIncludes(attach, [
    "function ScreenAttachPhoto",
    "function ScreenAttachPlace",
    "function ScreenAttachMap",
    "function ScreenAttachPoll",
    "function ScreenAttachSettlement",
    "function ScreenAttachNotice",
    "function ScreenSearchResults",
    "MoyeoApi.shareRoomImage(roomId, file, caption)",
    "MoyeoApi.shareRoomTourismContent(roomId, picked.contentId)",
    "MoyeoApi.shareRoomLocation(roomId)",
    "MoyeoApi.createRoomPoll(roomId, { question: question.trim(), options: filled, anonymous })",
    "MoyeoApi.shareRoomSettlementMemo(roomId,",
    "MoyeoApi.createRoomNotice(roomId, content, pinned)",
    // 20-2b 는 30개를 받는다 — 앱 둘과 같은 크기다. 예전에는 20개였고, 검색어가 비면
    // 아예 부르지 않아 웹만 빈 화면으로 찍혔다 (사용자 지적 2026-09-09).
    "MoyeoTourism.list({ keyword, size: 30, includeTransport: true })",
    "MoyeoApi.searchCourses(keyword)",
  ], "20-2a~20-2f · 12-1 은 서버 엔드포인트만 쓴다");
  // R4 정산은 송금이 아니다 · R5 투표는 2~5개 · 익명 기본
  assertIncludes(attach, [
    "모여트립은 송금을 하지 않아요. 실제 정산은 각자 하셔야 해요.",
    "Math.ceil(amount / count / 10) * 10",
    "ATTACH_POLL_MIN_OPTIONS = 2",
    "ATTACH_POLL_MAX_OPTIONS = 5",
    "React.useState(true)",
  ], "정산·투표 규칙 (ATTACH-COMPOSER-CANON R4·R5)");
  // §2 공지는 제목이 없다 — 작성 화면에도, 이력 카드에도 제목 자리를 두지 않는다.
  assert.ok(
    !attach.includes("공지 제목") && !attach.includes("notice-title"),
    "20-2f 공지 작성에는 제목 입력 칸이 없다 (ATTACH-COMPOSER-CANON §2)",
  );
  assert.ok(
    !additions.includes("{serverCourse?.title || serverRoom?.title || '공지'}"),
    "20-3 공지 이력에 코스·방 제목을 카드 제목 자리로 쓰면 모든 공지 제목이 같아진다 (§2)",
  );
  // R5-1 상단 고정은 최대 1개. "최대 3" 표기가 되돌아오면 안 된다.
  assertIncludes(attach, [
    "채팅방 맨 위에 계속 보여요.",
    "지금 고정된 공지가 있어요. 이걸 고정하면 그 공지는 풀려요.",
    "MoyeoApi.updateRoomNotice(roomId, notice.noticeId, { pinned: false })",
  ], "20-2f 고정은 최대 1개 (ATTACH-COMPOSER-CANON R5-1)");
  // 머리글에 `고정 2 / 최대 1` 처럼 모순된 숫자를 쓰지 않는다 (2026-08-31 사용자 지적).
  // 서버에 고정이 여러 건 남아 있어도 화면에서는 가장 최근 1건만 고정으로 보여준다.
  assertIncludes(additions, [
    "고정 {serverPinned.length}</div>",
    "상단 고정은 하나만 둘 수 있어요",
    "가장 최근 하나만 고정으로 보여 줘요",
    "const serverPinned = pinnedSorted.slice(0, 1);",
  ], "20-3 머리글·안내는 고정 1개 기준");
  assertExcludes(additions, ["고정 {serverPinned.length} / 최대 1"], "20-3 머리글에 `/ 최대 1` 같은 모순 표기를 남기지 않는다");
  assertExcludes(additions, ["최대 3", "고정은 최대 3개까지예요"], "고정 최대 3 표기가 되돌아오면 안 된다");
  // R6~R9 검색 결과는 코스이고, 평가가 없으면 별점을 지어내지 않는다.
  assertIncludes(attach, [
    "course.averageRating == null",
    "평가 없음",
    "검색 결과가 없어요",
  ], "12-1 검색 결과 (ATTACH-COMPOSER-CANON R6~R9)");
  // §4 14 코스 상세 · 모집 중인 모임 보기 — 코스로 열린 모집을 실제로 부른다.
  assertIncludes(refined, [
    "MoyeoApi.courseChatRooms(course.courseId)",
    "course-rooms-open",
    "course-rooms-sheet",
    "지금 모집 중인 모임이 없어요.",
  ], "14 모집 중인 모임 보기 (ATTACH-COMPOSER-CANON §4)");
  assertIncludes(api, [
    "/api/v1/travel-courses/search",
    "/api/v1/travel-courses/${courseId}/chat-rooms",
  ], "12-1 · 14 근거 API");
  // 13-1 내보내기 안내 — 알림을 거치지 않고 들어와도 내 강퇴 이력으로 채운다.
  assertIncludes(extra, [
    "window.MoyeoApi.myKickHistories()",
    "removal-reason-state",
  ], "13-1 은 my-kick-histories 로도 채워진다");
  assertIncludes(additions, [
    "MoyeoApi.meetingEditRoomId()",
    "MoyeoApi.updateMeetingInfo(editRoomId, window.MoyeoApi.buildMeetingInfoRequest(editRoom",
    "meeting-info-edit",
    // 18-1 여행 경로의 「수정」은 모집 **만들기** 2/5 가 아니라 18-5 집합 정보 수정으로 간다 (W-134).
    "nav.go('meeting-edit')",
    // 집합 시간은 화면에서 고른다 — 07:50 고정값을 그리기만 하던 자리다 (CREATE-037).
    "meeting-time-input",
  ], "17-3 집합 정보 수정(호스트)");
  assertIncludes(gaps, [
    "MoyeoApi.selectMeetingEditRoom(roomId)",
  ], "18-5 에서 지도 핀은 17-3 화면으로 넘어가 고친다");
  assertIncludes(extra, [
    "MoyeoApi.roomApplications(roomId)",
    "MoyeoApi.approveApplication(roomId, applicationId)",
    "MoyeoApi.rejectApplication(roomId, applicationId)",
    "host-application-",
    "MoyeoApi.leaveRoom(roomId)",
  ], "18 승인·거절 · 20-1 나가기");

  // ── ATTACH-COMPOSER-CANON §6 신설 화면 11종 + 기존 화면에 더한 것 ──
  assertIncludes(api, [
    "/api/v1/chat-rooms/my/favorites",                          // 26-1 찜한 모집
    "/api/v1/travel-courses/me/favorites",                      // 26 찜한 코스
    "/api/v1/travel-courses/chat-rooms/${roomId}/rating",       // 27-4 코스 평가
    "deleteRoomNotice",                                         // 20-3a 공지 삭제 (전용 엔드포인트)
  ], "§6 신설 화면의 근거 API");
  // 12-2 태그로 모임 찾기는 **없는 기능**이다 (2026-08-31 사용자 확인) — 화면·라우트·호출부 전부 없다.
  // API 두 개가 있는 것만 보고 만들어낸 화면이었고, 서버가 그 API 를 지운 이유가 기능이 없기 때문이었다.
  assertExcludes(gaps, [
    "ScreenTagSearch",
    "roomsByCourseTagName",
    "태그로 찾기",
  ], "12-2 태그로 찾기 화면은 없다");
  assertExcludes(extra, [
    "search-tag-entry",
    "태그로 모임 찾기",
  ], "12 검색에 태그로 모임 찾기 진입 행은 없다");
  assertExcludes(refined, [
    "selectCourseTag",
    "nav.go('tag-search')",
  ], "14 코스 상세의 태그 칩은 표시 전용이다");
  assertExcludes(api, [
    "/api/v1/chat-rooms/search/course-tags/",
    "roomsByCourseTagName",
  ], "삭제된 course-tags 호출부는 없다");
  // 태그 **표시**용 GET /travel-courses/tags 는 남는다 (09 홈 필터 칩 · 10 탐색).
  assertIncludes(api, ["/api/v1/travel-courses/tags"], "코스 태그 목록은 표시용으로 남는다");
  // 40040 INVALID_MAP_SEARCH_AREA — radiusKm 상한 200km (BE 회신 §3-3). 웹은 120 고정이라
  // 지금은 안 걸리지만 처리 경로는 있어야 한다.
  assertIncludes(api, ["isInvalidMapAreaError", "'40040'"], "40040 은 전용 분기로 판별한다");
  // 문구는 **`userFacingError` 를 거친다.** 예전에는 `setAreaError(error.message)` 로 예외 원문을
  // 그대로 그렸는데, 그 자리는 연결이 끊긴 순간의 `TypeError: Failed to fetch` 나 내부 호스트명이
  // 사용자에게 새는 길이었다(안드로이드가 같은 자리에서 실제로 노출했다).
  // `userFacingError` 는 서버가 준 한국어 사유는 그대로 통과시키므로 40040 문구는 달라지지 않는다.
  assertIncludes(refined, [
    "window.MoyeoApi.isInvalidMapAreaError(error)",
    "setAreaError(window.userFacingError(error,",
    "explore-map-area-error",
  ], "10-1 지도는 40040 을 오류 문구로 그린다(예외 원문을 그대로 쓰지 않는다)");
  assertExcludes(refined, ["setAreaError(error.message)"], "예외 원문을 화면에 그대로 올리지 않는다");
  // 27-1 매너 점수 — 별점 입력이 생기기 전에는 mannerScore 를 만드는 사람이 아무도 없었다 (§6-2).
  assertIncludes(additions2, [
    "GapStarRating",
    "companion-manner-",
    "mannerScore: scores[item.userId]",
    "매너 점수는 <b>다음 모임의 호스트</b>가 보고",
    "trip-message-course-rating",
  ], "27-1 매너 점수 별점 + 27-4 진입점");
  // 안 매긴 매너 점수를 앱이 지어내면 안 된다 — 점수를 매긴 동행자만 보낸다.
  assertIncludes(additions2, ["if (score < 1) return false;"], "매기지 않은 매너 점수는 보내지 않는다");
  assertExcludes(additions2, ["MANNER_SCORE_DEFAULT"], "매너 점수 기본값을 두지 않는다");
  // 27-1 · 27-4 가 고르는 방은 **다녀온 여행**이어야 한다.
  // `ended` 만 보면 모집 취소(CANCELLED) 방이 걸려 companions 가 409 를 주고 화면이 빈다.
  assertIncludes(api, [
    "return Boolean(room?.ended) && room?.status === 'CONFIRMED';",
    "completedTripRoomId",
  ], "다녀온 여행 판정은 ended && CONFIRMED");
  // 27-1 · 27-4 · 33 은 요약 객체를 그대로 받는다 — 판정에 쓰는 두 필드가 거기에만 있다.
  assertIncludes(additions2, ["MoyeoApi.completedTripRoom()"], "27-1 은 다녀온 여행만 연다");
  assertIncludes(gaps, ["MoyeoApi.completedTripRoom()"], "27-4 는 다녀온 여행만 연다");
  // ── 2026-09-14 서버 추가 필드 두 개 ──
  // myCourseRating: 27-4 재진입에 내가 준 별을 다시 그린다. 없으면(배포 전) null 이다.
  assertIncludes(api, ["myCourseRating(room)", "canPublishCourse(room)"], "여행 요약의 두 판정값");
  assertIncludes(api, ["return room?.coursePublicationAvailable !== false;"], "없는 키를 「공개 불가」로 읽지 않는다");
  assertIncludes(gaps, [
    "MoyeoApi.myCourseRating(room)",
    "course-rating-saved",
    "이미 별 {savedScore}개를 남기셨어요",
  ], "27-4 는 이미 남긴 별을 다시 그린다");
  // coursePublicationAvailable: 이미 공개한 코스에는 false — 진입점도 CTA 도 사라진다.
  assertIncludes(additions2, [
    "MoyeoApi.canPublishCourse(room)",
    "trip-message-course-publish",
    "already-published",
    "이미 공개한 코스예요.",
  ], "이미 공개한 코스에는 공개 버튼을 두지 않는다");
  // 27-3 코스 공개 — `공개할게요` 가 화면만 넘기고 서버를 안 불렀다 (iOS 도 같은 결함이었다).
  assertIncludes(api, ["/api/v1/travel-courses/${courseId}/publication"], "27-3 코스 공개 API");
  assertIncludes(additions2, [
    "MoyeoApi.publishCourse(course.courseId",
    "course-publish-title",
    "course-publish-description",
    "course-publish-confirm",
  ], "27-3 은 실제로 코스를 공개한다");
  // 결정 ⑨ — 코스 이름 한도는 서버 `@Size(max = 100)` 과 같은 100 이다. 예전에는 27-3 만 24 라,
  // 100자로 지은 코스 이름이 공개 화면에서만 잘렸다. 24 로 되돌아가면 여기서 잡힌다.
  assertIncludes(additions2, [
    "const COURSE_PUBLISH_TITLE_LIMIT = 100;",
    "maxLength={COURSE_PUBLISH_TITLE_LIMIT}",
    "course-publish-title-count",
  ], "27-3 코스 이름 한도는 서버와 같은 100 자");
  assertExcludes(additions2, ["maxLength={24}"], "화면 한도를 서버보다 좁게 막지 않는다");
  // DELETE /users/me/friends/{...} 의 경로 변수는 friendshipId 가 아니라 상대 userId 다.
  assertIncludes(api, ["removeFriend: (friendUserId)"], "친구 끊기 경로 변수는 상대 userId");
  // 되돌릴 수 없는 동작은 반드시 확인 단계를 거친다 (신청 취소 · 차단 해제 · 친구 끊기 · 공지 삭제).
  assertIncludes(extra, ["askCancelApplication", "nav.go('apply-cancel')"], "19-2 참가 신청 취소 확인");
  assertIncludes(additions2, ["askUnblock", "nav.go('unblock-confirm')"], "29-1a 차단 해제 확인");
  assertIncludes(additions2, ["openFriendManage", "nav.go('friend-manage')"], "27-2a 친구 정리");
  assertIncludes(gaps, ["notice-delete-confirm", "MoyeoApi.deleteRoomNotice"], "20-3a 공지 삭제 확인");
  assertExcludes(extra, ["cancelServerApplication"], "19-1 은 확인 없이 바로 취소하지 않는다");
  // 18-4 확정/모집 취소 — 최소 인원은 서버 값(minimumParticipants)으로만 잠근다 (숫자를 지어내지 않는다).
  assertIncludes(gaps, [
    "room.minimumParticipants",
    "MoyeoApi.changeRoomStatus(roomId, next)",
    "trip-status-confirm",
  ], "18-4 여행 확정 / 모집 취소");
  assertIncludes(extra, ["host-trip-status", "host-meeting-edit"], "18 모집 관리에서 18-4 · 18-5 로 간다");
  // 확정·취소된 모집은 서버가 집합 정보 수정을 막는다. 취소된 모집에는 앞으로의 처리 안내도 적지 않는다.
  assertIncludes(extra, [
    'data-testid="host-meeting-edit" disabled={!recruiting}',
    "{canDecide && <div style={{ fontSize: 11, color: T.text500 }}>48시간 후 자동 거절</div>}",
    "{waitlist.length > 0 && canDecide && ",
  ], "18 모집 관리의 취소·확정 상태");
  // 20-1c — "이 모임만" 이라고 써놓고 전역 방해금지(29-2)로 보내면 안 된다.
  assertIncludes(additions2, ["label=\"알림 설정\" sub=\"이 모임의 알림만 끄기\" onClick={() => nav.go('room-notif')}"], "20-1c 이 모임 알림");
  // 31-1 — 화면을 새로 만들지 않고 role 로 가른다.
  assertIncludes(extra, [
    "이 모임에서<br/>나갈까요?",
    "confirm: '나가기'",
    "confirm: '모임 종료'",
    "ScreenLeaveMember",
  ], "31-1 참가자 나가기 (역할별 문구)");
  // 08-A 의 '비밀번호를 잊으셨나요?' 는 08-H 로 간다 (같은 화면에서 조용히 메일만 보내지 않는다).
  assertIncludes(extra, ["nav.go('password-reset')"], "08-H 비밀번호 재설정 진입");
  // 코스 썸네일은 상대 경로다 — moyeo-api 한 곳에서만 CDN 절대 URL 로 바꾼다 (§2-9).
  assertIncludes(api, ["moyeo-trip-cdn.jayden-bin.cc", "MEDIA_KEY_PATTERN", "normalizeMedia"], "코스 썸네일 CDN 정규화");
  assertExcludes(refined, ["moyeo-trip-cdn"], "CDN 접두사를 화면마다 흩지 않는다");
  assertExcludes(gaps, ["moyeo-trip-cdn"], "CDN 접두사를 화면마다 흩지 않는다");

  // ── §4-1 섹션 누락: API 가 있는데 웹만 안 그리던 섹션들 ──
  // 14 코스 상세 · 여행자 코스(작성자) — GET travel-courses/{id} 의 creatorNickname 계열을 쓴다.
  assertIncludes(refined, [
    "course.creatorNickname",
    "course.creatorTravelStartDate",
    "course.chatRoomCount",
    "님이 다녀온 코스",
    "여행 후 공개",
    "이 코스로 떠난 모임 ",
    "course-publisher",
  ], "14 코스 상세 · 여행자 코스 카드 (안드로이드 CoursePublisherRow 와 같은 줄)");
  // 14 작성자 프로필 이미지 (2026-09-02 서버 추가) — 이미지가 있으면 반드시 이미지다.
  // 닉네임에서 뽑은 동물 아바타로 떨어지는 것은 creatorProfileImageUrl 이 null 일 때뿐이다.
  assertIncludes(refined, [
    "<ProfileAvatar src={course.creatorProfileImageUrl} nickname={publisherNickname} size={30}/>",
  ], "14 코스 상세 작성자 아바타는 creatorProfileImageUrl 을 그린다");
  assert.ok(
    !/<ProfileAvatar nickname=\{publisherNickname\}/.test(refined),
    "14 작성자 아바타가 이미지 없이 닉네임만 쓰던 코드로 되돌아가면 안 된다 (고양이 이모지 재발)",
  );
  // 이미지 로딩은 다른 화면과 같은 CachedImage 를 쓴다 — 아바타는 실패했을 때만 나오는 fallback 이다.
  assertIncludes(refined, ["<CachedImage src={src} alt=\"\" fallback={nicknameAvatar}"], "ProfileAvatar 는 CachedImage 로 그린다");
  // creatorProfileImageUrl 도 이미지 필드 정규화 한 곳을 지난다 (§2-9).
  assertIncludes(api, ["creatorProfileImageUrl"], "이미지 필드 정규화 목록에 creatorProfileImageUrl 이 있다");

  // ── 23 · 23-1 피드 댓글 · 커서 페이지네이션 (2026-09-02 서버 변경) ──
  // 응답이 배열에서 `{comments, nextId}` 로 바뀌었다 — 배열로 다루면 댓글이 0건으로 보인다.
  assertIncludes(api, [
    "feedComments: (feedId, { beforeCommentId, limit } = {}) => request(apiPath`/api/v1/feeds/${feedId}/comments` + query({ beforeCommentId, limit }))",
  ], "댓글 조회는 feeds 와 같은 방식으로 커서를 넘긴다");
  assert.ok(
    !/feedComments\(feedId\)\s*\n?\s*\.then\(\(result\) => \{ if \(Array\.isArray\(result\)\)/.test(additions3),
    "댓글 응답을 배열로 다루던 코드가 되돌아오면 안 된다 (댓글이 0건으로 보인다)",
  );
  // 23 은 최상위 댓글 3건 + 대댓글 2건까지 보여주고 나머지는 23-1 로 넘긴다
  // (PDF-REVIEW-2026-08-31 §F1 · 정본 FEED-COMMENT-PREVIEW-CANON 2026-09-14).
  assertIncludes(refined, [
    "const FEED_DETAIL_COMMENT_PREVIEW = 3;",
    "const FEED_DETAIL_REPLY_PREVIEW = 2;",
    "window.MoyeoApi.feedComments(feedId, { limit: FEED_DETAIL_COMMENT_PREVIEW })",
    "feed-detail-comment-preview",
    "댓글 {feed.commentCount}개 전체 보기 →",
    "feed-comments-open",
    "첫 댓글을 남겨 보세요.",
    "답글 {hiddenReplies}개 더 보기",
    "replies.slice(0, FEED_DETAIL_REPLY_PREVIEW)",
  ], "23 피드 상세 · 최상위 3건 + 대댓글 2건 + 아래쪽 진입 줄 하나");
  // 진입 줄은 **댓글 아래 하나뿐이다** — 위의 「좋아요 N개 · 댓글 N개」는 개수 표시로만 남는다.
  assert.ok(
    !refined.includes("댓글 {feed.commentCount}개 모두 보기 →"),
    "댓글 위쪽의 진입 링크가 되돌아오면 안 된다 (같은 기능이 두 군데가 된다 · 정본 §규칙)",
  );
  assertIncludes(refined, ["feed-detail-comment-count"], "위 줄은 개수 표시만 한다");
  // 「방문지 N곳」 → 14 코스 상세. courseId 가 없으면 누를 수 있는 모양을 주지 않는다.
  assertIncludes(refined, [
    "feed.trip.courseId != null ? (",
    "window.MoyeoApi.selectCourse(feed.trip.courseId); nav.go && nav.go('course');",
    "aria-label={`방문지 ${feed.trip.places.length}곳 · 코스 상세 보기`}",
  ], "23 「방문지 N곳」 타일이 14 코스 상세로 간다 (정본 2026-09-14 보충)");
  // 돌아왔을 때 스크롤이 맨 위로 튀지 않는다 — 라우터가 화면을 다시 만들기 때문이다.
  assertIncludes(refined, [
    "window.useTabScroll(`feed.detail:${feed?.feedId ?? ''}`)",
    "ref={bodyScroll.ref} onScroll={bodyScroll.onScroll}",
  ], "23 피드 상세 스크롤 위치는 코스 상세에 다녀와도 유지된다");
  // ── 신고 문구 정본 (REPORT-COPY-CANON · 2026-09-14) ──
  // 같은 오류 코드가 들어온 경로에 따라 다른 문장이 되면 안 된다.
  assertIncludes(refined, [
    "40046: '본인이 쓴 댓글은 신고할 수 없어요.',",
    "40922: '이미 신고한 댓글이에요.',",
    "40422: '삭제된 댓글이에요.',",
    "40306: '볼 수 없는 피드의 댓글이에요.',",
    "40044: '본인이 연 모집은 신고할 수 없어요.',",
    "40920: '이미 신고한 모집이에요.',",
    "40045: '자기 자신은 신고할 수 없어요.',",
    "40921: '이미 신고한 사용자예요.',",
    "const REPORT_SUBMIT_FAILED = '신고를 접수하지 못했어요.';",
    "const notice = MEMBER_REPORT_NOTICES[String(submitError?.code || '')];",
  ], "신고 문구는 오류 코드당 한 문장이다");
  assert.ok(
    !refined.includes("이미 신고한 멤버예요."),
    "정산 카드 경로만 다른 문장을 쓰던 자리가 되돌아오면 안 된다 (40921 은 '이미 신고한 사용자예요.')",
  );
  assert.ok(
    !refined.includes("신고를 접수하지 못했어요. 잠시 후 다시 시도해 주세요.")
      && !additions2.includes("신고를 접수하지 못했어요. 잠시 후 다시 시도해 주세요."),
    "실패 기본 문구는 한 문장이다 (정본 §발견된 어긋남)",
  );
  assertIncludes(additions2, [
    "'본인이 쓴 피드는 신고할 수 없어요.'",
    "window.REPORT_SUBMIT_FAILED",
  ], "30-2 피드 신고도 같은 표를 쓴다");
  // ── 13-2 내보내진 기록 (2026-09-14) ──
  // 강퇴는 자리가 둘이고 기대값이 **반대**다 (정본 RELATIVE-TIME-CANON 「강퇴는 자리가 둘이다」).
  //  · 통지 줄(13-1, 내게 일어난 일 한 줄) → 상대 시각 `어제 · 호스트 결정`
  //  · 이력 목록(13-2, 여러 건을 훑는 표) → 절대 날짜, **날짜까지만** `2026.09.12`
  assertIncludes(api, [
    "formatDateOnly(dateTimeText) {",
  ], "날짜만 내는 표시 유틸이 있다");
  assertIncludes(gaps, [
    "window.MoyeoApi.formatDateOnly(row.kickedAt)",
  ], "13-2 이력 목록은 날짜까지만 낸다 (iOS·안드로이드와 같다)");
  assert.ok(
    !gaps.includes("formatDateTime(row.kickedAt)"),
    "웹만 `2026.09.12 17:11` 로 시:분을 붙이던 코드가 되돌아오면 안 된다",
  );
  assertIncludes(extra, [
    "`${window.MoyeoApi.formatRelative(kick.kickedAt)} · 호스트 결정`",
  ], "13-1 통지 줄은 상대 시각이다 — 이력 목록과 섞지 않는다");
  // 웹만 화면은 있는데 들어갈 길이 없었다 — 라우트로만 열렸다(2026-09-14 검증).
  // iOS·안드로이드가 둘 다 설정 › 계정에 두고 있다. 2026-09-09 에 뺀 것은 13-1 안내 화면의
  // 「전체 보기」 버튼이고 **설정 항목과는 다른 자리**다.
  assertIncludes(extra2, [
    "<Row label=\"내보내진 기록\" onClick={() => nav.go('kick-history')} testId=\"settings-kick-history\"/>",
  ], "설정 › 계정에 13-2 진입점이 있다 (iOS·안드로이드와 같은 자리·같은 문구)");

  // ── 10 탐색 무한 스크롤 (커서 · 2026-09-14) ──
  // 21번째 모집부터 볼 방법이 없던 자리다. 커서는 직전 페이지 마지막 roomId 이고,
  // 받은 개수가 limit 보다 적으면 마지막 페이지다.
  assertIncludes(api, [
    "searchRooms: ({ keyword, cursor, limit } = {}) => request('/api/v1/chat-rooms/search' + query({ keyword, cursor, limit }))",
  ], "검색 API 가 커서를 받는다");
  assertIncludes(refined, [
    "const EXPLORE_PAGE_SIZE = 20;",
    "window.MoyeoApi.searchRooms({ cursor, limit: EXPLORE_PAGE_SIZE })",
    "const cursor = current[current.length - 1]?.roomId;",
    "if (rows.length < EXPLORE_PAGE_SIZE || fresh.length === 0) setAtEnd(true);",
    "list.scrollTop + list.clientHeight >= list.scrollHeight - 120",
  ], "10 탐색 · 커서 무한 스크롤");
  // 커서가 실서버에 배포되기 전에는 서버가 첫 페이지를 다시 준다 — 중복을 걸러낸다.
  assertIncludes(refined, [
    "const seen = new Set(current.map((room) => String(room.roomId)));",
    "const fresh = rows.filter((room) => room?.roomId != null && !seen.has(String(room.roomId)));",
  ], "이미 가진 roomId 는 건너뛴다 (커서 미배포 서버에서 같은 카드가 두 번 나오지 않는다)");
  // 23-1 은 무한 스크롤로 다음 묶음을 받는다 — 한 번에 전부 받지 않는다.
  assertIncludes(additions3, [
    "window.MoyeoApi.feedComments(feedId, { beforeCommentId: nextId, limit: FEED_COMMENTS_PAGE_SIZE })",
    "setNextId(result.nextId ?? null)",
    "list.scrollTop + list.clientHeight >= list.scrollHeight - 120",
    "feed-comments-scroll",
  ], "23-1 댓글 전체 보기 · 커서 무한 스크롤");
  // 두 화면이 같은 댓글 한 줄을 쓴다 — 각자 그리면 아바타·시각 표기가 갈린다.
  assertIncludes(additions3, ["function FeedCommentRow("], "23 과 23-1 이 같은 댓글 행 컴포넌트를 쓴다");
  // 29-3 계정 탈퇴 · 참여 중인 여행 경고 — GET chat-rooms/my 가 근거다.
  assertIncludes(additions3, [
    "window.useTabData('my.rooms', () => window.MoyeoApi.myRooms()",
    "참여 중인 여행이 ",
    "탈퇴하면 동행자들에게 갑자기 빈자리가 생겨요. 나가기 처리를 먼저 해 주세요.",
    "account-delete-joined-trips",
  ], "29-3 계정 탈퇴 · 참여 중인 여행 경고");
  assert.ok(
    !additions3.includes("참여 중인 모임 경고는 조회 API 가 없어 두지 않는다"),
    "조회 API 는 있다 — 섹션을 지운 근거 주석이 되돌아오면 안 된다",
  );
  // 27-1 여행 마무리 · 동행자가 없거나 못 받았을 때도 자리를 남긴다.
  assertIncludes(additions2, [
    "trip-message-companions-state",
    "아직 함께 여행한 친구가 없어요.",
  ], "27-1 동행자 목록 빈 상태 (안드로이드 trip-message-empty 와 같은 문구)");
  // 31 나가기 안내 문구는 세 플랫폼이 글자 그대로 같다.
  assert.ok(
    extra.includes("채팅방은 14일 동안 읽기 전용으로 유지된 후 사라져요.") && !extra.includes("read-only로 유지된"),
    "31 나가기 안내는 안드로이드·iOS 와 같은 '읽기 전용' 표기를 쓴다",
  );

  for (const route of routes) {
    assert.ok(mobileApp.includes(route), `mobile-app route map should include ${route}`);
  }
  assertIncludes(mobileApp, [
    "profileImage: 'prof-2'",
    "'profile-image': 'prof-2'",
    "'prof-2': 'prof-2'",
    "profileBasic: 'prof-3'",
    "'profile-basic': 'prof-3'",
    "'prof-3': 'prof-3'",
    "profileTaste: 'prof-4'",
    "'profile-taste': 'prof-4'",
    "'prof-4': 'prof-4'",
    "profileTasteEdit: 'profile-taste-edit'",
    "'profile-taste-edit': 'profile-taste-edit'",
    "leave: 'leave-alert'",
  ], "direct route aliases");
  assertIncludes(additions2, ["nav.go('leave-alert')"], "leave alert entry point");
  assert.ok(!additions2.includes("nav.go('leave')"), "leave action must not target a missing route");
  assertIncludes(mobileApp, [
    "getForcedTheme",
    "window.applyMoyeoTheme?.(forcedTheme)",
    "window.watchMoyeoThemeMode?.()",
    "getInitialScroll",
    "scrollLargestScrollable",
    "mw-letterbox",
    "mw-device-shell",
    "display: none",
    "window.PrototypePhone",
    "mw-offline-banner",
    "data-network-action",
    "border-radius: 0",
    ".mw-stage-crop .moyeo-web-phone",
  ], "mobile-app.jsx");

  assertIncludes(mobileApp, [
    "height: 100dvh",
    "const nextScale = box.width / 393",
    "setLogicalHeight(box.height / nextScale)",
    "width: min(100vw, calc(100dvh * 393 / 852))",
  ], "letterbox sizing");
  assert.ok(!mobileApp.includes("mw-theme-button"), "production web should not render the visual QA theme button");
  assertIncludes(observability, [
    "browser.sentry-cdn.com/10.69.0/",
    "script.integrity = 'sha384-",
    "if (!dsn) return",
    "sendDefaultPii: false",
    "tracesSampleRate",
  ], "Sentry safe scaffold");
  assert.ok(!standaloneWorkflow.includes("SENTRY_AUTH_TOKEN"), "static web deploy must not expose a Sentry auth token");
  assert.ok(!observability.includes("beforeSend(event)"), "Sentry must not add payload mutation that could re-enable PII");

  assertIncludes(refined, [
    "assets/splash-generated.webp",
    "assets/splash-generated-night.webp",
    "weather-sunny-cheomseongdae",
    "weather-heavy-rain-woljeonggyo",
    "data-weather-hero-image=\"active\"",
  ], "refined screens");
  assertIncludes(refined, [
    "moyeo-web-phone",
    "padding: '10px 8px 30px'",
    "height: 96",
  ], "web phone frame spacing");
  assertIncludes(shared, [
    "transition: 'tab'",
    "replace: true",
    "height: 96",
  ], "shared bottom navigation");
  assertIncludes(await read("src/tokens.jsx"), [
    "window.lucide?.icons",
    "ChartNoAxesColumnIncreasing",
    "TriangleAlert",
  ], "Lucide icon adapter");
  assertIncludes(prototype, [
    "transition === 'tab'",
    "mt-tab-switch",
  ], "tab transition animation");
  assertIncludes(onboarding, [
    "auth-progress-header",
    "auth-progress-step",
    "label=\"온보딩\"",
    "current={page + 1}",
    "current={5}",
    "current={8}",
    "/api/v1/auth/nickname-candidates",
    "nickname-refresh",
    "nickname-next",
    "다른 이름 추천받기",
    "setSelectedNickname('')",
    "animal: candidate?.animal",
    "color: candidate?.color",
    // 동물 이모지 표는 `MoyeoApi` 한 곳만 갖는다 (NO-MOCK-CANON R5). 온보딩이 들고 있던
    // 사본에는 `곰` 이 빠져 있어 07 에서만 발자국이 떴다 — 사본이 되살아나면 아래 단언이 깨진다.
    "mascotEmojiForAnimal",
    "NICKNAME_COLORS",
    "{animalEmoji}",
    "{color.label}",
    "description: candidate?.description || DEFAULT_NICKNAME_DESCRIPTION",
    "{candidate.description}",
    "후보를 하나씩 추가해요",
    "이전에 만든 후보는 사라지지 않아요",
    "새 후보 만들기",
    "profile-image-generating",
    "닉네임에서 여행 친구의 분위기를 찾고 있어요",
    "다른 화면으로 이동해도 완성된 후보는 서버에 보관돼요",
  ], "nickname candidate refresh flow");
  assertIncludes(refined, [
    "title=\"마이\"",
    "name=\"settings\"",
    "my-profile-summary",
    "my-hub-menu",
    "친구 도감",
    "고객센터",
  ], "my page parity");
  assertIncludes(extra2, [
    "gridTemplateColumns: '34px 1fr 34px'",
    "textAlign: 'center'",
  ], "settings header parity");
  assert.ok(!refined.includes("9:41"), "refined phone frame should not render a fake status bar time");
  assert.ok(!shared.includes("9:41"), "shared phone frame should not render a fake status bar time");

  assertIncludes(readme, [
    "screen=feed&theme=dark",
    "scroll=bottom",
    "GitHub Pages",
    "GitHub Actions",
  ], "README");

  assertIncludes(standaloneWorkflow, [
    "node-version: 24",
    "node scripts/build-pages.mjs",
    "path: dist",
  ], "Standalone Pages workflow");
  // 배포 도구는 이름표가 아니라 커밋으로 고정한다 (보안 검수 K-32).
  for (const [, version] of standaloneWorkflow.matchAll(/uses: [\w/-]+@(\S+)/g)) assert.match(version, /^[0-9a-f]{40}$/);
  // 다른 곳에서 받아 오는 스크립트는 모두 지문이 있어야 한다 (보안 검수 K-28).
  for (const [tag] of html.matchAll(/<script src="https:[^>]*>/g)) assert.match(tag, /integrity="sha384-/, tag);

  for (const asset of requiredAssets) {
    const info = await stat(path.join(root, "assets", asset));
    const minimumBytes = asset.includes("-mark-") ? 512 : 1024;
    assert.ok(info.size > minimumBytes, `${asset} should be a non-empty image asset`);
    if (asset.startsWith("celebration/")) {
      assert.ok(info.size < 150_000, `${asset} should remain web-optimized`);
    }
  }
}

async function pushContractTests() {
  const source = await read("src/push-notifications.js");

  function createPushWindow({ permission = "default", supported = true, secure = true } = {}) {
    const events = [];
    const registrations = [];
    const notifications = [];
    let foregroundHandler = null;
    const Notification = {
      permission,
      async requestPermission() {
        this.permission = "granted";
        return this.permission;
      },
    };
    const registration = {
      async showNotification(title, options) { notifications.push({ title, options }); },
    };
    const navigator = {
      serviceWorker: {
        async register(url, options) {
          registrations.push({ url: String(url), options });
          return registration;
        },
      },
    };
    const messagingInstance = {
      async getToken(options) {
        assert.equal(options.vapidKey, "test-vapid-key");
        assert.equal(options.serviceWorkerRegistration, registration);
        return "web-fcm-token";
      },
      onMessage(handler) { foregroundHandler = handler; },
    };
    const messaging = () => messagingInstance;
    messaging.isSupported = () => supported;
    const window = {
      MOYEO_RUNTIME_CONFIG: {
        firebase: {
          apiKey: "api-key",
          authDomain: "project.firebaseapp.com",
          projectId: "project",
          messagingSenderId: "1234",
          appId: "app-id",
        },
        firebaseVapidKey: "test-vapid-key",
      },
      PushManager: function PushManager() {},
      Notification,
      isSecureContext: secure,
      firebase: {
        apps: [],
        initializeApp(options) { this.apps.push(options); },
        messaging,
      },
      dispatchEvent(event) { events.push(event); },
      addEventListener() {},
    };
    const document = { baseURI: "https://example.test/repository/", visibilityState: "visible" };
    class CustomEvent {
      constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
    }
    vm.runInNewContext(source, {
      window,
      navigator,
      Notification,
      document,
      CustomEvent,
      URL,
      JSON,
      String,
      Boolean,
      Promise,
      Object,
      btoa,
    });
    return { window, events, registrations, notifications, getForegroundHandler: () => foregroundHandler };
  }

  const ready = createPushWindow();
  assert.equal((await ready.window.MoyeoPush.capability()).status, "prompt");
  // 새 참가 신청은 모집 관리(승인 대기)로 간다. 서비스 워커도 같은 규칙을 쓴다.
  const received = ready.window.MoyeoPush.pushTarget({ notificationType: "CHAT_ROOM_APPLICATION_RECEIVED", chatRoomId: "442", referenceId: "7001" });
  assert.equal(received.screen, "host-manage");
  assert.equal(received.roomId, "442");
  assert.match(await read("firebase-messaging-sw.js"), /CHAT_ROOM_APPLICATION_RECEIVED'\) \{\s+return roomId \? \{ screen: 'host-manage', roomId \}/);
  assert.equal(await ready.window.MoyeoPush.currentToken({ requestPermission: true }), "web-fcm-token");
  assert.equal(ready.registrations.length, 1);
  const workerUrl = new URL(ready.registrations[0].url);
  assert.equal(workerUrl.pathname, "/repository/firebase-messaging-sw.js");
  assert.equal(ready.registrations[0].options.scope, "/repository/");

  let registeredToken = null;
  ready.window.MoyeoPush.setTokenRegistrar(async (token, metadata) => {
    registeredToken = { token, metadata };
  });
  await ready.window.MoyeoPush.syncToken({ reason: "test" });
  assert.equal(registeredToken.token, "web-fcm-token");
  assert.equal(registeredToken.metadata.reason, "test");

  await ready.window.MoyeoPush.initialize();
  await ready.getForegroundHandler()({ data: { title: "새 모집", screen: "meetings" } });
  assert.ok(ready.events.some((event) => event.type === "moyeo:push-message"));
  assert.equal(ready.notifications.length, 0, "visible foreground messages should be handled in-app without duplicate system notifications");

  const denied = createPushWindow({ permission: "denied" });
  assert.equal((await denied.window.MoyeoPush.capability()).status, "denied");
  assert.equal(await denied.window.MoyeoPush.currentToken({ requestPermission: true }), null);

  const unsupported = createPushWindow({ supported: false });
  assert.equal((await unsupported.window.MoyeoPush.capability()).status, "unsupported");
  const insecure = createPushWindow({ secure: false });
  assert.equal((await insecure.window.MoyeoPush.capability()).status, "insecure");
}

async function tourismContractTests() {
  const source = await read("src/tourism-api.js");
  const requests = [];
  const responses = [];
  const window = {
    MOYEO_RUNTIME_CONFIG: { apiBaseUrl: "https://api.example.test" },
    location: { search: "" },
    localStorage: { getItem: () => JSON.stringify({ accessToken: "access-token" }) },
    sessionStorage: { getItem: () => null, setItem() {} },
    AbortController,
    setTimeout,
    clearTimeout,
  };
  const fetchImpl = async (url, options) => {
    requests.push({ url: String(url), options });
    return new Response(JSON.stringify(responses.shift()), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  vm.runInNewContext(source, {
    window,
    fetch: fetchImpl,
    Response,
    URLSearchParams,
    encodeURIComponent,
    Error,
    JSON,
    String,
    Number,
    Boolean,
    Array,
    Object,
  });
  const tourism = window.MoyeoTourism;

  // ── 목록: 실제 응답은 { items, page, size, totalElements, totalPages } ──
  responses.push({
    items: [{
      contentId: 77,
      contentTypeId: 39,
      title: "실제 식당",
      address1: "경상북도 청송군",
      address2: null,
      thumbnail: "https://cdn.example/thumb.webp",
      latitude: 36.4,
      longitude: 129.1,
    }],
    page: 0,
    size: 30,
    totalElements: 21,
    totalPages: 1,
  });
  const list = await tourism.list({ keyword: "  주왕산  ", contentTypeId: 39, size: 30 });
  assert.equal(list.items[0].contentId, "77");
  assert.equal(list.items[0].type, "food");
  assert.equal(list.items[0].thumbnailUrl, "https://cdn.example/thumb.webp");
  assert.equal(list.items[0].address, "경상북도 청송군", "address2 가 null 이면 주소를 이어붙이지 않는다");
  // 건수 표기는 클라가 센 값이 아니라 서버의 totalElements 를 쓴다
  assert.equal(list.totalElements, 21);
  assert.equal(list.items.length, 1);
  // 검색어는 서버로 넘긴다(앞뒤 공백 제거) · contentTypeId 와 함께 보낼 수 있다
  assert.equal(
    requests[0].url,
    "https://api.example.test/api/v1/tourism-contents?keyword=%EC%A3%BC%EC%99%95%EC%82%B0&contentTypeId=39&size=30",
  );
  assert.equal(requests[0].options.headers.Authorization, "Bearer access-token");

  // 검색어가 비면 keyword 파라미터를 아예 보내지 않는다 (= 전체 조회)
  responses.push({ items: [], page: 0, size: 30, totalElements: 3098, totalPages: 104 });
  const all = await tourism.list({ keyword: "   ", size: 30 });
  assert.equal(requests[1].url, "https://api.example.test/api/v1/tourism-contents?size=30");
  assert.equal(all.totalElements, 3098);

  // totalElements 가 없는 응답이면 받은 건수로 대체한다
  responses.push({ items: [{ contentId: 5, title: "무제" }] });
  const noTotal = await tourism.list();
  assert.equal(noTotal.totalElements, 1);
  assert.equal(requests[2].url, "https://api.example.test/api/v1/tourism-contents");

  // 우리 서버가 넣은 경북 역·터미널(90)은 관광지로 부르지 않는다. 사진과 주소가 없을 수 있다.
  responses.push({ items: [{ contentId: 9000000016, contentTypeId: 90, title: "안강역", address1: null, thumbnail: null, latitude: 35.97, longitude: 129.23 }] });
  const station = (await tourism.list({ keyword: "안강" })).items[0];
  assert.deepEqual([station.type, station.address, station.thumbnailUrl], ["transport", "", ""]);
  requests.pop();
  // 역·터미널은 만날 곳을 고르는 화면에서 켤 때만 청한다.
  responses.push({ items: [] });
  await tourism.list({ keyword: "안강", includeTransport: true });
  assert.ok(requests.pop().url.endsWith("&includeTransport=true"));

  responses.push({ items: "not-an-array" });
  await assert.rejects(() => tourism.list(), (error) => error.code === "SCHEMA_MISMATCH");

  // ── 상세: zipcode / telephone / homepage / contentImages / menuImages ──
  responses.push({
    contentId: 2832919,
    contentTypeId: 39,
    title: "청하누",
    address1: "경상북도 청송군 주왕산로 440",
    address2: null,
    zipcode: "37437",
    telephone: null,
    telephoneName: null,
    homepage: '<a href="https://www.instagram.com/cheonghanoo__csyy/" target="_blank" title="새창 : 청하누 인스타그램으로 이동">https://www.instagram.com/cheonghanoo__csyy/</a>',
    overview: "청하누는 한우구이 전문점이다.",
    thumbnail: "https://cdn.example/thumb.webp",
    latitude: 36.38,
    longitude: 129.1,
    contentImages: [{ contentId: 2832919, imageName: "외관", originalImageUrl: "https://cdn.example/a.webp", serialNumber: "1", copyrightType: "Type3" }],
    menuImages: [{ contentId: 2832919, imageName: null, originalImageUrl: "https://cdn.example/menu.webp", serialNumber: "2", copyrightType: "Type3" }],
  });
  const detail = await tourism.detail("2832919");
  assert.equal(requests[4].url, "https://api.example.test/api/v1/tourism-contents/2832919");
  assert.equal(detail.type, "food", "contentTypeId 39 는 음식점(메뉴판 탭)");
  assert.equal(detail.postalCode, "37437");
  assert.equal(detail.description, "청하누는 한우구이 전문점이다.");
  // null 필드는 지어내지 않고 빈 값으로 남긴다 — 화면이 그 줄을 숨긴다
  assert.equal(detail.phoneNumber, "");
  assert.equal(detail.phoneName, "");
  // homepage 앵커 태그는 URL 만 뽑는다 (마크업이 화면에 노출되면 안 된다)
  assert.equal(detail.homepage, "https://www.instagram.com/cheonghanoo__csyy/");
  assert.ok(!detail.homepage.includes("<"));
  assert.equal(detail.images[0], "https://cdn.example/a.webp", "contentImages 는 originalImageUrl 을 쓴다");
  assert.equal(detail.menuImages[0], "https://cdn.example/menu.webp");

  // 사진이 하나도 없는 상세도 그대로 빈 배열이다 (자리표시자를 지어내지 않는다)
  responses.push({
    contentId: 2899234, contentTypeId: 39, title: "주왕산청솔식당", address1: "경상북도 청송군 주왕산면 공원길 164",
    address2: null, zipcode: "37437", telephone: null, telephoneName: null, homepage: null,
    overview: "산채 더덕구이 정식", thumbnail: null, latitude: 36.39, longitude: 129.14,
    contentImages: [], menuImages: [],
  });
  const bare = await tourism.detail(2899234);
  assert.deepEqual(plain(bare.images), []);
  assert.deepEqual(plain(bare.menuImages), []);
  assert.equal(bare.homepage, "");
  assert.equal(bare.thumbnailUrl, "");

  await assert.rejects(() => tourism.detail(""), (error) => error.code === "CONTENT_ID_REQUIRED");

  // ── homepage 파싱 단위 케이스 ──
  const homepage = tourism.parseHomepage;
  assert.equal(homepage(null), null);
  assert.equal(homepage(""), null);
  assert.equal(homepage("   "), null);
  assert.equal(homepage("https://cheongsong.go.kr/tour"), "https://cheongsong.go.kr/tour", "태그 없는 URL 은 그대로");
  assert.equal(homepage("www.nadrifood.com"), "www.nadrifood.com");
  // 실제 응답에는 href 뒤 공백이 빠진 것도 있다
  assert.equal(
    homepage('<a href="http://instagram.com/goof.ff_sangju_"target="_blank" title="새창 : 구프커피">http://instagram.com/goof.ff_sangju_</a>'),
    "http://instagram.com/goof.ff_sangju_",
  );
  assert.equal(homepage("<a href='http://죽도시장맛집.한국' target='_blank'>http://죽도시장맛집.한국</a>"), "http://죽도시장맛집.한국");
  assert.equal(
    homepage('<a href="https://www.instagram.com/gyo_dong/?igsh=MXI0eDk1N2lpbmhveA%3D%3D#" target="_blank">https://www.instagram.com/gyo_dong/</a>'),
    "https://www.instagram.com/gyo_dong/?igsh=MXI0eDk1N2lpbmhveA%3D%3D#",
  );
  assert.equal(homepage("<a href=\"https://a.test/?x=1&amp;y=2\">a</a>"), "https://a.test/?x=1&y=2", "HTML 엔티티는 되돌린다");
  // href 가 없으면 표시 텍스트에서 URL 을 찾는다
  assert.equal(homepage("<a>https://only-text.test</a>"), "https://only-text.test");
  // URL 로 볼 수 없으면 null — 화면은 그 줄을 숨긴다 (문구를 지어내지 않는다)
  assert.equal(homepage("<a href=\"mailto:a@b.test\">메일</a>"), null);
  assert.equal(homepage("<a>홈페이지 준비중</a>"), null);
  assert.equal(homepage("전화문의"), null);

  // ── 세션은 auth-api(MoyeoAuth) 가 정본이다 ──
  // 라이브 캡처 세션은 메모리에만 있어 localStorage 에 없다. 예전엔 여기만 읽어서
  // /tourism-contents 가 401 로 떨어졌고 17-1a 목록·17-1b 상세가 통째로 오류로 찍혔다.
  window.MoyeoAuth = { getSession: () => ({ accessToken: "memory-capture-token" }) };
  responses.push({ items: [], page: 0, size: 30, totalElements: 0, totalPages: 0 });
  await tourism.list();
  assert.equal(
    requests[requests.length - 1].options.headers.Authorization,
    "Bearer memory-capture-token",
    "메모리 세션(라이브 캡처)의 토큰도 실어 보낸다",
  );
  // MoyeoAuth 가 토큰을 못 주면 저장소로 떨어진다
  window.MoyeoAuth = { getSession: () => null };
  responses.push({ items: [], page: 0, size: 30, totalElements: 0, totalPages: 0 });
  await tourism.list();
  assert.equal(requests[requests.length - 1].options.headers.Authorization, "Bearer access-token");
  delete window.MoyeoAuth;

  // ── 캡처 라우트를 봐도 표본으로 갈아끼우지 않는다 (되돌아오면 여기서 걸린다) ──
  for (const search of ["?mockAuth=1", "?screen=place-search", "?route=place-detail", "?capture=1", "?uitest=1", ""]) {
    window.location.search = search;
    assert.equal(tourism.usesDeterministicSamples, undefined, `${search} 에서도 표본 분기는 없어야 한다`);
    assert.equal(tourism.samplePlaces, undefined);
    assert.equal(tourism.sampleDetail, undefined);
  }
}

// 2026-08-24 서버 패치로 검색 응답에 붙은 9필드 파싱 + 17 모집 만들기 요청 조립
async function moyeoApiContractTests() {
  const source = await read("src/moyeo-api.js");
  const requests = [];
  const searchRows = [
    {
      roomId: 1,
      title: "안동 역사 여행",
      thumbnail: "https://cdn.example/a.png",
      tripType: "DAY_TRIP",
      startDate: "2026-09-12",
      endDate: null,
      dayTripStartTime: "09:00:00",
      dayTripEndTime: "18:00:00",
      recruitmentDeadlineDate: "2026-09-09",
      recruitmentDDay: 15,
      status: "RECRUITING",
      favorite: true,
      meetingLatitude: 36.576,
      meetingLongitude: 128.97,
      meetingDetails: "안동역 1번 출구 앞",
      meetingDateTime: "2026-09-12T08:30:00",
      participantCount: 4,
      maxParticipants: 5,
      courseTitle: "안동 역사·야경 코스",
      tags: [{ tagId: 1, name: "섬" }],
    },
    {
      // 숙박 방 — 당일 여행 시간이 둘 다 null 이고 집합 안내도 미정(null)이다.
      roomId: 2,
      title: "울릉도 2박 3일",
      tripType: "OVERNIGHT",
      startDate: "2026-10-01",
      endDate: "2026-10-03",
      dayTripStartTime: null,
      dayTripEndTime: null,
      recruitmentDeadlineDate: "2026-09-28",
      recruitmentDDay: 0,
      status: "CONFIRMED",
      favorite: false,
      // 좌표가 한쪽만 왔다 → 마커에서 제외된다.
      meetingLatitude: 37.4844,
      meetingLongitude: null,
      meetingDetails: null,
      meetingDateTime: "2026-10-01T07:00:00",
      participantCount: 3,
      maxParticipants: 5,
      courseTitle: "울릉 해안 코스",
      tags: [],
    },
    {
      // 문서 포맷(HH:mm)도 그대로 받는다.
      roomId: 3,
      title: "문경 새재 단풍",
      tripType: "DAY_TRIP",
      startDate: "2026-11-01",
      dayTripStartTime: "08:30",
      dayTripEndTime: "17:05",
      recruitmentDeadlineDate: "2026-10-29",
      recruitmentDDay: 7,
      status: "RECRUITING",
      favorite: false,
      meetingLatitude: 36.7,
      meetingLongitude: 128.1,
      meetingDetails: "   ",
      meetingDateTime: "2026-11-01T07:40:00",
      participantCount: 2,
      maxParticipants: 5,
      courseTitle: "문경 단풍 코스",
      tags: [],
    },
  ];
  // 완료 여행 동행자 — mannerRating 은 필드만 있고 값이 null 이다(서버 현황). 빈 한줄평은 null 로 접힌다.
  const companionRows = [
    {
      companionRecordId: 44,
      userId: 61,
      nickname: "따스한 사슴 3492",
      profileImageUrl: null,
      mannerRating: null,
      mannerScore: 5,
      oneLineReview: "약속 시간을 잘 지켜요",
      reviewed: true,
    },
    {
      companionRecordId: 45,
      userId: 62,
      nickname: "잔잔한 거북이 9032",
      profileImageUrl: "https://cdn.example/b.png",
      mannerRating: "4.8",
      mannerScore: null,
      oneLineReview: "   ",
      reviewed: false,
    },
  ];
  const window = {
    location: { search: "" },
    localStorage: { getItem: () => JSON.stringify({ accessToken: "access-token" }) },
    sessionStorage: (() => {
      const values = new Map();
      return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: (key) => values.delete(key),
      };
    })(),
    MoyeoAuth: {
      // TAB-STATE-CANON R6 — 내 신원은 토큰에서 동기로 온다 (멤버 목록 응답이 아니다).
      currentUserId: () => "62",
      request: async (path, options) => {
        requests.push({ path, options });
        if (path.startsWith("/api/v1/chat-rooms/search")) return searchRows;
        if (path === "/api/v1/chat-rooms") return { roomId: 41 };
        if (path === "/api/v1/chat-rooms/21/companions") return companionRows;
        if (path === "/api/v1/notifications/settings/chat-rooms/21") {
          return { roomId: 21, enabled: options?.method === "PUT" ? options.body.enabled : true };
        }
        return {};
      },
      getSession: () => ({ accessToken: "access-token" }),
      getConfig: () => ({ mockBackend: false }),
    },
    FormData: class {
      constructor() { this.parts = []; }
      append(name, value) { this.parts.push([name, value]); }
    },
    Blob: class {
      constructor(chunks, options) { this.chunks = chunks; this.type = options?.type; }
    },
  };
  vm.runInNewContext(source, {
    window,
    URLSearchParams,
    JSON,
    String,
    Number,
    Boolean,
    Array,
    Object,
    Date,
    Math,
    RegExp,
    Error,
  });
  const api = window.MoyeoApi;

  // 주소의 번호는 숫자만 받는다 (보안 검수 K-25). 고른 방이 있으면 그 뒤로 주소 값은 쓰지 않는다.
  window.location = { search: "?roomId=442%2F..%2Fother&feedId=12a&courseId=&memberId=-1&userId=7&noticeId=1%0A" };
  assert.equal(api.selectedRoomId(), null);
  assert.equal(api.selectedFeedId(), null);
  assert.equal(api.selectedCourseId(), null);
  assert.equal(api.selectedMemberId(), null);
  assert.equal(api.selectedNoticeId(), null);
  assert.equal(api.selectedUserId(), "7");
  window.location = { search: "?roomId=442" };
  assert.equal(api.selectedRoomId(), "442");
  api.selectRoom(21);
  assert.equal(api.selectedRoomId(), "21");
  api.selectRoom(null);
  assert.equal(api.selectedRoomId(), null);
  window.location = { search: "" };
  // 경로를 바꾸는 글자가 섞인 값은 어떤 API 에서도 서버로 나가지 않는다.
  for (const bad of ["1/2", "..", "1?x", "1#x", "1%2F2", "", " 1", "1\n"]) {
    await assert.rejects(() => api.leaveRoom(bad));
    await assert.rejects(() => api.feedComments(bad, { limit: 1 }));
    await assert.rejects(() => api.kickRoomMember(21, bad, "x"));
  }
  assert.equal(requests.length, 0);

  // 9필드 파싱 — 배열 응답이 그대로 오고 항목마다 정규화된다.
  const rooms = await api.searchRooms({ keyword: "안동" });
  assert.equal(requests[0].path, "/api/v1/chat-rooms/search?keyword=%EC%95%88%EB%8F%99");
  assert.equal(requests[0].options.authenticated, true);
  assert.equal(rooms.length, 3);
  assert.equal(rooms[0].favorite, true);
  assert.equal(rooms[0].recruitmentDDay, 15);
  assert.equal(rooms[0].status, "RECRUITING");
  assert.equal(JSON.stringify(rooms[0].meetingCoord), '{"lat":36.576,"lng":128.97}');
  assert.equal(rooms[0].meetingDetails, "안동역 1번 출구 앞");

  // 'HH:mm:ss'(실제 응답) 과 'HH:mm'(문서) 두 포맷 모두 'HH:mm' 로 표시한다.
  assert.equal(rooms[0].dayTripStartTime, "09:00");
  assert.equal(rooms[0].dayTripEndTime, "18:00");
  assert.equal(api.dayTripTimeText(rooms[0]), "09:00 - 18:00");
  assert.equal(rooms[2].dayTripStartTime, "08:30");
  assert.equal(api.dayTripTimeText(rooms[2]), "08:30 - 17:05");
  assert.equal(api.formatTime("09:00:00"), "09:00");
  assert.equal(api.formatTime("09:00"), "09:00");
  assert.equal(api.formatTime("9:05:30"), "09:05");
  assert.equal(api.formatTime(null), "");

  // 모임 목록·내 여행 카드의 상태 글자 (QA A-34)
  assert.equal(api.roomStatusLabel({ status: "RECRUITING", recruitmentDDay: 2 }), "마감 D-2");
  assert.equal(api.roomStatusLabel({ status: "RECRUITING", recruitmentDDay: 0 }), "오늘 마감");
  assert.equal(api.deadlineDday(3), "D-3");
  assert.equal(api.deadlineDday(0), "오늘 마감");
  assert.equal(api.roomDeadlineDday({ status: "RECRUITING", recruitmentDDay: 3 }), "D-3");
  assert.equal(api.roomDeadlineDday({ status: "CANCELLED", recruitmentDDay: 3 }), "");
  assert.equal(api.roomDeadlineDday({ status: "CONFIRMED", recruitmentDDay: 3 }), "");
  // 서버는 마지막 날이 지난 여행의 신청을 자동으로 거절하지 않는다. 마지막 날 당일은 아직 여행 중이다.
  const christmas = new Date(2026, 11, 25, 23, 59);
  assert.equal(api.roomTripEnded({ startDate: "2026-12-24", endDate: null }, christmas), true);
  assert.equal(api.roomTripEnded({ startDate: "2026-12-25", endDate: null }, christmas), false);
  assert.equal(api.roomTripEnded({ startDate: "2026-12-24", endDate: "2026-12-25" }, christmas), false);
  assert.equal(api.roomTripEnded({ startDate: "2026-12-23", endDate: "2026-12-24" }, christmas), true);
  assert.equal(api.roomTripEnded(null, christmas), false);
  // 끝난 여행에서 나간 호스트는 hostId 에 남아도 참여 상태가 NONE 이다 — 관리 버튼을 주지 않는다.
  assert.equal(api.isRoomHost({ hostId: 7, myParticipationStatus: "HOST" }, "7"), true);
  assert.equal(api.isRoomHost({ hostId: 7 }, "7"), true, "참여 상태를 주지 않는 옛 응답");
  assert.equal(api.isRoomHost({ hostId: 7, myParticipationStatus: "NONE" }, "7"), false);
  assert.equal(api.isRoomHost({ hostId: 7, myParticipationStatus: "JOINED" }, "9"), false);
  assert.equal(api.isRoomHost({ hostId: null }, null), false);
  // 끝난 여행은 호스트가 나가도 그대로 남는다. 서버가 ended 를 주지 않으면 호스트에게는 지금 문구를 지킨다.
  const finishedTrip = { status: "CONFIRMED", startDate: "2020-05-25", endDate: null };
  assert.equal(api.leavesFinishedTrip({ ...finishedTrip, ended: true }, true), true);
  assert.equal(api.leavesFinishedTrip({ ...finishedTrip, ended: false }, true), false);
  assert.equal(api.leavesFinishedTrip(finishedTrip, true), false);
  assert.equal(api.leavesFinishedTrip(finishedTrip, false), true);
  assert.equal(api.leavesFinishedTrip({ ...finishedTrip, status: "CANCELLED", ended: true }, true), false);
  assert.equal(api.leavesFinishedTrip(null, true), false);
  // 당일치기는 종료 시각에 끝난다. 날짜로는 알 수 없으니 서버가 준 값을 그대로 따른다 (QA A-68).
  assert.equal(api.roomTripEnded({ startDate: "2026-12-25", endDate: null, ended: true }, christmas), true);
  assert.equal(api.roomTripEnded({ startDate: "2026-12-24", endDate: null, ended: false }, christmas), false);
  // 여행 날짜는 한국 날짜다. 세계시로 25일 15시면 한국은 이미 26일이다.
  assert.equal(api.roomTripEnded({ startDate: "2026-12-25", endDate: null }, new Date("2026-12-25T15:00:00Z")), true);
  assert.equal(api.roomTripEnded({ startDate: "2026-12-25", endDate: null }, new Date("2026-12-25T14:59:59Z")), false);
  // 신청하고 기다리는 사람에게도 canApply 는 false 다 — 「신청 불가」가 아니라 내 신청 상태를 보여 준다 (QA A-46).
  const openRoom = { status: "RECRUITING", startDate: "2027-01-10", canApply: false, myParticipationStatus: "NONE" };
  assert.equal(api.roomMyApplication({ ...openRoom, myParticipationStatus: "APPLIED" }).label, "승인 대기");
  assert.equal(api.roomMyApplication({ ...openRoom, myParticipationStatus: "WAITING" }).label, "대기열");
  assert.equal(api.roomMyApplication({ ...openRoom, status: "CONFIRMED", myParticipationStatus: "APPLIED" }), null);
  assert.equal(api.roomMyApplication(openRoom), null);
  assert.equal(api.roomApplyBlockedReason({ ...openRoom, myParticipationStatus: "APPLIED" }, christmas), null);
  assert.equal(api.roomApplyBlockedReason({ ...openRoom, canApply: true }, christmas), null);
  assert.equal(api.roomApplyBlockedReason({ ...openRoom, status: "CONFIRMED", myParticipationStatus: "APPLIED" }, christmas), "모집이 끝나서 더는 신청할 수 없어요.");
  assert.equal(api.roomApplyBlockedReason({ ...openRoom, startDate: "2026-12-26" }, christmas), "출발 전날부터는 신청할 수 없어요.");
  assert.equal(api.roomApplyBlockedReason({ ...openRoom, minimumAge: 25, maximumAge: 35, genderRestriction: "FEMALE_ONLY" }, christmas), "이 모집은 만 25~35세 여성만 참여할 수 있어요.");
  assert.equal(api.roomApplyBlockedReason(openRoom, christmas), "지금은 이 모임에 신청할 수 없어요.");
  assert.equal(api.deadlineLabel(null), "");
  assert.equal(api.deadlineLabel(-1), "");
  assert.equal(api.deadlineSentence(0), "모집은 오늘 마감돼요");
  assert.equal(api.deadlineSentence(3), "모집 마감까지 3일 남았어요");
  assert.equal(api.deadlineSentence(null), "");
  assert.equal(api.roomStatusLabel({ status: "RECRUITING", recruitmentDDay: null }), "모집중");
  assert.equal(api.roomStatusLabel({ status: "CONFIRMED", recruitmentDDay: 2 }), "여행 확정");
  assert.equal(api.roomStatusLabel({ status: "CONFIRMED", ended: true }), "여행 종료");
  assert.equal(api.roomStatusLabel({ status: "CANCELLED", ended: true, recruitmentDDay: 2 }), "모집 취소");

  // null 처리 — 숙박 방은 당일 여행 시간이 없고 집합 안내가 미정이면 표기가 비어야 한다.
  assert.equal(rooms[1].dayTripStartTime, null);
  assert.equal(rooms[1].dayTripEndTime, null);
  assert.equal(api.dayTripTimeText(rooms[1]), "");
  assert.equal(rooms[1].meetingDetails, null);
  assert.equal(api.meetingText(rooms[1]), "");
  assert.equal(rooms[2].meetingDetails, null, "빈 문자열 집합 안내도 null 로 접힌다");
  assert.equal(api.meetingText(rooms[2]), "");
  // 구분자는 안드로이드·iOS 와 같은 " · " 다.
  assert.equal(api.meetingText(rooms[0]), "08:30 · 안동역 1번 출구 앞");

  // 모집을 만든 뒤 뒤로 가면 만들기 화면이 남지 않는다 (QA A-65). 화면 이동 함수만 떼어 돌린다.
  const leaveFlow = vm.runInNewContext(`(${/function leaveFlow[\s\S]*?\n  \}/.exec(await read("src/prototype.jsx"))[0]})`);
  const leaveCreate = (...stack) => leaveFlow(stack, ["create-", "custom-course"], ["place-search", "place-detail"]).join();
  assert.equal(leaveCreate("home", "create-review", "custom-course", "create-schedule", "create-summary"), "home");
  assert.equal(leaveCreate("home", "create-review", "custom-course", "place-detail", "custom-course", "create-summary"), "home");
  assert.equal(leaveCreate("home", "explore", "place-detail", "custom-course", "create-summary"), "home,explore,place-detail");
  assert.equal(leaveCreate("create-review", "create-summary"), "create-review");
  assert.equal(leaveFlow(["feed", "feed-write-1", "feed-write-2"], "feed-write-").join(), "feed");

  // 끝낸 화면만 닫고 보던 화면으로 돌아간다. 같은 화면을 또 쌓으면 뒤로 갔을 때 끝낸 화면이 다시 열린다 (QA A-100).
  const closeFlow = vm.runInNewContext(`(${/function closeFlow[\s\S]*?\n  \}/.exec(await read("src/prototype.jsx"))[0]})`, { leaveFlow });
  const CHAT = ["home", "chat-list", "chat"];
  assert.deepEqual([...closeFlow([...CHAT, "message-delete"], "message-delete", "chat")], CHAT, "글을 지우면 뒤로 가기 한 번에 목록이다");
  for (const left of [CHAT, [...CHAT, "chat-menu"]]) {
    assert.equal(closeFlow(left, "message-delete", "chat"), left, "답을 기다리는 사이 떠났으면 보던 화면을 그대로 둔다");
  }
  const editDelete = await read("src/screens-edit-delete.jsx");
  assert.ok(editDelete.includes("nav.go('chat', { closeFlow: 'message-delete' })"), "글을 지우면 삭제 화면을 닫고 방으로 돌아간다");

  // 지울 글은 고른 그 글뿐이다. 못 찾으면 다른 글을 대신 고르지 않는다 (QA A-100).
  const { myUserId, roomMessages } = api;
  api.myUserId = () => "7";
  let roomLog = [];
  api.roomMessages = async (_roomId, { beforeMessageId = Infinity, limit = 50 }) => ({ messages: roomLog.filter((item) => item.messageId < beforeMessageId).slice(-limit) });
  roomLog = Array.from({ length: 120 }, (_, index) => ({ messageId: index + 1, senderId: index % 2 ? 7 : 2, type: "TEXT", content: `글 ${index + 1}` }));
  assert.equal((await api.ownRoomMessage(442, 4))?.messageId, 4, "최근 50건 밖의 옛 글도 그 글이 열린다");
  assert.equal(await api.ownRoomMessage(442, 5), null, "남의 글");
  assert.equal(await api.ownRoomMessage(442, 999), null, "없는 글이면 최근 글을 대신 주지 않는다");
  roomLog[3].content = "삭제된 메시지입니다";
  assert.equal(await api.ownRoomMessage(442, 4), null, "이미 지운 글");
  roomLog[5].type = "SYSTEM";
  assert.equal(await api.ownRoomMessage(442, 6), null, "안내 글");
  Object.assign(api, { myUserId, roomMessages });

  // 여행 당일 진행 상황 (QA A-60 · A-61). 집합 전에는 코스 시각이 지났어도 시작한 곳이 없다.
  const tripRoom = { meetingDateTime: "2026-12-27T09:50:00", meetingDetails: "대전사 안내판 앞" };
  const tripRoadmap = (...states) => ({
    places: states.map((progress, index) => ({
      title: ["대전사", "용추폭포", "주산지"][index],
      scheduledAt: `2026-12-27T${["09:00", "10:30", "14:00"][index]}:00`, progress,
    })),
  });
  const tripAt = (time, ...states) => api.tripDayProgress(tripRoadmap(...states), tripRoom, new Date(`2026-12-27T${time}:00`));
  for (const [time, first] of [["08:03", "UPCOMING"], ["09:10", "CURRENT"]]) {
    const before = tripAt(time, first, "UPCOMING", "UPCOMING");
    assert.equal(before.headline, "방문지 0/3");
    assert.equal(before.steps.join(), "UPCOMING,UPCOMING,UPCOMING");
    assert.equal(before.nextText, "09:50 집합 · 대전사 안내판 앞");
  }
  assert.equal(tripAt("09:50", "CURRENT", "UPCOMING", "UPCOMING").headline, "현재 방문지 1/3 · 대전사");
  const during = tripAt("11:00", "COMPLETED", "CURRENT", "UPCOMING");
  assert.equal(during.countText, "방문지 2/3");
  assert.equal(during.nextText, "14:00 주산지");
  assert.equal(tripAt("09:55", "UPCOMING", "UPCOMING").headline, "방문지 0/2");
  assert.equal(tripAt("15:00", "COMPLETED", "CURRENT").nextText, null);
  assert.equal(rooms[1].recruitmentDDay, 0, "D-0 은 null 이 아니다");

  // 좌표가 한쪽만 있으면 마커에서 제외한다.
  assert.equal(rooms[1].meetingCoord, null);
  assert.equal(rooms[1].meetingLongitude, null);
  const markers = api.roomMarkers(rooms);
  assert.equal(markers.length, 2, "좌표가 한쪽만 있는 항목은 마커에서 빠진다");
  assert.equal([...markers].map((marker) => marker.room.roomId).join(","), "1,3");
  // 같은 자리(0.1도 이내)의 모집은 하나로 묶이고 숫자가 올라간다.
  const clustered = api.roomMarkers([
    { roomId: 7, meetingLatitude: 36.576, meetingLongitude: 128.97 },
    { roomId: 8, meetingLatitude: 36.578, meetingLongitude: 128.972 },
  ]);
  assert.equal(clustered.length, 1, "가까운 모집은 한 마커로 묶인다");
  assert.equal(clustered[0].label, "2");
  assert.equal(clustered[0].room.roomId, 7, "카드에는 묶음의 첫 모집을 쓴다");
  assert.equal(markers[0].lat, 36.576);
  assert.equal(markers[0].lng, 128.97);
  assert.equal(markers[0].label, "1", "마커 라벨은 기획 11 처럼 그 자리의 모집 수다");
  assert.equal(markers[0].room.roomId, 1);
  assert.equal(api.roomMarkers([{ meetingLatitude: 36.5, meetingLongitude: null }]).length, 0);
  assert.equal(api.roomMarkers([{ meetingLatitude: null, meetingLongitude: 128.9 }]).length, 0);
  assert.equal(api.roomMarkers([{ meetingLatitude: 0, meetingLongitude: 0 }]).length, 0);
  assert.equal(api.roomMarkers(null).length, 0);

  // ── 내 메시지 판정은 토큰의 userId 로 한다 (TAB-STATE-CANON R6) ──
  // 멤버 목록(GET members)의 me 플래그를 기다리지 않으므로 첫 프레임부터 정렬이 맞는다.
  assert.equal(api.myUserId(), "62");
  assert.equal(api.sentByMe({ senderId: 62 }), true, "숫자 senderId 도 문자열 userId 와 맞춰 본다");
  assert.equal(api.sentByMe({ senderId: "62" }), true);
  assert.equal(api.sentByMe({ senderId: 63 }), false);
  assert.equal(api.sentByMe({ senderId: null }), false);
  assert.equal(api.sentByMe(null), false);

  // 상태 배지 — 15 모집 상세와 같은 표를 쓰고 모르는 값은 표기하지 않는다.
  assert.equal(api.statusLabel("RECRUITING"), "진행중");
  assert.equal(api.statusLabel("CONFIRMED"), "확정");
  assert.equal(api.statusLabel("CANCELLED"), "모집 취소");
  assert.equal(api.statusLabel(null), "");

  // 17 모집 만들기 — 당일치기는 endDate 없이 시간 필드를, 숙박은 endDate 만 보낸다 (에러코드 40008).
  const dayTrip = api.buildCreateRoomRequest({
    courseType: "PUBLIC",
    courseId: 21,
    tripType: "DAY_TRIP",
    startDate: "2026-09-08",
    endDate: "2026-09-09",
    recruitmentDeadlineDate: "2026-09-05",
    meetingTime: "07:50",
    dayTripStartTime: "08:00",
    dayTripEndTime: "18:00",
    title: "30대끼리 느긋하게 힐링 여행가요~",
    maxParticipants: 5,
    meetingDetails: "터미널 정문 앞",
    meetingLatitude: 36.435612,
    meetingLongitude: 129.057214,
    joinApprovalMode: "MANUAL",
  });
  assert.equal(dayTrip.tripType, "DAY_TRIP");
  assert.equal(dayTrip.endDate, undefined);
  assert.equal(dayTrip.dayTripStartTime, "08:00");
  assert.equal(dayTrip.dayTripEndTime, "18:00");
  assert.equal(dayTrip.meetingDateTime, "2026-09-08T07:50:00");
  assert.equal(dayTrip.courseType, "PUBLIC");
  assert.equal(dayTrip.courseId, 21);
  assert.equal(dayTrip.customCourse, undefined);
  assert.equal(dayTrip.joinApprovalMode, "MANUAL");

  const overnight = api.buildCreateRoomRequest({
    courseType: "PUBLIC",
    courseId: 21,
    tripType: "OVERNIGHT",
    startDate: "2026-09-08",
    endDate: "2026-09-09",
    recruitmentDeadlineDate: "2026-09-05",
    title: "울릉도 2박 3일",
    maxParticipants: 5,
  });
  assert.equal(overnight.endDate, "2026-09-09");
  assert.equal(overnight.dayTripStartTime, undefined);
  assert.equal(overnight.dayTripEndTime, undefined);
  assert.equal(overnight.genderRestriction, "NONE");
  assert.equal(overnight.joinApprovalMode, "AUTO");

  // 서버가 안 주는/사용자가 안 넣은 값은 null 로 보낸다 (빈 문구를 지어내지 않는다).
  assert.equal(overnight.meetingDetails, null);
  assert.equal(overnight.meetingLatitude, null);
  assert.equal(overnight.participationFee, null);

  // 기본 일정은 오늘 기준 미래 날짜다 — 기획 목데이터(지난 날짜)로는 서버가 방을 만들어주지 않는다.
  const schedule = api.defaultRoomSchedule(new Date(2026, 7, 25));
  assert.equal(schedule.startDate, "2026-09-08");
  assert.equal(schedule.endDate, "2026-09-09");
  assert.equal(schedule.recruitmentDeadlineDate, "2026-09-05");

  // 요청은 multipart 다: request 파트가 application/json.
  const created = await api.createRoom(dayTrip);
  assert.equal(created.roomId, 41);
  const createCall = requests.find((entry) => entry.path === "/api/v1/chat-rooms");
  assert.equal(createCall.options.method, "POST");
  assert.equal(createCall.options.body.parts[0][0], "request");
  assert.equal(createCall.options.body.parts[0][1].type, "application/json");
  assert.equal(JSON.parse(createCall.options.body.parts[0][1].chunks[0]).courseId, 21);

  // 5단계가 이어받는 입력값은 세션에 쌓인다.
  api.updateRoomDraft({ courseType: "PUBLIC", courseId: 21 });
  api.updateRoomDraft({ maxParticipants: 6 });
  assert.equal(JSON.stringify(api.roomDraft()), '{"courseType":"PUBLIC","courseId":21,"maxParticipants":6}');
  assert.equal(api.roomDraftHasInput(), true, "인원을 바꿨으면 나가기 전에 묻는다");
  api.clearRoomDraft();
  assert.equal(JSON.stringify(api.roomDraft()), "{}");
  // QA A-07: 코스를 고르기만 한 초안은 묻지 않고 나간다.
  api.updateRoomDraft({ courseType: "PUBLIC", courseId: 21, courseTitle: "경주", courseDays: 1, customCourse: null });
  assert.equal(api.roomDraftHasInput(), false);
  // QA-C06: 공개하지 않은 코스에서 미리 담아 둔 방문지도 사용자가 적은 것이 아니다.
  api.updateRoomDraft({ courseType: "CUSTOM", customSeed: { title: "경주", tagIds: [1], places: [] } });
  assert.equal(api.roomDraftHasInput(), false);
  api.updateRoomDraft({ startTime: "09:30" });
  assert.equal(api.roomDraftHasInput(), true);
  api.clearRoomDraft();

  // ── 20-2 첨부 5종 · 엔드포인트가 갈려 있고 본문 규칙이 서로 다르다 ──
  const call = (path, method) => requests.find((entry) => entry.path === path && (!method || entry.options.method === method));

  // 사진만 multipart 다. 캡션이 비면 파트를 아예 넣지 않는다.
  await api.shareRoomImage(21, { name: "photo.jpg" });
  const imageCall = call("/api/v1/chat-rooms/21/messages/images", "POST");
  assert.equal(imageCall.options.body.parts.length, 1, "캡션이 없으면 image 파트만 보낸다");
  assert.equal(imageCall.options.body.parts[0][0], "image");
  await api.shareRoomImage(21, { name: "photo.jpg" }, "  주산지 물안개  ");
  const captionParts = requests.filter((entry) => entry.path === "/api/v1/chat-rooms/21/messages/images").pop().options.body.parts;
  assert.equal(captionParts.length, 2);
  assert.equal(captionParts[1][0], "caption");
  // 캡션 파트는 **Blob 이어야 한다.** 평문 파트에는 Content-Type 이 붙지 않아 서버가
  // `@RequestPart` String 으로 못 읽고 400 40033 을 돌려준다 (W-01, 실서버 확인).
  assert.equal(captionParts[1][1].chunks[0], "주산지 물안개", "캡션은 트림해서 보낸다");
  assert.equal(captionParts[1][1].type, "text/plain;charset=utf-8", "캡션 파트에 text/plain 을 붙인다");

  // 집합 위치 공유는 본문이 없다 — 서버가 방에 저장된 좌표를 카드로 만든다.
  await api.shareRoomLocation(21);
  const locationCall = call("/api/v1/chat-rooms/21/messages/locations", "POST");
  assert.equal(locationCall.options.body, undefined, "locations 는 본문을 보내지 않는다");

  await api.shareRoomTourismContent(21, "126508");
  assert.equal(call("/api/v1/chat-rooms/21/messages/tourism-contents").options.body.contentId, 126508);

  // 질문 필드명은 title 이 아니라 question 이고, 익명이 기본값이다.
  await api.createRoomPoll(21, { question: " 점심 메뉴는? ", options: ["한식", "카페"] });
  const pollCall = call("/api/v1/chat-rooms/21/messages/polls");
  assert.equal(pollCall.options.body.question, "점심 메뉴는?");
  assert.equal(pollCall.options.body.options.join(","), "한식,카페");
  assert.equal(pollCall.options.body.anonymous, true);

  await api.shareRoomSettlementMemo(21, " 점심 45,000원 / 5명 ");
  assert.equal(call("/api/v1/chat-rooms/21/messages/settlement-memos").options.body.memo, "점심 45,000원 / 5명");

  // 투표 참여·취소
  await api.votePollOption(21, 1024, 23);
  assert.equal(call("/api/v1/chat-rooms/21/messages/1024/poll-options/23/vote").options.method, "PUT");
  await api.cancelPollVote(21, 1024);
  assert.equal(call("/api/v1/chat-rooms/21/messages/1024/vote").options.method, "DELETE");

  // 투표 카드 비율 — 서버는 표 수만 준다. 아무도 안 골랐으면 0 이고 나눗셈이 터지지 않는다.
  const poll = { totalVoteCount: 4, options: [{ optionId: 1, voteCount: 3, votedByMe: true }, { optionId: 2, voteCount: 1, votedByMe: false }] };
  assert.equal(api.pollPercent(poll, poll.options[0]), 75);
  assert.equal(api.pollPercent(poll, poll.options[1]), 25);
  assert.equal(api.pollPercent({ totalVoteCount: 0, options: [] }, { voteCount: 0 }), 0);
  assert.equal(api.pollPercent(null, null), 0);
  assert.equal(api.myPollOptionId(poll), 1);
  assert.equal(api.myPollOptionId({ options: [{ optionId: 9, votedByMe: false }] }), null);
  assert.equal(api.myPollOptionId(null), null);

  // 방별 알림 설정 — 별도 설정이 없으면 서버 기본값이 켜짐이다.
  assert.equal((await api.roomNotificationSetting(21)).enabled, true);
  assert.equal((await api.updateRoomNotificationSetting(21, false)).enabled, false);
  assert.equal(call("/api/v1/notifications/settings/chat-rooms/21", "PUT").options.body.enabled, false);

  // 17-3 집합 정보 수정 — meetingDateTime 은 필수라 화면에 시간 입력 자리가 없으면 방의 현재 값을 유지한다.
  const meetingRoom = {
    meetingLatitude: 36.576,
    meetingLongitude: 128.97,
    meetingDetails: "안동역 1번 출구 앞",
    meetingDateTime: "2026-09-12T08:30:00",
  };
  const movedMeeting = api.buildMeetingInfoRequest(meetingRoom, { meetingLatitude: 36.4, meetingLongitude: 129.05, meetingDetails: " 터미널 정문 앞 " });
  assert.equal(movedMeeting.meetingLatitude, 36.4);
  assert.equal(movedMeeting.meetingLongitude, 129.05);
  assert.equal(movedMeeting.meetingDetails, "터미널 정문 앞");
  assert.equal(movedMeeting.meetingDateTime, "2026-09-12T08:30:00", "집합 시각은 방의 현재 값을 그대로 유지한다");
  // 사용자가 상세 안내를 지우면 null 로 보낸다 (빈 문구를 지어내지 않는다).
  assert.equal(api.buildMeetingInfoRequest(meetingRoom, { meetingDetails: "   " }).meetingDetails, null);
  // 좌표가 없는 방은 null 을 그대로 보낸다.
  assert.equal(api.buildMeetingInfoRequest({ meetingDateTime: "2026-09-12T08:30:00" }).meetingLatitude, null);
  await api.updateMeetingInfo(21, movedMeeting);
  assert.equal(call("/api/v1/chat-rooms/21/meeting-info").options.method, "PUT");

  // 동행자 — 배열 응답이고 mannerRating 은 값이 없으면 null 이다(표기를 숨긴다).
  const companions = await api.roomCompanions(21);
  assert.equal(companions.length, 2);
  assert.equal(companions[0].mannerRating, null, "값 없는 매너 점수는 null 로 접힌다");
  assert.equal(companions[0].mannerScore, 5);
  assert.equal(companions[0].oneLineReview, "약속 시간을 잘 지켜요");
  assert.equal(companions[0].reviewed, true);
  assert.equal(companions[1].mannerRating, 4.8, "문자열 매너 점수는 숫자로 정규화된다");
  assert.equal(companions[1].oneLineReview, null, "빈 한줄평은 null 이다");
  assert.equal(companions[1].reviewed, false);

  // "아직 여행 전"은 권한 오류가 아니다 — 배포 서버 409 40915 · 로컬 소스 403 을 모두 같게 본다.
  assert.equal(api.isBeforeTripError({ status: 409, code: 40915 }), true);
  assert.equal(api.isBeforeTripError({ status: 409, code: "40915" }), true);
  assert.equal(api.isBeforeTripError({ status: 403 }), true);
  assert.equal(api.isBeforeTripError({ status: 500 }), false);
  assert.equal(api.isBeforeTripError(null), false);

  // 동행자 평가 — 경로 변수는 companionRecordId 가 아니라 상대 userId 다.
  await api.reviewCompanion(21, 61, { mannerScore: 5, oneLineReview: "  " });
  const reviewCall = call("/api/v1/chat-rooms/21/companions/61/review");
  assert.equal(reviewCall.options.method, "PUT");
  assert.equal(reviewCall.options.body.mannerScore, 5);
  assert.equal(reviewCall.options.body.oneLineReview, null);

  // 18 승인·거절 — 거절은 DELETE applications/{id} 다 (별도 reject 경로가 아니다).
  await api.approveApplication(21, 30);
  assert.equal(call("/api/v1/chat-rooms/21/applications/30/approve").options.method, "POST");
  await api.rejectApplication(21, 30);
  assert.equal(call("/api/v1/chat-rooms/21/applications/30", "DELETE").options.method, "DELETE");

  // 나가기·내보내기 (파괴적 — 실호출 검증은 하지 않았다). 강퇴는 본문에 사유가 필수다.
  await api.leaveRoom(21);
  assert.equal(call("/api/v1/chat-rooms/21/members/me").options.method, "DELETE");
  await api.kickRoomMember(21, 62, "  반복적인 약속 불이행  ");
  const kickCall = call("/api/v1/chat-rooms/21/members/62");
  assert.equal(kickCall.options.method, "DELETE");
  assert.equal(kickCall.options.body.reason, "반복적인 약속 불이행");

  // 17-3 진입 컨텍스트 — 모집 만들기(2/5)와 같은 화면을 쓰므로 세션 값으로 구분한다.
  assert.equal(api.meetingEditRoomId(), null);
  api.selectMeetingEditRoom(21);
  assert.equal(api.meetingEditRoomId(), "21");
  api.selectMeetingEditRoom(null);
  assert.equal(api.meetingEditRoomId(), null);

  // 캡처 라우트라고 목데이터로 떨어지지 않는다 — 세션이 있으면 어디서든 실데이터다.
  // 예전에는 ?screen= 만 붙어도 목데이터가 강제돼, 스크린샷이 실제 앱이 아니라 프로토타입을 찍었다.
  for (const search of ["?screen=explore", "?route=explore", "?capture=1", "?uitest=1", "?mockAuth=1"]) {
    window.location.search = search;
    assert.equal(api.live(), true, `${search} 도 세션이 있으면 실데이터를 쓴다`);
  }
  assert.equal(typeof api.deterministicParams, "undefined", "목/실 분기 스위치는 제거됐다");

  // ── 가입 전 취향 후보는 **서버에서 받는다** (SIGNUP-GATE-CANON R4, 2026-08-30 정정) ──
  // 예전에는 "가입 전엔 토큰이 없어 못 부른다"는 이유로 서버 시드를 옮겨 적은 거울 표를 들고 있었다.
  // profile/options 가 토큰 없이 200 인 것이 확인돼 표를 지웠다 — 되돌아오면 이 단언이 잡는다.
  assert.equal(typeof api.SIGNUP_TRAVEL_STYLES, "undefined", "가입 전 스타일 거울 표는 제거됐다");
  assert.equal(typeof api.SIGNUP_INTERESTED_REGIONS, "undefined", "가입 전 지역 거울 표는 제거됐다");

  // 12-2 태그로 모임 찾기는 없는 기능이다 (2026-08-31) — 태그별 모임 검색 호출부는 양쪽 다 없다.
  assert.equal(typeof api.roomsByCourseTag, "undefined", "삭제된 course-tags 호출부는 없다");
  assert.equal(typeof api.roomsByCourseTagName, "undefined", "태그로 모임 찾기 호출부는 없다");
  assert.equal(typeof api.selectCourseTag, "undefined", "태그 이어받기 보관소도 없다");
  assert.equal(typeof api.courseTags, "function", "코스 태그 목록(표시용)은 남는다");
}

// API 경로에 값을 끼우는 곳은 모두 `apiPath` 를 지난다 (보안 검수 K-25).
async function apiPathCoverageTests() {
  const source = await read("src/moyeo-api.js");
  const unchecked = [...source.matchAll(/`\/api\/[^`]*\$\{[^`]*`/g)]
    .filter(({ index }) => !source.slice(0, index).endsWith("apiPath"))
    .map(([text]) => text);
  assert.deepEqual(unchecked, []);
}

async function authContractTests() {
  const source = await read("src/auth-api.jsx");
  const makeStorage = () => {
    const values = new Map();
    return {
      values,
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
      key: (index) => [...values.keys()][index] ?? null,
      get length() { return values.size; },
    };
  };
  const createWindow = ({ search = "", fetchImpl = fetch, mock = false, captureSession, localStorage = makeStorage() } = {}) => {
    const sessionStorage = makeStorage();
    // 가입 게이트(409)는 라우터가 React 컨텍스트라 이벤트로 올라온다 —
    // 최소한의 이벤트 타깃만 흉내내어 어디로 보내는지 확인한다.
    const signupGateEvents = [];
    const window = {
      location: { search, origin: "https://web.example", pathname: "/app/", href: `https://web.example/app/${search}` },
      setTimeout,
      clearTimeout,
      localStorage,
      sessionStorage,
      signupGateEvents,
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      dispatchEvent: (event) => { signupGateEvents.push(event); return true; },
      MOYEO_MOCK_IDENTITY: mock,
      MOYEO_MOCK_AUTH_BACKEND: mock,
      MOYEO_CAPTURE_SESSION: captureSession,
      AbortController,
      // 액세스 토큰 페이로드를 읽는 데 쓴다 (TAB-STATE-CANON R6).
      atob: (text) => Buffer.from(text, "base64").toString("binary"),
      console: { debug() {} },
    };
    vm.runInNewContext(source, { window, URL, URLSearchParams, fetch: fetchImpl, Response, Error, JSON, Math, String, Promise, Date, Uint8Array });
    return window;
  };

  const window = createWindow({ search: "?mockAuth=1", mock: true });

  const login = await window.MoyeoAuth.begin("kakao");
  assert.equal(login.login.signupState, "USER_INFO_REQUIRED");
  const signup = await window.MoyeoAuth.signup({
    nickname: "따스한 사슴 3492",
    nicknameSelectionToken: "selection-token",
    gender: "F",
    birthDate: "1998-04-12",
  });
  assert.equal(signup.signupState, "PROFILE_IMAGE_REQUIRED");
  assert.equal(window.MoyeoAuth.getSession().accessToken, "mock-access-token");

  const generated = [];
  for (let index = 0; index < 3; index += 1) generated.push(await window.MoyeoAuth.generateProfileImage());
  assert.deepEqual(generated.map((item) => item.remainingGenerationCount), [2, 1, 0]);
  const restoredCandidates = await window.MoyeoAuth.getProfileImages();
  assert.equal(restoredCandidates.candidates.length, 3, "generated profile candidates should accumulate and restore");
  assert.equal(
    JSON.stringify(restoredCandidates.candidates.map((candidate) => candidate.profileImageId)),
    JSON.stringify(generated.map((item) => item.candidate.profileImageId)),
    "generating a new candidate must not replace earlier candidates",
  );
  const selectedProfile = await window.MoyeoAuth.selectProfileImage(restoredCandidates.candidates[1].profileImageId);
  assert.equal(selectedProfile.selectedImage.profileImageId, restoredCandidates.candidates[1].profileImageId);
  assert.equal(selectedProfile.signupState, "SIGNUP_COMPLETE");
  await assert.rejects(() => window.MoyeoAuth.generateProfileImage(), /최대 3번/);

  window.localStorage.setItem("moyeo.auth.session", JSON.stringify({
    accessToken: "stale-access-token",
    refreshToken: "stale-refresh-token",
    signupState: "SIGNUP_COMPLETE",
  }));
  window.location.search = "?authUser=profile";
  const resumed = await window.MoyeoAuth.begin("apple");
  assert.equal(resumed.login.signupState, "PROFILE_IMAGE_REQUIRED");
  assert.equal(window.MoyeoAuth.getSession().signupState, "PROFILE_IMAGE_REQUIRED");

  let capturedIdentityRequest;
  let resetEmail;
  window.MoyeoAuth.setIdentityProvider({
    async getFirebaseIdToken(provider, options) {
      capturedIdentityRequest = { provider, options };
      return `injected-${provider}-token`;
    },
    async sendPasswordResetEmail(email) {
      resetEmail = email;
    },
  });
  window.location.search = "";
  const emailLogin = await window.MoyeoAuth.begin("email", {
    email: "traveler@example.com",
    password: "secret12",
    mode: "signup",
  });
  assert.equal(emailLogin.login.providerType, "EMAIL");
  assert.deepEqual(capturedIdentityRequest, {
    provider: "email",
    options: { email: "traveler@example.com", password: "secret12", mode: "signup" },
  });
  const googleLogin = await window.MoyeoAuth.begin("google");
  assert.equal(googleLogin.login.providerType, "GOOGLE");
  await window.MoyeoAuth.resetEmailPassword("traveler@example.com");
  assert.equal(resetEmail, "traveler@example.com");

  const requests = [];
  const queued = [
    { accessToken: null, refreshToken: null, isNewUser: true, signupState: "USER_INFO_REQUIRED", providerType: "GOOGLE" },
    { accessToken: "access-1", refreshToken: "refresh-1", signupState: "PROFILE_IMAGE_REQUIRED" },
    { errorMessage: "만료됨", code: "UNAUTHORIZED", status: 401 },
    { accessToken: "access-2", refreshToken: "refresh-2", signupState: "PROFILE_IMAGE_REQUIRED" },
    { candidates: [], generationCount: 0, remainingGenerationCount: 3, signupState: "PROFILE_IMAGE_REQUIRED" },
  ];
  const realFetch = async (url, options = {}) => {
    const item = queued.shift();
    requests.push({ url: String(url), options, body: options.body ? JSON.parse(options.body) : undefined });
    return new Response(JSON.stringify(item), {
      status: item.status || 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const realWindow = createWindow({ fetchImpl: realFetch });
  assert.equal(realWindow.MoyeoAuth.getConfig().mockIdentity, false, "real identity must be the default");
  assert.equal(realWindow.MoyeoAuth.getConfig().mockBackend, false, "real backend must be the default");
  realWindow.MoyeoAuth.setIdentityProvider({
    async getFirebaseIdToken() { return { idToken: "firebase-google-id" }; },
    async sendPasswordResetEmail() {},
  });
  const realLogin = await realWindow.MoyeoAuth.begin("google");
  assert.equal(realLogin.login.signupState, "USER_INFO_REQUIRED");
  assert.equal(requests[0].url, "https://moyeo-trip-api.jayden-bin.cc/api/v1/auth/login");
  assert.deepEqual(requests[0].body, { idToken: "firebase-google-id" });

  const realSignup = await realWindow.MoyeoAuth.signup({
    nickname: "따스한 사슴 3492",
    nicknameSelectionToken: "selection-token",
    gender: "F",
    birthDate: "1998-04-12",
  });
  assert.equal(realSignup.signupState, "PROFILE_IMAGE_REQUIRED");
  assert.equal(requests[1].url, "https://moyeo-trip-api.jayden-bin.cc/api/v1/auth/signup");
  assert.equal(requests[1].body.nicknameSelectionToken, "selection-token");

  const restored = await realWindow.MoyeoAuth.getProfileImages();
  assert.equal(restored.remainingGenerationCount, 3);
  assert.equal(requests[2].options.headers.Authorization, "Bearer access-1");
  assert.equal(requests[3].url, "https://moyeo-trip-api.jayden-bin.cc/api/v1/auth/refresh");
  assert.deepEqual(requests[3].body, { refreshToken: "refresh-1" });
  assert.equal(requests[4].options.headers.Authorization, "Bearer access-2");
  assert.equal(realWindow.MoyeoAuth.getSession().refreshToken, "refresh-2");

  // ── 라이브 캡처 세션 주입 (src/capture-session.local.js) ──
  // 계약: ?liveData=1 일 때만 쓰고, 토큰은 URL·localStorage 에 남기지 않는다.
  const captureToken = { accessToken: "live-capture-access-token" };

  // 플래그가 없으면 파일이 있어도 무시한다 — 목 캡처 경로가 100% 그대로여야 한다.
  for (const search of ["", "?screen=home", "?screen=home&theme=dark&capture=1", "?mockAuth=1"]) {
    const ignored = createWindow({ search, captureSession: captureToken });
    assert.equal(ignored.MoyeoAuth.getSession(), null, `${search || "(no query)"} 에서는 주입 세션을 쓰지 않는다`);
  }

  // 파일이 없거나 토큰이 비면 라이브 모드로 들어가지 않는다.
  for (const injected of [undefined, {}, { accessToken: "" }, { accessToken: "   " }]) {
    const noToken = createWindow({ search: "?screen=home&liveData=1", captureSession: injected });
    assert.equal(noToken.MoyeoAuth.getSession(), null, "빈 토큰은 세션을 세우지 않는다");
  }

  // ?liveData=1 + 토큰 → 세션이 선다. signupState 기본값은 SIGNUP_COMPLETE 다.
  const liveRequests = [];
  const liveWindow = createWindow({
    search: "?screen=home&theme=dark&capture=1&liveData=1",
    captureSession: { accessToken: "  live-capture-access-token  " },
    fetchImpl: async (url, options = {}) => {
      liveRequests.push({ url: String(url), options });
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });
  assert.equal(liveWindow.MoyeoAuth.getSession().accessToken, "live-capture-access-token", "주입 토큰은 트림해서 쓴다");
  assert.equal(liveWindow.MoyeoAuth.getSession().signupState, "SIGNUP_COMPLETE");
  assert.equal(liveWindow.MoyeoAuth.getSession().refreshToken, undefined, "refreshToken 은 주입하지 않는다");
  await liveWindow.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true });
  assert.equal(liveRequests[0].options.headers.Authorization, "Bearer live-capture-access-token");
  // 토큰이 브라우저 저장소로 새지 않는다.
  assert.equal(liveWindow.localStorage.values.size, 0, "라이브 캡처 세션은 localStorage 에 남지 않는다");

  // 401 이어도 refresh 를 시도하지 않는다(refreshToken 이 없다) — 조용히 실패하고 저장소도 건드리지 않는다.
  const expiredWindow = createWindow({
    search: "?screen=home&liveData=1",
    captureSession: captureToken,
    fetchImpl: async () => new Response(JSON.stringify({ errorMessage: "만료됨", code: "UNAUTHORIZED" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    }),
  });
  await assert.rejects(() => expiredWindow.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
  assert.equal(expiredWindow.localStorage.values.size, 0, "401 이어도 저장소에 쓰지 않는다");
  expiredWindow.MoyeoAuth.clearSession();
  assert.equal(expiredWindow.MoyeoAuth.getSession(), null);
  assert.equal(expiredWindow.localStorage.values.size, 0);

  // QA A-04: 세션을 지우면 앞 사람의 최근 검색어도 함께 지운다.
  let recentCleared = 0;
  const leaving = createWindow({ search: "?screen=home" });
  leaving.MoyeoRecentSearches = { clear: () => { recentCleared += 1; } };
  leaving.MoyeoAuth.clearSession();
  assert.equal(recentCleared, 1, "세션을 지우면 최근 검색어도 지운다");

  // 주입 세션은 localStorage 의 기존 세션보다 우선한다 (캡처 프로필에 남은 값에 흔들리지 않는다).
  const overriding = createWindow({ search: "?screen=home&liveData=1", captureSession: captureToken });
  overriding.localStorage.setItem("moyeo.auth.session", JSON.stringify({ accessToken: "stale", refreshToken: "stale" }));
  assert.equal(overriding.MoyeoAuth.getSession().accessToken, "live-capture-access-token");

  // ── 가입 게이트 409 (SIGNUP-GATE-CANON R1) ──
  // 40902·40918 은 토큰 문제가 아니다. 재발급 경로로 새면 원인이 그대로인 채 무한히 돈다.
  // 서버가 code 를 숫자로 주는 경우까지 함께 확인한다.
  for (const [code, signupState, route] of [
    [40902, "USER_INFO_REQUIRED", "prof-1"],
    ["40918", "PROFILE_IMAGE_REQUIRED", "prof-2"],
  ]) {
    const gateCalls = [];
    const gateWindow = createWindow({
      fetchImpl: async (url) => {
        gateCalls.push(String(url));
        return new Response(JSON.stringify({ code, errorMessage: "가입이 끝나지 않았습니다." }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        });
      },
    });
    gateWindow.localStorage.setItem("moyeo.auth.session", JSON.stringify({
      accessToken: "access-1", refreshToken: "refresh-1", signupState: "SIGNUP_COMPLETE",
    }));
    await assert.rejects(() => gateWindow.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
    assert.equal(gateCalls.length, 1, `${code} 는 토큰 재발급·재요청을 하지 않는다`);
    assert.equal(gateWindow.MoyeoAuth.getSession().signupState, signupState);
    assert.equal(gateWindow.signupGateEvents.at(-1).type, "moyeo:signup-gate");
    assert.equal(gateWindow.signupGateEvents.at(-1).detail.route, route, "해당 가입 단계로 되돌린다");
  }

  // ── 40919 는 오류가 아니다 (R2) ──
  // 프로필 이미지 3종에서만 나오고, "이미 끝났다"는 뜻이라 조용히 다음 화면으로 넘겨야 한다.
  const doneWindow = createWindow({
    fetchImpl: async () => new Response(
      JSON.stringify({ code: 40919, errorMessage: "이미 프로필 이미지 설정을 완료했습니다." }),
      { status: 409, headers: { "Content-Type": "application/json" } },
    ),
  });
  doneWindow.localStorage.setItem("moyeo.auth.session", JSON.stringify({
    accessToken: "access-1", refreshToken: "refresh-1", signupState: "PROFILE_IMAGE_REQUIRED",
  }));
  for (const call of [
    () => doneWindow.MoyeoAuth.generateProfileImage(),
    () => doneWindow.MoyeoAuth.getProfileImages(),
    () => doneWindow.MoyeoAuth.selectProfileImage(1),
  ]) {
    assert.equal((await call()).signupState, "SIGNUP_COMPLETE", "40919 는 던지지 않고 완료로 접힌다");
  }
  assert.equal(doneWindow.signupGateEvents.length, 0, "40919 는 가입 단계로 되돌리지 않는다");
  assert.equal(doneWindow.MoyeoAuth.getSession().signupState, "SIGNUP_COMPLETE");

  // ── 가입 요청이 취향 id 를 싣는다 (R4) · 공백 FCM 토큰은 싣지 않는다 (R6) ──
  const signupCalls = [];
  const tasteWindow = createWindow({
    fetchImpl: async (url, options = {}) => {
      signupCalls.push({ url: String(url), body: options.body ? JSON.parse(options.body) : undefined });
      return new Response(
        JSON.stringify({ accessToken: "access-1", refreshToken: "refresh-1", signupState: "PROFILE_IMAGE_REQUIRED" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });
  tasteWindow.MoyeoAuth.setIdentityProvider({
    async getFirebaseIdToken() { return { idToken: "firebase-google-id" }; },
    async sendPasswordResetEmail() {},
  });
  await tasteWindow.MoyeoAuth.begin("google");
  await tasteWindow.MoyeoAuth.signup({
    nickname: "따스한 사슴 3492",
    nicknameSelectionToken: "selection-token",
    gender: "F",
    birthDate: "1998-04-12",
    agreedTermIds: [1, 2],
    travelStyleIds: [1, 3],
    interestedRegionIds: [1, 17],
    fcmToken: "   ",
  });
  const tasteBody = signupCalls.at(-1).body;
  assert.deepEqual(tasteBody.travelStyleIds, [1, 3], "07 에서 고른 스타일 id 가 가입 요청에 실린다");
  assert.deepEqual(tasteBody.interestedRegionIds, [1, 17], "07 에서 고른 지역 id 가 가입 요청에 실린다");
  assert.equal("fcmToken" in tasteBody, false, "공백만 있는 FCM 토큰은 40016 이라 필드를 생략한다");

  await tasteWindow.MoyeoAuth.signup({
    nickname: "따스한 사슴 3492",
    nicknameSelectionToken: "selection-token",
    gender: "F",
    birthDate: "1998-04-12",
    agreedTermIds: [1],
    fcmToken: "fcm-registration-token",
  });
  const bareBody = signupCalls.at(-1).body;
  assert.equal("travelStyleIds" in bareBody, false, "고르지 않았으면 필드를 생략한다");
  assert.equal("interestedRegionIds" in bareBody, false, "고르지 않았으면 필드를 생략한다");
  assert.equal(bareBody.fcmToken, "fcm-registration-token");

  // ── 내 신원은 액세스 토큰에서 즉시 읽는다 (TAB-STATE-CANON R6) ──
  // 멤버 목록의 me 플래그를 기다리면 내 메시지가 남의 것처럼 왼쪽에 그려졌다가 튄다.
  const jwtWith = (payload) => `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
  const identityWindow = createWindow();
  const setAccessToken = (accessToken) => identityWindow.localStorage.setItem(
    "moyeo.auth.session",
    JSON.stringify({ accessToken }),
  );
  assert.equal(identityWindow.MoyeoAuth.currentUserId(), null, "세션이 없으면 신원도 없다");
  setAccessToken(jwtWith({ userId: "62", sub: "firebase-uid" }));
  assert.equal(identityWindow.MoyeoAuth.currentUserId(), "62", "토큰 페이로드의 userId 를 동기로 읽는다");
  setAccessToken(jwtWith({ userId: 62 }));
  assert.equal(identityWindow.MoyeoAuth.currentUserId(), "62", "숫자로 실려 와도 문자열로 통일한다");
  setAccessToken(jwtWith({ userId: "62", nickname: "따스한 사슴" }));
  assert.equal(identityWindow.MoyeoAuth.currentUserId(), "62", "한글 클레임이 섞여도 페이로드를 읽는다");
  for (const broken of ["", "not-a-jwt", "a.b", "header.@@@.signature", jwtWith({ sub: "only" })]) {
    setAccessToken(broken);
    assert.equal(identityWindow.MoyeoAuth.currentUserId(), null, `손상된 토큰(${broken}) 은 던지지 않고 신원 없음이다`);
  }

  // ── 취소는 실패와 다른 값이다 (AUTH-SILENT-CASES-CANON R1 · R2) ──
  // 웹의 취소 신호 3종. 어느 것이든 서버를 부르지 않고 조용히 취소로 접힌다.
  for (const code of ["auth/popup-closed-by-user", "auth/cancelled-popup-request"]) {
    const cancelWindow = createWindow({
      fetchImpl: async () => { throw new Error("취소했는데 서버를 불렀다"); },
    });
    cancelWindow.MoyeoAuth.setIdentityProvider({
      async getFirebaseIdToken() {
        const error = new Error("popup closed by user");
        error.code = code;
        throw error;
      },
      async sendPasswordResetEmail() {},
    });
    const cancelled = await cancelWindow.MoyeoAuth.begin("kakao");
    assert.equal(cancelled.cancelled, true, `${code} 는 취소로 갈라진다`);
    assert.equal(cancelled.login, undefined, "취소는 로그인 컨텍스트를 만들지 않는다");
    assert.equal(cancelWindow.MoyeoAuth.getSession(), null, "취소는 세션을 건드리지 않는다");
    const cancelledLink = await cancelWindow.MoyeoAuth.linkProvider("google");
    assert.equal(cancelledLink.cancelled, true, "로그인 방식 연결에서도 취소는 실패가 아니다");
  }
  // 취소가 아닌 실패는 계속 오류다 (§3) — 취소로 접히지 않고 그대로 던져진다.
  const failWindow = createWindow();
  failWindow.MoyeoAuth.setIdentityProvider({
    async getFirebaseIdToken() {
      const error = new Error("network down");
      error.code = "auth/network-request-failed";
      throw error;
    },
    async sendPasswordResetEmail() {},
  });
  await assert.rejects(() => failWindow.MoyeoAuth.begin("google"), /network down/);
  await assert.rejects(() => failWindow.MoyeoAuth.linkProvider("google"), /network down/);

  // 카카오 인가 콜백의 error=access_denied — 로그인 화면 그대로, 오류 없음.
  const deniedWindow = createWindow({
    search: "?error=access_denied&error_description=User%20denied",
  });
  const denied = await deniedWindow.MoyeoAuth.restoreAuthState();
  assert.equal(denied.route, "login", "취소하고 돌아오면 로그인 화면을 유지한다");
  assert.equal(denied.cancelled, true);
  // 취소가 아닌 인가 오류는 그대로 오류이고, 제공자 원문을 사용자 문구로 쓰지 않는다 (R4).
  const badCallback = createWindow({ search: "?error=invalid_request&error_description=bad%20client" });
  await assert.rejects(() => badCallback.MoyeoAuth.restoreAuthState(), (error) => {
    assert.equal(error.message, "로그인을 완료하지 못했어요.");
    assert.ok(!error.message.includes("bad client"));
    return true;
  });

  // ── 세션 만료는 오류가 아니다 (AUTH-SILENT-CASES-CANON R3 · R4) ──
  const refreshRejected = (url) => (String(url).endsWith("/api/v1/auth/refresh")
    ? new Response(JSON.stringify({ code: 40001, errorMessage: "유효하지 않은 RefreshToken 입니다." }), {
      status: 400, headers: { "Content-Type": "application/json" },
    })
    : new Response(JSON.stringify({ code: "UNAUTHORIZED", errorMessage: "만료됨" }), {
      status: 401, headers: { "Content-Type": "application/json" },
    }));
  const deadSession = JSON.stringify({ accessToken: "access-1", refreshToken: "dead", signupState: "SIGNUP_COMPLETE" });

  const expiredStartup = createWindow({ fetchImpl: async (url) => refreshRejected(url) });
  expiredStartup.localStorage.setItem("moyeo.auth.session", deadSession);
  const expiredRoute = await expiredStartup.MoyeoAuth.restoreAuthState();
  assert.equal(expiredRoute.route, "login", "만료된 세션은 온보딩이 아니라 로그인 화면으로 되돌린다");
  assert.equal(expiredRoute.sessionExpired, true, "호출부가 배너를 띄우지 않도록 만료를 따로 알린다");
  assert.equal(expiredStartup.MoyeoAuth.getSession(), null, "만료된 세션은 지운다");

  // 서버가 끊은 로그인이 남아 있던 Firebase 로그인으로 되살아나지 않는다 (보안 검수 K-29).
  const kicked = createWindow({ fetchImpl: async (url) => refreshRejected(url) });
  kicked.localStorage.setItem("moyeo.auth.session", deadSession);
  kicked.MOYEO_FIREBASE_CONFIG = { apiKey: "k", appId: "a" };
  const firebaseUser = {
    currentUser: { providerData: [], getIdToken: async () => "firebase-id" },
    signOut: async () => { firebaseUser.currentUser = null; },
    getRedirectResult: async () => null,
    onAuthStateChanged: (next) => { setTimeout(next); return () => {}; },
  };
  kicked.firebase = { apps: [{}], auth: () => firebaseUser };
  assert.equal((await kicked.MoyeoAuth.restoreAuthState()).route, "login");
  assert.equal(firebaseUser.currentUser, null, "Firebase 로그인도 지운다");

  // 로그아웃을 서버에도 알리고, 새 API 가 아직 없어도(404) 로그아웃은 된다 (보안 검수 K-08).
  const logoutCalls = [];
  const signedOut = createWindow({ fetchImpl: async (url, init) => {
    logoutCalls.push([init?.method, new URL(url).pathname, init?.body]);
    return new Response("{}", { status: 404, headers: { "Content-Type": "application/json" } });
  } });
  signedOut.localStorage.setItem("moyeo.auth.session", deadSession);
  await signedOut.MoyeoAuth.signOut();
  assert.deepEqual(logoutCalls.at(-1), ["POST", "/api/v1/auth/logout", JSON.stringify({ refreshToken: "dead" })]);
  assert.equal(signedOut.MoyeoAuth.getSession(), null, "서버가 실패해도 로그아웃된다");

  // 서버 원문(`유효하지 않은 RefreshToken 입니다.`)이 사용자 문구로 새지 않는다.
  const expiredRequest = createWindow({ fetchImpl: async (url) => refreshRejected(url) });
  expiredRequest.localStorage.setItem("moyeo.auth.session", deadSession);
  // 만료로 끊길 때도 불러온 목록과 고른 값이 다음 사람에게 남지 않는다 (보안 검수 K-30).
  let tabCacheCleared = 0;
  expiredRequest.MoyeoTabCache = { clear: () => { tabCacheCleared += 1; } };
  expiredRequest.sessionStorage.setItem("moyeo.selectedFriend", "{}");
  expiredRequest.sessionStorage.setItem("moyeo.roomDraft", "{}");
  expiredRequest.sessionStorage.setItem("moyeo.auth.pending-redirect", "kakao");
  const expiredFailure = await expiredRequest.MoyeoAuth
    .request("/api/v1/chat-rooms/my", { authenticated: true })
    .then(() => null, (error) => error);
  assert.ok(expiredFailure, "만료된 세션의 요청은 실패한다");
  assert.equal(expiredFailure.sessionExpired, true);
  assert.equal(expiredFailure.code, "SESSION_EXPIRED");
  assert.equal(tabCacheCleared, 1, "만료 때 탭 보관소를 비운다");
  assert.deepEqual([...expiredRequest.sessionStorage.values.keys()], ["moyeo.auth.pending-redirect"], "고른 값은 지우고 로그인 진행 값만 남긴다");
  assert.equal(expiredFailure.message, "로그인이 필요해요.");
  assert.ok(!expiredFailure.message.includes("RefreshToken"), "서버 원문을 사용자 문구로 쓰지 않는다 (R4)");

  // 5xx·연결 실패는 만료가 아니다 (§3) — 계속 오류로 보여주고 세션도 지우지 않는다.
  const flakyServer = createWindow({
    fetchImpl: async (url) => (String(url).endsWith("/api/v1/auth/refresh")
      ? new Response(JSON.stringify({ errorMessage: "서버 오류" }), { status: 503, headers: { "Content-Type": "application/json" } })
      : new Response(JSON.stringify({ code: "UNAUTHORIZED" }), { status: 401, headers: { "Content-Type": "application/json" } })),
  });
  flakyServer.localStorage.setItem("moyeo.auth.session", deadSession);
  const flakyFailure = await flakyServer.MoyeoAuth
    .request("/api/v1/chat-rooms/my", { authenticated: true })
    .then(() => null, (error) => error);
  assert.ok(flakyFailure, "5xx 는 그대로 실패다");
  assert.equal(flakyFailure.sessionExpired, undefined, "서버가 죽은 것은 세션 만료가 아니다");
  assert.equal(flakyServer.MoyeoAuth.getSession().refreshToken, "dead", "잠깐의 서버 장애로 로그아웃시키지 않는다");

  // ── 재발급을 기다리는 사이 로그인이 바뀌면 늦은 답은 버린다 (코드 리뷰 08) ──
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const loginAs = (userId, mark) => ({
    accessToken: `h.${Buffer.from(JSON.stringify({ userId, mark })).toString("base64url")}.s`,
    refreshToken: `refresh-${mark}`,
    signupState: "SIGNUP_COMPLETE",
  });
  const SESSION = "moyeo.auth.session";
  // access 가 fresh 목록에 있어야 200 을 주고, 재발급의 답은 손으로 늦춘다.
  const makeServer = (...fresh) => {
    const server = { refreshes: [], served: [] };
    server.fetch = (url, options = {}) => {
      if (String(url).endsWith("/auth/refresh")) {
        return new Promise((resolve) => server.refreshes.push({ body: JSON.parse(options.body), answer: (status, body) => resolve(json(status, body)) }));
      }
      const token = options.headers.Authorization?.slice(7);
      if (!fresh.some((item) => item.accessToken === token)) return Promise.resolve(json(401, { code: 40100 }));
      server.served.push(token);
      return Promise.resolve(json(200, { ok: true }));
    };
    return server;
  };
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 5); });
  const outcome = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));
  const old = loginAs("1", "old");
  for (const [status, body] of [[400, { code: 40001 }], [200, loginAs("1", "late")]]) {
    for (const newer of [loginAs("2", "other"), loginAs("1", "again"), null]) {
      const server = makeServer(...(newer ? [newer] : []));
      const tab = createWindow({ fetchImpl: server.fetch });
      let identityCleared = 0;
      tab.MOYEO_FIREBASE_CONFIG = { apiKey: "k", appId: "a" };
      tab.firebase = { apps: [{}], auth: () => ({ signOut: async () => { identityCleared += 1; } }) };
      tab.localStorage.setItem(SESSION, JSON.stringify(old));
      const pending = outcome(tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
      await settle();
      // 다른 탭에서 새로 로그인했거나 로그아웃했다.
      if (newer) tab.localStorage.setItem(SESSION, JSON.stringify(newer));
      else tab.localStorage.removeItem(SESSION);
      server.refreshes[0].answer(status, body);
      const result = await pending;
      const label = `늦은 ${status}, ${newer?.refreshToken || "로그아웃"}`;
      assert.equal(tab.localStorage.getItem(SESSION), newer && JSON.stringify(newer), `${label}: 지금 로그인을 건드리지 않는다`);
      assert.equal(identityCleared, 0, `${label}: Firebase 로그인도 그대로다`);
      // 같은 사람이면 새 로그인으로 이어 가고, 다른 사람의 이름으로는 다시 보내지 않는다.
      if (newer?.refreshToken === "refresh-again") assert.deepEqual(server.served, [newer.accessToken]);
      else {
        assert.equal(result.error?.sessionExpired, true, label);
        assert.deepEqual(server.served, [], `${label}: 앞사람의 요청을 보내지 않는다`);
      }
    }
  }

  // 두 탭이 함께 재발급해도 둘 다 이어지고 로그인이 남는다.
  for (const second of [[200, loginAs("1", "b")], [400, { code: 40001 }]]) {
    const first = loginAs("1", "a");
    const server = makeServer(first);
    const tabA = createWindow({ fetchImpl: server.fetch });
    const tabB = createWindow({ fetchImpl: server.fetch, localStorage: tabA.localStorage });
    tabA.localStorage.setItem(SESSION, JSON.stringify(old));
    const both = [tabA, tabB].map((tab) => tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
    await settle();
    assert.equal(server.refreshes.length, 2);
    server.refreshes[0].answer(200, first);
    await settle();
    server.refreshes[1].answer(...second);
    await Promise.all(both);
    assert.equal(tabB.MoyeoAuth.getSession().refreshToken, "refresh-a", `두 번째 탭의 답 ${second[0]}`);
  }

  // 같은 탭에서 새로 로그인하면 앞 로그인의 재발급을 기다리지 않는다.
  {
    const renewed = loginAs("2", "renewed");
    const server = makeServer(renewed);
    const tab = createWindow({ fetchImpl: server.fetch });
    tab.localStorage.setItem(SESSION, JSON.stringify(old));
    const before = outcome(tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
    await settle();
    tab.localStorage.setItem(SESSION, JSON.stringify(loginAs("2", "new")));
    const after = tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true });
    await settle();
    assert.deepEqual(server.refreshes.map((item) => item.body.refreshToken), ["refresh-old", "refresh-new"]);
    server.refreshes[1].answer(200, renewed);
    await after;
    server.refreshes[0].answer(400, { code: 40001 });
    assert.equal((await before).error.sessionExpired, true);
    assert.equal(tab.MoyeoAuth.getSession().refreshToken, "refresh-renewed");
  }

  // 앱을 여는 중에 다른 탭에서 로그인했으면 그 로그인으로 들어간다.
  {
    const server = makeServer();
    const tab = createWindow({ fetchImpl: server.fetch });
    tab.localStorage.setItem(SESSION, JSON.stringify(old));
    const opening = tab.MoyeoAuth.restoreAuthState();
    await settle();
    tab.localStorage.setItem(SESSION, JSON.stringify(loginAs("2", "other")));
    server.refreshes[0].answer(400, { code: 40001 });
    assert.equal((await opening).route, "home");
    assert.equal(tab.MoyeoAuth.getSession().refreshToken, "refresh-other");
  }

  // 로그아웃을 서버에 알리는 사이 다른 사람이 로그인했으면 그 로그인은 남긴다.
  {
    const other = loginAs("2", "other");
    const tab = createWindow({ fetchImpl: async (url) => {
      if (String(url).endsWith("/auth/logout")) tab.localStorage.setItem(SESSION, JSON.stringify(other));
      return json(200, {});
    } });
    tab.localStorage.setItem(SESSION, JSON.stringify(old));
    await tab.MoyeoAuth.signOut();
    assert.equal(tab.MoyeoAuth.getSession().refreshToken, "refresh-other");
  }

  // 로그아웃은 시작할 때의 토큰만 서버에 보낸다 (코드 리뷰 08-2). 답은 경로마다 손으로 정한다.
  const PUSH = "/api/v1/notifications/fcm-token";
  const openTab = (answers) => {
    const calls = [];
    let identityCleared = 0;
    const tab = createWindow({ fetchImpl: async (url, options = {}) => {
      const path = new URL(url).pathname;
      calls.push([options.method, path, options.body && JSON.parse(options.body).refreshToken]);
      return (await answers[path]?.(options)) || json(200, {});
    } });
    // 긴 제한 시간은 시험에서 바로 지나가게 한다.
    tab.setTimeout = (run, delay) => setTimeout(run, delay >= 5000 ? 20 : delay);
    tab.MOYEO_FIREBASE_CONFIG = { apiKey: "k", appId: "a" };
    tab.firebase = { apps: [{}], auth: () => ({ signOut: async () => { identityCleared += 1; } }) };
    tab.localStorage.setItem(SESSION, JSON.stringify(old));
    const login = (next) => tab.localStorage.setItem(SESSION, JSON.stringify(next));
    return { tab, calls, login, identityCleared: () => identityCleared, logouts: () => calls.filter(([, path]) => path.endsWith("/auth/logout")).map((call) => call[2]) };
  };
  const oldToken = (options) => options.headers.Authorization === `Bearer ${old.accessToken}`;
  // 푸시 해제를 기다리는 사이 같은 계정·다른 계정으로 다시 로그인했다.
  for (const newer of [loginAs("1", "again"), loginAs("2", "other")]) {
    const opened = openTab({ [PUSH]: () => { opened.login(newer); } });
    await opened.tab.MoyeoAuth.signOut();
    assert.deepEqual(opened.logouts(), ["refresh-old"], "새 로그인의 토큰을 보내지 않는다");
  }
  // 푸시 해제 중에 한 번 재발급됐다. 서버가 직전 값을 받아 주는 동안이라 시작 토큰으로 로그아웃한다.
  {
    const opened = openTab({
      [PUSH]: (options) => oldToken(options) && json(401, { code: 40100 }),
      "/api/v1/auth/refresh": () => json(200, loginAs("1", "renewed")),
    });
    await opened.tab.MoyeoAuth.signOut();
    assert.equal(opened.calls.filter(([method]) => method === "DELETE").length, 2);
    assert.deepEqual(opened.logouts(), ["refresh-old"]);
    assert.equal(opened.tab.MoyeoAuth.getSession(), null);
  }
  // 푸시 해제나 그 안의 재발급이 답이 없어도 로그아웃은 끝나고, 늦은 답이 로그인을 되살리지 않는다.
  for (const stuck of ["push", "refresh"]) {
    for (const later of [null, loginAs("1", "again")]) {
      let answer;
      const wait = new Promise((resolve) => { answer = resolve; });
      const opened = openTab({
        [PUSH]: (options) => (stuck === "push" ? wait : oldToken(options) && json(401, { code: 40100 })),
        "/api/v1/auth/refresh": () => wait,
      });
      await opened.tab.MoyeoAuth.signOut();
      assert.deepEqual(opened.logouts(), ["refresh-old"], `${stuck} 멈춤`);
      assert.equal(opened.tab.MoyeoAuth.getSession(), null, `${stuck} 멈춤: 화면도 로그아웃된다`);
      if (later) opened.login(later);
      const sent = opened.calls.length;
      answer(stuck === "push" ? json(200, {}) : json(200, loginAs("1", "late")));
      await settle();
      assert.equal(opened.tab.MoyeoAuth.getSession()?.refreshToken, later?.refreshToken, "늦은 답을 저장하지 않는다");
      assert.equal(opened.calls.length, sent, "새 로그인의 푸시를 떼지 않는다");
    }
  }
  // 제한 시간이 지나 서버 로그아웃의 답을 기다리는 중에 늦은 재발급이 왔다. 다른 요청이 함께 기다려도 저장하지 않는다.
  for (const shared of [false, true]) {
    for (const [status, body] of [[200, loginAs("1", "late")], [400, { code: 40001 }]]) {
      let answerRefresh;
      let answerLogout;
      const rejectOld = (options) => oldToken(options) && json(401, { code: 40100 });
      const opened = openTab({
        [PUSH]: rejectOld,
        "/api/v1/chat-rooms/my": rejectOld,
        "/api/v1/auth/refresh": () => new Promise((resolve) => { answerRefresh = resolve; }),
        "/api/v1/auth/logout": () => new Promise((resolve) => { answerLogout = resolve; }),
      });
      const load = () => outcome(opened.tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
      const leaving = opened.tab.MoyeoAuth.signOut();
      const waiting = shared ? load() : null;
      while (!answerLogout) await settle();
      const stored = opened.tab.localStorage.getItem(SESSION);
      answerRefresh(json(status, body));
      await settle();
      const label = `늦은 재발급 ${status}, 함께 기다림 ${shared}`;
      assert.equal(opened.tab.localStorage.getItem(SESSION), stored, `${label}: 저장하지 않는다`);
      if (waiting) assert.equal((await waiting).error.sessionExpired, true, label);
      // 이때 새로 온 요청도 끝나 가는 로그인을 다시 재발급하지 않는다.
      assert.equal((await load()).error.sessionExpired, true, label);
      assert.equal(opened.calls.filter(([, path]) => path.endsWith("/auth/refresh")).length, 1, label);
      answerLogout(json(200, {}));
      await leaving;
      assert.deepEqual(opened.logouts(), ["refresh-old"], label);
      assert.equal(opened.tab.MoyeoAuth.getSession(), null, label);
    }
  }
  // 탈퇴 뒤에는 이 브라우저만 정리하고 서버에 더 보내지 않는다. 가짜 응답으로만 시험한다.
  for (const newer of [null, loginAs("2", "other"), loginAs("1", "restored")]) {
    const opened = openTab({ "/api/v1/users/me": () => { if (newer) opened.login(newer); } });
    await opened.tab.MoyeoAuth.withdraw();
    assert.deepEqual(opened.calls, [["DELETE", "/api/v1/users/me", undefined]], "탈퇴 요청 하나뿐이다");
    const other = newer?.refreshToken === "refresh-other";
    assert.equal(opened.tab.MoyeoAuth.getSession()?.refreshToken, other ? "refresh-other" : undefined);
    assert.equal(opened.identityCleared(), other ? 0 : 1);
  }
  // 탈퇴가 거절되면 로그인을 그대로 둔다.
  {
    const opened = openTab({ "/api/v1/users/me": () => json(500, {}) });
    await assert.rejects(opened.tab.MoyeoAuth.withdraw());
    assert.equal(opened.tab.MoyeoAuth.getSession().refreshToken, "refresh-old");
  }

  // 요청이 많다는 답(429)에는 로그인을 그대로 두고, 다음 요청 때 다시 재발급한다 (코드 리뷰 14).
  {
    const renewed = loginAs("1", "renewed");
    const server = makeServer(renewed);
    const tab = createWindow({ fetchImpl: server.fetch });
    tab.localStorage.setItem(SESSION, JSON.stringify(old));
    const opening = tab.MoyeoAuth.restoreAuthState();
    await settle();
    server.refreshes[0].answer(429, {});
    assert.equal((await opening).route, "home", "로그인 화면으로 돌려보내지 않는다");
    const limited = outcome(tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true }));
    await settle();
    server.refreshes[1].answer(429, {});
    const { error } = await limited;
    assert.equal(error.status, 429);
    assert.equal(error.sessionExpired, undefined);
    assert.equal(tab.MoyeoAuth.getSession().refreshToken, "refresh-old");
    const later = tab.MoyeoAuth.request("/api/v1/chat-rooms/my", { authenticated: true });
    await settle();
    server.refreshes[2].answer(200, renewed);
    await later;
    assert.equal(tab.MoyeoAuth.getSession().refreshToken, "refresh-renewed");
  }
}

// ── 17-4 코스 태그 — 기다리는 중을 실패로 말하지 않는다 (QA-C02) ──
async function customCourseTagStateTests() {
  const source = await read("src/screens-additions.jsx");
  assertIncludes(source, [
    "const courseTagsFailed = tagsData.status === 'failed';",
    'data-testid="custom-course-tags-loading"',
    'data-testid="custom-course-tags-error"',
  ], "17-4 코스 태그 상태");
  // 화면이 실제로 넘기는 조회 함수를 꺼내 보관소에 태운다 — 빈 목록이 idle 로 남으면 「불러오는 중」에 멈춘다.
  const run = /useTabData\('create\.course-tags', (\(\) => [\s\S]*?\n  \})\)\);/.exec(source)?.[1];
  assert.ok(run, "코스 태그 조회 함수를 찾아야 한다");
  const statusAfter = async (response) => {
    const window = { MoyeoAuth: { currentUserId: () => null }, MoyeoApi: { courseTags: response } };
    const context = vm.createContext({ window });
    vm.runInContext(await read("src/tab-cache.js"), context);
    const task = window.MoyeoTabCache.load("create.course-tags", vm.runInContext(`(${run}))`, context));
    assert.equal(window.MoyeoTabCache.snapshot("create.course-tags").status, "loading");
    await task.catch(() => {});
    return window.MoyeoTabCache.snapshot("create.course-tags").status;
  };
  assert.equal(await statusAfter(() => Promise.resolve([{ tagId: 1, name: "바다" }])), "ready");
  assert.equal(await statusAfter(() => Promise.resolve([])), "failed", "빈 목록은 실패로 알린다");
  assert.equal(await statusAfter(() => Promise.reject(new Error("끊김"))), "failed");
}

// ── 탭 전환 상태 보관소 (TAB-STATE-CANON R1 · R2 · R4) ──
async function tabCacheTests() {
  const source = await read("src/tab-cache.js");
  let userId = null;
  const window = { MoyeoAuth: { currentUserId: () => userId } };
  vm.runInNewContext(source, { window, Promise, Date, Map, Set, Object, String, Boolean, Array });
  const cache = window.MoyeoTabCache;

  // 캐시가 없으면 idle → loading → ready 로만 간다. 값이 생기면 요청이 도는 중에도 ready 다.
  assert.equal(cache.snapshot("explore.rooms").status, "idle");
  let resolveRooms;
  const roomsResponse = new Promise((resolve) => { resolveRooms = resolve; });
  const first = cache.load("explore.rooms", () => roomsResponse, Array.isArray);
  assert.equal(cache.snapshot("explore.rooms").status, "loading");
  // 같은 키를 동시에 요청해도 한 번만 나간다.
  assert.equal(cache.load("explore.rooms", () => assert.fail("중복 요청이 나갔다")), first);
  resolveRooms([{ roomId: 1 }]);
  await first;
  assert.equal(cache.snapshot("explore.rooms").status, "ready");
  assert.equal(cache.read("explore.rooms").length, 1);

  // 갱신이 실패해도 가진 데이터를 오류로 덮지 않는다 (R2).
  await cache.load("explore.rooms", () => Promise.reject(new Error("끊김"))).catch(() => {});
  assert.equal(cache.snapshot("explore.rooms").status, "ready", "캐시가 있으면 실패가 화면을 덮지 않는다");
  assert.equal(cache.read("explore.rooms").length, 1);

  // 캐시가 없는데 실패하면 실패 상태를 보여준다 (조용히 삼키지 않는다).
  await cache.load("feed.list:DISCOVER", () => Promise.reject(new Error("끊김"))).catch(() => {});
  assert.equal(cache.snapshot("feed.list:DISCOVER").status, "failed");

  // 모양이 어긋난 응답은 보관하지 않는다 — 다음 진입에서 그대로 다시 그려지면 안 된다.
  await cache.load("my.rooms", () => Promise.resolve({ notAnArray: true }), Array.isArray);
  assert.equal(cache.has("my.rooms"), false);

  // 그 화면이 바꾼 항목만 갈아끼운다 (R4).
  cache.patch("explore.rooms", (rooms) => rooms.map((room) => ({ ...room, favorite: true })));
  assert.equal(cache.read("explore.rooms")[0].favorite, true);

  // 계정이 바뀌면 보관소를 비운다 — 다른 사용자의 데이터가 남으면 안 된다 (R4).
  userId = "62";
  cache.syncOwner();
  assert.equal(cache.has("explore.rooms"), false, "계정 전환 시 보관소를 비운다");
  await cache.load("explore.rooms", () => Promise.resolve([{ roomId: 9 }]), Array.isArray);
  cache.writeUiState("explore.tag", 3);
  assert.equal(cache.readUiState("explore.tag", null), 3);
  userId = null;
  cache.syncOwner();
  assert.equal(cache.has("explore.rooms"), false, "로그아웃 시 보관소를 비운다");
  assert.equal(cache.readUiState("explore.tag", null), null, "고른 필터도 함께 지운다");
}

function contentType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".jsx")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

async function startServer() {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const filePath = path.normalize(path.join(root, pathname));
      if (!filePath.startsWith(root)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }
      await access(filePath);
      response.writeHead(200, { "Content-Type": contentType(filePath) });
      createReadStream(filePath).pipe(response);
    } catch {
      response.writeHead(404);
      response.end("Not found");
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "google-chrome-stable",
    "google-chrome",
    "chromium-browser",
    "chromium",
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      await run(candidate, ["--version"], { timeout: 4000 });
      return candidate;
    } catch {
      // Try next candidate.
    }
  }
  return null;
}

// budgetMs: 스플래시(1800ms) + 세션 복원을 기다려야 하는 진입 게이트는 기본 예산으로는
// 렌더가 끝나기 전에 덤프된다. 화면 수가 늘어 머신이 바빠질수록 더 자주 걸린다.
// `mw-root` 라는 글자는 컴파일된 소스에도 있어 반드시 `#root` 안에서 찾는다 — 빈 화면이 통과해 문구 검사에서 가끔 깨졌다.
// ready: 덤프가 **다 그려진 화면**인지 보는 조건. 기본은 뼈대(`mw-root`)뿐이라, 스플래시를 거치는 화면은
// 그다음 화면의 글자를 조건으로 준다 — 기계가 바쁘면 스플래시가 떠 있는 채로 덤프된다.
async function dumpDom(chrome, baseUrl, params, budgetMs = 5200, ready = (dom) => rootOf(dom).includes('class="mw-root')) {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  // 잘린 덤프·기동 실패는 **부하 탓으로 한 번씩 난다**(동시 4개 + 에뮬레이터·캡처).
  // 한 번 더 시도해서 그래도 안 되면 그때 올린다 — 재시도 없이 올리면 앱 코드가 깨진
  // 것처럼 읽힌다.
  //
  // **덤프가 끝났는데 `mw-root` 가 없는 것도 재시도 사유다.** 기계가 바쁘면 가상 시간
  // 예산이 렌더 전에 소진돼 `<div id="root">` 가 빈 채로 덤프된다 — 그러면 「화면이 안
  // 그려졌다」로 보고돼 **앱 코드를 의심하게 된다**(2026-09-10 `prof-4`·`terms-location`,
  // 부하 10.4 에서 재현 · 같은 화면 단독 실행은 3/3 통과). 예산을 늘려 다시 찍는다.
  let lastError;
  const label = `${url.searchParams.get("screen")}/${url.searchParams.get("theme")}`;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const dom = await dumpDomAttempt(chrome, url, budgetMs * attempt);
      if (ready(dom)) return dom;
      throw new Error(`렌더가 끝나기 전에 덤프됐다 (예산 ${budgetMs * attempt}ms, 길이 ${dom.length})`);
    } catch (error) {
      lastError = error;
      if (attempt < 3) console.warn(`[retry ${attempt}] ${label}: ${error.message}`);
    }
  }
  throw new Error(`${label} 덤프 3회 실패 — 마지막: ${lastError.message}`);
}

async function dumpDomAttempt(chrome, url, budgetMs) {
  // **실행마다 프로필을 격리한다.** 이 함수는 `mapWithConcurrency` 로 병렬 호출되는데,
  // `--user-data-dir` 이 없으면 Chrome 인스턴스들이 **기본 프로필 하나를 함께 쓴다.**
  // 그러면 임의의 화면에서 `SIGTRAP` 으로 죽어(매번 다른 화면이라 코드 탓으로 오해했다)
  // 테스트 전체가 실패한다 — 2026-09-07 에 `prof-1`·`search` 에서 번갈아 재현했다.
  // 격리 프로필로 같은 명령을 돌리면 통과한다.
  const profile = await mkdtemp(path.join(tmpdir(), "moyeo-web-test-chrome-"));
  try {
    const stdout = await dumpDomOnce(chrome, [
      "--headless=new",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--no-sandbox",
      "--no-first-run",
      `--user-data-dir=${profile}`,
      "--hide-scrollbars",
      "--window-size=393,852",
      `--virtual-time-budget=${budgetMs}`,
      "--dump-dom",
      url.toString(),
      // 제한 시간은 **기동 시간**을 감당해야 한다. 에뮬레이터·시뮬레이터·캡처가 함께 도는
      // 기계에서는 Chrome 이 뜨는 데만 20초가 넘어 「받은 길이 0」으로 끊겼다 (2026-09-09).
    ], Math.max(45000, budgetMs + 30000));
    return stdout;
  } finally {
    // 죽인 Chrome 의 자식 프로세스가 잠깐 더 파일을 쓴다 — 바로 지우면 ENOTEMPTY 로 같은 화면을 다시 찍게 된다.
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

/**
 * `--dump-dom` 한 번. **DOM 을 다 받은 순간 프로세스를 죽인다.**
 *
 * ⚠️ 헤드리스 Chrome 은 DOM 을 다 뱉고도 끝나지 않는다 — macOS 에서
 * `CVDisplayLinkCreateWithCGDisplay failed` 를 반복하며 0% CPU 로 살아남는다.
 * `execFile` 로 종료를 기다리면 **모든 화면이 제한 시간(18초)을 꽉 채워** 이 묶음이
 * 30분을 넘겼다(2026-09-09 실측: 같은 묶음이 이 수정 뒤 몇 분으로 줄었다).
 * `</html>` 이 보이면 렌더가 끝난 것이므로 그 자리에서 끊는다.
 */
function dumpDomOnce(chrome, chromeArgs, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(chrome, chromeArgs, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let settled = false;
    const finish = (value, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill("SIGKILL");
      if (error) reject(error);
      else resolve(value);
    };
    const timer = setTimeout(
      () => finish(null, new Error(
        `Chrome 이 ${timeoutMs}ms 안에 DOM 을 내놓지 않았다 (${chromeArgs[chromeArgs.length - 1]}, 받은 길이 ${out.length})`,
      )),
      timeoutMs,
    );
    child.stdout.on("data", (chunk) => {
      out += chunk;
      if (out.includes("</html>")) finish(out);
    });
    child.on("error", (error) => finish(null, error));
    // **잘린 덤프를 성공으로 넘기지 않는다.** Chrome 이 덤프 도중 죽으면 `<head>` 까지만
    // 담긴 문자열이 남는데, 그것을 그대로 돌려주면 「제목은 있는데 `mw-root` 가 없다」로
    // 보여 **앱 코드의 렌더 실패처럼 읽힌다** — 2026-09-10 에 `prof-4/light` 이 그렇게
    // 깨졌고, 같은 화면을 혼자 돌리면 3/3 통과했다. `</html>` 이 없으면 실패로 낸다.
    child.on("close", (code, signal) => {
      if (out.includes("</html>")) finish(out);
      else finish(null, new Error(
        `Chrome 이 DOM 을 다 내놓기 전에 끝났다 (${chromeArgs[chromeArgs.length - 1]}, ` +
        `종료 ${code ?? signal}, 받은 길이 ${out.length})`,
      ));
    });
  });
}

async function mapWithConcurrency(items, concurrency, task) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await task(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

// 화면에 실제로 그려진 것만 본다. Babel standalone 이 컴파일 결과를 #root 뒤 <script> 로도
// 심기 때문에, 원본 DOM 을 그대로 훑으면 "소스에 그 문자열이 있다"까지 통과해 버린다 —
// 목데이터를 지우고도 계약이 초록으로 남던 이유가 이것이었다.
function rootOf(dom) {
  const start = dom.indexOf('<div id="root">');
  assert.ok(start !== -1, "rendered root should exist");
  const end = dom.indexOf("<script", start);
  return end === -1 ? dom.slice(start) : dom.slice(start, end);
}

async function browserTests() {
  const chrome = await findChrome();
  if (!chrome) {
    if (process.env.MOYEO_REQUIRE_BROWSER_TESTS) {
      throw new Error("Chrome executable was not found for browser tests");
    }
    console.warn("[skip] Chrome executable was not found; browser smoke tests skipped.");
    return;
  }

  const server = await startServer();
  try {
    const domCache = new Map();
    const getDom = async (screen, theme = "dark", extra = {}) => {
      const key = JSON.stringify({ screen, theme, ...extra });
      if (!domCache.has(key)) {
        domCache.set(key, await dumpDom(chrome, server.baseUrl, { screen, theme, mockAuth: "1", ...extra }));
      }
      return domCache.get(key);
    };
    const renderCases = routes.flatMap((screen) => ["light", "dark"].map((theme) => ({ screen, theme })));
    // 병렬도를 환경변수로 낮출 수 있게 둔다. 이 머신에서 Chrome 이 4개 동시 실행에서
    // 매달리는 일이 있었다 (2026-09-07: SIGTRAP 뒤 프로필을 격리했더니 대신 멈췄다).
    // 기본값은 그대로 4 다 — 느린 머신에서만 `MOYEO_TEST_CONCURRENCY=2` 로 내린다.
    const renderConcurrency = Number(process.env.MOYEO_TEST_CONCURRENCY || 4);
    await mapWithConcurrency(renderCases, renderConcurrency, async ({ screen, theme }) => {
      const dom = await getDom(screen, theme);
      assert.ok(dom.includes("모여트립 in 경북 · Mobile Web"), `${screen}/${theme} should keep document title`);
      assert.ok(dom.includes("mw-root"), `${screen}/${theme} should render mobile web root`);
      assert.ok(!dom.includes("화면을 찾을 수 없어요"), `${screen}/${theme} should resolve to a screen`);
      assert.ok(dom.includes(`data-moyeo-theme="${theme}"`) || dom.includes(`data-moyeo-theme=${theme}`), `${screen}/${theme} should apply theme`);
    });

    const missingExpectedTexts = [];
    for (const [screen, snippets] of Object.entries(expectedTexts)) {
      const dom = rootOf(await getDom(screen, "dark"));
      for (const snippet of snippets) {
        if (!dom.includes(snippet)) missingExpectedTexts.push(`${screen}: ${snippet}`);
      }
    }
    assert.deepEqual(missingExpectedTexts, [], `browser text contracts drifted:\n${missingExpectedTexts.join("\n")}`);

    // 다시 생기면 안 되는 낱말. 문구를 지우는 것으로 끝나는 결정은 **지운 자리가 다시 차는지**를
    // 지켜야 한다 — 제목만 고치고 요약·미리보기에 되살아나는 일이 이 프로젝트에서 반복됐다.
    // 피드 작성 5단계에는 「대표」가 없어야 한다 (2026-09-15 결정 ⑪ · FEED-PHOTO-CANON).
    // 모집 대표 사진(17-5·18-6)은 서버에 실재하므로 대상이 아니다.
    const forbiddenTexts = {
      "feed-write-1": ["대표"],
      "feed-write-2": ["대표"],
      "feed-write-3": ["대표"],
      "feed-write-4": ["대표"],
      "feed-write-5": ["대표"],
    };
    const leakedForbiddenTexts = [];
    for (const [screen, snippets] of Object.entries(forbiddenTexts)) {
      const dom = rootOf(await getDom(screen, "dark"));
      for (const snippet of snippets) {
        if (dom.includes(snippet)) leakedForbiddenTexts.push(`${screen}: ${snippet}`);
      }
    }
    assert.deepEqual(leakedForbiddenTexts, [], `없어진 개념의 낱말이 화면에 남아 있다:\n${leakedForbiddenTexts.join("\n")}`);

    // 렌더된 화면에 화면기획 목데이터가 한 글자도 남지 않아야 한다 (docs/alignment/NO-MOCK-CANON.md).
    // 소스 grep 은 지워진 척을 잡지 못한다 — 실제로 그려진 것만 본다.
    const MOCK_MARKERS = [
      "주왕산", "주산지", "달기약수", "청송 시외버스터미널", "숲속여행자", "따스한 사슴",
      "우직한 곰", "엉뚱한 토끼", "잔잔한 거북이", "고요한 두루미", "호기심 많은 너구리",
      "울릉도 2박", "포항·영덕", "경주 감성", "경주 단풍", "안동 하회마을", "문경 새재",
      "영주 부석사", "감포", "36.435612", "45,000원", "1.0.4",
    ];
    const renderedMockHits = [];
    for (const screen of routes) {
      const rendered = rootOf(await getDom(screen, "dark"));
      for (const marker of MOCK_MARKERS) {
        if (rendered.includes(marker)) renderedMockHits.push(`${screen}: ${marker}`);
      }
    }
    assert.deepEqual(renderedMockHits, [], `목데이터가 화면에 다시 나타났다:\n${renderedMockHits.join("\n")}`);

    const bottomDom = await getDom("home", "dark", { scroll: "bottom" });
    assert.ok(bottomDom.includes("scroll=bottom") || bottomDom.includes("인기 코스 TOP 3"), "home bottom render should stay valid");

    const gatedDom = await dumpDom(chrome, server.baseUrl, { theme: "dark", mockAuth: "1" }, 12000,
      (dom) => dom.includes('<div id="root">') && rootOf(dom).includes("고민 없이 고르는"));
    assertIncludes(gatedDom, ["고민 없이 고르는", "경북 코스", "다음"], "unauthenticated onboarding gate");

    // 캡처 회귀 — 캡처 라우트에서도 **목데이터가 나오면 안 된다.**
    // NOTE: --dump-dom 은 Babel standalone 이 <head> 에 심는 컴파일 결과까지 담아서 전체 문서 대상
    // 문자열 검사는 렌더 결과를 증명하지 못한다. 그래서 #root 서브트리로 범위를 좁혀서 본다.
    for (const theme of ["light", "dark"]) {
      // 12 검색 — 저장된 최근 검색어가 없으면 빈 상태다. 기획 목데이터를 끼워 넣지 않는다.
      const searchRoot = rootOf(await getDom("search", theme));
      assertIncludes(searchRoot, [
        'placeholder="어디로 떠나고 싶나요?"',
        "최근 검색어가 없어요.",
      ], `12 search empty state (${theme})`);
      assertExcludes(searchRoot, [
        "인기 검색어",
        "황리단길",
        'value="경주 단풍"',
      ], `12 search has no mock data (${theme})`);
      assertIncludes(rootOf(await getDom("settings", theme)), [
        "테마",
        "문의하기",
        "앱 평가하기",
        "오픈소스 라이선스",
      ], `29 settings rows (${theme})`);
      assertExcludes(rootOf(await getDom("settings", theme)), [
        "1.0.4",
      ], `29 settings shows the real version (${theme})`);
      assertIncludes(rootOf(await getDom("oss-licenses", theme)), [
        "오픈소스 라이선스",
        "모여트립은 아래 오픈소스 소프트웨어의 도움을 받아 만들었어요.",
        "사용 중인 오픈소스",
        "7개",
        "Firebase JavaScript SDK",
        "Apache-2.0",
        "Kakao Maps JavaScript SDK",
        "카카오 지도 SDK 이용약관",
        "오픈소스 라이선스가 아닌 자체 배포 SDK는 해당 사업자의 약관을 따라요.",
      ], `29-4 oss licenses (${theme})`);
      assertIncludes(rootOf(await getDom("oss-license-detail", theme)), [
        "라이선스 전문",
        "React",
        "18.3.1",
        "MIT",
        // 원문 주소는 **누를 수 있는 링크**여야 한다 (QA SET-033) — 예전에는 글자뿐이라
        // 손으로 옮겨 적는 것 말고는 확인할 방법이 없었다. 텍스트가 아니라 anchor 를 확인한다.
        "원문 확인 · ",
        '<a data-testid="oss-license-url" href="https://github.com/facebook/react"',
        'target="_blank"',
        'rel="noopener noreferrer"',
        ">https://github.com/facebook/react</a>",
        "Permission is hereby granted",
      ], `29-4a license text (${theme})`);
    }
    // 최근 검색어 섹션이 비면 제목·전체 삭제·칩 영역을 통째로 숨긴다 (기획에 빈 상태 문구가 없다).
    const emptyRecent = rootOf(await dumpDom(chrome, server.baseUrl, { screen: "search", theme: "light" }));
    assert.ok(!emptyRecent.includes("전체 삭제"), "empty recent searches must hide the whole section");
    assert.ok(emptyRecent.includes('placeholder="어디로 떠나고 싶나요?"'), "12 search must render a real input");

    const offlineDom = await getDom("login", "dark", { offline: "1" });
    assertIncludes(offlineDom, [
      "mw-offline-banner",
      "오프라인이에요 · 저장된 화면만 볼 수 있어요",
      'data-online="false"',
      'data-network-action="true"',
    ], "web offline contract");
  } finally {
    await server.close();
  }
}

// 최근 검색어 · 테마 3상태 · 앱 버전 — 서버가 없는 클라이언트 전용 로직
async function clientPrefsTests() {
  const source = await read("src/client-prefs.js");

  const createWindow = ({ search = "", stored = {}, systemDark = false } = {}) => {
    const values = new Map(Object.entries(stored));
    const themeListeners = [];
    const events = [];
    const documentElement = { dataset: {} };
    const window = {
      location: { search },
      document: { documentElement },
      localStorage: {
        getItem: (key) => (values.has(key) ? values.get(key) : null),
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: (key) => values.delete(key),
      },
      matchMedia: (query) => ({
        matches: query.includes("dark") ? systemDark : false,
        addEventListener: (_type, handler) => themeListeners.push(handler),
        removeEventListener: () => {},
      }),
      dispatchEvent: (event) => events.push(event),
    };
    class CustomEvent {
      constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
    }
    window.CustomEvent = CustomEvent;
    vm.runInNewContext(source, { window, URLSearchParams, JSON, Set, Array, Object, String, Boolean, Number });
    return {
      window,
      root: documentElement,
      values,
      events,
      setSystemDark(next) { systemDark = next; },
      fireSystemChange() { themeListeners.forEach((handler) => handler()); },
    };
  };

  // ── 최근 검색어: add · dedupe · limit 10 · remove · clear ──
  const search = createWindow();
  const store = search.window.MoyeoRecentSearches;
  assert.equal(store.KEY, "moyeo-trip-recent-searches");
  assert.equal(store.LIMIT, 10);
  assert.deepEqual(plain(store.read()), []);

  assert.deepEqual(plain(store.add("  경주  ")), ["경주"], "저장 전에 공백을 트림한다");
  assert.deepEqual(plain(store.add("   ")), ["경주"], "빈 문자열은 무시한다");
  assert.deepEqual(plain(store.add("")), ["경주"], "빈 문자열은 무시한다");
  assert.deepEqual(plain(store.add("단풍")), ["단풍", "경주"], "최신 검색어가 앞에 온다");
  assert.deepEqual(plain(store.add("경주")), ["경주", "단풍"], "중복은 최신순으로 끌어올린다");
  assert.deepEqual(
    JSON.parse(search.values.get("moyeo-trip-recent-searches")),
    ["경주", "단풍"],
    "localStorage 에 즉시 반영된다",
  );

  for (let index = 1; index <= 10; index += 1) store.add(`키워드${index}`);
  const filled = plain(store.read());
  assert.equal(filled.length, 10, "최대 10개까지만 남는다");
  assert.deepEqual(filled, ["키워드10", "키워드9", "키워드8", "키워드7", "키워드6", "키워드5", "키워드4", "키워드3", "키워드2", "키워드1"]);
  assert.ok(!filled.includes("경주"), "초과분은 오래된 것부터 버린다");

  assert.deepEqual(store.remove("키워드5").includes("키워드5"), false, "개별 삭제가 저장소에 반영된다");
  assert.equal(store.read().length, 9);
  assert.deepEqual(store.remove("없는 검색어").length, 9, "없는 값을 지우면 목록이 그대로다");
  assert.deepEqual(plain(store.clear()), [], "전체 삭제");
  assert.deepEqual(plain(store.read()), []);
  assert.equal(search.values.has("moyeo-trip-recent-searches"), false, "전체 삭제는 저장소 키를 지운다");

  // 손상된 저장값에도 화면이 죽지 않는다
  const broken = createWindow({ stored: { "moyeo-trip-recent-searches": "{ not json" } });
  assert.deepEqual(plain(broken.window.MoyeoRecentSearches.read()), []);
  const dirty = createWindow({ stored: { "moyeo-trip-recent-searches": JSON.stringify(["경주", 7, "", "경주", " 단풍 "]) } });
  assert.deepEqual(plain(dirty.window.MoyeoRecentSearches.read()), ["경주", "단풍"]);

  // ── 테마 3상태 해석 ──
  const fresh = createWindow({ systemDark: true });
  assert.equal(fresh.window.getMoyeoThemePreference(), "system", "저장값이 없으면 system");
  assert.equal(fresh.window.resolveMoyeoThemeMode("system"), "dark", "system 은 OS 값을 따른다");
  assert.equal(fresh.window.resolveMoyeoThemeMode("light"), "light");
  assert.equal(fresh.window.resolveMoyeoThemeMode("dark"), "dark");
  assert.equal(fresh.window.resolveMoyeoThemeMode("nonsense"), "dark", "알 수 없는 값은 system 취급");
  assert.equal(fresh.root.dataset.moyeoTheme, undefined, "모듈 로드만으로 DOM 을 건드리지 않는다");
  assert.equal(
    fresh.values.has("moyeo-trip-theme"),
    false,
    "최초 로드에서 시스템 값을 light/dark 로 저장해버리지 않는다",
  );

  // 기존에 저장된 light/dark 는 사용자의 명시적 선택으로 존중한다
  const explicitLight = createWindow({ stored: { "moyeo-trip-theme": "light" }, systemDark: true });
  assert.equal(explicitLight.window.getMoyeoThemePreference(), "light");
  assert.equal(explicitLight.window.getInitialMoyeoThemeMode(), "light");

  // 캡처의 강제 테마는 사용자 설정보다 우선하고 저장하지 않는다
  const forced = createWindow({ search: "?screen=settings&theme=dark", stored: { "moyeo-trip-theme": "light" } });
  assert.equal(forced.window.getForcedMoyeoTheme(), "dark");
  assert.equal(forced.window.getInitialMoyeoThemeMode(), "dark");
  assert.equal(forced.values.get("moyeo-trip-theme"), "light", "강제 테마는 사용자 설정을 덮어쓰지 않는다");

  // 시스템 기본 → 라이트 → 다크 → 시스템 기본 순환
  const cycling = createWindow({ systemDark: true });
  assert.equal(cycling.window.cycleMoyeoThemeMode("system"), "light");
  assert.equal(cycling.values.get("moyeo-trip-theme"), "light");
  assert.equal(cycling.root.dataset.moyeoTheme, "light");
  assert.equal(cycling.window.cycleMoyeoThemeMode("light"), "dark");
  assert.equal(cycling.root.dataset.moyeoTheme, "dark");
  assert.equal(cycling.window.cycleMoyeoThemeMode("dark"), "system");
  assert.equal(cycling.values.get("moyeo-trip-theme"), "system", "system 도 3상태로 저장된다");
  assert.equal(cycling.root.dataset.moyeoTheme, "dark", "system 이면 OS 값을 적용한다");
  assert.deepEqual(
    cycling.events.map((event) => event.type),
    ["moyeo:theme-mode", "moyeo:theme-mode", "moyeo:theme-mode"],
    "변경은 이벤트로 알려 화면이 즉시 반영한다",
  );

  // system 일 때 OS 설정이 런타임에 바뀌면 즉시 따라간다
  const watching = createWindow({ systemDark: false });
  const stop = watching.window.watchMoyeoThemeMode();
  assert.equal(watching.root.dataset.moyeoTheme, "light");
  watching.setSystemDark(true);
  watching.fireSystemChange();
  assert.equal(watching.root.dataset.moyeoTheme, "dark", "system 이면 OS 변경을 즉시 반영한다");
  watching.window.setMoyeoThemeMode("light");
  watching.setSystemDark(false);
  watching.fireSystemChange();
  assert.equal(watching.root.dataset.moyeoTheme, "light");
  watching.setSystemDark(true);
  watching.fireSystemChange();
  assert.equal(watching.root.dataset.moyeoTheme, "light", "명시적 선택은 OS 변경에 흔들리지 않는다");
  assert.equal(typeof stop, "function");
  stop();

  // ── 앱 버전 ──
  const packageJson = JSON.parse(await read("package.json"));
  assert.equal(
    fresh.window.MOYEO_APP_VERSION,
    packageJson.version,
    "client-prefs 의 앱 버전은 package.json 의 version 과 같아야 한다",
  );
  assert.equal(fresh.window.MoyeoAppVersion.label(), packageJson.version, "실행 중에는 '(최신)' 을 붙이지 않는다");
  assert.equal(fresh.window.MoyeoAppVersion.dialogBody(), `현재 ${packageJson.version} 버전이 설치돼 있어요.`);

  // 캡처 모드에서도 실제 배포 버전이다 — 스크린샷이 있지도 않은 버전(1.0.4)을 말하면 안 된다.
  const captureVersion = createWindow();
  captureVersion.window.MoyeoApi = { deterministicParams: () => true };
  assert.equal(captureVersion.window.MoyeoAppVersion.label(), packageJson.version, "캡처에서도 실제 버전이다");
  assert.equal(
    captureVersion.window.MoyeoAppVersion.dialogBody(),
    `현재 ${packageJson.version} 버전이 설치돼 있어요.`,
  );
}

// 29-4 · 29-4a 데이터는 워크스페이스 정본(docs/oss/oss-licenses.json)의 web 항목과 같아야 한다
async function ossLicenseTests() {
  const source = await read("src/oss-licenses.js");
  const window = {
    location: { search: "" },
    sessionStorage: {
      values: new Map(),
      getItem(key) { return this.values.has(key) ? this.values.get(key) : null; },
      setItem(key, value) { this.values.set(key, String(value)); },
      removeItem(key) { this.values.delete(key); },
    },
  };
  vm.runInNewContext(source, { window, URLSearchParams, Object, String, Array });
  const oss = window.MoyeoOssLicenses;

  assert.equal(oss.items.length, 7, "웹 플랫폼 항목은 7건이다 (changeLog17)");
  assert.deepEqual(plain(oss.items.map((item) => item.name)), [
    "React",
    "React DOM",
    "Babel Standalone",
    "Firebase JavaScript SDK",
    "Sentry JavaScript SDK",
    "Kakao JavaScript SDK",
    "Kakao Maps JavaScript SDK",
  ]);
  // 라이선스 식별자는 추정하지 않는다 — 카카오 SDK 는 오픈소스가 아니고 전문도 없다
  const kakaoMaps = oss.findItem("Kakao Maps JavaScript SDK");
  assert.equal(kakaoMaps.license, "카카오 지도 SDK 이용약관");
  assert.equal(oss.licenseText(kakaoMaps), null, "전문이 없는 자체 배포 SDK는 전문을 지어내지 않는다");
  assert.ok(kakaoMaps.note.includes("카카오 자체 배포 약관"));

  const firebase = oss.findItem("Firebase JavaScript SDK");
  assert.equal(firebase.license, "Apache-2.0");
  assert.ok(oss.licenseText(firebase).includes("Apache License"));
  assert.ok(oss.licenseText(firebase).includes("Version 2.0, January 2004"));
  assert.ok(oss.licenseText(oss.findItem("React")).startsWith("Permission is hereby granted"));
  // MIT 전문은 저작권 줄이 빠진 본문 템플릿이다 (저작권 표기를 지어내지 않는다)
  assert.ok(!oss.licenseText(oss.findItem("React")).includes("Copyright (c)"));

  assert.equal(oss.selected().name, "React", "선택이 없으면 목록의 첫 항목 (결정적)");
  oss.select("Sentry JavaScript SDK");
  assert.equal(oss.selected().name, "Sentry JavaScript SDK");
  window.location.search = "?screen=oss-license-detail&ossLicense=Alamofire";
  assert.equal(oss.selected().name, "React", "다른 플랫폼 항목을 요구하면 첫 항목으로 폴백한다");
  window.location.search = "?ossLicense=Babel%20Standalone";
  assert.equal(oss.selected().name, "Babel Standalone", "딥링크 쿼리가 sessionStorage 보다 우선");

  // 정본과 다르면 실패한다 — 화면 데이터가 조용히 낡는 것을 막는다
  const canonPath = path.resolve(root, "..", "docs", "oss", "oss-licenses.json");
  let canon = null;
  try {
    canon = JSON.parse(await readFile(canonPath, "utf8"));
  } catch {
    console.warn("[skip] docs/oss/oss-licenses.json 을 찾지 못해 정본 대조를 건너뜁니다.");
  }
  if (canon) {
    assert.deepEqual(
      plain(oss.items.map(({ name, version, license, licenseTextId, url }) => ({ name, version, license, licenseTextId: licenseTextId || null, url }))),
      canon.platforms.web.map(({ name, version, license, licenseTextId, url }) => ({ name, version, license, licenseTextId: licenseTextId || null, url })),
      "src/oss-licenses.js 는 docs/oss/oss-licenses.json 의 web 항목과 같아야 한다",
    );
    assert.equal(oss.updatedAt, canon.updatedAt);
  }
}

// ───────── 상대 시각 경계 (정본 RELATIVE-TIME-CANON · 2026-09-14) ─────────
//
// 세 플랫폼이 **같은 표본**으로 고정한다. 값이 아니라 계산 규칙이라 한 글자만 달라도
// 같은 글이 플랫폼마다 다른 시각으로 보인다. 13개 표본은 정본 §경계 테스트 그대로다.
async function relativeTimeTests() {
  const source = await read("src/moyeo-api.js");
  const window = { MoyeoNet: {}, MoyeoAuth: {} };
  vm.runInNewContext(source, { window });
  const api = window.MoyeoApi;

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  // 표본은 「경과 시간」이다. 호출까지 흐른 몇 ms 는 경과를 **늘리는** 쪽이라
  // 어느 표본도 아래 구간으로 떨어지지 않는다(전부 구간의 시작이거나 넉넉한 안쪽이다).
  const ago = (ms) => new Date(Date.now() - ms).toISOString();

  const samples = [
    [59 * SECOND, "방금 전"],
    [1 * MINUTE, "1분 전"],
    [59 * MINUTE, "59분 전"],
    [1 * HOUR, "1시간 전"],
    [23 * HOUR, "23시간 전"],
    [24 * HOUR, "어제"],
    [47 * HOUR, "어제"],
    [48 * HOUR, "2일 전"],
    [29 * DAY, "29일 전"],
    [30 * DAY, "1개월 전"],
    [364 * DAY, "12개월 전"],
    [365 * DAY, "1년 전"],
  ];
  samples.forEach(([elapsed, expected]) => {
    assert.equal(
      api.formatRelative(ago(elapsed)),
      expected,
      `상대 시각 표본: ${elapsed}ms 경과는 '${expected}'`,
    );
  });
  // 13번째 표본 — 미래 시각(시계 오차)은 `방금 전`이다. 「-3분 전」을 만들지 않는다.
  assert.equal(api.formatRelative(new Date(Date.now() + 5 * MINUTE).toISOString()), "방금 전", "미래 시각은 '방금 전'");

  // 버림(floor)이다 — 90분은 `2시간 전`이 아니라 `1시간 전`.
  assert.equal(api.formatRelative(ago(90 * MINUTE)), "1시간 전", "90분은 버림해 '1시간 전'");
  // 개월 = 일수/30, 년 = 일수/365 (달력 계산이 아니다).
  assert.equal(api.formatRelative(ago(59 * DAY)), "1개월 전", "59일은 '1개월 전'");
  assert.equal(api.formatRelative(ago(60 * DAY)), "2개월 전", "60일은 '2개월 전'");
  assert.equal(api.formatRelative(ago(730 * DAY)), "2년 전", "730일은 '2년 전'");

  // **절대 날짜로 떨어지지 않는다.** 예전에는 7일이 넘으면 `2026.09.07` 이었다.
  [8, 31, 200, 400, 1000].forEach((days) => {
    const text = api.formatRelative(ago(days * DAY));
    assert.ok(
      /^\d+(분|시간|일|개월|년) 전$|^어제$|^방금 전$/.test(text),
      `${days}일 경과가 절대 날짜로 떨어지면 안 된다 (받은 값: ${text})`,
    );
  });
  // 예전 코드의 흔적(7일 초과 → `YYYY.MM.DD`)이 formatRelative 안에 남아 있으면 안 된다.
  // 같은 꼴은 formatDate 에는 정상이므로 **함수 본문만** 잘라 본다.
  const relativeBody = source.slice(source.indexOf("formatRelative(dateTimeText) {"));
  assert.ok(
    !relativeBody.slice(0, relativeBody.indexOf("\n    },")).includes("getFullYear()"),
    "7일 초과를 `YYYY.MM.DD` 로 떨어뜨리던 코드가 formatRelative 로 되돌아오면 안 된다",
  );

  // 빈 값·파싱 실패는 **지어내지 않는다**.
  assert.equal(api.formatRelative(null), "", "빈 값은 빈 문자열");
  assert.equal(api.formatRelative(""), "", "빈 문자열은 빈 문자열");
  assert.equal(api.formatRelative("어제쯤"), "어제쯤", "파싱 실패는 받은 문자열 그대로");

  // 13-2 강퇴 이력 목록은 **절대 날짜, 날짜까지만**이다 (정본 「강퇴는 자리가 둘이다」).
  // 문자열 앞 10자를 그대로 자른다 — Date 로 파싱해 지역 시간대로 옮기면 자정 근처에서
  // 하루가 밀려 세 플랫폼이 다른 날짜를 낸다.
  assert.equal(api.formatDateOnly("2026-08-24T08:06:49"), "2026.08.24", "iOS kickedAtText 예시와 같다");
  assert.equal(api.formatDateOnly("2026-09-12T17:11:59.102082"), "2026.09.12", "시:분을 붙이지 않는다");
  assert.equal(api.formatDateOnly("2026-09-12T23:59:59"), "2026.09.12", "자정 직전에도 날짜가 밀리지 않는다");
  assert.equal(api.formatDateOnly("2026-09-12"), "2026.09.12", "날짜만 와도 같은 꼴");
  assert.equal(api.formatDateOnly(null), "", "빈 값은 빈 문자열");
  assert.equal(api.formatDateOnly("언제"), "언제", "파싱 실패는 받은 문자열 그대로");

  // 채팅은 이 규칙을 따르지 않는다(정본 §쓰지 않는 곳) — 그 함수들이 상대 시각으로
  // 바뀌면 말풍선·날짜 구분선이 `3시간 전` 이 된다.
  assert.equal(api.formatChatDay(new Date().toISOString()), "오늘", "채팅 날짜 구분선은 상대 시각이 아니다");
}

// 실시간 프레임의 머리글 값은 STOMP 1.2 규칙대로 바꿔 적는다 (보안 검수 K-26).
async function stompFrameTests() {
  const sent = [];
  const sockets = [];
  class FakeSocket {
    constructor() { this.readyState = 1; sockets.push(this); }
    send(data) { sent.push(data); }
    close() {}
  }
  FakeSocket.OPEN = 1;
  const window = {
    MOYEO_RUNTIME_CONFIG: { apiBaseUrl: "https://api.test" },
    MoyeoAuth: { getSession: () => ({ accessToken: "to\nken\0" }) },
    WebSocket: FakeSocket,
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(await read("src/stomp-client.js"), { window, WebSocket: FakeSocket, URL, Map, Set, Object, String, JSON, Math });
  const received = [];
  const hostile = "/topic/a:b\\c\r\n\n\0SEND\nx:y";
  const unsubscribe = window.MoyeoStomp.subscribe(hostile, (payload, frame) => received.push([payload, frame.headers.note]));
  sockets[0].onopen();
  assert.ok(sent[0].includes("\nhost:api.test\n"));
  assert.ok(sent[0].includes("\nAuthorization:Bearer token\n"));
  sockets[0].onmessage({ data: "CONNECTED\nversion:1.2\n\n\0" });
  assert.equal(sent[1], "SUBSCRIBE\nid:sub-1\ndestination:/topic/a\\cb\\\\c\\r\\n\\nSEND\\nx\\cy\nack:auto\n\n\0");
  sockets[0].onmessage({ data: "MESSAGE\nsubscription:sub-1\nnote:a\\cb\\\\n\\n\n\n{\"ok\":1}\0" });
  assert.equal(received[0][0].ok, 1);
  assert.equal(received[0][1], "a:b\\n\n");
  window.MoyeoStomp.publish("/app/chat-rooms/21/messages", "a\0SEND");
  assert.equal(sent[2].split("\0").length, 2);
  unsubscribe();
}

// 끊김·거절 뒤의 재연결 (케로 8-1 ②). 시계와 타이머를 손으로 돌린다.
async function stompReconnectTests() {
  const sockets = [];
  const timers = [];
  let now = 0;
  class FakeSocket {
    constructor() { this.readyState = 1; sockets.push(this); }
    send() {}
    close() {}
  }
  FakeSocket.OPEN = 1;
  const window = {
    MOYEO_RUNTIME_CONFIG: { apiBaseUrl: "https://api.test" },
    MoyeoAuth: { getSession: () => ({ accessToken: "token" }) },
    WebSocket: FakeSocket,
    setTimeout: (run, delay) => { timers.push({ run, delay }); return timers.length; },
    clearTimeout() {},
  };
  vm.runInNewContext(await read("src/stomp-client.js"), { window, WebSocket: FakeSocket, URL, Map, Set, Object, String, JSON, Math, Date: { now: () => now } });
  const statuses = [];
  window.MoyeoStomp.onStatus((status) => statuses.push(status));
  window.MoyeoStomp.subscribe("/topic/chat-rooms/442/messages", () => {});
  const last = () => sockets[sockets.length - 1];
  const connect = () => { last().onopen(); last().onmessage({ data: "CONNECTED\nversion:1.2\n\n\0" }); };
  // 붙자마자 끊기기를 되풀이하면 간격이 벌어진다.
  const delays = [];
  for (let round = 0; round < 3; round += 1) {
    connect();
    now += 100;
    last().onclose();
    delays.push(timers[timers.length - 1].delay);
    timers[timers.length - 1].run();
  }
  assert.deepEqual(delays, [1000, 2000, 4000]);
  // 로그인 유효 시간(15분)이 끝나 끊기면 바로 다시 붙는다.
  connect();
  now += 15 * 60 * 1000;
  last().onclose();
  assert.equal(timers[timers.length - 1].delay, 1000);
  timers[timers.length - 1].run();
  // 로그인 거절은 다시 해 본다.
  last().onopen();
  last().onmessage({ data: "ERROR\nmessage:denied\n\n\0" });
  last().onclose();
  assert.equal(statuses[statuses.length - 1], "waiting");
  timers[timers.length - 1].run();
  // 구독 거절이면 멈춘다.
  connect();
  const waiting = timers.length;
  last().onmessage({ data: "ERROR\nmessage:denied\n\n\0" });
  last().onclose();
  assert.equal(statuses[statuses.length - 1], "refused");
  assert.equal(timers.length, waiting, "거절된 방은 다시 두드리지 않는다");
}

// 방을 빠르게 바꾸면 앞 소켓의 신호가 늦게 온다. 새 연결을 흔들지 않는다 (코드 리뷰 10).
async function stompStaleSocketTests() {
  const sockets = [];
  const timers = [];
  const sent = [];
  class FakeSocket {
    constructor() { this.readyState = 1; sockets.push(this); }
    send(data) { sent.push([sockets.indexOf(this), data.split("\n")[0]]); }
    close() {}
  }
  FakeSocket.OPEN = 1;
  const window = {
    MOYEO_RUNTIME_CONFIG: { apiBaseUrl: "https://api.test" },
    MoyeoAuth: { getSession: () => ({ accessToken: "token" }) },
    WebSocket: FakeSocket,
    setTimeout: (run) => timers.push(run),
    clearTimeout() {},
  };
  vm.runInNewContext(await read("src/stomp-client.js"), { window, WebSocket: FakeSocket, URL, Map, Set, Object, String, JSON, Math, Date });
  const received = [];
  const connected = { data: "CONNECTED\nversion:1.2\n\n\0" };
  const leave = window.MoyeoStomp.subscribe("/topic/chat-rooms/1/messages", () => {});
  leave();
  sent.length = 0;
  window.MoyeoStomp.subscribe("/topic/chat-rooms/2/messages", (payload) => received.push(payload));
  // 앞 소켓이 이제야 열리고, 거절당하고, 닫힌다. 새 소켓이 붙기 전과 뒤 모두.
  const lateSignals = () => {
    sockets[0].onopen();
    sockets[0].onmessage(connected);
    sockets[0].onmessage({ data: "ERROR\nmessage:denied\n\n\0" });
    sockets[0].onclose();
  };
  lateSignals();
  assert.equal(window.MoyeoStomp.status(), "connecting");
  sockets[1].onopen();
  sockets[1].onmessage(connected);
  lateSignals();
  assert.equal(window.MoyeoStomp.status(), "connected");
  assert.equal(sockets.length, 2);
  assert.equal(timers.length, 0, "불필요한 재연결을 예약하지 않는다");
  assert.deepEqual(sent, [[1, "CONNECT"], [1, "SUBSCRIBE"]]);
  sockets[1].onmessage({ data: "MESSAGE\nsubscription:sub-2\n\n{\"ok\":1}\0" });
  assert.equal(received.length, 1);
  // 지금 소켓이 끊기면 다시 붙는다.
  sockets[1].onclose();
  assert.equal(window.MoyeoStomp.status(), "waiting");
  assert.equal(timers.length, 1);
}

// 답만 못 받은 글을 다시 보내도 한 번만 간다 (QA-C15).
async function sendOnceTests() {
  const messages = [{ messageId: 1, senderId: 7, content: "안녕하세요" }];
  let loseReply = true;
  const window = {
    MoyeoAuth: {
      currentUserId: () => 9,
      request: async (path, options = {}) => {
        if (options.method !== "POST") return { messages: [...messages] };
        messages.push({ messageId: messages.length + 1, senderId: 9, content: options.body.content });
        if (loseReply) throw new Error("reply lost");
        return messages[messages.length - 1];
      },
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
  };
  vm.runInNewContext(await read("src/moyeo-api.js"), { window, URLSearchParams, URL, console, Intl, Date });
  const api = window.MoyeoApi;
  await assert.rejects(api.sendRoomMessageOnce(442, "기차 탔어요"));
  loseReply = false;
  assert.equal((await api.sendRoomMessageOnce(442, "기차 탔어요", 1)).messageId, 2);
  assert.equal(messages.length, 2, "이미 도착한 글은 다시 보내지 않는다");
  await api.sendRoomMessageOnce(442, "기차 탔어요");
  assert.equal(messages.length, 3, "일부러 다시 쓴 같은 글은 보낸다");
  assert.equal(api.arrivedRoomMessage(messages, "안녕하세요", 0), null, "남의 글은 세지 않는다");
  // 같은 글을 이어서 두 번 써도, 둘째 글의 답만 못 받아도 두 건이다 (코드 리뷰 12).
  await api.sendRoomMessageOnce(442, "ㅋㅋ");
  const afterFirst = messages.length;
  loseReply = true;
  await assert.rejects(api.sendRoomMessageOnce(442, "ㅋㅋ"));
  loseReply = false;
  await api.sendRoomMessageOnce(442, "ㅋㅋ", afterFirst);
  assert.equal(messages.filter((message) => message.content === "ㅋㅋ").length, 2);
}

async function main() {
  await stompFrameTests();
  await stompReconnectTests();
  await stompStaleSocketTests();
  await sendOnceTests();
  await staticTests();
  await clientPrefsTests();
  await ossLicenseTests();
  await authContractTests();
  await apiPathCoverageTests();
  await tabCacheTests();
  await customCourseTagStateTests();
  await moyeoApiContractTests();
  await relativeTimeTests();
  await pushContractTests();
  await tourismContractTests();
  if (!process.env.MOYEO_SKIP_BROWSER_TESTS) {
    await browserTests();
  }
  console.log("Mobile web tests passed.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
