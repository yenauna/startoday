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
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox']});
  const boot = async (width, height = 900) => {
    const page = await browser.newPage({viewport: {width, height}, reducedMotion: 'reduce'});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base);
    await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
    await page.evaluate(async () => {
      const C = await import('/js/core.js'), {store, state} = await import('/js/shared/state.js');
      const d = C.initialDB();
      d.students = ['가온', '나래', '다온', '라온', '마루'].map((n, i) => ({id: 's' + i, no: i + 1, name: n, gender: i % 2 ? '남' : '여'}));
      d.settings[0].areas = ['학습', '관계', '생활'];
      store.db = d; state.date = C.today();
      localStorage.setItem('startoday-demo-v1', JSON.stringify(d));
      (await import('/js/app.js')).navigate('대시보드');
    });
    await page.waitForTimeout(200);
    return {page, errors};
  };

  // 1) 빠른 기록 팝업 헤더는 슬림하다.
  for (const width of [390, 1280]) {
    const {page, errors} = await boot(width);
    await page.locator('.header-record-toggle').click();
    await page.locator('#quick-modal .dialog-head').waitFor();
    const head = await page.locator('#quick-modal .dialog-head').evaluate(e => {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return {h: Math.round(r.height), padTop: parseFloat(cs.paddingTop), title: e.querySelector('h2')?.textContent.trim()};
    });
    assert.equal(head.title, '빠른 기록');
    assert(head.h <= 54, `빠른 기록 제목 줄이 두껍다(${width}px: ${head.h}px)`);
    assert(head.padTop <= 8, `제목 줄 위 여백이 크다(${width}px: ${head.padTop}px)`);
    const close = await page.locator('#quick-modal .dialog-head>button').evaluate(e => Math.round(e.getBoundingClientRect().height));
    assert(close >= 30 && close <= 40, `닫기 버튼 크기(${width}px: ${close}px)`);
    const body = await page.locator('#quick-modal .dialog-body').boundingBox();
    assert(body && body.height > 120, '본문은 그대로 남는다');
    assert.deepEqual(errors, []);
    await page.close();
  }

  // 2) 수업도구: 톱니바퀴 설정 메뉴 안에 도구 바 위치와 앱 설치가 있다.
  for (const width of [390, 1280]) {
    const {page, errors} = await boot(width);
    await page.evaluate(async () => (await import('/js/app.js')).navigate('수업도구'));
    await page.locator('.tools-top-bar').waitFor();
    const bar = page.locator('.tools-top-bar');
    assert.equal(await bar.getByRole('button', {name: '전체화면', exact: true}).count(), 1);
    assert.equal(await bar.getByRole('button', {name: '도구 숨기기', exact: true}).count(), 1);
    assert.equal(await bar.locator('.tools-dock-options').count(), 0, '도구 바 위치는 막대에 펼쳐 두지 않는다');
    assert.equal(await bar.getByRole('button', {name: '앱 설치', exact: true}).count(), 0, '앱 설치는 막대에 두지 않는다');
    await page.locator('.tools-settings-toggle').click();
    const menu = page.locator('.tools-settings-menu');
    assert.equal(await menu.isVisible(), true);
    assert.deepEqual(await menu.locator('.tools-dock-options>button').allTextContents(), ['상', '하', '좌', '우']);
    assert.equal(await menu.getByRole('button', {name: '앱 설치', exact: true}).count(), 1);
    const box = await menu.boundingBox(), board = await page.locator('.tools-board').boundingBox();
    assert(box.x >= board.x - 1 && box.x + box.width <= board.x + board.width + 1, '설정 메뉴가 보드 밖으로 나가지 않는다');
    assert(box.y > (await bar.boundingBox()).y + (await bar.boundingBox()).height - 2, '설정 메뉴는 막대 아래에 붙는다');
    // 바깥을 누르면 닫힌다.
    await page.locator('.tools-canvas').click({position:{x:20,y:160}});
    assert.equal(await menu.isVisible(), false);
    // 위치를 고르면 저장되고 메뉴가 닫힌다.
    await page.locator('.tools-settings-toggle').click();
    await page.getByRole('button', {name: '도구 바 좌', exact: true}).click();
    assert.equal(await page.locator('.tools-board').getAttribute('data-dock'), 'left');
    assert.equal(await page.evaluate(() => localStorage.getItem('startoday_tools_dock')), 'left');
    assert.equal(await menu.isVisible(), false);
    assert.equal(await page.locator('.tools-board').getAttribute('data-dock'), 'left');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '가로 스크롤 없음');
    assert.deepEqual(errors, []);
    await page.close();
  }

  // 3) 학생 상세: 수정은 이름 옆, 액션 줄은 버튼 하나만 남기지 않고, 날짜 글자는 칸에 맞게 크다.
  for (const width of [320, 390, 414, 1280]) {
    const {page, errors} = await boot(width);
    await page.evaluate(async () => (await import('/js/tabs/students.js')).studentDetail('s0'));
    await page.locator('#modal .student-detail-actions').waitFor();
    const head = await page.locator('#modal .dialog-head').evaluate(e => ({
      title: e.querySelector('h2 .dialog-head-title')?.textContent.trim(),
      edit: !!e.querySelector('h2 button[aria-label="학생 수정"]'),
      editTop: Math.round(e.querySelector('h2 button')?.getBoundingClientRect().top ?? -1),
      closeLeft: Math.round(e.querySelector(':scope>button').getBoundingClientRect().left)
    }));
    assert.equal(head.title, '1. 가온');
    assert.equal(head.edit, true, '수정 버튼은 제목 줄(이름 옆)에 있다');
    const editBox = await page.locator('#modal .dialog-head h2 button').boundingBox();
    assert(editBox.x + editBox.width <= head.closeLeft - 4, '수정 버튼이 닫기 버튼과 겹치지 않는다');
    assert.equal(await page.locator('#modal .student-detail-actions').getByRole('button', {name: '학생 수정', exact: true}).count(), 0, '수정 버튼은 액션 줄에서 빠졌다');
    // 수정 버튼이 실제로 편집 창을 연다.
    await page.locator('#modal .dialog-head h2 button').click();
    await page.locator('#modal [name=student-name], #modal form').first().waitFor();
    await page.evaluate(async () => (await import('/js/components/modal.js')).closeModal());
    await page.evaluate(async () => (await import('/js/tabs/students.js')).studentDetail('s0'));
    await page.waitForTimeout(80);
    const row = await page.evaluate(() => {
      const g = document.querySelector('#modal .student-detail-actions');
      const kids = [...g.querySelectorAll(':scope>button,:scope>.student-range-presets>button')].map(b => { const r = b.getBoundingClientRect(); return {top: r.top, bottom: r.bottom, h: r.height, w: Math.round(r.width), label: (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 14), icon: b.classList.contains('icon-button')}; });
      const lines = [];
      for (const k of kids) {
        const line = lines.find(l => Math.min(l.bottom, k.bottom) - Math.max(l.top, k.top) > Math.min(k.h, l.bottom - l.top) * 0.5);
        if (line) { line.items.push(k); line.top = Math.min(line.top, k.top); line.bottom = Math.max(line.bottom, k.bottom); } else lines.push({top: k.top, bottom: k.bottom, items: [k]});
      }
      const view = kids.find(k => k.label.includes('학생 화면으로 보기')), share = kids.find(k => k.icon);
      return {kids, rows: lines.length, perRow: lines.map(l => l.items.length), sameRow: !!(view && share) && lines.some(l => l.items.includes(view) && l.items.includes(share)), group: Math.round(g.getBoundingClientRect().width)};
    });
    assert.equal(row.kids.length, 6);
    assert(row.kids.every(k=>k.h>=34&&k.w>0),'학생 관리 동작과 조회 기간 버튼이 모두 표시된다');
    if (width >= 480) assert.equal(row.rows, 1, '넓은 화면에서는 한 줄');
    if (width <= 440) assert(row.rows === 2 && row.perRow.every(n => n === 3), `좁은 화면은 세 개씩 두 줄(${width}px: ${JSON.stringify(row.perRow)})`);
    const dates = await page.locator('#modal .student-range-dates .date-display').evaluateAll(es => es.map(e => ({font: parseFloat(getComputedStyle(e).fontSize), w: Math.round(e.getBoundingClientRect().width), box: Math.round(e.closest('.date-control').getBoundingClientRect().width)})));
    for (const d of dates) {
      assert(d.font >= (width <= 340 ? 13 : 14), `날짜 글씨가 작다(${width}px: ${d.font}px)`);
      assert(d.w <= d.box - 12, `날짜 글씨가 칸을 넘치지 않는다(${width}px: ${d.w}/${d.box})`);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '가로 스크롤 없음');
    assert.deepEqual(errors, []);
    await page.close();
  }

  // 4) 학생 화면: 히어로 높이 축소, 은행 이름, 광장 카드 안쪽 여백.
  for (const width of [390, 1280]) {
    const {page, errors} = await boot(width);
    await page.evaluate(async () => (await import('/js/tabs/student-view.js')).previewStudent('s0'));
    await page.locator('.student-profile-card').waitFor();
    const hero = await page.evaluate(() => {
      const card = document.querySelector('.student-profile-card');
      const scene = card.querySelector('.student-character-scene'), image = card.querySelector('.student-profile-image');
      const s = scene.getBoundingClientRect(), i = image.getBoundingClientRect();
      return {card: Math.round(card.getBoundingClientRect().height), scene: Math.round(s.height),
        imageInside: i.top >= s.top - 1 && i.bottom <= s.bottom + 1,
        imageLoaded: image.complete && image.naturalWidth > 0,
        badge: !!card.querySelector('.kingdom-badge'), title: !!card.querySelector('.kingdom-title-button'),
        areas: card.querySelectorAll('.student-profile-areas>div').length, name: card.querySelector('.student-profile-name')?.textContent.trim()};
    });
    assert.match(hero.name, /가온/);
    assert(hero.title, '칭호 버튼은 그대로 보인다');
    assert(hero.areas >= 3, '분야 칸이 그대로 보인다');
    assert.equal(hero.imageLoaded, true);
    assert.equal(hero.imageInside, true, `아바타가 잘리지 않는다(${width}px)`);
    assert(hero.card <= (width >= 768 ? 566 : 536), `히어로가 아직 크다(${width}px: ${hero.card}px)`);
    assert(hero.scene <= (width >= 768 ? 224 : 156), `아바타 영역이 아직 크다(${width}px: ${hero.scene}px)`);
    // 광장: 카드 안쪽 여백
    await page.getByRole('button', {name: '광장', exact: true}).click();
    for (const [key, label] of [['praise', '칭찬·신고'], ['survey', '설문'], ['songs', '노래 신청']]) {
      await page.locator(`[data-square-tab="${key}"]`).click();
      await page.waitForTimeout(120);
      const card = page.locator('.student-square-body>.student-card').first();
      if (!(await card.count())) continue;
      const pad = await card.evaluate(e => { const cs = getComputedStyle(e); return [parseFloat(cs.paddingTop), parseFloat(cs.paddingLeft)]; });
      const inner = await card.evaluate(e => {
        const r = e.getBoundingClientRect();
        const first = [...e.querySelectorAll('h2, h3, p, div, label')].filter(x => x.getBoundingClientRect().width > 0 && !x.parentElement.closest('button'))[0];
        return first ? Math.round(first.getBoundingClientRect().left - r.left) : null;
      });
      assert(pad[0] >= 14 && pad[1] >= 14, `광장 ${label} 카드 안쪽 여백(${width}px: ${pad})`);
      if (inner !== null) assert(inner >= 14, `광장 ${label} 내용이 테두리에 붙는다(${width}px: ${inner}px)`);
    }
    // 시장: 은행 버튼 이름
    await page.getByRole('button', {name: '시장', exact: true}).click();
    await page.waitForTimeout(400);
    const tabs = await page.locator('.village-economy-tabs button').allTextContents();
    assert.deepEqual(tabs.map(t => t.trim()), ['내 자산', '상점', '은행', '주식', '알바']);
    await page.getByRole('button', {name: '은행', exact: true}).click();
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '가로 스크롤 없음');
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('PASS: 빠른 기록 제목 줄 슬림화, 수업도구 톱니바퀴 설정 메뉴(상·하·좌·우·앱 설치), 학생 상세 수정 버튼 위치·액션 줄 정리·날짜 글자 크기, 학생 화면 히어로 축소·은행 이름·광장 카드 여백');
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
}
