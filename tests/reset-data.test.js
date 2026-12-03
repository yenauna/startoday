import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../js/store.js';
import {initialDB, applyOps, normalizeDB, resetClassOps, resetClassSummary, allTables, RESET_KEEP_TABLES, activeStudents} from '../js/core.js';

function seeded() {
  const d = initialDB();
  d.students = [{id: 's1', no: 1, name: '가상학생'}, {id: 's2', no: 2, name: '다른학생'}];
  d.records = [{id: 'r1', date: '2026-12-01', kind: '칭찬', studentIds: ['s1'], text: '기록', areas: ['생활']}];
  d.assignments = [{id: 'a1', title: '과제', date: '2026-12-01', repeat: {type: 'none'}, target: 'all', statArea: '과제'}];
  d.notices = [{id: 'notice:2026-12-01', date: '2026-12-01', lifeText: '알림', updatedAt: '2026-12-01T00:00:00.000Z', todayItems: [], futureItems: []}];
  d.bank_deposits = [{id: 'dep1', studentId: 's1', principal: 10, weeks: 2, interest: 0, status: 'active'}];
  d.song_requests = [{id: 'song1', studentId: 's1', trackId: '1', title: '노래', artist: '가수', status: 'pending'}];
  d.praise_requests = [{id: 'praise1', studentId: 's1', targetId: 's2', status: 'pending'}];
  d.meeting_topics = [{id: 'topic1', title: '안건', status: 'closed'}];
  return normalizeDB(d);
}

test('자료 모두 지우기는 학생 명단·학급 설정만 남기고 모든 자료 표를 비운다', () => {
  const before = seeded();
  const ops = resetClassOps(before);
  assert(ops.length > 0);
  assert(ops.every(op => op.remove === true && !RESET_KEEP_TABLES.includes(op.table)));
  const cleared = new Set(allTables().filter(t => !RESET_KEEP_TABLES.includes(t)));
  assert.deepEqual([...new Set(ops.map(op => op.table))].sort(), [...cleared].filter(t => (before[t] || []).length).sort());
  const after = normalizeDB(applyOps(before, ops));
  assert.equal(after.students.length, 2);
  assert.deepEqual(after.students.map(s => s.name), ['가상학생', '다른학생']);
  assert.equal(after.records.length, 0);
  assert.equal(after.bank_deposits.length, 0);
  assert.equal(after.song_requests.length, 0);
  assert.equal(after.praise_requests.length, 0);
  assert.equal(after.meeting_topics.length, 0);
  assert.equal(after.settings.length, 1);
  assert.equal(after.settings[0].id, 'main');
  assert.equal(after.areas.length, 6);
  assert(after.subject_rules.length > 0);
  assert.equal(activeStudents(after).length, 2);
  assert.deepEqual(resetClassSummary(after), {students: 2, records: 0, assignments: 0, notices: 0, attendance: 0});
});

test('확인 창 요약은 지우기 전 자료 수를 센다', () => {
  assert.deepEqual(resetClassSummary(seeded()), {students: 2, records: 1, assignments: 1, notices: 1, attendance: 0});
});

test('체험 모드 자료 모두 지우기는 로컬 저장소까지 비우고 학급 설정은 남긴다', async () => {
  const previous = globalThis.localStorage, saved = new Map();
  globalThis.localStorage = {setItem: (key, value) => saved.set(key, value), getItem: key => saved.get(key) || null};
  try {
    const s = new Store();
    s.mode = 'demo';
    s.classId = 'demo';
    s.db = seeded();
    s.db.settings[0].className = '체험반';
    saved.set('startoday-demo-v1', JSON.stringify(s.db));
    await s.resetClass();
    assert.equal(s.db.students.length, 2);
    assert.equal(s.db.records.length, 0);
    assert.equal(s.db.bank_deposits.length, 0);
    assert.equal(s.db.settings[0].className, '체험반');
    assert.equal(s.db.areas.length, 6);
    const stored = JSON.parse(saved.get('startoday-demo-v1'));
    assert.equal(stored.students.length, 2);
    assert.equal(stored.records.length, 0);
    assert.equal(stored.song_requests.length, 0);
    assert.equal(stored.settings[0].className, '체험반');
    assert.equal(s.busy, false);
  } finally {
    if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous;
  }
});

test('클라우드 자료 모두 지우기는 서버 함수를 리비전과 함께 부르고 최신 스냅샷을 다시 받는다', async () => {
  const s = new Store();
  s.db = seeded();
  s.mode = 'cloud';
  s.classId = 'class-1';
  s.revision = 5;
  let called = null;
  s.client = {rpc: async (name, body) => { called = {name, body}; return {data: 6}; }};
  const fresh = normalizeDB({...initialDB()});
  fresh.students = [{id: 's1', no: 1, name: '가상학생'}];
  s.load = async () => { s.db = fresh; s.partial = false; return s.db; };
  await s.resetClass();
  assert.equal(called.name, 'startoday_reset_class');
  assert.equal(called.body.p_class_id, 'class-1');
  assert.equal(called.body.p_revision, 5);
  assert.equal(s.revision, 6);
  assert.equal(s.db.students.length, 1);
  assert.equal(s.db.settings.length, 1);
  assert.equal(s.busy, false);
});

test('서버 함수가 아직 없으면 적용 안내를, 남은 자료가 있으면 다시 시도 안내를 준다', async () => {
  const s = new Store();
  s.db = seeded();
  s.mode = 'cloud';
  s.classId = 'class-1';
  s.revision = 2;
  s.client = {rpc: async () => ({error: {code: 'PGRST202', message: 'Could not find the function'}})};
  await assert.rejects(s.resetClass(), /schema\.sql/);
  assert.equal(s.busy, false);
  s.client = {rpc: async () => ({data: 3})};
  s.load = async () => { s.db = seeded(); };
  await assert.rejects(s.resetClass(), /일부 자료가 남아 있습니다/);
});

test('저장 중이거나 로그인 전에는 자료 모두 지우기를 시작하지 않는다', async () => {
  const s = new Store();
  s.db = seeded();
  s.mode = 'none';
  await assert.rejects(s.resetClass(), /로그인이 필요합니다/);
  s.mode = 'cloud';
  s.classId = 'class-1';
  s.busy = true;
  await assert.rejects(s.resetClass(), /저장 중입니다/);
  s.busy = false;
});
