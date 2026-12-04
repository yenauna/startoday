import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {DESIGN_THEMES, designThemeKey, applyDesignTheme} from '../js/shared/design-theme.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

function moduleContext(source, {reduced = false} = {}) {
  const frames = new Map(), docEvents = new Map();
  let serial = 0, now = 0;
  const context = {
    console: {error() {}},
    performance: {now: () => now},
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    matchMedia: () => ({matches: reduced}),
    window: {addEventListener() {}, matchMedia: () => ({matches: reduced})},
    document: {
      hidden: false,
      addEventListener(type, fn) { (docEvents.get(type) || docEvents.set(type, []).get(type)).push(fn); },
      querySelectorAll: () => [],
      readyState: 'complete'
    }
  };
  vm.createContext(context);
  vm.runInContext(source.replaceAll('export function', 'function').replaceAll('export const', 'const'), context);
  const advance = n => {
    for (let i = 0; i < n; i++) {
      now += 1000 / 60;
      const pending = [...frames];
      frames.clear();
      pending.forEach(([, fn]) => fn(now));
    }
  };
  const fire = (type, event) => (docEvents.get(type) || []).forEach(fn => fn({button: 0, isPrimary: true, pointerId: 1, preventDefault() {}, stopPropagation() {}, ...event}));
  return {context, advance, fire, frames};
}

function fakeButton(kind) {
  const classes = new Set();
  const style = {setProperty(name, value) { this[name] = value; }};
  const hint = {textContent: ''};
  const nodes = {
    '.liquid-copy-fill': {style: {setProperty(name, value) { this[name] = value; }}},
    '.hold-confirm-fill': {style: {}},
    '.hold-confirm-done': {textContent: ''},
    '.slide-action-thumb': {offsetWidth: 32, style: {}},
    '.slide-action-hint': hint
  };
  const listeners = new Map();
  const button = {
    tagName: 'BUTTON',
    dataset: {[kind]: 'job-1'},
    disabled: false,
    isConnected: true,
    clientWidth: 300,
    style,
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      toggle: (name, force) => (force === undefined ? (classes.has(name) ? classes.delete(name) : classes.add(name)) : force ? classes.add(name) : classes.delete(name)),
      contains: name => classes.has(name)
    },
    classes,
    hint,
    querySelector: selector => nodes[selector] || null,
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type),
    setPointerCapture() {},
    setAttribute() {},
    removeAttribute() {},
    getBoundingClientRect: () => ({left: 0, top: 0, width: 300, height: 40})
  };
  return button;
}

test('디자인 색감은 기본이 지금의 맑은 하늘이고, 모르는 값도 기본으로 떨어진다', () => {
  assert.equal(DESIGN_THEMES[0].key, 'sky');
  assert.equal(designThemeKey('sage'), 'sage');
  assert.equal(designThemeKey('없는시안'), 'sky');
  const root = {attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; }};
  assert.equal(applyDesignTheme('sage', root), 'sage');
  assert.equal(root.attributes['data-design'], 'sage');
  assert.equal(applyDesignTheme('sky', root), 'sky');
  assert.equal('data-design' in root.attributes, false);
});

test('4줄 디자인 토큰이 한곳에 있고 보조 버튼·숫자 위계가 토큰을 쓴다', () => {
  const css = read('../css/common.css');
  for (const token of ['--space-1: 8px', '--space-2: 16px', '--space-3: 24px', '--radius-card:', '--radius-action:', '--button-height:', '--button-height-secondary:', '--type-metric:', '--type-label:']) assert(css.includes(token), token);
  assert.match(css, /\.choice-chip\{[^}]*min-height:var\(--button-height/);
  assert.match(css, /\.student \.score \.score-total\{[^}]*tabular-nums|\.student \.score \.score-total \{[^}]*font-size: var\(--type-metric-sm\)/);
  const docs = read('../AGENTS.md');
  assert(docs.includes('--space-1:8px') && docs.includes('--button-height') && docs.includes('--type-metric'));
});

test('메뉴·도구 그림은 1.5px 라인 SVG이고 OS 이모지를 쓰지 않는다', () => {
  const icons = read('../js/components/icons.js');
  assert(icons.includes('stroke-width="1.5"'));
  const tools = read('../js/tabs/tools.js');
  const toolTypes = tools.slice(tools.indexOf('const TOOL_TYPES'), tools.indexOf('const toolLabel'));
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(toolTypes), false);
  for (const name of ['timer', 'stopwatch', 'board', 'speech', 'dice', 'qr', 'sound']) assert(icons.includes(`${name}:'<`), name);
  assert(toolTypes.includes("timer: {label: '타이머', icon: 'timer'}"));
  const tabs = read('../js/shared/student-tabs.js');
  assert.equal(/[🏠🛒🏛]/.test(tabs), false);
  assert(tabs.includes("icon: 'market'"));
});

