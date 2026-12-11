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
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : file.endsWith('.jpg') ? 'image/jpeg' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html');
    res.end(readFileSync(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}`;
const openDemo = async (page) => {
  await page.goto(url);
  await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
  await page.locator('.student[data-student-id]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
};
// 선택된 탭과 알약의 위치가 같은지 잰다(둘 다 화면 좌표).
const readPill = (selector) => ({
  nav: selector,
  pill: () => {},
});
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox']});

  // ── 1. 넓은 PC: 상단 메뉴가 떠 있는 간유리 캡슐 안의 유리 알약으로 표시된다 ──
  {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}});
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(12000);
    await openDemo(page);
    const look = await page.evaluate(() => {
      const header = document.querySelector('header.top').getBoundingClientRect();
      const headerStyle = getComputedStyle(document.querySelector('header.top'));
      const nav = document.querySelector('#header-menu');
      const pill = nav.querySelector('.nav-glass-pill');
      const active = nav.querySelector('[aria-current="page"]');
      const navRect = nav.getBoundingClientRect(), pillRect = pill.getBoundingClientRect(), activeRect = active.getBoundingClientRect();
      const fill = getComputedStyle(pill.querySelector('.nav-glass-pill-fill'));
      return {
        header: {x: header.x, width: header.width, height: header.height, radius: headerStyle.borderRadius, blur: headerStyle.backdropFilter || headerStyle.webkitBackdropFilter},
        navRadius: getComputedStyle(nav).borderRadius,
        pill: {x: pillRect.x, y: pillRect.y, width: pillRect.width, height: pillRect.height, opacity: getComputedStyle(pill).opacity, hidden: pill.getAttribute('aria-hidden'), events: getComputedStyle(pill).pointerEvents, transition: getComputedStyle(pill).transitionDuration},
        active: {x: activeRect.x, y: activeRect.y, width: activeRect.width, height: activeRect.height, text: active.textContent.trim()},
        fill: {radius: fill.borderRadius, image: fill.backgroundImage, edge: fill.borderTopWidth},
      };
    });
    assert.equal(look.active.text, '오늘');
    assert.equal(look.header.height, 46, '상단바 높이는 그대로 46px');
    assert(look.header.x > 0 && look.header.width <= 1280 - 8, `상단바가 화면 양옆에서 떠 있다 (${look.header.x}px)`);
    assert.equal(look.header.radius, '9999px', '상단바는 캡슐 모양');
    assert.match(look.header.blur, /blur/, '상단바는 간유리(배경 흐림)');
    assert.equal(look.pill.hidden, 'true', '알약은 장식이라 보조기기에서 숨긴다');
    assert.equal(look.pill.events, 'none', '알약은 클릭을 가로막지 않는다');
    assert(Math.abs(look.pill.x - look.active.x) <= 2 && Math.abs(look.pill.width - look.active.width) <= 2, `알약이 선택 탭과 같은 자리 (${JSON.stringify(look.pill)} vs ${JSON.stringify(look.active)})`);
    assert(Math.abs(look.pill.y - look.active.y) <= 2 && Math.abs(look.pill.height - look.active.height) <= 2, '알약이 선택 탭과 같은 높이');
    assert.equal(look.fill.radius, '9999px', '알약은 둥근 알약 모양');
    assert.notEqual(look.pill.transition, '0s', '탭 사이를 미끄러지는 전이가 있다');
    assert.equal(look.pill.opacity, '1');
    assert.equal(look.fill.edge, '1px');

    // 탭을 옮기면 알약이 그 자리로 미끄러져 간다(전이 클래스가 붙고, 끝나면 새 탭 위에 선다).
    await page.locator('#header-menu [data-header-tab="기록·살피기"]').click();
    const glided = await page.evaluate(() => new Promise(resolve => {
      const started = performance.now();
      const tick = () => {
        if (document.querySelector('#header-menu .nav-glass-pill.is-gliding')) return resolve(true);
        if (performance.now() - started > 800) return resolve(false);
        requestAnimationFrame(tick);
      };
      tick();
    }));
    assert.equal(glided, true, '탭 전환 때 알약이 미끄러지는 중간 상태가 있다');
    await page.waitForTimeout(700);
    assert.deepEqual(await page.evaluate(async () => {
      const {state} = await import('/js/shared/state.js');
      const nav = document.querySelector('#header-menu');
      const pill = nav.querySelector('.nav-glass-pill').getBoundingClientRect();
      const active = nav.querySelector('[aria-current="page"]').getBoundingClientRect();
      return {tab: state.tab, pillX: Math.round(pill.x), activeX: Math.round(active.x), pillW: Math.round(pill.width), activeW: Math.round(active.width)};
    }).then(r => [r.tab, r.pillX === r.activeX, r.pillW === r.activeW]), ['기록', true, true], '알약이 새 탭 위에 멈춘다');
    assert.equal(await page.locator('#header-menu .header-menu-tab.active').innerText(), '기록');
    // 빠르게 두 번 옮겨도 처음 자리로 돌아가지 않고 이어서 미끄러진다.
    await page.locator('#header-menu [data-header-tab="일정"]').click();
    await page.locator('#header-menu [data-header-tab="살림"]').click();
    await page.waitForTimeout(700);
    const twice = await page.evaluate(() => {
      const nav = document.querySelector('#header-menu');
      const pill = nav.querySelector('.nav-glass-pill').getBoundingClientRect();
      const active = nav.querySelector('[aria-current="page"]').getBoundingClientRect();
      return {gap: Math.round(Math.abs(pill.x - active.x)), text: nav.querySelector('[aria-current="page"]').textContent.trim()};
    });
    assert.equal(twice.text, '경제');
    assert(twice.gap <= 2, `연달아 옮겨도 알약이 선택 탭에 선다 (${twice.gap}px)`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '가로 넘침 없음');
    assert.deepEqual(errors, []);
    await page.close();
  }

  // ── 2. 모바일: 화면 아래 떠 있는 유리 캡슐과 알약, 320px까지 넘침 없음 ──
  for (const width of [760, 414, 390, 360, 320]) {
    const page = await browser.newPage({viewport: {width, height: 780}, isMobile: true, hasTouch: true});
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(12000);
    await openDemo(page);
    const bar = await page.evaluate(() => {
      const bar = document.querySelector('.mobile-tabbar');
      const r = bar.getBoundingClientRect(), s = getComputedStyle(bar);
      const pill = bar.querySelector('.nav-glass-pill');
      const pr = pill.getBoundingClientRect();
      const active = bar.querySelector('[aria-current="page"]'), ar = active.getBoundingClientRect();
      return {
        box: {left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, height: r.height},
        radius: s.borderRadius, background: s.backgroundColor, blur: s.backdropFilter || s.webkitBackdropFilter, position: s.position,
        pill: {x: pr.x, y: pr.y, width: pr.width, height: pr.height, opacity: getComputedStyle(pill).opacity},
        active: {x: ar.x, y: ar.y, width: ar.width, height: ar.height, text: active.textContent.trim()},
        labels: [...bar.querySelectorAll(':scope > button')].map(b => ({text: b.textContent.trim(), clipped: b.scrollWidth > b.clientWidth + 1, width: Math.round(b.getBoundingClientRect().width), right: Math.round(b.getBoundingClientRect().right)})),
        shellPad: parseFloat(getComputedStyle(document.querySelector('.shell')).paddingBottom),
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
      };
    });
    assert.equal(bar.position, 'fixed');
    assert(bar.box.left > 0 && bar.box.right > 0, `${width}: 탭 바가 화면 양옆에서 떠 있다 (${bar.box.left}/${bar.box.right})`);
    assert(bar.box.bottom > 0, `${width}: 탭 바가 화면 아래에서 살짝 떠 있다 (${bar.box.bottom}px)`);
    assert.equal(bar.radius, '9999px', `${width}: 탭 바는 캡슐 모양`);
    assert.match(bar.blur, /blur/, `${width}: 탭 바는 간유리`);
    assert(Math.abs(bar.pill.x - bar.active.x) <= 2 && Math.abs(bar.pill.width - bar.active.width) <= 2, `${width}: 알약이 선택 탭 위 (${bar.pill.x}/${bar.active.x})`);
    assert(Math.abs(bar.pill.y - bar.active.y) <= 2 && Math.abs(bar.pill.height - bar.active.height) <= 2, `${width}: 알약 높이가 선택 탭과 같다`);
    assert.equal(bar.pill.opacity, '1');
    assert.equal(bar.labels.length, 6);
    assert(bar.labels.every(l => !l.clipped), `${width}: 탭 이름이 잘리지 않는다 (${JSON.stringify(bar.labels.filter(l => l.clipped))})`);
    assert(bar.labels.at(-1).right <= width, `${width}: 탭 바가 화면 밖으로 나가지 않는다`);
    assert(bar.shellPad >= 84, `${width}: 본문 아래 여백이 탭 바 높이를 비켜 준다 (${bar.shellPad})`);
    assert.equal(bar.overflow, false, `${width}: 가로 넘침 없음`);
    // 탭을 누르면 알약이 따라 움직이고 활성 표시가 옮겨 간다.
    await page.locator('.mobile-tabbar [data-mobile-tab="설정"]').click();
    await page.locator('.settings-app-bar').waitFor();
    await page.waitForTimeout(650);
    const moved = await page.evaluate(() => {
      const bar = document.querySelector('.mobile-tabbar');
      const pill = bar.querySelector('.nav-glass-pill').getBoundingClientRect();
      const active = bar.querySelector('[aria-current="page"]').getBoundingClientRect();
      return {text: bar.querySelector('[aria-current="page"]').textContent.trim(), gap: Math.round(Math.abs(pill.x - active.x)), overflow: document.documentElement.scrollWidth > innerWidth + 1};
    });
    assert.equal(moved.text, '설정');
    assert(moved.gap <= 2, `${width}: 알약이 새 탭 위에 선다 (${moved.gap}px)`);
    assert.equal(moved.overflow, false, `${width}: 이동 뒤에도 가로 넘침 없음`);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // ── 3. 중간 너비: 햄버거를 열면 둥근 간유리 패널이 뜨고, 알약이 활성 항목을 감싼다 ──
  {
    const page = await browser.newPage({viewport: {width: 900, height: 900}});
    const errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(12000);
    await openDemo(page);
    await page.locator('#navigation-toggle').click();
    await page.waitForTimeout(250);
    const drawer = await page.evaluate(() => {
      const dialog = document.querySelector('#navigation-drawer');
      const r = dialog.getBoundingClientRect(), s = getComputedStyle(dialog);
      const pill = dialog.querySelector('.nav-glass-pill');
      const pr = pill.getBoundingClientRect();
      const active = dialog.querySelector('[aria-current="page"]'), ar = active.getBoundingClientRect();
      return {
        open: dialog.open,
        box: {left: r.left, top: r.top, width: r.width, height: r.height},
        radius: s.borderRadius, blur: s.backdropFilter || s.webkitBackdropFilter,
        pill: {x: pr.x, y: pr.y, width: pr.width, height: pr.height, opacity: getComputedStyle(pill).opacity},
        active: {x: ar.x, y: ar.y, width: ar.width, height: ar.height, text: active.textContent.trim()},
      };
    });
    assert.equal(drawer.open, true);
    assert(drawer.box.left >= 8 && drawer.box.top >= 8, '서랍이 화면 가장자리에서 떠 있다');
    assert(drawer.box.height < 900, '서랍은 화면 전체 높이를 채우지 않는 떠 있는 패널');
    assert(parseFloat(drawer.radius) >= 20, `서랍은 둥근 패널 (${drawer.radius})`);
    assert.match(drawer.blur, /blur/, '서랍은 간유리');
    assert(Math.abs(drawer.pill.x - drawer.active.x) <= 2 && Math.abs(drawer.pill.width - drawer.active.width) <= 6, `서랍 알약이 활성 항목을 감싼다 (${JSON.stringify({pill: drawer.pill, active: drawer.active})})`);
    assert(Math.abs(drawer.pill.y - drawer.active.y) <= 2);
    assert.equal(drawer.active.text, '오늘');
    // 항목을 고르면 그 탭으로 이동한다.
    await page.locator('#navigation-drawer .drawer-tabs').getByRole('button', {name: '준비하기', exact: true}).click();
    await page.locator('.calendar').waitFor();
    assert.equal(await page.evaluate(async () => (await import('/js/shared/state.js')).state.tab), '일정');
    assert.deepEqual(errors, []);
    await page.close();
  }

  // ── 4. 창 폭이 바뀌면 알약이 새 자리에 다시 앉는다(미끄러짐 없이) ──
  {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}});
    page.setDefaultTimeout(12000);
    await openDemo(page);
    await page.setViewportSize({width: 1100, height: 900});
    await page.waitForTimeout(300);
    const tracked = await page.evaluate(() => {
      const nav = document.querySelector('#header-menu');
      const pill = nav.querySelector('.nav-glass-pill').getBoundingClientRect();
      const active = nav.querySelector('[aria-current="page"]').getBoundingClientRect();
      return {gap: Math.round(Math.abs(pill.x - active.x)), widthGap: Math.round(Math.abs(pill.width - active.width)), gliding: !!nav.querySelector('.nav-glass-pill.is-gliding'), overflow: document.documentElement.scrollWidth > innerWidth + 1};
    });
    assert(tracked.gap <= 2 && tracked.widthGap <= 2, `폭이 바뀌어도 알약이 선택 탭을 따라간다 (${JSON.stringify(tracked)})`);
    assert.equal(tracked.gliding, false, '폭이 바뀔 때는 미끄러지지 않고 바로 앉는다');
    assert.equal(tracked.overflow, false, '1100px에서도 가로 넘침 없음');
    // 하단 탭 바로 넘어가는 경계에서도 알약이 숨고 나타난다.
    await page.setViewportSize({width: 760, height: 900});
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector('#header-menu .nav-glass-pill').classList.contains('is-visible')), false, '좁아지면 상단 알약은 숨는다');
    assert.equal(await page.evaluate(() => document.querySelector('.mobile-tabbar .nav-glass-pill').classList.contains('is-visible')), true, '하단 탭 바 알약이 나타난다');
    await page.close();
  }

  // ── 5. 움직임 줄이기 설정에서는 미끄러지지 않고 바로 놓인다 ──
  {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
    page.setDefaultTimeout(12000);
    await openDemo(page);
    await page.locator('#header-menu [data-header-tab="설정"]').click();
    const state = await page.evaluate(() => new Promise(resolve => {
      let gliding = false;
      const started = performance.now();
      const tick = () => {
        if (document.querySelector('#header-menu .nav-glass-pill.is-gliding')) gliding = true;
        if (performance.now() - started > 500) return resolve({gliding, transition: getComputedStyle(document.querySelector('#header-menu .nav-glass-pill')).transitionDuration});
        requestAnimationFrame(tick);
      };
      tick();
    }));
    assert.equal(state.gliding, false, '움직임 줄이기에서는 미끄러짐 클래스가 붙지 않는다');
    assert.equal(state.transition, '0s', '움직임 줄이기에서는 전이도 없다');
    await page.close();
  }
  console.log('PASS 리퀴드 글래스 캡슐·미끄러지는 알약: PC 상단 메뉴·중간 서랍·모바일 하단 탭 바(320~760px) 자리·이동·넘침·움직임 줄이기');
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
}
