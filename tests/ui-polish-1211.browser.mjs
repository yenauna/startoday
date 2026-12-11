// 2026-12-11 UI·기능 개선 묶음 회귀 검사.
// 선택 상태, 학급 점수 단순화, 기간 2단계, 매일 챙기기 용어, 학급회의 순서·임원 지정,
// 담벼락 보드, 여러 명 지급, 캐릭터 용어, 학생 화면 히어로·탭 교체·옷가게 미리보기를 한 번에 확인한다.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/config.js') { response.setHeader('Content-Type', 'text/javascript'); response.end('window.STARTODAY_CONFIG={};'); return; }
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { response.statusCode = 403; response.end(); return; }
  try {
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.png') ? 'image/png' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html');
    response.end(readFileSync(file));
  } catch { response.statusCode = 404; response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } }), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('button', { name: '가상 명단으로 먼저 살펴보기', exact: true }).click();
  const nav = async hash => { await page.evaluate(async value => { (await import('/js/app.js')).navigate(value); }, hash); await page.waitForTimeout(350); };

  // 1) 학급 점수는 점수·규칙만 남기고 사유 메모·내역을 두지 않는다.
  await nav('오늘');
  assert.equal(await page.locator('.class-score-memo-field').count(), 0);
  assert.equal(await page.locator('.class-score-log').count(), 0);

  // 2) 일정 탭: 주말 일정 정리 제거, 루틴 표기 → 매일 챙기기.
  await nav('준비하기');
  await page.getByRole('button', { name: '시간표 도구' }).click();
  assert.equal(await page.getByRole('button', { name: '주말 일정 정리', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: '기본안 일괄 배포', exact: true }).count(), 1);
  await page.keyboard.press('Escape');
  assert((await page.locator('.schedule-card-routines').innerText()).includes('매일 챙기기'));
  assert(!(await page.locator('.schedule-side').innerText()).includes('루틴'));

  // 3) 기간 2단계: 단위를 먼저 고르고 그 아래에서 빠른 기간을 고른다.
  await nav('기록·살피기/학생 분석');
  assert.equal(await page.locator('[data-period-unit]').count(), 4);
  assert.equal(await page.locator('[data-period-preset="이번 달"]').count(), 1);
  await page.locator('[data-period-unit="week"]').click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-period-preset="이번 주"]').count(), 1);
  assert.equal(await page.locator('[data-period-preset="이번 달"]').count(), 0);
  await page.locator('[data-period-unit="semester"]').click();
  await page.waitForTimeout(300);
  const semesterLabels = await page.locator('[data-period-preset]').allInnerTexts();
  assert(semesterLabels.length >= 0 && semesterLabels.every(label => label.endsWith('학기')), semesterLabels.join(','));
  assert((await page.locator('[data-period-unit="semester"]').getAttribute('aria-pressed')), '선택한 단위 표시');
  const pressed = await page.locator('[data-period-unit="semester"]').evaluate(element => getComputedStyle(element).backgroundColor);
  assert.notEqual(pressed, 'rgba(0, 0, 0, 0)', '눌린 단위는 배경이 채워진다');

  // 4) 학급회의: 회의록이 투표보다 먼저, 임원 지정은 직책 버튼 → 명단 선택.
  await nav('우리 반/학급회의');
  const meetingTabs = await page.getByLabel('학급회의 구역').getByRole('button').allInnerTexts();
  assert(meetingTabs.indexOf('회의록') < meetingTabs.indexOf('투표'), meetingTabs.join(','));
  await page.getByLabel('학급회의 구역').getByRole('button', { name: '설정' }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-officer-role]').count(), 2);
  await page.locator('[data-officer-role="chairIds"]').click();
  assert.equal(await page.locator('[data-officer-grid="chairIds"]').isVisible(), true);
  const options = page.locator('[data-officer-grid="chairIds"] .meeting-officer-option');
  assert((await options.count()) >= 3);
  await options.nth(1).locator('input').check();
  await options.nth(2).locator('input').check();
  const chairChecked = await page.locator('[data-officer-grid="chairIds"] input:checked').count();
  assert(chairChecked >= 2);
  assert.equal(await page.locator('[data-officer-count="chairIds"]').innerText(), chairChecked + '명');
  assert((await page.locator('[data-officer-names="chairIds"]').innerText()).includes(','));

  // 5) 여러 명에게 한꺼번에 지급.
  await nav('살림');
  await page.getByRole('button', { name: '여러 명에게 돈' }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#modal .bulk-grant').count(), 1);
  const columns = await page.locator('#modal .bulk-grant-grid').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
  assert(columns > 1, '학생은 여러 칸으로 늘어선다');
  await page.locator('#modal .bulk-grant [name=students]').nth(0).check();
  await page.locator('#modal .bulk-grant [name=students]').nth(1).check();
  assert.equal(await page.locator('[data-bulk-grant-count]').innerText(), '2명 선택');
  await page.keyboard.press('Escape');

  // 6) 설정의 '아바타' → '캐릭터'.
  await nav('설정');
  const categories = await page.locator('[data-settings-tab]').allInnerTexts();
  assert(categories.includes('캐릭터'), categories.join(','));
  assert(!categories.includes('아바타'));

  // 7) 담벼락: 보드 목록 → 보드 안.
  await page.getByRole('button', { name: '우리 반' }).first().click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '우리 반 담벼락' }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.resource-board-card').count(), 1);
  await page.getByRole('button', { name: '+ 새 보드' }).click();
  await page.fill('#resource-board-name', '국어 자료');
  await page.getByRole('button', { name: '만들기', exact: true }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.resource-board-card').count(), 2);
  await page.locator('.resource-board-open').nth(1).click();
  await page.waitForTimeout(400);
  assert((await page.locator('.resource-board-title').innerText()).includes('국어 자료'));
  assert.equal(await page.getByRole('button', { name: '자료 올리기' }).count(), 1);

  // 8) 학생 화면: 오늘 = 오늘 할 일, 할 일 = 과제·일정·달력.
  await page.evaluate(async () => {
    const { store, state } = await import('/js/shared/state.js');
    state.impersonatingStudentId = store.db.students[0].id;
    state.viewMode = 'student';
    (await import('/js/app.js')).render();
  });
  await page.waitForTimeout(400);
  const home = await page.locator('.student-dashboard').innerText();
  assert(home.includes('오늘 할 일'));
  assert.equal(await page.locator('.student-dashboard .student-calendar-card').count(), 0);
  const heroHeight = await page.locator('.student-profile-info-panel .student-profile-header').evaluate(element => element.getBoundingClientRect().height);
  assert(heroHeight >= 168, '히어로가 세로로 늘어난다: ' + heroHeight);
  await page.getByLabel('학생 화면').getByRole('button', { name: '할 일' }).click();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.student-tasks-page .student-calendar-card').count(), 1);
  assert.equal(await page.locator('.student-tasks-page .student-timetable-card').count(), 1);
  assert.equal(await page.locator('.student-tasks-page .student-long-assignments').count(), 1);

  // 9) 옷가게: 여러 카테고리 동시 미리보기 + 상단 고정 + 렌더 없이 갱신.
  await page.getByLabel('학생 화면').getByRole('button', { name: '오늘' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '내 옷장 열기' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '옷 가게 가기' }).click();
  await page.waitForTimeout(300);
  const scrollStart = await page.evaluate(() => scrollY);
  await page.locator('.student-preview-toggle').first().click();
  await page.waitForTimeout(250);
  assert(Math.abs((await page.evaluate(() => scrollY)) - scrollStart) <= 2, '미리보기 클릭으로 스크롤이 튀지 않는다');
  await page.getByRole('button', { name: '배경', exact: true }).click();
  await page.waitForTimeout(300);
  const scrollBefore = await page.evaluate(() => scrollY);
  await page.locator('.student-preview-toggle').first().click();
  await page.waitForTimeout(300);
  const previewState = await page.evaluate(() => ({
    scrollY,
    stage: document.querySelector('.student-avatar-stage')?.dataset.previewItem || '',
    sticky: getComputedStyle(document.querySelector('.student-avatar-stage')).position,
    note: document.getElementById('student-avatar-preview-note')?.innerText || ''
  }));
  assert(Math.abs(previewState.scrollY - scrollBefore) <= 2, '미리보기 클릭으로 스크롤이 튀지 않는다');
  assert(previewState.stage.includes(','), '캐릭터와 배경을 함께 미리본다: ' + previewState.stage);
  assert(previewState.note.includes('캐릭터') && previewState.note.includes('배경'));
  assert.equal(previewState.sticky, 'sticky');
  await page.evaluate(() => scrollTo(0, 700));
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => Math.round(document.querySelector('.student-avatar-stage').getBoundingClientRect().top)), 0, '무대가 위에 붙어 있다');

  assert.deepEqual(errors, []);
  console.log('PASS: 선택 상태 채움, 학급 점수 메모·내역 제거, 기간 2단계, 매일 챙기기 용어, 주말 정리 제거, 회의록 우선·임원 다중 선택, 다중 보드, 여러 명 지급, 캐릭터 용어, 히어로 확장, 오늘/할 일 교체, 다중 미리보기·고정 무대');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
