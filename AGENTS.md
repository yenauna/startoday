# AGENTS.md

## 저장소

'오늘의 별(StarToday)' 초등 학급 운영 웹앱. 정적 `index.html` + `css/` + `js/`, GitHub Pages(main 루트) 배포, 클라우드 데이터베이스는 `schema.sql`로 관리한다.

검증 명령: `npm test`(단위), `npm run check`(문법), `npm run build`(체험 HTML), 브라우저 회귀는 `node tests/*.browser.mjs`(Playwright/Chromium 경로는 `CHROMIUM_EXECUTABLE_PATH`, 모듈은 `PLAYWRIGHT_MODULE`).

## 모던 웹 가이던스 (`.agents/skills/modern-web-guidance`)

HTML·CSS·클라이언트 JS(모달·`<dialog>`·`popover`·표·폼·검증·자동완성·접근성·스크롤·애니메이션·날짜/시간대·성능 등)를 새로 만들거나 고칠 때는 먼저 `.agents/skills/modern-web-guidance/SKILL.md`를 읽고 그 절차대로 근거를 찾은 뒤 구현한다. 검색·조회는 `npx -y modern-web-guidance@latest search "<2~5단어 영어 질의>"` → `retrieve "<id>"`로 하고(Node 22 이상·네트워크 필요), 저장소의 가이드 214개는 오프라인 참고용 사본이다. 들어 있는 것은 Chrome 팀 `Modern Web Guidance`(GoogleChrome/modern-web-guidance `9eb7c288`, Apache-2.0, 가이드 판 `2026_11_26-0b45137d`)이고, 가이드가 코드에 영향을 주었으면 PR 설명에 `Modern Web Guidance`를 한 줄 적는다.

**겉모습(시각 디자인)은 이 앱의 디자인 시스템이 먼저다.** 가이드는 안쪽 뼈대와 동작에만 적용하고, 색·질감·여백·둥글기·버튼 높이·글자 위계는 아래 '디자인 토큰 네 줄'·'리퀴드글래스 불투명도 고정'·'버튼·컨트롤 규격' 절과 `css/common.css`·`css/nebula.css`의 토큰이 최우선이다.

- `<input type="date">`·기본 `<select>`·기본 `<button>`·기본 체크박스/라디오 같은 브라우저 기본 폼 UI로 기존 커스텀 UI(파스텔 유리 달력, `.choice-chip`, 유리 버튼, 모달 입력)를 대체하거나 덮어쓰지 않는다. 투박한 기본폼은 쓰지 않는다.
- 가이드 예시 코드에서 구조·동작·접근성 속성만 가져오고, 색·질감·둥글기·높이·간격 값은 위 토큰(`--space-*`·`--radius-*`·`--button-height`·`--type-*`, `--nebula-glass`)으로 바꿔 넣는다.
- 모달을 `<dialog>`/`showModal()`로 바꾸더라도 유리 질감·`#modal .dialog-head` 정렬·`ui-icon-button` 닫기 규격은 그대로 둔다. `showModal()`에서 가져올 것은 배경 비활성·포커스 트랩·Esc 닫기 같은 동작이다.
- 가이드가 권하는 새 기능(브라우저 내장 AI·WebMCP·뷰 트랜지션 등)을 요청 없이 새로 넣지 않는다. 모션은 `prefers-reduced-motion`과 '시안 1' 배경 규칙을 따른다.
- 브라우저 지원 기준: Baseline Widely available 기능은 폴백 없이 쓴다. 그보다 새로운 기능은 가이드의 폴백을 따르되, 폴백이 20줄을 넘거나 외부 의존성이 필요하면 쓰지 않는다(학생 태블릿·휴대폰에서도 열리는 앱이다).

## 디자인 토큰 네 줄 (2026-12-05)

여백·둥글기·버튼 높이·글자 위계는 `css/common.css` 끝 `:root`의 아래 네 묶음이 원본이다. 새 화면·부품은 개별 값을 새로 적지 않고 이 토큰을 쓴다.

