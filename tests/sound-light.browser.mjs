// 소리신호등(소음·발표 버전)과 설정의 '우리 반 노래 신청 사용' 토글을 실제 화면에서 확인한다.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync, writeFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/config.js') { response.setHeader('Content-Type', 'text/javascript'); response.end('window.STARTODAY_CONFIG={};'); return; }
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { response.statusCode = 403; response.end(); return; }
  try {
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : 'text/html');
    response.end(readFileSync(file));
  } catch { response.statusCode = 404; response.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
// 마이크 대신 쓸 440Hz 사인 파형(약 -16dBFS)을 담은 WAV 파일을 하나 만든다.
const audioDir = mkdtempSync(path.join(tmpdir(), 'sound-light-'));
const wav = path.join(audioDir, 'tone.wav');
{
  const rate = 44100, seconds = 20, samples = rate * seconds, data = Buffer.alloc(samples * 2 + 44);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVE', 8);
  data.write('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(data.length - 44, 40);
  for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / rate) * 0.16 * 32767), 44 + i * 2);
  writeFileSync(wav, data);
}
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`]
  });
  const context = await browser.newContext({viewport: {width: 1440, height: 1000}, reducedMotion: 'reduce', permissions: ['microphone']});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(20000);
  // 설정 저장처럼 모듈을 불러와야 하는 조건은 waitForFunction의 약속 반환을 기다리지 않으므로 직접 돌려 확인한다.
  async function until(check, label, timeout = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await check()) return;
      await page.waitForTimeout(100);
    }
    throw new Error(`시간 안에 ${label}이(가) 되지 않았습니다.`);
  }
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
  await page.locator('#header-menu [data-header-tab=대시보드]').waitFor();

  // ── 설정: '우리 반 노래 신청 사용' 체크박스 ──────────────────────────────
  await page.locator('#header-menu [data-header-tab=설정]').click();
  await page.locator('[data-settings-tab="화면·경제 단위"]').click();
  const box = page.locator('#settings-form [name=songRequestsEnabled]');
  await box.waitFor();
  assert.equal(await box.isChecked(), true, '기본값은 켜짐');
  const label = await page.locator('#settings-form label', {hasText: '우리 반 노래 신청 사용'}).first().evaluate(e => e.closest('[data-settings-category]')?.querySelector('h3')?.textContent);
  assert.equal(label, '학생 화면', '학생 화면 섹션 안에 있어야 한다');
  assert.equal(await page.locator('#settings-form [name=studentPraisePeriod]').count(), 1, '칭찬 편지함 노출 기간 아래에 둔다');
  // 끄면 바로 저장된다.
  await box.uncheck();
  await until(() => page.evaluate(async () => (await import('/js/shared/state.js')).store.db.settings[0].songRequestsEnabled === false), '설정 저장');
  // 대기 중인 신청곡이 있어도 끈 동안은 대시보드 칩에 나오지 않는다.
  await page.evaluate(async () => {
    const C = await import('/js/core.js'), {store} = await import('/js/shared/state.js');
    store.db.song_requests = [{id: 'song-check', studentId: store.db.students[0].id, trackId: '1', title: '밤편지', artist: '아이유', songKey: '밤편지|아이유', status: 'pending', date: C.today(), createdAt: C.now()}];
    localStorage.setItem('startoday-demo-v1', JSON.stringify(store.db));
  });
  await page.locator('#header-menu [data-header-tab=대시보드]').click();
  await page.locator('.student').first().waitFor();
  assert.equal(await page.locator('.dashboard-pending').count(), 0, '끈 학급은 처리 대기 알림에서 노래 신청을 뺀다');
  // 교사 우리 반 서브메뉴에서도 사라지고, 그 주소로 들어와도 첫 구역으로 간다.
  await page.evaluate(async () => (await import('/js/app.js')).navigate('우리 반/노래 신청'));
  await page.locator('.teacher-square').waitFor();
  assert.equal(await page.locator('.teacher-square [data-square-tab=songs]').count(), 0, '교사 우리 반 서브메뉴에서 숨김');
  assert.equal(await page.locator('.teacher-square').getAttribute('data-square-section'), 'votes', '끈 구역 주소는 첫 구역으로');
  assert.equal(await page.evaluate(() => location.hash), '#%EA%B4%91%EC%9E%A5', '주소도 첫 구역으로 정리');
  // 학생 화면 우리 반에서도 사라진다.
  await page.evaluate(async () => {
    const {store, state} = await import('/js/shared/state.js');
    state.impersonatingStudentId = store.db.students[0].id;
    state.viewMode = 'student';
    (await import('/js/app.js')).navigate('오늘');
    (await import('/js/app.js')).render();
  });
  await page.getByRole('button', {name: '우리 반', exact: true}).click();
  await page.locator('.student-square').waitFor();
  assert.equal(await page.locator('.student-square [data-square-tab=songs]').count(), 0, '학생 광장 구역에서 숨김');
  assert.deepEqual(await page.locator('.student-square [data-square-tab]').evaluateAll(es => es.map(e => e.textContent.trim())), ['투표', '책방', '회의록', '학급 헌법', '칭찬·신고', '설문']);
  // 다시 켜면 그대로 돌아오고, 끄는 동안 신청 기록은 남아 있었다.
  await page.evaluate(async () => {
    const {store, state} = await import('/js/shared/state.js');
    state.impersonatingStudentId = null;
    state.viewMode = 'teacher';
    store.db.settings[0].songRequestsEnabled = true;
    localStorage.setItem('startoday-demo-v1', JSON.stringify(store.db));
    (await import('/js/app.js')).navigate('설정');
    (await import('/js/app.js')).render();
  });
  assert.equal(await page.locator('#settings-form [name=songRequestsEnabled]').isChecked(), true);
  assert.equal(await page.evaluate(async () => (await import('/js/shared/state.js')).store.db.song_requests.length), 1, '신청 기록은 지우지 않는다');
  await page.evaluate(async () => (await import('/js/app.js')).navigate('오늘'));
  await page.locator('.dashboard-pending').getByRole('button', {name: /노래 신청/}).waitFor();
  await page.evaluate(async () => (await import('/js/app.js')).navigate('우리 반'));
  await page.locator('.teacher-square [data-square-tab=songs]').waitFor();
  await page.locator('.teacher-square [data-square-tab=songs]').click();
  assert.ok((await page.locator('.teacher-square').textContent()).includes('밤편지'), '다시 켜면 신청곡이 그대로 보인다');

  // ── 수업도구: 소리신호등 ─────────────────────────────────────────────
  await page.evaluate(async () => (await import('/js/app.js')).navigate('수업도구'));
  const add = page.getByRole('button', {name: '소리신호등', exact: true});
  await add.click();
  const widget = page.locator('[data-tool-type=soundLight]');
  await widget.waitFor();
  const lamps = widget.locator('.tool-sound-lamp');
  assert.equal(await lamps.count(), 3, '램프는 세 개');
  assert.equal(await widget.locator('.tool-sound-lamp.is-on').count(), 1, '처음에는 한 램프만 켜짐');
  assert.equal(await widget.locator('.tool-sound-lamp.is-on').getAttribute('data-lamp'), 'green');
  assert.equal((await widget.locator('.tool-sound-state').textContent()).trim(), '조용해요');
  assert.equal(await widget.locator('.tool-sound-modes .choice-chip').count(), 2, '소음/발표 버전 칩 두 개');
  // 발표 버전으로 바꾸면 소리가 없을 때 빨간불 쪽이다.
  await widget.getByRole('button', {name: '발표 버전', exact: true}).click();
  assert.equal((await widget.locator('.tool-sound-state').textContent()).trim(), '목소리가 작아요');
  assert.equal(await widget.locator('.tool-sound-lamp.is-on').getAttribute('data-lamp'), 'red');
  assert.equal(await widget.getByRole('button', {name: '발표 버전', exact: true}).getAttribute('aria-pressed'), 'true');
  // 민감도를 올리면 기준선이 왼쪽으로 간다.
  const markBefore = await widget.locator('.tool-sound-gauge-mark').evaluate(e => parseFloat(e.style.left));
  await widget.locator('[aria-label="기준 민감도"]').fill('10');
  await widget.locator('[aria-label="기준 민감도"]').dispatchEvent('input');
  const markAfter = await widget.locator('.tool-sound-gauge-mark').evaluate(e => parseFloat(e.style.left));
  assert.ok(markAfter < markBefore, `기준선 ${markBefore}% → ${markAfter}%`);
  // 마이크를 켜면 음량이 올라가고 발표 버전은 초록불이 된다.
  await page.evaluate(() => {
    const media = navigator.mediaDevices, original = media.getUserMedia.bind(media);
    media.getUserMedia = async constraints => { const stream = await original(constraints); window.__soundStream = stream; return stream; };
  });
  await widget.getByRole('button', {name: '마이크 시작', exact: true}).click();
  await page.waitForFunction(() => {
    const stage = document.querySelector('[data-tool-type=soundLight] .tool-sound-stage');
    return stage && parseFloat(document.querySelector('[data-tool-type=soundLight] .tool-sound-gauge-fill').style.width) > 5;
  }, null, {timeout: 15000});
  assert.equal(await widget.getByRole('button', {name: '마이크 정지', exact: true}).getAttribute('aria-pressed'), 'true');
  assert.equal(await widget.locator('.tool-sound-lamp.is-on').getAttribute('data-lamp'), 'green', '큰 소리는 발표 버전에서 초록불');
  await widget.getByRole('button', {name: '소음 버전', exact: true}).click();
  assert.equal(await widget.locator('.tool-sound-lamp.is-on').getAttribute('data-lamp'), 'red', '같은 소리는 소음 버전에서 빨간불');
  // 창을 닫으면 마이크도 바로 끊긴다.
  await widget.locator('.tools-window-close').click();
  await page.waitForFunction(() => !document.querySelector('[data-tool-type=soundLight]'));
  assert.deepEqual(await page.evaluate(() => (window.__soundStream?.getTracks() || []).map(track => track.readyState)), ['ended'], '창을 닫으면 마이크 스트림이 끝난다');
  // 다른 화면으로 옮겨도 마이크가 멈춘다.
  await page.getByRole('button', {name: '소리신호등', exact: true}).click();
  await widget.waitFor();
  await widget.getByRole('button', {name: '마이크 시작', exact: true}).click();
  await page.waitForFunction(() => document.querySelector('[data-tool-type=soundLight] .tool-sound-toggle')?.textContent === '마이크 정지');
  await page.evaluate(async () => (await import('/js/app.js')).navigate('오늘'));
  await page.waitForFunction(() => !document.querySelector('[data-tool-type=soundLight]'));
  assert.deepEqual(await page.evaluate(() => (window.__soundStream?.getTracks() || []).map(track => track.readyState)), ['ended'], '탭 이동 시 마이크 스트림이 끝난다');
  // 돌아오면 마이크는 꺼진 채로 다시 열린다.
  await page.evaluate(async () => (await import('/js/app.js')).navigate('수업도구'));
  await widget.waitFor();
  assert.equal(await widget.getByRole('button', {name: '마이크 시작', exact: true}).count(), 1);
  // 8개 폭에서 캡슐·램프·게이지·버튼이 넘치거나 겹치지 않는다.
  for (const width of [320, 375, 414, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({width, height: width >= 1024 ? 900 : 800});
    await page.waitForTimeout(120);
    const issues = await widget.evaluate(el => {
      const problems = [];
      const stage = el.querySelector('.tool-sound-stage');
      for (const node of [el, stage, el.querySelector('.tool-sound-capsule'), el.querySelector('.tool-sound-controls'), el.querySelector('.tool-sound-modes')]) {
        if (node.scrollWidth > node.clientWidth + 1) problems.push({node: node.className, scroll: node.scrollWidth, client: node.clientWidth});
      }
      const box = stage.getBoundingClientRect();
      for (const lamp of el.querySelectorAll('.tool-sound-lamp')) {
        const rect = lamp.getBoundingClientRect();
        if (rect.left < box.left - 1 || rect.right > box.right + 1) problems.push({lamp: lamp.dataset.lamp, outside: true});
        if (rect.width < 24) problems.push({lamp: lamp.dataset.lamp, small: rect.width});
      }
      for (const button of el.querySelectorAll('button')) {
        if (button.matches('.ui-icon-button,.icon-button,.economy-icon-button')) continue;
        const radius = getComputedStyle(button).borderRadius;
        if (radius !== '10px') problems.push({button: button.textContent.trim(), radius});
      }
      for (const group of [el.querySelector('.tool-sound-controls'), el.querySelector('.tool-sound-modes')]) {
        const children = [...group.children].filter(child => child.getClientRects().length);
        for (let i = 0; i < children.length; i++) for (let j = i + 1; j < children.length; j++) {
          const a = children[i].getBoundingClientRect(), b = children[j].getBoundingClientRect();
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) problems.push({overlap: group.className});
        }
      }
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push({pageOverflow: document.documentElement.scrollWidth});
      return problems;
    });
    assert.deepEqual(issues, [], `${width}px 소리신호등 배치`);
  }
  await page.setViewportSize({width: 1440, height: 1000});
  await page.waitForTimeout(120);
  // 권한이 거부되면 안내 문구를 남기고 크래시하지 않는다.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { const error = new Error('denied'); error.name = 'NotAllowedError'; throw error; };
  });
  await widget.getByRole('button', {name: '마이크 시작', exact: true}).click();
  await page.waitForFunction(() => /마이크 권한/.test(document.querySelector('[data-tool-type=soundLight] .tools-status')?.textContent || ''));
  assert.equal(await widget.getByRole('button', {name: '마이크 시작', exact: true}).count(), 1, '거부 뒤에도 시작 버튼은 그대로');
  assert.deepEqual(errors, []);
  console.log('PASS: 소리신호등(소음·발표) 램프·기준 민감도·마이크 시작/정지·창 닫기/탭 이동 시 정지와 설정의 노래 신청 토글(교사·학생·대기 칩)이 기대대로 동작한다');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
