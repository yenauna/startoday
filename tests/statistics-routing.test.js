import {TEACHER_MENU,teacherRoute} from '../js/shared/teacher-navigation.js';
import {teacherPending,pendingBadge} from '../js/shared/teacher-pending.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
test('통계·수업도구 탭 라우팅을 지원하고 이전 학생 주소는 통계로 이어짐', () => {
  const location = {
      hash: '#' + encodeURIComponent('학생')
    },
    state = {
      tab: '오늘',
      actions: new Map()
    },
    app = {
      innerHTML: ''
    };
  const context = {
    registerReloadGuard() {},
    syncScheduleExpansionTab() {},
    state,
    TEACHER_MENU,teacherRoute,
    teacherPending,pendingBadge,
    loadedScreen:()=>context,lazyView:(key,method)=>context[method](),screenAction:(key,method,...args)=>Promise.resolve(context[method](...args)),
    btn:(label)=>label,openNoticeBoard:()=>{},
    setupPwa:()=>{},
    setInterval:()=>0,
    teacherSquareView:()=>'우리 반',
    setTeacherSquareTab:key=>{state.squareTab=key;},
    noticesView:()=>'알림장',
    dismissDateRange:()=>{},
    dismissDatePicker:()=>{},
    initNebulaParallax() {},
    syncToolsVisibility:()=>{},
    syncGroupBuyDialog:()=>{},
    syncFinanceTimer:()=>{},
    syncMeetingRefresh:()=>{},
    financeSettleOps:()=>[],
    clearTitleUnlock:()=>{},
    captureSelectionMotion:()=>({}),
    animateSelectionMotion:()=>{},
    clearSelectionMotion:()=>{},
    captureNavGlassPills:()=>new Map(),
    syncNavGlassPills:()=>{},
    location,
    history: {
      replaceState(_, title, url) {
        location.hash = url;
      },
      pushState(_, title, url) {
        location.hash = url;
      }
    },
    window: {
      addEventListener() {}
    },
    document: {
      addEventListener() {},
      querySelector: () => null,
      body: {
        classList: {
          remove() {}
        }
      }
    },
    $: () => app,
    db: () => ({}),
    store: {},
    classroomLocked: () => false,
    renderShell: fn => fn(),
    bindQuickInput() {},
    quickInput:()=>'',
    stopMobileRecordBar() {},
    syncQuickComposerDialog() {},
    closeQuickComposerDialog() {},
    syncViewportPreview() {},
    bindTimetableDrag() {},
    installGlobalEvents() {},
  };
  for (const name of ['incidentsView', 'economyView', 'dashboard', 'recordsView', 'calendarView', 'assignmentsView', 'routinesView', 'studentsView', 'seatsView', 'settingsView', 'toolsView']) context[name] = () => name;
  context.installTeacherRefresh=()=>{};
  const source = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replaceAll('export ', '').replace(/^boot\(\);$/m, '');
  vm.createContext(context);
  vm.runInContext(source, context);
  assert.equal(state.tab, '기록·살피기');assert.equal(state.recordsSection,'학생 분석');
  assert.equal(decodeURIComponent(location.hash), '#기록·살피기/학생 분석');
  context.navigate('통계');
  assert(app.innerHTML.endsWith('studentsView'));
  assert.equal(context.document.title,'학생 분석 · 오늘의 별');
  assert.equal(decodeURIComponent(location.hash), '#기록·살피기/학생 분석');
  context.navigate('없는탭');assert.equal(state.tab,'오늘');assert.equal(app.innerHTML,'dashboard');
  // 2026-12-05 색감 시안 비교용 임시 '디자인' 탭은 지웠고, 그 주소는 오늘 탭으로 떨어진다.
  context.navigate('디자인');assert.equal(state.tab,'오늘');assert.equal(app.innerHTML,'dashboard');
  context.navigate('없는탭2');assert.equal(state.tab,'오늘');assert.equal(app.innerHTML,'dashboard');
  context.navigate('수업도구');
  assert(app.innerHTML.endsWith('toolsView'));
  assert.equal(decodeURIComponent(location.hash),'#수업도구');
  // 우리 반으로 묶기 전 주소도 같은 탭·같은 구역으로 이어진다.
  context.navigate('학급회의');
  assert.equal(state.tab,'우리 반');
  assert.equal(app.innerHTML,'우리 반');
  assert.equal(state.squareTab,'meetings');
  context.navigate('설문');
  assert.equal(app.innerHTML,'우리 반');
  assert.equal(state.squareTab,'survey');
  context.navigate('회의록');
  assert.equal(state.squareTab,'meetings');
});
