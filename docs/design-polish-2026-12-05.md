# 디자인 고도화 · 마이크로 인터랙션 (2026-12-05)

교사·학생 화면의 결을 한 번 정리하고, 손맛이 필요한 확정 동작에 마이크로 인터랙션을 붙였다.
기본 색감은 '맑은 하늘' 하나로 확정했다(당시 임시 `디자인` 탭에서 비교하던 시안 B는 같은 날 지웠다).

## 1. 디자인 토큰 네 줄

`css/common.css` 끝 `:root`가 원본이다. AGENTS.md '디자인 토큰 네 줄'에 같은 내용을 적어 두었다.

| 묶음 | 토큰 | 값 | 쓰는 곳 |
| --- | --- | --- | --- |
| SPACE | `--space-1/2/3` | 8 · 16 · 24px | 카드 안쪽, 카드 사이, 모달 구역 |
| RADIUS | `--radius-card` · `--radius-action` · `--radius-pill` | 16 · 10 · 9999px | 카드 / 버튼·입력 / 알약 |
| BUTTON | `--button-height` · `--button-height-secondary` · `--button-height-modal` | 36(모바일 38) · 38 · 40px | 기본 / 보조 / 모달 하단 확정 |
| TYPE | `--type-metric` · `--type-metric-sm` · `--type-title` · `--type-label` · `--type-body` | 26 · 20 · 17 · 12 · 15px | 숫자 지표 / 작은 지표 / 카드 제목 / 라벨 / 본문 |

- `.choice-chip`의 최소 높이를 34px에서 `var(--button-height)`로 올려 버튼 높이를 한 값으로 맞췄다.
- 유리 불투명도(`0.44~0.54`)는 건드리지 않았다.

## 2. 글자 위계와 카드 슬림화

- 별 개수·잔액·영역 숫자는 `font-variant-numeric: tabular-nums` + 800 굵기로 키우고, 라벨·설명은 12px·`--st-text-muted`로 낮췄다.
- 대시보드 학생 카드의 안쪽 여백을 22px에서 `--space-2`(16px)로, 과제·루틴 줄의 글자와 여백을 한 단계 줄여 첫 화면에 카드가 더 들어오게 했다. 과제는 그대로 2개까지 보이고 나머지는 `+n개`로 상세에서 본다.

## 3. 이모지 → 1.5px 라인 SVG

- `js/components/icons.js`의 stroke를 1.8에서 1.5로 통일하고 아이콘을 보강했다(`palette`·`timer`·`stopwatch`·`board`·`speech`·`dice`·`qr`·`sound`·`eye`·`shirt`·`lock`·`unlock`·`search`·`home`·`market`·`plaza`·`arrow`·`plus`·`minus`).
- 적용한 곳: 교사 주 메뉴(디자인 포함), 학생 상단 탭(별빛 교실·시장·광장), 수업도구 바와 도구 창 제목, 학생 상세(학생 화면으로 보기), 자리 잠금, 아바타 옷장.
- 로고 별(`LOGO_STAR_PATH`), 학생 인사·칭찬 문구, 축하 연출(🎉·✨), 랜덤뽑기 그림은 그대로 이모지다.

## 4. 마이크로 인터랙션

| 이름 | 파일 | 붙은 곳 | 동작 |
| --- | --- | --- | --- |
| Liquid Copy | `js/shared/liquid-copy.js` | 알림장 전체 복사, 행발 초안·AI 프롬프트 복사 | 누른 자리에서 물방울이 번지고 라벨이 `복사됨`으로 부드럽게 바뀐 뒤 1.6초 뒤 돌아온다 |
| Hold to Delete | `js/shared/hold-confirm.js` | 설정 → 테스트·자료 모두 지우기 | 1.2초 누르면 안쪽이 차오르고, 다 차야 실행. 손을 떼면 잦아든다 |
| Slide to Pay | `js/shared/slide-action.js` | 학생 시장 구매, 은행 정기예금 가입 | 손잡이를 86% 넘게 밀어야 확정. 마우스·터치 드래그와 Space/Enter 모두 지원 |
| Elastic | `js/shared/elastic-control.js` | 시장 공동구매 금액 스텝퍼(+/−), 소리신호등 감도 슬라이더 | 숫자는 살짝 튀고, 슬라이더 손잡이는 스프링으로 따라온다 |

모달에서는 `modal(제목, 본문, onSubmit, 저장, footerStart, {slide:{label,done}})` 또는 `{hold:{label,done}}`로 붙인다. 확정 컨트롤은 `type=button`이라 폼을 두 번 보내지 않고, 완료는 `form.requestSubmit()`으로 한 번만 흐른다. 모두 `prefers-reduced-motion`에서 즉시 상태만 바뀐다.

## 5. 소리신호등 업그레이드

교실 TV 뒤에서도 읽히도록 켜진 램프만 채도·명도를 올리고(`#57B27C`·`#E9B22F`·`#E4605A`), 램프 안에 직접 그린 SVG 표정을 넣었다.

- 초록: 눈웃음 + 방긋 웃는 입
- 노랑: 치켜올린 눈썹 + 동그란 눈 + 짧은 일자 입(귀 기울이는 긴장)
- 빨강: 큰 눈 + 동그란 입 + 관자놀이의 식은땀 방울

꺼진 램프의 표정은 42% 투명도로 은은하게 남고, 켜지면 100%로 살아난다. 파스텔 유리 결(바깥 링·안쪽 하이라이트)은 유지했다.

## 6. 검증

- `npm test` 481 → 490개(새 `tests/design-polish.test.js` 9개) 통과, `npm run check`, `npm run build:site`, `npm run build`.
- 브라우저: `teacher-navigation`·`desktop-topbar-nav`·`compact-ui`·`pending-controls`·`mobile-navigation-and-detail`·`eight-width-responsive`(670화면)·`responsive-widths`·`notices`·`economy`·`group-buy`·`finance`·`modal-glass` 통과.
- 이 환경에서 원래부터 실행되지 않던 테스트(크로미움 경로 고정: `hold-delete`·`patch46`·`badge-menu` 등, 날짜·시드 의존: `student-home-village`·`cards-quadrants`·`choice-consistency`)는 main 기준선에서도 같은 지점에서 실패한다.

## 7. DB

`schema.sql`의 `startoday_student_payload` 반환 JSON에 `'songRequestsEnabled', coalesce((config->>'songRequestsEnabled')::boolean, true)` 한 줄을 넣었다. 테이블·컬럼 변경은 없고 함수만 갱신한다.
