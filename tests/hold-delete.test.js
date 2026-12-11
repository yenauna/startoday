import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 길게 눌러 삭제는 이제 버튼을 키우지 않고 테두리 링만 채운다.
// 그래서 테스트도 (1) 크기·transform이 그대로인지, (2) 링 진행이 오르내리는지를 확인한다.
function el(tag) {
  const node = {
    localName: tag, attributes: {}, style: {}, children: [],
    classList: {_set: new Set(), add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); }, contains(c) { return this._set.has(c); }},
    setAttribute(k, v) { this.attributes[k] = String(v); },
    append(...items) { this.children.push(...items); },
    insertBefore(item) { this.children.unshift(item); },
    querySelector(selector) { return find(this, selector); },
    setPointerCapture() {}
  };
  Object.defineProperty(node, 'previousElementSibling', {get() { return null; }});
  return node;
}
// 클래스 선택자만 흉내 내는 최소 DOM 탐색(테스트는 클래스로만 찾는다).
function find(scope, selector) {
  const name = selector.startsWith('.') ? selector.slice(1) : '';
  const search = node => {
    for (const child of node.children || []) {
      if (name && String(child.attributes?.class || '').split(/\s+/).includes(name)) return child;
      const deeper = search(child);
      if (deeper) return deeper;
    }
    return null;
  };
  return search(scope);
}
function fixture(reduced = false) {
  const frames = new Map(), events = new Map(), docEvents = new Map();
  let serial = 0, now = 0, confirmed = 0, made = 0;
  const root = el('button');
  root.style = {};
  const svg = el('svg');
  const track = el('circle'); const bar = el('circle');
  svg.children.push(track, bar);
  Object.assign(root, {
    offsetWidth: 34, offsetHeight: 34, clientWidth: 34, clientHeight: 34,
    isConnected: true, disabled: false,
    querySelector(selector) {
      if (selector === ':scope > .hold-ring') return root.children.includes(svg) ? svg : null;
      if (selector === '.hold-ring-track') return track;
      if (selector === '.hold-ring-bar') return bar;
      return null;
    },
    addEventListener(type, fn) { events.set(type, fn); }
  });
  const document = {
    hidden: false,
    addEventListener: (type, fn) => docEvents.set(type, fn),
    createElementNS: (ns, tag) => tag === 'svg' ? svg : tag === 'circle' ? (++made === 1 ? track : bar) : el(tag),
    querySelector: () => null
  };
  const context = {
    console: {error() {}},
    window: {addEventListener() {}},
    document,
    matchMedia: () => ({matches: reduced}),
    getComputedStyle: () => ({borderTopLeftRadius: '17px'}),
    performance: {now: () => now},
    requestAnimationFrame: fn => { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame: id => frames.delete(id)
  };
  vm.createContext(context);
  const strip = file => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
  vm.runInContext(strip('../js/shared/hold-ring.js'), context);
  vm.runInContext(strip('../js/shared/hold-delete.js'), context);
  context.attachHoldDelete(root, () => confirmed++);
  const emit = (type, props = {}) => events.get(type)?.({button: 0, isPrimary: true, pointerId: 1, preventDefault() {}, stopPropagation() {}, ...props});
  const advance = n => { for (let i = 0; i < n; i++) { now += 1000 / 60; const pending = [...frames]; frames.clear(); pending.forEach(([, fn]) => fn(now)); } };
  const ring = () => ({added: root.children.includes(svg), offset: Number(bar.style.strokeDashoffset), opacity: svg.style.opacity, dash: bar.attributes['stroke-dasharray']});
  return {root, emit, advance, frames, ring, confirmed: () => confirmed, svg, bar};
}

test('누르는 동안 버튼 크기·자리는 그대로이고 테두리 링만 차오른다', () => {
  const f = fixture();
  f.emit('pointerdown');
  f.advance(25);
  const r = f.ring();
  assert.equal(r.added, true, '테두리 링이 버튼 안에 붙는다');
  assert.equal(r.dash, '1', 'pathLength=1로 정규화해 진행만 넘긴다');
  assert(r.offset < 1 && r.offset > 0, '진행 중에는 링이 일부만 그려진다: ' + r.offset);
  assert.equal(r.opacity, '1');
  assert.equal(f.root.style.transform, undefined, '누르는 동안 transform을 바꾸지 않는다');
  assert.equal(f.root.style.zIndex, undefined, '누르는 동안 z-index를 바꾸지 않는다');
  assert.equal(f.root.offsetWidth, 34);
  assert.equal(f.root.offsetHeight, 34);
});

test('짧게 누르고 떼면 진행이 잦아들고 rAF 큐가 멈춘다', async () => {
  for (const reduce of [false, true]) {
    const f = fixture(reduce);
    f.emit('pointerdown');
    f.advance(25);
    f.emit('pointerup');
    f.advance(400);
    assert.equal(f.confirmed(), 0);
    assert.equal(f.frames.size, 0);
    assert.equal(f.ring().offset, 1, '다시 채우지 않은 상태(offset 1 = 0%)로 돌아온다');
    assert.equal(f.root.style.transform, undefined);
  }
});

test('1.2초를 다 누르면 한 번만 실행되고 크기 변화 없이 끝난다', async () => {
  const f = fixture();
  f.emit('pointerdown');
  f.advance(60);
  await Promise.resolve();
  assert.equal(f.confirmed(), 0);
  f.advance(20);
  await Promise.resolve();
  assert.equal(f.confirmed(), 1);
  assert.equal(f.ring().offset, 0, '완료 순간 링이 한 바퀴 찬다');
  assert.equal(f.root.style.transform, undefined);
  f.emit('pointerup');
  f.advance(100);
  await Promise.resolve();
  assert.equal(f.confirmed(), 1);
  assert.equal(f.frames.size, 0);
});

test('취소·포커스 이탈·사라진 버튼은 실행하지 않는다', async () => {
  for (const cancel of ['pointercancel', 'lostpointercapture', 'blur']) {
    const f = fixture();
    f.emit('pointerdown');
    f.advance(20);
    f.emit(cancel);
    f.advance(400);
    await Promise.resolve();
    assert.equal(f.confirmed(), 0);
    assert.equal(f.frames.size, 0);
  }
  const f = fixture();
  f.emit('keydown', {key: 'Enter', repeat: false});
  f.advance(20);
  f.emit('keyup', {key: 'Enter'});
  f.advance(400);
  assert.equal(f.frames.size, 0);
  assert.equal(f.confirmed(), 0);
  f.emit('pointerdown');
  f.advance(10);
  f.root.isConnected = false;
  f.advance(1);
  assert.equal(f.frames.size, 0);
  assert.equal(f.confirmed(), 0);
});