- `SPACE`: `--space-1:8px` · `--space-2:16px` · `--space-3:24px` 세 단만 쓴다. 카드·패널 안쪽과 카드 사이 간격은 이 세 값 중 하나로 맞춘다(예: 대시보드 학생 카드 `padding:var(--space-2)`).
- `RADIUS`: `--radius-card`(카드) · `--radius-action`(버튼·입력, `--control-radius` 10px) · `--radius-pill`(알약). 버튼·입력창에 다른 둥글기를 새로 적지 않는다.
- `BUTTON`: `--button-height`(=`--control-height` 36px, 640px 이하 38px)가 기본 버튼 높이다. 보조 버튼은 `--button-height-secondary`(38px), 모달 하단 확정 버튼은 `--button-height-modal`(40px)을 쓴다. `.choice-chip`도 같은 `--button-height`를 쓴다.
- `TYPE`: `--type-metric`(26px, 모바일 22px) · `--type-metric-sm`(20px) · `--type-title`(17px) · `--type-label`(12px) · `--type-body`(15px). 핵심 숫자(별 개수·잔액·완료 수)는 `font-variant-numeric:tabular-nums`와 800 굵기로 키우고, 라벨·설명은 `--type-label`·`--st-text-muted`로 한 단계 작고 연하게 둔다.
- 아이콘: 버튼·탭·도구의 그림은 OS 이모지가 아니라 `js/components/icons.js`의 1.5px stroke 라인 SVG(`icon('이름')`)다. 로고 별(`LOGO_STAR_PATH`)과 학생 화면의 감성 문구·축하 연출만 이모지를 남긴다.
- 마이크로 인터랙션: 복사는 `js/shared/liquid-copy.js`(`liquidCopy`), 되돌릴 수 없는 초기화 확정은 `js/shared/hold-confirm.js`(`holdConfirm`), 포인트를 쓰는 확정은 `js/shared/slide-action.js`(`slideAction`), 수량·감도 컨트롤은 `js/shared/elastic-control.js`를 쓴다. 모두 키보드(Space/Enter)와 `prefers-reduced-motion`을 지원하고, 모달에서는 `modal(..., {slide:{...}})`·`modal(..., {hold:{...}})`로 붙인다.
- 움직임은 CSS 이징을 새로 적지 말고 `js/shared/spring.js`(`spring`, `SPRING.pill` 460/38/0.7 · `SPRING.popover` 520/38/0.7 · `SPRING.snap`)로 질량·강성·감쇠를 적분한다. 달력 선택 알약·월 전환·팝오버는 `js/components/date-picker.js`의 `placePill`·`slideMonthGrid`·`playPopoverEnter/Exit`를 그대로 쓰고, 학생 '완료' 축하 파티클은 `js/shared/particle-burst.js`(`particleBurst`, `burstFromEvent`)를 쓴다. 모두 `prefers-reduced-motion: reduce`에서 즉시 상태로 끝난다.

## UI/CSS 수정 규칙

- UI/CSS 수정 시 320·375·414·768·1024·1280·1440·1920 8개 폭(특히 아이패드 768·1024px)에서 깨짐·가로 스크롤·겹침이 없는지 검증한다.
- 8개 폭 전수 점검은 `node tests/responsive-widths.browser.mjs`로 실행한다. 교사 탭·설정(칭호 관리)·학생 화면(홈·시장·설문·아바타)·교실화면에서 가로 스크롤, 화면 밖으로 나간 버튼, 지나치게 좁은 학생 카드가 없는지 확인한다.

- 추가 기능·모달·달력 상세까지 포함한 확장 점검은 `npm run test:responsive`로 실행한다. 학생 홈·프로필/칭호·시간표·할 일·달력·설문·시장/상점·아바타와 교사 대시보드·교실화면·설정·통계를 포함한다. 데이터 표·관계망 그림의 의도된 내부 스크롤과 페이지 전체 가로 넘침을 구분한다.
- 실제 기기에서 확인하지 않은 결과를 실제 아이패드 검증으로 보고하지 않는다. DB/RPC 변경은 명시적으로 요청된 경우에만 수행한다.

## 리퀴드글래스 불투명도 고정

맑은 유리는 이 앱의 기본 결이다. 상태 구분이나 가독성을 손보는 변경이 유리를 불투명한 카드로 바꾸면 안 된다. PR #69(`f5a8f0d`)에서 완료 카드를 `rgba(255,255,255,.84)`, 미완료 카드를 `rgba(255,203,213,.76)`으로 올려 유리 투명감이 사라진 일이 있었으므로, 아래 범위는 디자인 지시 없이 바꾸지 않는다.

### 2026-12-09 확정 — A안 '포슬린 화이트'

색·유리·가림막·모달·버튼의 현재 원본은 이 절이다. 세부 토큰은 `css/nebula.css` `:root`(유리·바탕)와 `css/common.css` `:root`(`--st-*`)에 있다. 아래 값과 다른 값을 새로 적지 않는다.