test('복사 버튼은 물방울 채우기와 복사됨 라벨을 함께 만든다', () => {
  const {context} = moduleContext(read('../js/shared/liquid-copy.js'));
  const html = context.liquidCopy('알림장 복사', () => {}, {done: '복사됨'});
  assert(html.includes('data-liquid-copy="liquid-copy-1"'));
  assert(html.includes('class="liquid-copy-fill"'));
  assert(html.includes('>복사됨</span>'));
  assert(html.includes('>알림장 복사</span>'));
});

test('밀어서 확정은 손잡이를 끝까지 밀어야 하고, 짧은 끌기는 실행하지 않는다', async () => {
  const {context, advance, fire} = moduleContext(read('../js/shared/slide-action.js'));
  let confirmed = 0;
  const html = context.slideAction('밀어서 구매', () => { confirmed++; }, {done: '구매 중…'});
  assert(html.includes('data-slide-action="slide-action-1"'));
  assert(html.includes('aria-label="밀어서 구매"'));
  const button = fakeButton('slideAction');
  button.dataset.slideAction = 'slide-action-1';
  const listeners = new Map();
  button.addEventListener = (type, fn) => listeners.set(type, fn);
  button.removeEventListener = type => listeners.delete(type);
  fire('pointerdown', {target: {closest: () => button}, clientX: 4});
  listeners.get('pointermove')({clientX: 100});
  listeners.get('pointerup')({});
  advance(120);
  await Promise.resolve();
  assert.equal(confirmed, 0);
  assert.equal(button.classes.has('is-done'), false);
  fire('pointerdown', {target: {closest: () => button}, clientX: 4});
  listeners.get('pointermove')({clientX: 264});
  listeners.get('pointerup')({});
  advance(120);
  await Promise.resolve();
  advance(120);
  assert.equal(confirmed, 1);
  assert.equal(button.dataset.sliding, 'done');
});

test('길게 눌러 지우기는 다 채우기 전에 손을 떼면 실행하지 않는다', async () => {
  const {context, advance, fire} = moduleContext(read('../js/shared/hold-confirm.js'));
  let confirmed = 0;
  context.holdConfirm('길게 눌러 지우기', () => { confirmed++; }, {done: '지우는 중…'});
  const button = fakeButton('holdConfirm');
  button.dataset.holdConfirm = 'hold-confirm-1';
  fire('pointerdown', {target: {closest: () => button}});
  advance(20);
  fire('pointerup', {target: {closest: () => button}});
  advance(200);
  assert.equal(confirmed, 0);
  assert.equal(button.classes.has('is-done'), false);
});

test('되돌릴 수 없는 초기화는 모달 확정 버튼이 홀드 컨트롤로 바뀐다', () => {
  const modal = read('../js/components/modal.js');
  assert(modal.includes("from '../shared/hold-confirm.js'"));
  assert(modal.includes('options.hold'));
  const settings = read('../js/tabs/settings.js');
  assert.match(settings, /clearAllDialog[\s\S]{0,2400}\{hold: \{label: '길게 눌러 지우기'/);
  const economy = read('../js/tabs/economy.js');
  assert(economy.includes("slideAction("));
  assert(economy.includes('data-elastic-stepper'));
  const finance = read('../js/components/finance-view.js');
  assert(finance.includes("slide:{label:'밀어서 가입'"));
  const tools = read('../js/tabs/tools.js');
  assert(tools.includes("dataset.elasticRange = ''"));
});

test('클라우드 학생 payload에 노래 신청 설정이 1줄로 추가된다', () => {
  const schema = read('../schema.sql');
  assert(schema.includes("'songRequestsEnabled',coalesce((config->>'songRequestsEnabled')::boolean,true)"));
  const payload = schema.slice(schema.indexOf('create or replace function public.startoday_student_payload'));
  assert(payload.slice(0, 20000).includes("'songRequestsEnabled',coalesce((config->>'songRequestsEnabled')::boolean,true)"));
});

test('임시 디자인 탭은 주 메뉴·라우팅·화면에 있고 색감 토큰은 불투명도 규칙을 지킨다', () => {
  assert(read('../js/shared/teacher-navigation.js').includes("'디자인'"));
  assert(read('../js/app.js').includes("'디자인':designView"));
  assert(read('../js/tabs/design-preview.js').includes('data-design-theme'));
  const nebula = read('../css/nebula.css');
  const sage = nebula.slice(nebula.indexOf('html[data-design="sage"] {'));
  assert(sage.includes('--nebula-page: #FAF8F3'));
  assert(sage.includes('--nebula-glass: linear-gradient(135deg, #FFFDF87A 0%, #FFFDF83D 55%, #FFFDF86B 100%)'));
  assert(sage.includes('--student-pending-glass'));
  assert.equal(/#FFFDF8F2|#FFFDF8F0 0%, #FFFDF8FF/.test(sage), false);
});
