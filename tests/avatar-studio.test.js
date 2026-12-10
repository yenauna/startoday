import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as C from '../js/core.js';

/* 캐릭터·옷장은 교사 설정 화면에만 있다. 학생 화면에서 빠진 뒤에도
   이미 산 옷의 보유·장착 데이터를 그대로 읽어 보여 주는지, 구매·장착이
   교사 저장 경로(startoday_commit)로만 나가는지 확인한다. */
function fixture() {
  let source = C.initialDB();
  source.students = [{id: 'one', no: 1, name: '가온'}, {id: 'two', no: 2, name: '다온', avatarOwned: ['hair_1'], avatarEquipped: {'머리': 'hair_1'}}];
  source = C.applyOps(source, C.teacherBalanceAdjustOps(source, 'one', 100));
  const buttons = [], toasts = [], modals = [];
  let dialog = null;
  const store = {
    db: source,
    mode: 'demo',
    commits: 0,
    async commit(ops) {
      store.commits += 1;
      store.db = C.applyOps(store.db, typeof ops === 'function' ? ops(store.db) : ops);
    }
  };
  const context = {
    C,
    render() {},
    store,
    db: () => store.db,
    points:value=>C.formatPoints(value,store.db.settings[0]),
    pointUnit:()=>C.pointUnit(store.db.settings[0]),
    students: () => C.activeStudents(store.db),
    esc: C.esc,
    toast: message => toasts.push(message),
    btn(label, callback, cls = '', attrs = '') {
      buttons.push({label, callback, cls, attrs});
      return `<button${cls ? ` class="${cls}"` : ''}>${label}</button>`;
    },
    modal(title, body, submit, save, footerStart, options) {
      dialog = {title, body, options};
    },
    closeModal() {},
    slideAction(label, onConfirm, options = {}) {
      buttons.push({label, callback: onConfirm, cls: 'slide', attrs: options.attrs || ''});
      return `<button class="slide-action">${label}</button>`;
    },
    document: {addEventListener() {}}
  };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../js/components/avatar-studio.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replaceAll('export ', ''), context);
  return {store, buttons, toasts, context, get dialog() {
    return dialog;
  }};
}

test('설정 아바타는 교사 화면에서 캐릭터·옷장을 그리고 학생이 산 옷을 그대로 읽는다', () => {
  const f = fixture();
  const html = f.context.avatarStudioView();
  assert(html.includes('student-character-scene'));
  assert(html.includes('assets/avatar/mascot_star.webp'));
  assert(!html.includes('assets/character-default.webp'));
  assert(html.includes('내 옷장') && html.includes('옷 가게'));
  assert(html.includes('1번 가온') && html.includes('2번 다온'));
  // 다른 학생을 고르면 그 학생의 장착 상태가 무대에 올라온다.
  f.buttons.find(button => button.label === '2번 다온').callback();
  const other = f.context.avatarStudioView();
  assert(other.includes('data-avatar-item="hair_1"'));
  assert(other.includes('0포인트'));assert(!other.includes('★'));
});

test('아바타 응답의 null·누락 소유 필드와 빈 카테고리는 안전하게 표시', () => {
  const f = fixture();
  f.store.db.students = [{id: 'one', no: 1, name: '가온', avatarOwned: 'bad', avatarEquipped: 'bad'}, {id: 'two', no: 2, name: '다온', avatarOwned: null, avatarEquipped: null}];
  assert.doesNotThrow(() => f.context.avatarStudioView());
  vm.runInContext("studioTab='shop';studioCategory='효과'", f.context);
  assert(f.context.avatarStudioView().includes('아직 준비 중'));
});

test('구매·장착은 교사 저장 경로로만 처리하고 잔액과 보유 기록을 지킨다', async () => {
  const f = fixture();
  f.buttons.length = 0;
  vm.runInContext("studioStudentId='one';studioTab='shop';studioCategory='머리'", f.context);
  await f.context.avatarStudioAct('buy', 'hair_1');
  assert.deepEqual(C.avatarSnapshot(f.store.db.students.find(s => s.id === 'one')).owned, ['hair_1']);
  assert.equal(C.studentBalance(f.store.db, 'one'), 90);
  await f.context.avatarStudioAct('equip', 'hair_1');
  assert.equal(C.avatarSnapshot(f.store.db.students.find(s => s.id === 'one')).equipped['머리'], 'hair_1');
  await f.context.avatarStudioAct('buy', 'hair_1');
  assert.equal(f.toasts.at(-1), '이미 보유한 물건입니다.');
  assert.equal(C.studentBalance(f.store.db, 'one'), 90);
  // 구매·장착은 교사 저장 경로(store.commit)로만 나간다. 세 번째는 중복 구매 시도로,
  // 저장 잠금 안의 factory가 거부하고 잔액은 그대로다.
  assert.equal(f.store.commits, 3);
});

test('저장이 실패해도 다시 시도할 수 있다', async () => {
  const f = fixture();
  const commit = f.store.commit;
  let fail = true;
  f.store.commit = async ops => {
    if (fail) throw Error('저장하지 못했습니다.');
    return commit(ops);
  };
  vm.runInContext("studioStudentId='one'", f.context);
  await f.context.avatarStudioAct('buy', 'outfit_1');
  assert.equal(f.store.db.students.find(s => s.id === 'one').avatarOwned, undefined);
  assert.equal(f.toasts.at(-1), '저장하지 못했습니다.');
  fail = false;
  await f.context.avatarStudioAct('buy', 'outfit_1');
  assert.deepEqual(C.avatarSnapshot(f.store.db.students.find(s => s.id === 'one')).owned, ['outfit_1']);
});

test('구매 후 마지막 화면은 저장 잠금이 풀린 장착 버튼을 그린다', async () => {
  const f = fixture();
  vm.runInContext("studioStudentId='one';studioTab='shop'", f.context);
  f.context.render = () => { f.buttons.length = 0; f.context.avatarStudioView(); };
  const commit = f.store.commit;
  let release;
  f.store.commit = async ops => {
    f.context.render();
    await new Promise(resolve => { release = resolve; });
    return commit(ops);
  };
  const pending = f.context.avatarStudioAct('buy', 'hair_1');
  assert.equal(f.buttons.find(button => button.label === '구매').attrs, 'disabled');
  release();
  await pending;
  assert.equal(f.buttons.find(button => button.label === '장착').attrs, '');
  f.store.commit = commit;
  await f.context.avatarStudioAct('equip', 'hair_1');
  assert.equal(f.buttons.find(button => button.label === '장착 해제').attrs, '');
});

test('구매 실패 후에도 마지막 화면에서 구매 버튼을 다시 누를 수 있다', async () => {
  const f = fixture();
  vm.runInContext("studioStudentId='one';studioTab='shop'", f.context);
  f.context.render = () => { f.buttons.length = 0; f.context.avatarStudioView(); };
  f.store.commit = async () => { f.context.render(); throw Error('저장 실패'); };
  await f.context.avatarStudioAct('buy', 'hair_1');
  assert.equal(f.toasts.at(-1), '저장 실패');
  assert.equal(f.buttons.find(button => button.label === '구매').attrs, '');
  assert.equal(C.studentBalance(f.store.db, 'one'), 100);
});