- **바탕**: `--nebula-page: #FBFAF8`(웜 화이트). `.sky-light`는 `#FBFAF8` 위에 흰 빛 한 층과 살구 `rgba(246,226,210,.20)`·크림 `rgba(250,240,226,.18)` 빛번짐만 2~4% 수준으로 깔고, 파란 구름·푸른기·색 덩어리는 넣지 않는다. `body` 배경 그라데이션도 같은 웜 톤이다. 2026-12-08의 '화이트+푸른기 없음' 규칙을 웜 톤으로 대체한다.
- **유리 카드·모달**: `--nebula-glass: linear-gradient(135deg, #FFFFFFE0 0%, #FFFFFFBA 55%, #FFFFFFCE 100%)`(72~88% 흰 유리) + `backdrop-filter: blur(26px) saturate(150%)`, 위쪽 1px 흰 하이라이트, 테두리 `--nebula-edge: rgba(34,30,26,.10)`. 읽기 전용 표면은 `--nebula-reading-glass: linear-gradient(145deg, #FFFFFFF5, #FBF9F6EC)`. 유리 불투명도는 72~88% 밖으로 내리지 않는다(예전 24~48% 규칙은 폐기).
- **모달 뒤 가림막**: `rgba(28,24,22,.06)` + `blur(3px)`. 팝업이 떠도 뒤 화면이 어두워지거나 남색으로 물들면 안 된다. 드로어 가림막도 같은 값(`#221E1A0F` + blur 3)을 쓴다.
- **모달 통일**: `#modal`과 `#quick-modal`은 같은 유리·같은 머리를 쓴다 — 머리 높이 52px(모바일 50px), 제목 18px/700(모바일 17px), 하단 버튼 40px(모바일 포함), 본문 여백 20px 22px(모바일 16px). 데스크톱은 가운데, 560px 이하는 빠른 기록만 위쪽 고정. 폭 단은 780(기본)·620(빠른 기록)·1120(학생 분석)·1440(알림장 보기)·960(알림장 수정). 특수 대형 뷰의 폭만 예외로 두고 머리·버튼 규격은 같게 한다.
- **선택·활성 상태**(2026-12-11 밤 개정): 흰 96% 바탕에 테두리만 바뀌던 방식을 버리고, 포슬린 화이트와 어울리는 은은한 연라벤더 틴트(`--st-pressed-bg: #EFECF9`, 진한 확정 버튼 위 `--st-pressed-bg-strong: #E3DEF4`) + 테두리(`--st-pressed-edge: #AFA6CE`) + 안쪽 음각 그림자(`--st-pressed-inset`) + 굵은 글자로 눌린 상태를 한눈에 보이게 한다. 회갈색 채움(`#E7E0D6`)은 무겁다는 피드백으로 폐기했다 — 다시 어두운 채움으로 되돌리지 않는다. 이미 진한 확정 버튼이 선택 상태인 곳은 더 어둡게(`--st-pressed-inset-strong`) 눌러 준다. 순간 누름(`:active`)도 음각·약한 어둡기로 표시한다. 선택 규칙은 화면(`#app`)과 모달(`#modal`·`#quick-modal`)에 함께 적용하고(모달은 `#app` 밖에 있다), 상단·하단 내비게이션 탭은 유리 알약을 쓰므로 채우지 않는다. 파랑(`--st-blue-bg`/`--st-blue-text`)은 칭찬 전용이다.
- **버튼 경계**: 기본 버튼은 흰 바탕 + `--st-control-edge: #CFCAC3` 테두리, 주요 버튼은 웜 차콜 `#3A3633`(호버 `#2E2C2A`, 흰 글자). 주의·삭제는 기존 빨강 계열을 유지한다.
- **입력창**: 바탕 `#F6F4F1`, 테두리 `#C6C2BC`, 포커스는 흰 바탕 + `0 0 0 3px rgba(34,30,26,.10)`. 포커스 링은 한 가지(`--st-focus: #5A544D`)만 쓰고 2px로 둔다.
- **유지하는 의미색**: 칭찬 파랑(`#C9DDF5`/`#295581`), 기록 회색, 조언 빨강(`#f0dce5`/`#87546c`), 별 노랑, 미완료 핑크 유리, 시간표 과목별 파스텔 틴트, 밤하늘 히어로는 그대로 둔다.

- 카드·패널·모달의 유리는 위 `--nebula-glass` 하나를 쓴다. 상태 구분·가독성 보정을 이유로 개별 카드에 더 불투명한 값을 새로 적지 않는다.

