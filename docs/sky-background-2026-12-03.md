# 배경 확정 — 시안 1 '맑은 하늘 · 블루 화이트' (2026-12-03)

교사 화면 배경을 세 안으로 비교한 뒤 예나 님이 **시안 1**을 골랐다. 밤하늘(2안)은 색이 진해
유리 카드가 배경을 먹어 붉은(미완료) 카드가 보라로, 흰(완료) 카드가 파랗게 보였기 때문이다.
그래서 2안의 대비 문제 없이 카드 색이 그대로 읽히는 맑은 하늘을 실제 앱 배경으로 넣고,
비교용 임시 `디자인` 탭은 정리했다.

## 적용 내용

| 항목 | 값 |
| --- | --- |
| 바탕 | `#F4F8FF` (`--nebula-page`도 같은 값) |
| 방사형 하늘빛 | `#D2E8FF` (좌상단), `#E0F0FF` (우상단), `#D8EBFE`·`#E4F2FF` (아래 두 모서리) |
| 방사형 흰빛 | `#FFFFFF` (화면 가운데) |
| 바탕 선형 | `linear-gradient(176deg, #EAF3FF 0%, #F7FAFF 52%, #F1F7FF 100%)` |
| 움직임 | 없음(고정). `animation`·`@keyframes sky-*`·스크롤 패럴랙스(`data-speed`)를 모두 뺐다 |

- `css/nebula.css` `.sky-light` 한 겹으로 화면 전체(`.sky-parallax`, `position:fixed; inset:0; z-index:-1`)에 깐다.
  분홍·보라 레이어(`.sky-light::before` 라벤더, `.sky-orbits::before` 로즈, `.sky-orbits::after` 빛무리)와
  `.sky-bloom` 3개는 삭제했다.
- 필름 그레인(`.sky-light::after`, 3%)은 색이 없어 맑은 하늘의 질감으로만 남긴다.
- 스크롤에 따라 배경이 따라 움직이던 `js/shared/nebula-parallax.js`는 삭제하고 `js/app.js`의 호출도 뺐다.
  `index.html`은 `.sky-light` 한 겹만 남긴다.
- 카드 유리 토큰(`--nebula-glass`·`--student-pending-glass`·`--student-pending-edge`)과 글자색은 바꾸지 않았다.
  완료는 흰 유리 + 금빛 별빛(A+B), 미완료는 맑은 분홍 유리 그대로이며, 밝은 하늘 위에서 흰 카드는 흰색,
  분홍 카드는 분홍으로 읽힌다.

## 임시 `디자인` 탭 정리

[design-tab-backgrounds-2026-12-03.md](design-tab-backgrounds-2026-12-03.md)의 순서대로 되돌렸다.

- `js/tabs/design-preview.js`, `tests/design-preview.test.js`, `tests/design-preview.browser.mjs` 삭제
- `js/shared/teacher-navigation.js`의 `TEACHER_MENU`을 6개(`대시보드·기록·일정·경제·광장·설정`)로 복원
- `js/components/header.js` `MENU_ICONS`에서 `'디자인'` 삭제
- `js/app.js`의 `designView` import와 `renderTab` 항목 삭제
- `js/shared/state.js`의 `designTheme` 삭제
- `css/nebula.css`의 `2026-12-03 임시 '디자인' 탭` 블록과 `@keyframes design-*` 삭제
- `css/common.css` 하단 탭 바를 6칸으로 복원
- 메뉴 개수를 7로 기대하던 테스트(`teacher-navigation`·`desktop-topbar-nav`·`compact-ui`·`pending-controls`·
  `unified-schedule`·`mobile-navigation-and-detail`·`statistics-routing`)를 6개·`#디자인`→`대시보드`로 되돌림
- `AGENTS.md`·`README.md`·`docs/teacher-navigation.md`·`docs/plaza-song-request.md` 문구 정리

## 검증

- `npm test` — 471개 통과 (배경 정지·팔레트·그레인·유리 단언은 `tests/nebula-motion.test.js`)
- `npm run check`, `npm run build:site`
- 브라우저: 1280/390 대시보드, 1280 교실화면에서 완료(흰 유리)·미완료(분홍 유리) 카드 구분,
  `eight-width-responsive`(8개 폭)·`responsive-widths`·`desktop-topbar-nav`(6메뉴)·`teacher-navigation`·
  `classroom*` 회귀 통과, 320~1920px 가로 넘침 없음

DB·`schema.sql` 변경은 없다.
