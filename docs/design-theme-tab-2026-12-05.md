# 임시 '디자인' 탭 — 색감 시안 비교 (2026-12-05)

기본 색감은 지금의 '맑은 하늘' 그대로 두고, 교사 주 메뉴 끝에 임시 `디자인` 탭을 붙여
`현재 맑은 하늘`과 `시안 B(웜 아이보리 & 세이지 민트)`를 실제 대시보드·카드·버튼에서 오가며 비교한다.

## 여는 곳

- `js/shared/teacher-navigation.js`의 `TEACHER_MENU` 끝에 `'디자인'` — 3단계 메뉴 모두(1100px 이상 상단 인라인, 761~1099 드로어, 760 이하 하단 탭 바)에서 열린다. 하단 탭 바는 7칸이다(`css/common.css` `.mobile-tabbar`).
- `js/components/header.js` `MENU_ICONS`에 `'디자인': 'palette'`.
- `js/app.js` `renderTab`에 `'디자인': designView`, `render()`에서 `applyDesignTheme(state.designTheme)`.

## 화면

`js/tabs/design-preview.js`

- 위쪽 스위치 두 개(`현재 · 맑은 하늘` / `시안 B · 웜 아이보리 & 세이지 민트`)로 색감을 고른다. 고르면 화면 뿌리(`html[data-design]`)에 바로 적용되고 앱이 다시 그려진다.
- 같은 페이지 아래에 **실제 대시보드**(`dashboard()` 그대로)를 그려, 카드·버튼·히어로가 색감마다 어떻게 보이는지 한 화면에서 비교한다.
- 시안별 색 값 칩을 함께 보여 준다.

## 시안 B 색 값

`css/nebula.css`의 `html[data-design="sage"]` 한 블록에 모아 두었다.

| 항목 | 값 |
| --- | --- |
| 바탕 | `#FAF8F3` (웜 아이보리), 빛무리 `#DCE8DF`·`#F1EBDC`·`#E4EDE3`·`#F4EDDE` |
| 주 색 | 세이지 민트 `#4E7261`, 선택 배경 `rgba(78,114,97,.16)` |
| 글자·히어로 | 딥 네이비 `#182B49` |
| 별·포인트 | 별 골드 `#F6C344` |
| 미완료 카드 | 맑은 테라 로즈 유리 `rgba(214,150,138,.52)`→`rgba(176,104,96,.48)` |
| 유리 | 기본과 같은 알파(`7A/3D/6B`)의 웜 화이트 그라데이션 — 불투명도 규칙(0.44~0.54) 유지 |

## 지울 때

1. `js/tabs/design-preview.js`, `js/shared/design-theme.js`, `js/shared/state.js`의 `designTheme` 삭제
2. `js/app.js`의 `designView` import·`applyDesignTheme` 호출·`renderTab` 항목 삭제
3. `js/shared/teacher-navigation.js`의 `'디자인'`, `js/components/header.js` `MENU_ICONS` 항목 삭제
4. `css/common.css` `.mobile-tabbar` 7칸 → 6칸, `css/common.css` 27-7절·`css/nebula.css`의 `html[data-design="sage"]` 블록 삭제
5. `tests/design-polish.test.js`의 디자인 탭 테스트, 메뉴 개수를 7로 기대하는 테스트(`teacher-navigation`(js/browser)·`desktop-topbar-nav`·`compact-ui`·`pending-controls`·`mobile-navigation-and-detail`·`statistics-routing`·`badge-menu`)를 6개로 되돌림
