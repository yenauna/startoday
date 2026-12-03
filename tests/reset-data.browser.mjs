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
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.woff2') ? 'font/woff2' : 'text/html');
    res.end(readFileSync(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox']});
  for (const width of [390, 1280]) {
    const page = await browser.newPage({viewport: {width, height: 900}, reducedMotion: 'reduce'});
    page.setDefaultTimeout(15000);
    const errors = [], dialogs = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto(base);
    await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
    await page.evaluate(async () => {
      const C = await import('/js/core.js'), {store, state} = await import('/js/shared/state.js');
      const d = C.initialDB();
      d.students = ['가온', '나래', '다온'].map((n, i) => ({id: 's' + i, no: i + 1, name: n}));
      d.settings[0].className = '지우기 시험반';
      d.records = [{id: 'r1', date: C.today(), kind: '칭찬', studentIds: ['s0'], text: '기록', areas: ['생활']}];
      d.assignments = [{id: 'a1', title: '과제', date: C.today(), repeat: {type: 'none'}, target: 'all', statArea: '과제'}];
      d.notices = [{id: 'notice:' + C.today(), date: C.today(), lifeText: '알림', extraMemo: '', renderedText: '알림', updatedAt: C.now(), todayItems: [], futureItems: []}];
      d.bank_deposits = [{id: '11111111-1111-4111-8111-111111111111', studentId: 's0', principal: 10, weeks: 2, ratePercent: 0, interest: 0, paidInterest: 0, createdAt: C.now(), maturesAt: C.now(), status: 'active'}];
      d.song_requests = [{id: '22222222-2222-4222-8222-222222222222', studentId: 's0', trackId: '1', title: '노래', artist: '가수', songKey: 'k', status: 'pending', date: C.today(), createdAt: C.now()}];
      d.meeting_topics = [{id: '33333333-3333-4333-8333-333333333333', title: '안건', status: 'closed'}];
      store.db = d; state.date = C.today();
      localStorage.setItem('startoday-demo-v1', JSON.stringify(d));
      (await import('/js/app.js')).navigate('설정');
    });
    const getDb = () => page.evaluate(async () => (await import('/js/shared/state.js')).store.db);
    // 1) 설정 > 데이터 백업 안에 위험 버튼이 있고, 다른 설정 화면에는 없다.
    await page.locator('[data-settings-tab="데이터 백업"]').click();
    const panel = page.locator('[data-settings-category="데이터 백업"]');
    await panel.waitFor();
    const wipe = panel.getByRole('button', {name: '자료 모두 지우기', exact: true});
    assert.equal(await wipe.count(), 1, `데이터 백업에 자료 모두 지우기 버튼이 없다(${width}px)`);
    assert(await wipe.isVisible(), `자료 모두 지우기 버튼이 보이지 않는다(${width}px)`);
    const style = await wipe.evaluate(e => ({cls: e.className, color: getComputedStyle(e).color, bg: getComputedStyle(e).backgroundColor}));
    assert(style.cls.split(/\s+/).includes('danger'), `위험 버튼 클래스가 없다(${width}px: ${style.cls})`);
    const danger = await page.evaluate(() => { const probe = document.createElement('span'); probe.className = 'danger'; document.body.append(probe); const cs = getComputedStyle(probe); const out = {color: cs.color, bg: cs.backgroundColor}; probe.remove(); return out; });
    assert.equal(style.color, danger.color, `위험 글자 색이 아니다(${width}px: ${style.color})`);
    assert.equal(style.bg, danger.bg, `위험 배경 색이 아니다(${width}px: ${style.bg})`);
    const box = await wipe.boundingBox();
    assert(box && box.height >= 30 && box.height <= 44, `버튼 높이 규격 밖(${width}px: ${box?.height})`);
    await page.locator('[data-settings-tab="학생 명단"]').click();
    assert.equal(await wipe.isVisible(), false, '다른 설정 화면에서도 버튼이 보인다');
    await page.locator('[data-settings-tab="데이터 백업"]').click();
    // 2) 확인 창: 안내 문구와 확인 입력이 있고, 한 번 눌렀다고 지워지지 않는다.
    await wipe.click();
    const dialog = page.locator('#modal');
    await dialog.waitFor();
    const text = await dialog.innerText();
    assert(text.includes('되돌릴 수 없습니다'), '확인 창에 되돌릴 수 없다는 안내가 없다');
    assert(text.includes('학생 명단(비밀번호 포함)은 유지'), '확인 창에 학생 명단 유지 안내가 없다: ' + text.replace(/\s+/g, ' ').slice(0, 160));
    assert(text.includes('남기는 것: 학생 3명'), '확인 창에 남는 학생 수가 없다');
    assert(text.includes('학급 설정'), '확인 창에 남기는 자료 안내가 없다');
    assert.equal(await dialog.locator('input[name="clearConfirm"]').count(), 1, '확인 입력 칸이 없다');
    await dialog.locator('input[name="clearConfirm"]').fill('지우기 아님');
    await dialog.getByRole('button', {name: '자료 모두 지우기', exact: true}).click();
    await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('정확히 입력'));
    assert.equal((await getDb()).students.length, 3, '확인 문구가 틀렸는데 자료가 지워졌다');
    assert.equal(await dialog.count(), 1, '오류가 나면 확인 창이 남아 있어야 한다');
    // 3) 확인 문구를 넣고 실행하면 자료만 지우고 학급 설정은 남는다.
    await dialog.locator('input[name="clearConfirm"]').fill('지우기');
    await dialog.getByRole('button', {name: '자료 모두 지우기', exact: true}).click();
    await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('모두 지웠습니다'));
    assert.equal(await page.locator('#modal[open]').count(), 0, '지운 뒤 확인 창이 닫히지 않았다');
    const db = await getDb();
    assert.equal(db.students.length, 3, '학생 명단이 지워졌다');
    assert.deepEqual(db.students.map(s => s.name), ['가온', '나래', '다온'], '학생 이름이 바뀌었다');
    assert.equal(db.records.length, 0, '기록이 남아 있다');
    assert.equal(db.assignments.length, 0, '과제가 남아 있다');
    assert.equal(db.notices.length, 0, '알림장이 남아 있다');
    assert.equal(db.bank_deposits.length, 0, '예금이 남아 있다');
    assert.equal(db.song_requests.length, 0, '신청곡이 남아 있다');
    assert.equal(db.meeting_topics.length, 0, '학급회의가 남아 있다');
    assert.equal(db.settings[0].className, '지우기 시험반', '학급 설정이 사라졌다');
    assert.equal(db.areas.length, 6, '분야가 사라졌다');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('startoday-demo-v1')));
    assert.equal(stored.students.length, 3, '브라우저 저장소에서 학생 명단이 사라졌다');
    assert.equal(stored.settings[0].className, '지우기 시험반');
    // 4) 지운 뒤에도 화면이 정상으로 그려진다(설정·대시보드·학생 화면).
    assert(text.trim().length > 0);
    assert(await panel.isVisible(), '지운 뒤 설정 화면이 그려지지 않았다');
    assert.equal(await page.locator('[data-settings-category="데이터 백업"]').count(), 1);
    await page.evaluate(async () => (await import('/js/app.js')).navigate('대시보드'));
    await page.waitForTimeout(250);
    const main = await page.locator('main').innerText();
    assert(main.length > 20, '대시보드가 비어 있다');
    await page.evaluate(async () => (await import('/js/app.js')).navigate('설정'));
    await page.locator('[data-settings-tab="학생 명단"]').click();
    const roster = await page.locator('[data-settings-category="학생 명단"]').innerText();
    assert(roster.includes('가온') && roster.includes('나래') && roster.includes('다온'), '지운 뒤 학생 명단이 남아 있지 않다');
    assert.deepEqual(errors, [], '페이지 오류: ' + errors.join(' / '));
    assert.deepEqual(dialogs, [], '예상하지 않은 확인 대화상자: ' + dialogs.join(' / '));
    await page.close();
  }
  console.log('PASS: 자료 모두 지우기 — 설정>데이터 백업 버튼·위험 색·확인 창(오입력 차단)·기록 전체 삭제·학생 명단/설정 유지·지운 뒤 화면 렌더');
} finally {
  await browser?.close();
  server.close();
}