## 버튼·컨트롤 규격 (PR #67에서 확정)

버튼 모양의 원본은 `css/common.css` 끝의 `:root` 토큰이다. 새 화면·모달·부품도 이 토큰을 쓰고, 개별 선택자에 다른 둥글기·높이를 새로 적지 않는다.

- 토큰: `--control-radius:10px`, `--control-height:36px`, `--control-icon-size:34px`, `--control-padding-y:6px`, `--control-padding-x:10px`. 640px 이하에서만 `--control-height:38px`, `--control-icon-size:36px`로 커진다.
- 텍스트 버튼(글자가 있는 버튼·`.choice-chip`): `border-radius:10px`, 패딩 `6px 10px`, 최소 높이 `36px`(모바일 `38px`). 글자는 기본적으로 `font:inherit`(본문 15px)를 쓰고, 높이·패딩만 글자에 맞춰 슬림하게 둔다(예전 기본값 `min-height:38px`·`padding:8px 13px`은 없앴다). 알약(`--st-radius-pill`)은 버튼 기본값이 아니다.
- 맥락별 높이는 이미 정한 값을 그대로 둔다: 상단바 액션(`.teacher-header-actions>button` 38px·13px, 모바일 36px·12px), 통계 필터·경제 자산 버튼(38px), 모달 안 버튼(40px). 새 화면은 토큰 높이를 쓰고 이런 예외를 새로 만들지 않는다.
- **일반 액션 버튼은 칸·줄·모달의 남는 가로폭을 억지로 채우지 않는다.** 버튼 묶음은 `flex-wrap:wrap`으로 두고, 버튼은 `flex:0 0 auto`·`justify-self:start`로 글자 폭 + 여백만 차지하게 하며 자리가 모자라면 다음 줄로 보낸다. `width:100%`·`flex:1`·`grid-column:1/-1`로 일반 버튼을 늘리지 않는다(모달 상단·중간의 관리·추가·편집·이동·내보내기 버튼이 모두 여기 해당한다). 예외는 ① 폼 맨 아래의 단일 최종 저장·확인 버튼(로그인, 설정 저장, 기록 저장 등) ② 탭·칩·분야 선택처럼 칸 자체가 선택지인 버튼 ③ 달력·자리표처럼 칸이 곧 버튼인 경우 ④ 카드·목록 한 줄 전체를 누르는 행 버튼(일정 카드·할 일·알림장 원본 카드·상품 카드의 구매 버튼)뿐이다. 새 화면·모달에서 이 목록에 없는 `flex:1`·`width:100%`는 쓰지 않고, 버튼 이름을 하나하나 지정하지 않아도 같은 원칙이 앱 전체에 적용되게 한다.
- 원형 아이콘 버튼(화살표 `‹ › « »`, 닫기 `× ✕ ✖`, `↻ ⋯ + −`처럼 기호만 있는 버튼): `.ui-icon-button`·`.icon-button`·`.economy-icon-button`이 정사각 `34px`(모바일 `36px`), `border-radius:50%`, 패딩 `6px`, 안쪽 `.ui-icon`은 `18px`. 기호 버튼은 `js/shared/control-shapes.js`의 `symbolControlLabel()`이 `aria-label`·`title`을 붙이고 `ui-icon-button`으로 분류하며, `decorateControls()`가 DOM 변화까지 다시 훑는다. 그래서 새 기호 버튼에 클래스를 손으로 붙이지 않아도 되고, 이미 있는 `aria-label`·`title`은 덮어쓰지 않는다.
- 모양을 유지하는 예외: `.brand-home`, `.slot-main`, `.seat-card`, `.tool-box`, `.tool-draw-card`, `.tool-roulette`, `.survey-board-chip`, `.student-character-layers`. `tests/control-audit.js`가 같은 목록으로 예외를 판정한다.
- 모달: `#modal .dialog-head`는 `align-items:center; gap:12px`, 닫기 버튼은 `margin:0; align-self:flex-start; flex-shrink:0`. 모달 안 `input`(체크박스·라디오 제외)·`select`·`textarea`도 `10px`.
- `css/nebula.css`에 남은 `11px`·`--st-radius-pill` 같은 옛 둥글기는 `common.css` 토큰 규칙이 `!important`로 덮는다. 옛 값을 새 규칙의 근거로 삼지 않는다.
- 교사 메뉴의 원본은 `js/shared/teacher-navigation.js`의 `TEACHER_MENU` 하나다. 6개다(`대시보드·기록·일정·경제·광장·설정`). 2026-12-05에 색감 시안 B 비교용 임시 `디자인` 탭을 잠시 붙였다가 같은 날 메뉴·라우팅·화면·색감 분기에서 모두 지우고 기본 `맑은 하늘` 하나로 확정했다 — 같은 이름의 임시 탭을 다시 만들지 않는다. 같은 메뉴를 3단계로 연다: 1100px 이상은 상단바 학급명 옆 인라인 메뉴(`#header-menu`), 761~1099px은 햄버거(`#navigation-toggle`)와 드로어(`#navigation-drawer`), 760px 이하는 하단 탭 바(`.mobile-tabbar`). 2026-12-05부터 세 내비게이션은 화면에서 살짝 떠 있는 밝은 간유리 캡슐이고, 선택된 탭은 `js/shared/nav-glass-pill.js`가 위치를 잡는 미끄러지는 유리 알약(`.nav-glass-pill`, `data-nav-glass`) 하나로 표시한다 — 탭 배경색으로 선택을 칠하지 않고, 알약은 `aria-hidden`인 장식이라 선택 상태는 계속 `aria-current="page"`·굵은 글자가 알린다. 새 내비게이션을 만들면 `data-nav-glass`와 알약 마크업을 넣고 `NAVS` 목록에 추가한다. 상세는 [docs/nav-glass-2026-12-05.md](docs/nav-glass-2026-12-05.md). 넓은 화면에서 상단 메뉴는 로고·학급명·6개 메뉴·오른쪽 액션 4개가 한 줄에 들어가야 하므로 `tests/desktop-topbar-nav.browser.mjs`로 1100~1920px 한 줄·겹침 없음과 1100/1099/761/760px 경계를 검사한다. `수업도구`는 상단 버튼으로만 열고 메뉴에 넣지 않는다. 2026-12-03에 시안 1 배경을 실제 앱에 넣은 뒤 임시 `디자인` 탭을 메뉴·라우팅·파일에서 한 번 지웠고, 2026-12-05에 시안 B 비교용으로 잠시 되살렸다가 같은 날 다시 지웠다. 그 밖의 모르는 값은 이전처럼 `대시보드`로 떨어진다. 12-03의 시안 파일(`design-preview.html`·`assets/design-*`)은 되살리지 않는다.
- 검증: `node tests/eight-width-responsive.browser.mjs`가 `tests/control-audit.js`로 8개 폭에서 원형 버튼(정사각·`border-radius:50%`)과 그 밖의 버튼(`10px`)을 검사하고, `tests/compact-controls.test.js`가 기호 버튼의 이름·분류와 일반 문구 오인 방지를 검사한다.

