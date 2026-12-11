// 2026-12-11 추가 개선 10건 중 브라우저에서 눈으로 확인해야 하는 것들.
// 데모(체험) 모드에서 서버 없이 돈다. 실행: node tests/ux-polish-9.browser.mjs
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
  if (pathname === '/config.js') {res.setHeader('Content-Type', 'text/javascript');res.end('window.STARTODAY_CONFIG={};');return;}
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) {res.writeHead(403).end();return;}
  try {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html');
    res.end(readFileSync(file));
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
const shots = [];
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox']});
  const page = await browser.newPage({viewport: {width: 1280, height: 900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.goto(base);
  await page.getByRole('button', {name: '가상 명단으로 먼저 살펴보기', exact: true}).click();
  await page.locator('.students').first().waitFor();
  const go = route => page.evaluate(async value => (await import('/js/app.js')).navigate(value), route);

  // 2) 교사 대시보드 학생 카드: 이름 → 별 → ⋯ 순서.
  const order = await page.locator('.student').first().evaluate(card => [...card.querySelector('.student-head').children].map(node => node.className || node.tagName));
  assert.match(String(order.at(-1)), /student-detail-open/, '⋯가 카드 오른쪽 끝: ' + order.join('|'));
  assert.match(String(order[1]), /score/, '별이 이름 바로 뒤: ' + order.join('|'));
  shots.push('/workspace/scratch/ux9-dashboard.png');await page.screenshot({path: '/workspace/scratch/ux9-dashboard.png'});

  // 3) 대기 알림 칩은 바로 처리 화면으로 간다(우리 반 요약을 거치지 않음).
  await page.evaluate(async () => {
    const C = await import('/js/core.js'), {store} = await import('/js/shared/state.js');
    const d = structuredClone(store.db);
    d.praise_requests = [{id: 'pr1', studentId: d.students[0].id, targetId: d.students[1].id, text: '친구를 도와줬어요', areas: [], date: C.today(), status: 'pending', createdAt: C.now()}];
    d.assignments = [{id: 'm1', title: '우리 동네 자랑하기', date: C.today(), repeat: {type: 'none'}, target: 'all', submissionMode: 'text', isQuest: false, createdAt: C.now()}];
    d.assignmentStates = [{id: C.stateId('m1', C.today(), d.students[0].id), assignmentId: 'm1', date: C.today(), studentId: d.students[0].id, status: '진행중', submission: {text: '공원이 좋아요', link: ''}, submissionStatus: 'submitted', submittedAt: C.now()}];
    store.db = d; localStorage.setItem('startoday-demo-v1', JSON.stringify(d));
    (await import('/js/app.js')).render();
  });
  const chipLabels = await page.locator('.dashboard-pending .pending-review-chip').evaluateAll(nodes => nodes.map(node => node.textContent.trim()));
  assert(chipLabels.some(label => label.includes('칭찬요청')), chipLabels.join('|'));
  assert(chipLabels.some(label => label.includes('과제 검토')), chipLabels.join('|'));
  assert(!chipLabels.some(label => label.includes('노래')), '노래 신청은 대기 알림에서 빠진다: ' + chipLabels.join('|'));
  await page.locator('.dashboard-pending .pending-review-chip').filter({hasText: '칭찬요청'}).click();
  await page.locator('[data-praise-pane]').first().waitFor();
  assert((await page.evaluate(async () => (await import('/js/shared/state.js')).state.recordsSection)) === '칭찬·신고');
  assert.match(await page.locator('.teacher-section-tabs button.active').innerText(), /^칭찬·신고/);
  shots.push('/workspace/scratch/ux9-praise-inline.png');await page.screenshot({path: '/workspace/scratch/ux9-praise-inline.png'});
  await go('오늘');

  // 4) 노래 신청: 설정된 교시 시간이 지금을 덮으면 학생 화면에서 잠긴다.
  const songState = await page.evaluate(async () => {
    const C = await import('/js/core.js'), S = await import('/js/songs.js');
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const minutes = now.getHours() * 60 + now.getMinutes();
    const fmt = value => pad(Math.floor(value / 60) % 24) + ':' + pad(value % 60);
    const times = Array.from({length: 6}, (_, i) => `${fmt(minutes - 5 + i * 10)}–${fmt(minutes + 5 + i * 10)}`);
    const inClass = S.songRequestWindow({periodTimes: times, academicCalendar: {holidays: []}}, now);
    const free = S.songRequestWindow({periodTimes: times.map(() => '03:00–03:10'), academicCalendar: {holidays: []}}, now);
    return {inClass, free, today: C.today(), weekday: C.weekday(C.today())};
  });
  if (songState.weekday >= 1 && songState.weekday <= 5) {
    assert.equal(songState.inClass.open, false, JSON.stringify(songState));
    assert.match(songState.inClass.reason, /수업 시간/);
  }
  assert.equal(songState.free.open, true);

  // 7) 자산 관리: 이름+포인트 한 줄, 작은 돈/물건 버튼.
  await go('살림');
  await page.locator('.economy-assets').waitFor();
  const assetRow = await page.locator('.economy-assets-table tbody tr').first().evaluate(row => ({
    cells: row.children.length,
    text: row.innerText.replace(/\s+/g, ' ').trim(),
    buttons: [...row.querySelectorAll('.economy-asset-actions button')].map(button => Math.round(button.getBoundingClientRect().height))
  }));
  assert.equal(assetRow.cells, 2, JSON.stringify(assetRow));
  assert(!assetRow.text.includes('보유 물건'), assetRow.text);
  assert(assetRow.buttons.every(height => height <= 34), JSON.stringify(assetRow));
  await page.locator('.economy-subtabs button').filter({hasText: '상점 관리'}).click();
  await page.locator('.economy-shop-grid .economy-item').first().waitFor();
  const shopHeights = await page.locator('.economy-shop-grid .economy-item:not(.group-buy-card)').evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().height)));
  assert(Math.max(...shopHeights) <= 185, '상점 카드가 길쭉하지 않다: ' + shopHeights.join(','));
  shots.push('/workspace/scratch/ux9-economy.png');await page.screenshot({path: '/workspace/scratch/ux9-economy.png'});

  // 8) 학생 화면: 오늘 = 일정·할 일·다가오는 과제·책장·칭찬 / 할 일 = 도전 먼저.
  await page.evaluate(async () => {
    const C = await import('/js/core.js'), {store} = await import('/js/shared/state.js');
    const d = structuredClone(store.db);
    d.assignments = [{id: 'soon', title: '내일 낼 숙제', date: C.addDays(C.today(), 1), repeat: {type: 'none'}, target: 'all', submissionMode: 'check', createdAt: C.now()},
      {id: 'quest', title: '줄넘기 도전', date: C.today(), repeat: {type: 'none'}, target: 'all', isQuest: true, questGoal: 5, questTitle: '줄넘기 달인', createdAt: C.now()}];
    d.timetables = [{id: `${C.today()}-1`, date: C.today(), period: 1, subjectCode: '국어', memo: '', updatedAt: C.now()}];
    store.db = d; localStorage.setItem('startoday-demo-v1', JSON.stringify(d));
    (await import('/js/tabs/student-view.js')).previewStudent(d.students[0].id);
  });
  await page.locator('.student-dashboard').waitFor();
  const home = await page.locator('.student-dashboard').innerText();
  for (const text of ['오늘의 일정', '오늘 할 일', '매일 챙기기', '다가오는 과제', '내 책방', '칭찬 편지함']) assert(home.includes(text), text + ' / ' + home.slice(0, 200));
  await page.locator('.student-home-topbar .economy-subtabs button').filter({hasText: '할 일'}).click();
  const tasks = await page.locator('.student-tasks-page').innerText();
  assert.equal(await page.locator('.student-tasks-page > section').first().evaluate(node => node.classList.contains('student-long-assignments')), true, '도전이 맨 위');
  assert(!tasks.includes('오늘의 일정'), '할 일 탭에는 시간표 카드를 두지 않는다');
  shots.push('/workspace/scratch/ux9-student-tasks.png');await page.screenshot({path: '/workspace/scratch/ux9-student-tasks.png'});
  // 상점 미리보기 무대: 미리보기 중에도 세로 높이가 충분해 잘리지 않는다.
  await page.locator('.student-home-topbar .economy-subtabs button').filter({hasText: '모으기'}).click();
  await page.locator('.village-economy-tabs button').filter({hasText: '내 옷장'}).click();
  await page.locator('.student-shop-open').click();
  await page.locator('.avatar-item').first().waitFor();
  const toggle = page.locator('.student-preview-toggle').first();
  if (await toggle.count()) {
    await toggle.click();
    await page.waitForSelector('.student-avatar-stage[data-preview-item]');
    const stage = await page.locator('.student-avatar-stage[data-preview-item]').evaluate(node => {
      const box = node.getBoundingClientRect(), image = node.querySelector('.student-profile-image').getBoundingClientRect();
      return {height: Math.round(box.height), imageTop: Math.round(image.top), imageBottom: Math.round(image.bottom), boxTop: Math.round(box.top), boxBottom: Math.round(box.bottom)};
    });
    assert(stage.height >= 240, JSON.stringify(stage));
    assert(stage.imageTop >= stage.boxTop - 2 && stage.imageBottom <= stage.boxBottom + 2, '캐릭터가 무대 위아래로 잘리지 않는다: ' + JSON.stringify(stage));
    shots.push('/workspace/scratch/ux9-avatar-preview.png');await page.screenshot({path: '/workspace/scratch/ux9-avatar-preview.png'});
  }
  await page.getByRole('button', {name: '교사 화면으로 돌아가기', exact: true}).click();

  // 6) 담벼락: 사진 첨부(체험 모드 data URL)와 댓글이 글 카드에 보이고, 댓글을 남길 수 있다.
  await page.evaluate(async () => {
    const C = await import('/js/core.js'), {store, state} = await import('/js/shared/state.js');
    const d = structuredClone(store.db);
    d.resource_posts = [{id: 'post-1', title: '수업 사진', body: '오늘 활동 사진입니다', links: [], boardId: 'main', pinned: false, authorId: null, comments: [], attachments: [{id: 'f1', kind: 'image', name: '활동.jpg', size: 1024, type: 'image/jpeg', url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#cfe3f7"/></svg>')}], createdAt: C.now(), updatedAt: C.now(), version: 1}];
    store.db = d; localStorage.setItem('startoday-demo-v1', JSON.stringify(d));
    state.viewMode = 'teacher';
    (await import('/js/app.js')).navigate('우리 반/자료실');
  });
  await page.locator('.resource-board-card').first().waitFor();
  await page.locator('.resource-board-open').first().click();
  await page.locator('.resource-card').first().waitFor();
  assert.equal(await page.locator('.resource-image img').count(), 1);
  await page.locator('.resource-comment-form input').fill('사진 잘 봤어요');
  await page.locator('.resource-comment-form button').click();
  await page.locator('.resource-comment').first().waitFor();
  assert.match(await page.locator('.resource-comment-list').innerText(), /사진 잘 봤어요/);
  shots.push('/workspace/scratch/ux9-resources.png');await page.screenshot({path: '/workspace/scratch/ux9-resources.png'});

  // 10) 길게 눌러 지우기: 버튼 크기는 그대로, 테두리 링이 차오른다.
  await page.evaluate(async () => {
    const C = await import('/js/core.js'), {store, state} = await import('/js/shared/state.js');
    const d = structuredClone(store.db);
    d.records = [{id: 'rec-hold', studentIds: [d.students[0].id], date: C.today(), kind: '칭찬', text: '길게 눌러 지우기 확인', areas: [], createdAt: C.now()}];
    store.db = d; localStorage.setItem('startoday-demo-v1', JSON.stringify(d));
    state.tab = '기록·살피기'; state.recordsSection = '전체 기록';
    (await import('/js/app.js')).render();
  });
  const hold = page.locator('[data-record-id="rec-hold"] .hold-delete');
  await hold.waitFor();
  const before = await hold.boundingBox();
  await hold.dispatchEvent('pointerdown', {button: 0, pointerId: 11, isPrimary: true, pointerType: 'touch'});
  await page.waitForTimeout(500);
  const holding = await hold.evaluate(node => {
    const bar = node.querySelector('.hold-ring-bar'), box = node.getBoundingClientRect();
    return {offset: Number(bar?.style.strokeDashoffset), transform: getComputedStyle(node).transform, width: Math.round(box.width), height: Math.round(box.height), radius: getComputedStyle(node).borderRadius};
  });
  assert(holding.offset > 0 && holding.offset < 1, 'press paints the ring: ' + JSON.stringify(holding));
  assert.equal(holding.transform, 'none', '버튼이 커지거나 흔들리지 않는다');
  assert.equal(holding.width, Math.round(before.width));
  assert.equal(holding.height, Math.round(before.height));
  shots.push('/workspace/scratch/ux9-hold-ring.png');await hold.screenshot({path: '/workspace/scratch/ux9-hold-ring.png'});
  await hold.dispatchEvent('pointerup', {pointerId: 11});
  await page.waitForTimeout(600);
  assert.equal(await hold.evaluate(node => Number(node.querySelector('.hold-ring-bar')?.style.strokeDashoffset)), 1, '손을 떼면 링이 0으로 돌아간다');
  assert.equal(await page.locator('[data-record-id="rec-hold"]').count(), 1, '짧은 누름은 지우지 않는다');

  // 모달 확인 버튼(길게 눌러 지우기)도 크기가 고정된 링을 쓴다.
  await page.evaluate(async () => (await import('/js/tabs/settings.js')).settingsView());
  await go('설정');
  const clearButton = page.locator('.hold-confirm').first();
  if (await clearButton.count()) {
    const box = await clearButton.boundingBox();
    await clearButton.dispatchEvent('pointerdown', {button: 0, pointerId: 12, isPrimary: true});
    await page.waitForTimeout(500);
    const modalRing = await clearButton.evaluate(node => ({offset: Number(node.querySelector('.hold-ring-bar')?.style.strokeDashoffset), width: Math.round(node.getBoundingClientRect().width)}));
    assert(modalRing.offset > 0 && modalRing.offset < 1, JSON.stringify(modalRing));
    assert.equal(modalRing.width, Math.round(box.width));
    await clearButton.dispatchEvent('pointerup', {pointerId: 12});
  }
  assert.deepEqual(errors, []);
  console.log('PASS ux-polish-9 browser: 카드 순서·대기 칩 연결·노래 시간 잠금·자산/상점 컴팩트·학생 탭 재정리·미리보기 무대·담벼락 사진/댓글·테두리 링');
  console.log(shots.join('\n'));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
