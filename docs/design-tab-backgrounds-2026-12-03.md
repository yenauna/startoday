# 임시 '디자인' 탭 — 교사 화면 배경 3안 (2026-12-03)

교사 화면 배경을 고르기 위한 임시 비교 탭이다. 실제 기록·설정·저장 경로는 건드리지 않고,
고른 시안(`state.designTheme`)만 앱 다시 그리기에 쓴다. 시안을 고르면 그 배경을 앱 전체에
반영하는 작업은 별도로 진행한다.

## 여는 곳

`js/shared/teacher-navigation.js`의 `TEACHER_MENU` 끝에 `'디자인'`을 넣어 3단계 메뉴 모두에서
바로 열린다: 1100px 이상 상단 인라인 메뉴, 761~1099px 햄버거 드로어, 760px 이하 하단 탭 바.
하단 탭 바는 7칸(`css/common.css`의 `.mobile-tabbar grid-template-columns`)이다.

## 세 가지 시안

| 시안 | 바탕 | 움직임 | 구현 |
| --- | --- | --- | --- |
| 1안 · 맑은 하늘 · 블루 화이트 | `#F4F8FF`, `#D2E8FF`·`#E0F0FF`·`#FFFFFF` 방사형 | 없음(고정) | `.design-sky[data-theme="clear"]` |
| 2안 · 로고 톤 밤하늘 | `#13233E`→`#182B49`→`#1D3458` | 잔별 38개가 6초 주기로 은은하게 반짝임 | `.design-sky[data-theme="night"]` + `.design-star` |
| 3안 · 현재 느낌 파란 계열 | `#ECF4FD` + `#BAD6FA`·`#CEE8FE`·`#BDE3F8`·`#C4DCFC`·`#C6EAF6`·`#E2EFFE` 빛무리 | 19~28초 주기로 천천히 표류 | `.design-sky[data-theme="blue"]` + `.design-glow` |

배경은 `position:fixed; inset:0; z-index:-1`로 화면 전체에 깔린다. 그 위에 실제 대시보드와 같은
`.student[data-student-id]` 카드 6장(완료 3·미완료 3)을 세워, 완료 카드의 흰 유리 + 금빛 테두리·
별 후광·4각 반짝이(A+B)와 미완료 카드의 분홍 유리가 배경마다 어떻게 보이는지 바로 비교한다.
2안에서만 카드 뒤 배경을 밝혀(`backdrop-filter: brightness`) 밝은 유리가 읽히도록 했고, 실제 앱의
유리 토큰(`--nebula-glass`, `--student-pending-glass`)은 바꾸지 않았다.

`prefers-reduced-motion: reduce`에서는 2안 잔별과 3안 빛무리가 모두 멈춘다.

## 검증

- `node --test tests/design-preview.test.js` — 세 시안·움직임·동작 줄이기·임시 탭 연결
- `node tests/design-preview.browser.mjs` — 실제 화면에서 시안 전환, 카드 6장의 상태 색,
  320~1920px 3단계 메뉴 진입, 가로 넘침 없음, 기록·저장 무변경
- `npm test`, `npm run check`, `npm run build:site`, `npm run test:responsive`,
  `node tests/responsive-widths.browser.mjs`

DB·`schema.sql` 변경은 없다.

## 지울 때

1. `js/tabs/design-preview.js` 삭제
2. `js/shared/teacher-navigation.js`의 `'디자인'`과 주석 삭제
3. `js/components/header.js`의 `MENU_ICONS`에서 `'디자인'` 삭제
4. `js/app.js`의 `designView` import와 `renderTab`의 `'디자인'` 항목 삭제
5. `js/shared/state.js`의 `designTheme` 삭제
6. `css/nebula.css`의 `2026-12-03 임시 '디자인' 탭` 블록과 `@keyframes design-*` 삭제
7. `css/common.css`의 `.mobile-tabbar` 칸 수를 6으로 되돌림
8. `tests/design-preview.test.js`·`tests/design-preview.browser.mjs` 삭제, 메뉴 개수를 6으로
   기대하던 테스트(`teacher-navigation`, `desktop-topbar-nav`, `compact-ui`, `pending-controls`,
   `unified-schedule`, `mobile-navigation-and-detail`)를 원래 값으로 되돌림

## 결과 (2026-12-03)

예나 님이 1안(맑은 하늘 · 블루 화이트)을 골라 실제 앱 배경으로 옮기고, 위 '지울 때' 순서대로
탭·파일·테스트를 되돌렸다. 밤하늘(2안)은 색이 진해 유리 카드가 배경을 먹는 문제가 있어 뺐다.
적용한 배경·정리 내역·검증은 [sky-background-2026-12-03.md](sky-background-2026-12-03.md)에 있다.