## 학생 카드 상태 색상

- 대시보드 일반·간단히(`.compact`)와 교실화면 모두 완료 학생 카드는 무색의 깨끗한 흰 반투명 유리로 유지한다. 완료 알약 배지나 체크 아이콘을 추가하지 않는다.
- 미완료(`.unfinished:not(.excluded)`)는 맑은 파스텔 핑크/피치 유리 바탕과 대비되는 테두리로만 완료와 구분한다. 간단히 모드의 기본 배경이 상태 색을 덮지 않게 한다. 선택·출결 제외 상태의 의미와 선택 포커스는 보존한다.
- 상태 색의 원본은 `css/nebula.css`의 `--student-complete-glass`(=`var(--nebula-glass)`), `--student-pending-glass`(핑크 유리 그라데이션), `--student-pending-edge`이며, 카드 배경·테두리 외 상태 배지를 새로 만들지 않는다. 두 배경 토큰도 위 '리퀴드글래스 불투명도 고정' 절의 `0.44~0.54` 범위를 넘지 않으며, 단색 `rgba()` 채우기나 핑크 글로우 그림자로 카드를 불투명하게 만들지 않는다.

## 학생 화면 공통 재질

- 별빛 교실·시장·광장과 각 하위 화면은 교사 화면과 동일한 맑은 하늘(`.sky-light` 시안 1) 배경 및 `--nebula-glass` / `--nebula-reading-glass` 패널을 사용한다. 돌벽·플라스터·목재 간판·천막·양피지 같은 별도 상점가 테마를 다시 추가하지 않는다.
- 아바타 장착 배경·상품 이미지 등 기능적 이미지는 유지한다. 버튼·탭은 위 공통 컨트롤 토큰과 선택 상태 규칙을 그대로 따른다.
