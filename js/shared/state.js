import * as C from '../core.js';
import { Store } from '../store.js';

// One live state object shared by every tab and component.
export const state = {
  tab: '대시보드',
  recordsSection:'전체 기록',
  scheduleSection:'일정',
  toolsSection:'도구',
  quickComposerOpen:false,
  viewMode: 'teacher',
  studentUser: null,
  studentPasswordPending: false,
  studentSnapshot: null,
  impersonatingStudentId: null,
  date: C.today(),
  selected: [],
  dashMode: 'normal',
  checks: new Set(),
  compact: false,
  calendarMode: 'month',
  calendarDate: C.today(),
  calendarFilters: {
    events: true,
    time: true,
    tasks: true,
    routines: true,
    detail: true
  },
  // '' | '과제' | '루틴' — the old full screens now open inside the unified 일정 tab.
  scheduleManage: '',
  scheduleTaskOpen: {},
  scheduleRoutineOpen: {},
  recordFilters: {
    from: C.today(),
    to: C.today(),
    student: '',
    kind: '',
    area: '',
    q: ''
  },
  actions: new Map(),
  actionNo: 0,
  saveNotice: '',
  locked: false,
  dragSlot: null,
  // 2026-12-05 임시 '디자인' 탭 전용: 'sky'(현재 맑은 하늘) | 'sage'(시안 B 웜 아이보리·세이지 민트).
  // 저장하지 않는다. 비교가 끝나면 탭과 함께 지운다.
  designTheme: 'sky',
  clockTimer: undefined
};
export const store = new Store();

