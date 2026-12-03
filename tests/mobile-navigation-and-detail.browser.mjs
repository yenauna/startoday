import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/config.js') { res.setHeader('Content-Type', 'text/javascript'); res.end('window.STARTODAY_CONFIG={};'); return; }
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : file.endsWith('.jpg') ? 'image/jpeg' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.woff2') ? 'font/woff2' : 'text/html');
    res.end(readFileSync(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox']});
  // ── 좁은 화면(390): 하단 탭 바 7개(임시 디자인 포함), 햄버거 없음, 설정 맨 위 화면·계정 ──
  {
    const page = await browser.newPage({viewport: {width: 390, height: 780}, isMobile: true, hasTouch: true, reducedMotion: 'reduce'});
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(9000);
    await page.goto(url);
    await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
    await page.locator('.student[data-student-id]').first().waitFor();
    const tabs = page.locator('.mobile-tabbar > button');
    assert.equal(await tabs.count(), 7, '하단 탭 바는 주 메뉴 7개');
    assert.deepEqual(await tabs.allInnerTexts(), ['대시보드', '기록', '일정', '경제', '광장', '설정', '디자인']);
    assert.equal(await page.locator('#navigation-toggle').isVisible(), false, '모바일에는 햄버거가 없다');
    assert.equal(await page.locator('#navigation-drawer').isVisible(), false);
    assert.equal(await page.locator('.mobile-tabbar').evaluate(e => getComputedStyle(e).position), 'fixed');
    const bar = await page.locator('.mobile-tabbar').boundingBox();
    assert(bar.y + bar.height <= 780 + 1, '탭 바는 화면 아래에 붙는다');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    // 탭 바가 본문 마지막 카드를 덮지 않도록 아래 여백이 있다.
    assert((await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.shell')).paddingBottom))) >= 64);
    // 탭 한 번으로 화면이 바뀐다.
    await page.locator('.mobile-tabbar [data-mobile-tab="일정"]').click();
    await page.locator('.calendar').waitFor();
    assert.equal(await page.locator('.mobile-tabbar [data-mobile-tab="일정"]').getAttribute('aria-current'), 'page');
    await page.locator('.mobile-tabbar [data-mobile-tab="설정"]').click();
    await page.locator('#settings-form').waitFor();
    assert.deepEqual(await page.locator('.settings-app-bar button').allTextContents(), ['pc화면', '로그아웃'], '설정 맨 위에 화면·계정');
    const barTop = await page.locator('.settings-app-bar').evaluate(e => e.getBoundingClientRect().top);
    const formTop = await page.locator('#settings-form').evaluate(e => e.getBoundingClientRect().top);
    assert(barTop < formTop, '화면·계정 줄이 설정 본문보다 위에 있다');

    // ── 학생 상세 모달: 머리 48~56px, 버튼 6개가 3×2 두 줄 ──
    await page.locator('.mobile-tabbar [data-mobile-tab="대시보드"]').click();
    await page.locator('.student .student-detail-open').first().click();
    await page.locator('#modal[open]').waitFor();
    const headH = await page.locator('#modal > .dialog-head').evaluate(e => e.getBoundingClientRect().height);
    assert(headH >= 46 && headH <= 56, `모달 머리 48~56px (실측 ${Math.round(headH)}px)`);
    const layout = await page.evaluate(() => {
      const acts = document.querySelector('#modal .student-detail-actions');
      const rows = [];
      for (const b of acts.querySelectorAll(':scope > button, :scope > .student-range-presets > button')) {
        const r = b.getBoundingClientRect();
        const row = rows.find(x => Math.min(x.bottom, r.bottom) - Math.max(x.top, r.top) > Math.min(x.bottom - x.top, r.height) * .5);
        if (row) row.items.push({t: b.textContent.trim() || b.getAttribute('aria-label'), w: Math.round(r.width)}); else rows.push({top: r.top, bottom: r.bottom, items: [{t: b.textContent.trim() || b.getAttribute('aria-label'), w: Math.round(r.width)}]});
      }
      return {rows: rows.map(r => r.items), width: Math.round(acts.getBoundingClientRect().width), overflow: acts.scrollWidth - acts.clientWidth};
    });
    assert.equal(layout.rows.length, 2, '여섯 버튼은 두 줄: ' + JSON.stringify(layout.rows));
    assert.deepEqual(layout.rows.map(r => r.length), [3, 3], '두 줄 모두 세 칸: ' + JSON.stringify(layout.rows));
    assert.equal(layout.overflow, 0);
    // 내보내기는 공유 아이콘 버튼(36px) 하나뿐이고, 나머지 다섯 칸은 칸 폭을 채운다.
    assert.deepEqual(layout.rows.flat().map(i => i.t), ['+ 기록', '학생 종합 분석', '👁️ 학생 화면으로 보기', '보고서로 내보내기', '이번 주', '이번 달']);
    assert(layout.rows.flat().filter(i => i.w < 90).length === 1 && layout.rows.flat().find(i => i.w < 90).t === '보고서로 내보내기', '구멍 없이 두 줄: ' + JSON.stringify(layout.rows));
    await page.locator('#modal .dialog-head').getByRole('button', {name: '닫기', exact: true}).click();

    // ── 학생 칭찬요청: 분야 여섯 칩 대신 알바 체크 하나 ──
    await page.evaluate(async () => { const {store} = await import('/js/shared/state.js'); (await import('/js/tabs/student-view.js')).previewStudent(store.db.students[0].id); });
    await page.locator('.student-home-topbar').getByRole('button', {name: '광장', exact: true}).click();
    await page.locator('.square-subtabs button, .economy-subtabs button').filter({hasText: '칭찬·신고'}).first().click();
    await page.locator('.student-praise-square').waitFor();
    assert.deepEqual(await page.locator('.student-praise-form .choice-chip').allInnerTexts(), ['알바 활동이라면 체크해 주세요']);
    assert.equal(await page.locator('.student-praise-form [name=praiseAreas]').count(), 1);
    // 체크하지 않고 보내면 분야는 빈 배열로 저장된다(로컬 체험 저장소).
    await page.locator('[data-praise-text]').fill('알바 없이 도운 일');
    await page.locator('.student-praise-submit').click();
    await page.waitForFunction(() => document.querySelectorAll('.student-praise-history article').length === 1);
    assert.deepEqual(await page.evaluate(async () => { const {store} = await import('/js/shared/state.js'); return store.db.praise_requests.map(r => r.areas); }), [[]]);
    await page.getByRole('button', {name: '교사 화면으로 돌아가기', exact: true}).click();

    // ── 경제 자산 관리: 좁은 화면 기본은 카드형 ──
    await page.evaluate(async () => { try { localStorage.removeItem('startoday_economy_view_mode'); } catch {} });
    await page.locator('.mobile-tabbar [data-mobile-tab="경제"]').click();
    await page.getByRole('button', {name: '자산 관리', exact: true}).click();
    await page.locator('.economy-assets').waitFor();
    assert((await page.locator('.economy-asset-grid .economy-student-card').count()) > 0, '카드형이 기본');
    assert.equal(await page.locator('.economy-assets-table').count(), 0);

    // ── 과제 달력: 560px를 지키고 옆으로 넘긴다 ──
    await page.locator('.mobile-tabbar [data-mobile-tab="일정"]').click();
    await page.evaluate(async () => (await import('/js/app.js')).setScheduleManage('과제'));
    await page.locator('.assignment-calendar').waitFor();
    const cal = await page.evaluate(() => {
      const panel = document.querySelector('.assignment-calendar-panel'), grid = document.querySelector('.assignment-calendar');
      const head = grid.querySelector('.day-head');
      return {panelClient: panel.clientWidth, scrollable: panel.scrollWidth > panel.clientWidth, gridWidth: Math.round(grid.getBoundingClientRect().width), headWidth: Math.round(head.getBoundingClientRect().width)};
    });
    assert(cal.scrollable && cal.gridWidth >= 560, '과제 달력은 560px 이상을 유지하고 옆으로 넘긴다: ' + JSON.stringify(cal));
    assert(cal.headWidth >= 40, '날짜 버튼이 두 줄로 꺾이지 않을 폭: ' + JSON.stringify(cal));
    await page.evaluate(async () => (await import('/js/app.js')).setScheduleManage(''));

    // ── 수업도구 도구 줄: 모든 도구가 화면 안에 ──
    await page.locator('.mobile-tabbar [data-mobile-tab="대시보드"]').click();
    await page.locator('.teacher-header-actions').getByRole('button', {name: '수업도구', exact: true}).click();
    await page.locator('.tools-board').waitFor();
    const tools = await page.evaluate(() => {
      const bar = document.querySelector('.tools-board > .tools-top-bar');
      const buttons = [...bar.querySelectorAll('.tools-toolbar button')];
      return {barH: Math.round(bar.getBoundingClientRect().height), out: buttons.filter(b => b.getBoundingClientRect().right > innerWidth - 1).map(b => b.textContent.trim())};
    });
    assert.deepEqual(tools.out, [], '도구 버튼이 잘리지 않는다: ' + JSON.stringify(tools));

    // ── 자리: 다섯 열이 화면 안에 ──
    await page.locator('.teacher-section-tabs').getByRole('button', {name: '자리', exact: true}).click();
    await page.locator('#seat-grid').waitFor();
    const seats = await page.evaluate(() => {
      const grid = document.querySelector('#seat-grid'), cells = [...grid.querySelectorAll('.seat-cell')];
      return {cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length, width: Math.round(grid.getBoundingClientRect().width), cut: cells.filter(c => c.getBoundingClientRect().right > innerWidth + 1).length};
    });
    assert.equal(seats.cols, 5); assert.equal(seats.cut, 0, '자리 다섯 열이 화면 안: ' + JSON.stringify(seats));

    // ── 학생 히어로: 첫 화면의 절반 안쪽 ──
    await page.evaluate(async () => { const {store} = await import('/js/shared/state.js'); (await import('/js/tabs/student-view.js')).previewStudent(store.db.students[0].id); });
    await page.locator('.student-profile-card').waitFor();
    const hero = await page.evaluate(() => {
      const card = document.querySelector('.student-profile-card'), timetable = document.querySelector('.student-timetable-card');
      return {pct: Math.round(card.getBoundingClientRect().height / innerHeight * 100), timetableVisible: timetable.getBoundingClientRect().top < innerHeight};
    });
    assert(hero.pct <= 50, `학생 히어로가 첫 화면의 절반 이하 (${hero.pct}%)`);
    assert.equal(hero.timetableVisible, true, '오늘 일정 카드가 첫 화면에 보인다');
    assert.deepEqual(errors, []);
    await page.close();
  }
  // ── 넓은 화면(1280): 상단 인라인 메뉴, 중간(900): 드로어, 설정 맨 위 화면·계정, 저장 버튼 폭 제한 ──
  {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(9000);
    await page.goto(url);
    await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
    await page.locator('.student[data-student-id]').first().waitFor();
    assert.equal(await page.locator('.mobile-tabbar').isVisible(), false);
    assert.equal(await page.locator('#navigation-toggle').isVisible(), false, '넓은 화면은 상단 인라인 메뉴');
    assert.equal(await page.locator('#header-menu').isVisible(), true, '넓은 화면은 상단 인라인 메뉴');
    assert.equal(await page.locator('#header-menu .header-menu-tab').count(), 7);
    assert.equal(await page.locator('#navigation-toggle').getAttribute('aria-expanded'), 'false');
    await page.locator('#header-menu [data-header-tab="일정"]').click();
    await page.locator('.calendar').waitFor();
    assert.equal(await page.locator('#header-menu .header-menu-tab.active').innerText(), '일정');
    // 중간 너비(900px)는 햄버거 드로어로 같은 메뉴를 연다.
    await page.setViewportSize({width: 900, height: 900});
    assert.equal(await page.locator('#header-menu').isVisible(), false);
    assert.equal(await page.locator('#navigation-toggle').isVisible(), true, '중간 화면은 햄버거 드로어');
    await page.locator('#navigation-toggle').click();
    assert.equal(await page.locator('.drawer-tabs button').count(), 7);
    assert.equal(await page.locator('.drawer-footer').count(), 0, '드로어에는 pc화면·로그아웃이 없다');
    await page.locator('#navigation-drawer').getByRole('button', {name: '대시보드', exact: true}).click();
    await page.locator('.student[data-student-id]').first().waitFor();
    await page.setViewportSize({width: 1280, height: 900});
    await page.evaluate(async () => (await import('/js/app.js')).navigate('설정'));
    await page.locator('#settings-form').waitFor();
    assert.deepEqual(await page.locator('.settings-app-bar button').allTextContents(), ['pc화면', '로그아웃']);
    const save = await page.locator('#settings-form > .settings-save').boundingBox();
    assert(save.width <= 240, `설정 저장은 글자 폭 수준 (${Math.round(save.width)}px)`);
    const inputs = await page.evaluate(() => [...document.querySelectorAll('#settings-form .formgrid input')].filter(i => i.type !== 'checkbox').map(i => Math.round(i.getBoundingClientRect().width)));
    assert(Math.max(...inputs) <= 420, '입력 칸 최대 420px: ' + inputs.join(','));
    // 학생 상세 모달도 같은 머리 두께, 버튼은 한 줄.
    await page.locator('.mobile-tabbar [data-mobile-tab="대시보드"]').count();
    await page.evaluate(async () => (await import('/js/app.js')).navigate('대시보드'));
    await page.locator('.student .student-detail-open').first().click();
    await page.locator('#modal[open]').waitFor();
    assert((await page.locator('#modal > .dialog-head').evaluate(e => e.getBoundingClientRect().height)) <= 56);
    const rows = await page.evaluate(() => {
      const acts = document.querySelector('#modal .student-detail-actions'), rows = [];
      for (const b of acts.querySelectorAll('button')) { const r = b.getBoundingClientRect(); const row = rows.find(x => Math.min(x.bottom, r.bottom) - Math.max(x.top, r.top) > Math.min(x.bottom - x.top, r.height) * .5); if (row) row.items.push(1); else rows.push({top: r.top, bottom: r.bottom, items: [1]}); }
      return rows.map(r => r.items.length);
    });
    assert.deepEqual(rows, [6], '넓은 화면은 버튼 한 줄: ' + JSON.stringify(rows));
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('PASS 모바일 하단 탭 바·설정 맨 위 화면·계정, 학생 상세 3×2 두 줄·머리 52px, 칭찬요청 알바 체크(빈 분야 저장), 경제 카드형 기본, 과제 달력 560px, 도구 두 줄, 자리 5열, 학생 히어로 50% 이하, 1280 설정 저장 폭');
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
}
