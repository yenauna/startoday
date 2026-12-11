import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { Store } from '../js/store.js';
test('새 체험 시드는 루틴 2종·과제 9종(장기과제 2종·미션 1종 포함)·상점 7종 및 무한 재고 제공', () => {
  const d = C.demoDB();
  assert.deepEqual(d.routines.map(r => r.title), ['우유 마시기', '점심 양치하기']);
  assert.equal(d.assignments.length, 9);
  assert.equal(d.assignments.filter(a => a.isQuest).length, 2);
  assert.equal(d.shop_items.length, 7);
  assert.equal(d.shop_items.find(i => i.name === '5분 자유시간권').stock, null);
  assert.deepEqual(d.students.slice(0, 3).map(s => s.name), ['가온', '나래', '다온']);
  assert.equal(C.validateBackup({
    app: 'startoday',
    version: 1,
    data: d
  }).shop_items.length, 7);
});
test('최근 3주 분산 예시 기록 및 첫 3명 각 영역 15회 칭찬 해금', () => {
  const d = C.demoDB(),
    date = C.today();
  assert.ok(new Set(d.records.map(r => r.date)).size >= 7);
  assert.ok(d.records.every(r => r.date >= C.addDays(date, -20) && r.date <= date));
  for (const [i, area] of ['학습', '관계', '도전'].entries()) {
    const s = d.students[i];
    assert.ok(d.records.filter(r => r.kind === '칭찬' && r.studentIds.includes(s.id) && r.areas.includes(area)).length >= 15);
  }
  for (const [i, domain] of ['learning', 'relationships', 'challenge'].entries()) {
    const catalog = C.kingdomCatalog(C.kingdomCounts(d, d.students[i].id, date), C.kingdomConfig(d));
    assert.equal(catalog.find(row => row.id === domain).stage, 1);
  }
  for (const s of d.students.slice(3)) {
    const n = d.records.filter(r => r.studentIds.includes(s.id)).length;
    assert.ok(n >= 3 && n <= 12);
  }
  for (const kind of ['칭찬', '관찰', '지도']) assert.ok(d.records.some(r => r.kind === kind));
  for (const phrase of ['3+9=13', '동물원', '중임무황태', '가정통신문 배달하기', '수학 75쪽 채점하기']) assert.ok(d.records.some(r => r.text.includes(phrase)));
});
test('체험 시드는 시간표·일정·출결·루틴·과제·회의·설문·책방·경제·금융을 채운다', () => {
  const d = C.demoDB();
  assert.equal(d.timetables.length, 30);
  assert.ok(d.events.filter(e => e.isDday).length >= 3);
  assert.equal(d.attendance.length, 3);
  assert.ok(d.routineStates.length > 100);
  assert.ok(d.assignmentStates.length > 200);
  assert.ok(d.records.some(r => r.studentIds.length > 5));
  assert.equal(d.incidents.length, 5);
  assert.equal(d.notices.length, 3);
  assert.equal(d.resource_posts.length, 2);
  assert.equal(d.resource_deliveries.length, 5);
  assert.ok(d.resource_deliveries.some(r => r.readAt));
  assert.equal(d.meeting_topics.length, 3);
  assert.ok(d.meeting_topics.some(t => t.status === 'open'));
  assert.ok(d.meeting_topics.some(t => t.status === 'closed'));
  assert.ok(d.meeting_ballots.length > 30);
  assert.equal(d.meeting_minutes.length, 1);
  assert.equal(d.song_requests.length, 4);
  assert.equal(d.surveys.length, 2);
  assert.equal(d.survey_responses.length, 20);
  assert.ok(d.survey_responses.every(r => r.placements.length === 19));
  assert.equal(d.job_posts.length, 3);
  assert.ok(d.job_applications.length >= 8);
  assert.equal(d.praise_requests.filter(r => r.status === 'pending').length, 4);
  assert.equal(d.book_logs.length, 20);
  assert.equal(d.book_awards.length, 1);
  assert.ok(d.book_logs.every(b => { const n = Array.from(b.summary).length; return n >= 80 && n <= 100; }));
  assert.ok(d.book_logs.every(b => { const n = Array.from(b.reflection).length; return n >= 120 && n <= 140; }));
  for (const type of ['지급', '구매', '선물', '사용', '환불', '아바타구매', '예금가입', '예금만기', '주식매수', '주식정산']) assert.ok(d.economy_tx.some(t => t.type === type), type);
  assert.ok(d.economy_tx.some(t => t.randomCoupon));
  assert.ok(d.students.some(s => s.avatarEquipped?.['캐릭터']));
  assert.equal(d.bank_deposits.length, 2);
  assert.equal(d.stock_quotes.length, 3);
  assert.equal(d.stock_holdings.length, 1);
  assert.equal(d.stock_orders.length, 2);
  assert.ok(d.students.every(s => C.studentBalance(d, s.id) >= 0));
  assert.equal(d.settings[0].demoSeedVersion, C.DEMO_SEED_VERSION);
  assert.equal(d.settings[0].classScore.enabled, true);
  assert.ok(d.settings[0].classConstitution.includes('제1조'));
  assert.equal(d.settings[0].randomCoupon.enabled, true);
  assert.equal(C.validateBackup({app: 'startoday', version: 1, data: structuredClone(d)}).timetables.length, 30);
});
test('이전 버전 체험 시드는 재접속 시 새 시드로 교체되고, 직접 만든 자료는 보존된다', () => {
  const old = globalThis.localStorage,
    map = new Map();
  globalThis.localStorage = {
    getItem: k => map.get(k) || null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k)
  };
  try {
    const store = new Store();
    // 구버전 체험 자료(버전 표시 없음): 첫 학생 이름을 바꾼 뒤 재접속하면 새 시드로 교체된다.
    const oldSeed = C.demoDB();
    delete oldSeed.settings[0].demoSeedVersion;
    oldSeed.students[0].name = '옛날학생';
    map.set('startoday-demo-v1', JSON.stringify(oldSeed));
    store.demo();
    assert.equal(store.db.students[0].name, '가온');
    assert.equal(store.db.settings[0].demoSeedVersion, C.DEMO_SEED_VERSION);
    assert.ok(store.db.timetables.length > 0);
    // 직접 만든 자료(체험 시드와 닮지 않음)는 버전 표시가 없어도 보존된다.
    const custom = C.initialDB();
    custom.students = [{id: 's1', no: 1, name: '가온'}];
    custom.settings[0].schoolName = '직접초등학교';
    map.set('startoday-demo-v1', JSON.stringify(custom));
    store.db = null;
    store.demo();
    assert.equal(store.db.students[0].name, '가온');
    assert.equal(store.db.settings[0].schoolName, '직접초등학교');
    assert.equal(store.db.students.length, 1);
  } finally {
    globalThis.localStorage = old;
  }
});
test('기존 체험 자료는 재접속 시 보존, 지정 키 제거 후 최신 시드 재구성', () => {
  const old = globalThis.localStorage,
    map = new Map();
  globalThis.localStorage = {
    getItem: k => map.get(k) || null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k)
  };
  try {
    const store = new Store();
    store.demo();
    store.db.students[0].name = '보존학생';
    map.set('startoday-demo-v1', JSON.stringify(store.db));
    map.set('other-key', '보존');
    store.demo();
    assert.equal(store.db.students[0].name, '보존학생');
    map.delete('startoday-demo-v1');
    store.db = null;
    store.demo();
    assert.equal(store.db.students[0].name, '가온');
    assert.equal(store.db.shop_items.length, 7);
    assert.equal(map.get('other-key'), '보존');
  } finally {
    globalThis.localStorage = old;
  }
});

