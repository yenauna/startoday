# 자료 모두 지우기(테스트용)

2026-12-03 추가. 테스트 기간에만 쓰는 기능으로, 설정 > 데이터 백업의 `학년도 전환` 아래에 있다.
한 번 누르면 바로 지워지지 않고, 확인 창에서 `지우기`를 입력해야 실행된다.

## 지우는 것

기록, 과제·일정·루틴과 그 상태, 출석, 알림장, 설문과 응답, 사건, 시간표, 알바 공고·지원,
시장(`shop_items`·`economy_tx`·공동구매), 은행 예금, 주식 보유·주문, 학급회의(회장단·안건·투표·회의록),
광장(칭찬요청·신고·신청곡).

## 남기는 것

- **학생 명단 `students`** — 이름·번호·별명·성별과 학생별 설정(장착 칭호·아바타)을 그대로 둔다.
  클라우드에서는 비밀번호 해시(`startoday_student_secrets`)와 로그인 실패 기록(`startoday_student_login_attempts`)도 남겨
  지운 뒤에도 학생이 쓰던 비밀번호로 로그인할 수 있다.
- 학급 설정 `settings` — 학급 이름·학교·학년·반·화면 해제 비밀번호·반 공통 초기 비밀번호·학사일정·시장 설정
- 분야 `areas`, 과목·담당 `subject_rules` — 앱을 다시 세팅하지 않아도 되게 남긴다.
- 교사 계정(`startoday_classes`)과 클라우드 백업(`startoday_backups`)
- 시장 공용 시세(`startoday_stock_quotes` 중 `class_id`가 없는 행). 이 학급이 직접 넣은 수동 시세만 지운다.

## 동작

- 체험·로컬 모드: `resetClassOps()`가 지울 표의 모든 행을 `{remove:true}` 작업으로 만들어 `commit()`에 한 번에 보낸다.
- 클라우드 모드: `startoday_reset_class(p_class_id, p_revision)` RPC가 한 트랜잭션으로 지운다(학생 명단·비밀번호는 건드리지 않는다). 지운 뒤 `revision`이 올라가고,
  클라이언트는 `startoday_snapshot`을 다시 받아 화면을 새로 그린다. 남은 행이 있으면 오류로 알린다.
- 삭제 뒤 `state.selected`를 비우고 확인 창을 닫은 다음 `render()`와 안내 토스트를 보여 준다.

## 클라우드에 먼저 적용할 SQL

`schema.sql`의 `startoday_reset_class` 함수가 운영 데이터베이스에 없으면 버튼은
"최신 schema.sql의 startoday_reset_class 함수를 먼저 실행해 주세요"라고 안내하고 아무것도 지우지 않는다.
Supabase SQL Editor에서 `schema.sql`의 해당 함수 블록(`create or replace function public.startoday_reset_class ...
grant execute ...`)을 실행하면 된다. 표를 새로 만들지 않으므로 기존 자료는 그대로다.

## 검증

- `node --test tests/reset-data.test.js` — 남기는 표(학생·설정·분야·과목), 삭제 작업, 체험 모드 저장소 반영, 클라우드 RPC 호출·오류 안내
- `node tests/reset-data.sql.mjs` — pglite(실제 PostgreSQL)에서 기록 표 전부 비움, 학생 명단·비밀번호 해시·설정·과목·분야·백업·공용 시세 유지, 권한·리비전 충돌, 지운 뒤 저장
- `node tests/reset-data.browser.mjs` — 390·1280px에서 버튼 노출·위험 색·확인 문구 오입력 차단·기록 전체 삭제·학생 명단/설정 유지·지운 뒤 렌더
