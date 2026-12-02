# 대시보드 히어로·완료 카드 별빛 (2026-12-02)

교사 대시보드의 큰 별자리 히어로를 한 줄 요약 바로 줄이고, 완료 학생 카드에 테두리 빛(B)과
별 후광(A)을 함께 켰다. 학생 화면 100% 달성 때는 프로필의 누적 별도 빛난다. DB·schema.sql 변경 없음.

## 1. PC 상단바 여백

- 1100px 이상에서 `.header-leading`의 gap 8px 위에 `#header-menu`의 `margin-left:14px`를 더해
  학급명과 주 메뉴 사이를 22px 벌린다(`css/common.css` 24절).
- 1100~1920px 모두 한 줄(메뉴 6개 top 동일), 오른쪽 액션과 겹침·가로 스크롤 없음.
  `tests/desktop-topbar-nav.browser.mjs`의 옛 `2~16px` 단언을 `18~28px`로 고쳤다.

## 2. 교사 대시보드 히어로 = 한 줄 요약 바

- `js/tabs/dashboard.js`가 `constellationHero()` 대신
  `<section class="constellation-hero dashboard-hero-bar">` + 기존 `.constellation-summary`를 그린다.
  내용은 날짜 선택(`#dash-date`)·`오늘 함께하는 학생 N명 (결석 M명)`·`오늘 남긴 기록 K건` 세 가지뿐이고,
  `data-progress-done/total`은 그대로 남겨 진행 수치를 다른 곳에서 읽을 수 있게 했다.
- 별자리 그림·`constellation-progress`·제목은 없다. 바탕은 `--nebula-glass` 맑은 유리,
  높이 54px 안팎(1280px 기준), 테두리 `--nebula-edge`.
- 1101px 이상 그리드: `"hero hero" / "composer notice" / "schedule schedule"`.
  히어로가 한 줄 전체를 쓰고 알림장·오늘 일정이 그 아래 나란히 오며 학생 카드가 위로 올라온다.
  1100px 이하 세로 배치는 그대로다.
- 학생 화면의 `.student-profile-header.constellation-hero`와 교실화면은 손대지 않았다.

## 3. 완료 학생 카드 A+B

- 대상: `#app .shell .student[data-student-id]:not(.unfinished):not(.excluded)`와
  `#app .lockscreen .classroom-student:not(.unfinished):not(.excluded)`.
- B(테두리): `border-color:rgba(246,195,68,.5)`,
  `box-shadow:inset 0 1px 0 #fff, 0 0 16px rgba(245,158,11,.22), 0 4px 18px rgba(38,61,96,.05)`.
- A(별): `.score-star`에 `drop-shadow`, `::before`로 별 바로 바깥에만 도는 골드 방사형 빛(숨쉬기),
  `::after`(별 오른쪽 위)와 `.score::before`(별 왼쪽 아래)에 `clip-path` 4각 반짝이.
  별 SVG는 `z-index:1`로 후광 위에 또렷하게 남는다. 글리프(✦) 대신 `clip-path`를 써서 작은 화면에서도
  네모·뭉개짐 없이 선명하다.
- 카드 바탕은 그대로 `--student-complete-glass`(=`--nebula-glass`)다. 불투명도·알약 배지·체크 아이콘은
  건드리지 않았다. 미완료 카드는 기존 맑은 베이비핑크 유리 그대로다.
- `.selected` 카드는 선택 테두리·아웃라인이 골드보다 우선한다.
- 간단히(`.compact`) 보기는 카드가 낮아 후광을 카드 안에서 자르고(`overflow:hidden`) 조금 줄였다.
- `prefers-reduced-motion:reduce`에서 숨쉬기·반짝이 애니메이션을 멈추고 불투명도를 1로 둔다.

## 4. 학생 화면 100% 별 점등

- `.student-profile-header.is-all-complete`일 때 `.student-profile-star`에 골드 후광(숨쉬기)·4각
  반짝이·`drop-shadow`를 켜고, 누적 별 숫자를 `#FFE9A5`로 밝힌다. 100%가 아니면 아무 효과도 없다.

## 검증

- `npm test`(466), `npm run check`, `npm run build:site`, `npm run test:responsive`(670 화면 상태),
  `node tests/responsive-widths.browser.mjs` 통과.
- 새 회귀: `node tests/hero-and-starlight.browser.mjs`
  (1100~1920 여백·한 줄, 히어로 바 높이·전체 폭·일정/카드 상승, A+B·미완료·선택·reduced motion,
  학생 100% 프로필 별).
- 옛 디자인을 전제한 단언을 새 화면에 맞춰 고쳤다: `desktop-topbar-nav`(여백 18~28px),
  `compact-dashboard-grid`(히어로 전체 폭·날짜 글자색 `rgb(28,43,66)`),
  `unified-heroes-notifications`·`constellation-ui`(별자리 대신 요약 바),
  `aurora-cards`·`custom-titles`(완료 카드 테두리 `rgba(246,195,68,.5)`).