test('체험 학생마다 기록 원문이 중복되지 않고 획득 칭호가 장착됨', () => {
  const d = C.demoDB();
  for (const student of d.students) {
    const texts = d.records.filter(r => r.studentIds.includes(student.id)).map(r => r.text);
    assert.equal(new Set(texts).size, texts.length, student.name);
  }
  for (const student of d.students.slice(0, 3)) {
    const unlocked = C.kingdomCatalog(C.kingdomCounts(d, student.id, C.today()), C.kingdomConfig(d)).flatMap(row => row.unlocked);
    assert.ok(unlocked.some(title => title.id === student.equippedTitle));
    assert.ok(student.equippedTitle.endsWith(':1'));
  }
});
test('체험 오늘 화면에는 지난 미완료가 쌓이지 않고, 사건마다 기록이 여러 건 묶여 있다', () => {
  const d = C.demoDB(), today = C.today();
  for (const s of d.students) assert.ok(C.dashboardPending(d, s.id, today).length <= 3, `${s.name} 오늘 미완료`);
  for (const incident of d.incidents) {
    const linked = d.records.filter(r => r.incidentId === incident.id);
    assert.ok(linked.length >= 2, `${incident.title} 기록 수`);
    assert.ok(linked.every(r => r.date <= today), `${incident.title} 미래 기록`);
    assert.deepEqual([...incident.linkedIds].sort(), linked.map(r => r.id).sort(), `${incident.title} linkedIds`);
  }
  // 5번 학생은 카탈로그에 있는 마스코트를 장착하고, 사람용 옛 파츠는 사지 않는다.
  const s5 = d.students[4];
  assert.deepEqual(s5.avatarEquipped, {캐릭터: 'mascot_cat_scottish', 배경: 'bg_galaxy'});
  assert.ok(!s5.avatarOwned.includes('hair_1') && !s5.avatarOwned.includes('outfit_1'));
  assert.ok(d.economy_tx.some(t => t.studentId === s5.id && t.type === '아바타구매' && t.itemId === 'mascot_cat_scottish'));
  assert.ok(d.economy_tx.some(t => t.studentId === s5.id && t.type === '아바타구매' && t.itemId === 'bg_galaxy' && t.amount === -100));
  // 7번 학생은 마스코트 없이 배경만 장착한다(기본 크림별 + 무지개 성).
  const s7 = d.students[6];
  assert.deepEqual(s7.avatarEquipped, {배경: 'bg_rainbow_castle'});
  assert.ok(d.economy_tx.some(t => t.studentId === s7.id && t.type === '아바타구매' && t.itemId === 'bg_rainbow_castle' && t.amount === -100));
});
test('버전이 남아 있는 옛 체험 시드도 새 시드로 교체된다', () => {
  const old = globalThis.localStorage, map = new Map();
  globalThis.localStorage = {getItem: k => map.get(k) || null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k)};
  try {
    const store = new Store(), seed = C.demoDB();
    seed.settings[0].demoSeedVersion = C.DEMO_SEED_VERSION - 1;
    seed.records.push({id: 'old-only', studentIds: [seed.students[0].id], date: C.today(), kind: '관찰', text: '옛 시드에만 있던 기록', areas: ['학습']});
    map.set('startoday-demo-v1', JSON.stringify(seed));
    store.demo();
    assert.equal(store.db.settings[0].demoSeedVersion, C.DEMO_SEED_VERSION);
    assert.ok(!store.db.records.some(r => r.id === 'old-only'));
  } finally {
    globalThis.localStorage = old;
  }
});
