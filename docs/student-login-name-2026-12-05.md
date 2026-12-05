# 학생 로그인 이름 확인·기기 기억 (2026-12-05)

## 계기

학생이 번호를 잘못 눌러도 반 공통 초기 비밀번호만 알면 옆자리 친구 화면이 열렸다. 로그인에서 **이름까지** 확인해 그 실수를 막고, 개인 기기에서는 학교·학년·반·번호를 기억해 이름과 비밀번호만 입력하게 한다.

## 화면

- 입력 칸: 학년 · 반 · 번호 · **이름** · 비밀번호. 비밀번호는 두 칸 폭을 다 쓰고, 오류 문구는 폼 아래 한 줄로 붙는다.
- 폼 아래에 **`학교·학년·반·번호 기억하기`** 체크 상자(맑은 유리 한 줄, 20px 둥근 사각 체크, 44px 누름 영역). 설명은 "이 기기에만 저장하고, 이름과 비밀번호는 저장하지 않아요."
- 로그인 실패 문구: "이름이나 비밀번호가 맞지 않거나 로그인 정보가 올바르지 않습니다. 학교·학년·반·번호와 이름도 확인해 주세요."

## 저장 규칙

- `localStorage` 키는 `startoday-student-login` 하나. 값은 `{schoolName, schoolCode, grade, classGroup, no}` 뿐이다. **이름·비밀번호는 어떤 키에도 남기지 않는다**(비밀번호는 원래부터 메모리에만 둔다).
- 체크한 채 로그인에 성공하면 저장하고, 체크를 풀고 성공하면 `startoday-student-login`과 학교 자동 완성용 `startoday-recent-school`을 함께 지운다.
- 다음에 모달을 열면 저장값이 학년·반·번호·학교 칸에 채워지고 체크도 켜진 채로 열린다. 이름 칸은 언제나 비어 있다.
- 체크 상자의 기본값은 '꺼짐'이다. 저장된 값이 있는 기기에서만 켜져 있다(공용 기기에 아무것도 남기지 않는 쪽을 기본으로 둔다).

## 서버(RPC)

| 함수 | 인자 | 이름 확인 |
| --- | --- | --- |
| `startoday_student_authenticate` | `p_name text default null` 추가 | `p_name`이 있으면 `trim(student.name)`과 비교, 없으면(다른 학생 액션 RPC들) 예전처럼 비밀번호만 |
| `startoday_student_login` | `p_name` 추가 | 이름이 비어 있으면 `null` 반환(로그인 불가) |
| `startoday_student_change_password` | `p_name` 추가 | 위와 같음 |

- `p_name`이 있는 함수로 새로 만들기 때문에 옛 5·6인자 정의를 먼저 `drop`한다. 다른 학생 RPC(`finance`·`meeting`·`praise`·`song`·`jobs`·`avatar`·`survey` 등)는 5인자로 호출해 이름 확인 없이 그대로 동작한다.
- 이름은 앞뒤 공백을 지우고 비교한다(`trim(coalesce(student->>'name',''))`).
- 이름 비교는 잠금 전 조회와 잠금 후 재조회 두 곳 모두에 들어간다.

## 검증

- `npm test` 493개 통과, `npm run check`, `npm run build:site`.
- `npm run test:sql`(PGlite): 이름 불일치·빈 이름·이름 없는 옛 호출이 모두 `null`, 이름 앞뒤 공백 허용, 비밀번호 변경도 이름 불일치면 거부.
- `tests/student-login-remember.browser.mjs`(신규): 이름 필수, 이름 불일치 차단, 기억하기 저장/삭제, 이름·비밀번호 비저장, 320~768px 폭. Chromium에서 통과.
- 함께 고친 브라우저 테스트도 통과: `avatar-login`, `survey-login`, `security`, `compact-ui`, `login-restore`, `eight-width-responsive`(320~1920px 670개 화면 상태).
- 디자인 근거: Chrome 팀 Modern Web Guidance의 `checkbox`(mask 아이콘·44px 누름 영역·`:focus-visible`·`forced-colors`)와 `forms`(라벨 연결·`autocomplete="current-password"`) 가이드를 따르고, 색·둥글기·높이는 `css/common.css` 토큰을 썼다. 이름 칸만 `autocomplete="off"`로 둔다 — 공용 기기에서 브라우저가 앞사람 이름을 채워 넣지 않게 하려는 앱 자체 규칙이 가이드의 기본값보다 우선한다.
