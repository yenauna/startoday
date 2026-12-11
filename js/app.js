import {syncScheduleExpansionTab} from './components/schedule-slots.js';
import {installTeacherRefresh} from './shared/teacher-refresh.js';
import {refreshClassScoreWeek} from './shared/class-score-sync.js';
import {bindTimetableDrag} from './components/schedule-slots.js';
import {loadScreen,loadedScreen,lazyView,screenAction} from './shared/lazy-screens.js';
import {TEACHER_MENU,teacherRoute} from './shared/teacher-navigation.js';
import {openNoticeBoard} from './components/notice-board.js';
import {syncMeetingRefresh} from './components/meeting-view.js';
import {financeSettleOps} from './finance.js';
import {syncFinanceTimer} from './components/finance-view.js';
import {syncViewportPreview} from './components/viewport-preview.js';
import {dismissDateRange} from './components/date-range.js';
import {dismissDatePicker} from './components/date-picker.js';
import { captureSelectionMotion, animateSelectionMotion, clearSelectionMotion } from './shared/selection-motion.js';
import { clearTitleUnlock, syncTitleUnlock } from './components/title-unlock.js';
import { setupPwa, registerReloadGuard } from './shared/pwa.js';
import { bindQuickInput, quickInput, renderLogin, renderShell, stopMobileRecordBar, syncQuickComposerDialog, closeQuickComposerDialog } from './components/header.js';
import { db } from './shared/data.js';
import {teacherPending,pendingBadge} from './shared/teacher-pending.js';
import { installGlobalEvents } from './shared/events.js';
import { state, store } from './shared/state.js';
import { classroomLocked } from './shared/classroom-lock.js';
import { $, toast, btn } from './shared/ui.js';
import { dashboard } from './tabs/dashboard.js';
import { captureNavGlassPills, syncNavGlassPills } from './shared/nav-glass-pill.js';
if (window.top !== window.self) {
  document.documentElement.innerHTML = '';
  location.replace('about:blank');
}
function applyTeacherRoute(value){
  const route=teacherRoute(value,{songRequestsEnabled:db()?.settings?.[0]?.songRequestsEnabled!==false});
  Object.assign(state,{tab:route.tab,recordsSection:route.recordsSection,scheduleSection:route.scheduleSection,toolsSection:route.toolsSection,scheduleManage:route.scheduleManage});
  if(route.analysisSection)state.analysisSection=route.analysisSection;
  if(route.settingsSection)state.settingsCategory=route.settingsSection;
  if(route.squareSection)state.squareSection=route.squareSection;
  return route;
}
export function navigate(tab) {
  const route=applyTeacherRoute(tab);
  history.pushState(null,'','#'+encodeURIComponent(route.hash));
  render();
  const key=route.tab==='기록·살피기'?({사건:'incidents','학생 분석':'students','마음 지도 분석':'surveys'}[route.recordsSection]||'records'):route.tab==='준비하기'?(route.scheduleSection==='알림장'?'notices':'schedule'):route.tab==='수업도구'?(route.toolsSection==='자리'?'seats':'tools'):({살림:'economy','우리 반':'square',설정:'settings'}[route.tab]);
  if(key&&!loadedScreen(key))return loadScreen(key).then(()=>render(),()=>render());
  return Promise.resolve();
}
export function setScheduleManage(manage = '') {
  state.scheduleManage = manage === '과제' || manage === '루틴' ? manage : '';
  state.tab = '준비하기';
  state.scheduleSection='일정';
  history.replaceState(null, '', '#' + encodeURIComponent(state.scheduleManage || '준비하기'));
  render();
  if (state.scheduleManage) requestAnimationFrame?.(() => document.getElementById?.('schedule-manage')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}
function readTabHash() {
  let tab;
  try {
    tab = decodeURIComponent(location.hash.slice(1));
  } catch {
    return;
  }
  const route=applyTeacherRoute(tab);
  history.replaceState(null,'','#'+encodeURIComponent(route.hash));
}
window.addEventListener('hashchange', () => {
  readTabHash();
  render();
});
readTabHash();
let lastStudentScrollKey = null;
let localFinanceRefresh=null;
function settleLocalFinance(){
 if(localFinanceRefresh||!['local','demo'].includes(store.mode)||!store.db||store.busy||!financeSettleOps(store.db).length)return;
 const scope=store.mode+':'+store.classId;
 localFinanceRefresh=store.financeAction('refresh').then(()=>{
  if(scope!==store.mode+':'+store.classId)return;
  if(state.studentUser&&!state.impersonatingStudentId){const student=store.db.students.find(s=>s.id===state.studentUser.id);if(student)state.studentSnapshot=loadedScreen('student')?.studentSnapshot(store.db,student);}
  render();
 }).catch(error=>toast(error.message)).finally(()=>{localFinanceRefresh=null;});
}
let hydrationScheduled=false;
let classScoreRefresh=null;
function settleClassScoreWeek(){
 if(classScoreRefresh||!store.db?.settings?.[0]?.classScore?.enabled)return;
 const scope=store.mode+':'+store.classId;
 classScoreRefresh=refreshClassScoreWeek(store,state,{canApply:()=>!document.hidden&&navigator.onLine!==false&&!document.querySelector('#modal[open]')&&!document.activeElement?.closest?.('input,textarea,select,[contenteditable=true]')}).then(changed=>{
  if(!changed||scope!==store.mode+':'+store.classId)return;
  if(state.locked)screenAction('classroom','classroom').catch(error=>toast(error.message));else render();
 }).catch(error=>toast(error.message)).finally(()=>{classScoreRefresh=null;});
}
export function render() {
  syncScheduleExpansionTab(state.tab);
  settleClassScoreWeek();
  settleLocalFinance();
  stopMobileRecordBar();
  syncViewportPreview(!!db()&&!(state.studentPasswordPending||state.viewMode==='student'||state.studentUser||state.impersonatingStudentId));
  dismissDateRange();
  dismissDatePicker();
  loadedScreen('tools')?.syncToolsVisibility();
  // 잠금이 걸린 화면은 새로고침 뒤에도 풀리지 않는다.
  if (state.locked) {clearSelectionMotion();closeQuickComposerDialog();return;}
  if (state.studentPasswordPending || state.viewMode === 'student' || state.studentUser || state.impersonatingStudentId) {
    clearSelectionMotion();
    state.quickComposerOpen = false;
    closeQuickComposerDialog();
    document.title = '학생 화면 · 오늘의 별';
    state.actions.clear();
    document.querySelector('.print-root')?.remove();
    document.body.classList.remove('report-open');
    const studentScreen=loadedScreen('student');
    if(!studentScreen){$('#app').innerHTML=lazyView('student','renderStudentShell');return;}
    const {renderStudentShell,studentViewScrollKey}=studentScreen;
    const scrollY = window.scrollY;
    $('#app').innerHTML = renderStudentShell();
    loadedScreen('economy')?.syncGroupBuyDialog();
    syncFinanceTimer();
    syncMeetingRefresh();
    const titleSnapshot = state.studentSnapshot;
    if (titleSnapshot?.student && !state.impersonatingStudentId) {
      syncTitleUnlock(titleSnapshot, `${store.mode}:${store.classId}:${titleSnapshot.student.id}`);
    } else clearTitleUnlock();
    const key = studentViewScrollKey();
    window.scrollTo?.(0, key === lastStudentScrollKey ? scrollY : 0);
    lastStudentScrollKey = key;
    return;
  }
  lastStudentScrollKey = null;
  clearTitleUnlock();
  document.querySelector('.print-root')?.remove();
  document.body.classList.remove('report-open');
  if (!db()) {
    clearSelectionMotion();
    closeQuickComposerDialog();
    document.title = '오늘의 별';
    renderLogin();
    return;
  }
  if (classroomLocked()) {
    screenAction('classroom','classroom').catch(error=>toast(error.message));
    return;
  }
  if(![...TEACHER_MENU,'수업도구'].includes(state.tab))applyTeacherRoute(state.tab);
  document.title = state.tab === '기록·살피기' && state.recordsSection==='학생 분석' ? '학생 분석 · 오늘의 별' : '오늘의 별';
  const selectionBefore = captureSelectionMotion();
  const navGlassBefore = captureNavGlassPills();
  const shell=renderShell(renderTab);
  $('#app').innerHTML=store.partial?`<aside class="boot-status" role="status"><span>${store.hydrationError?'과거 자료를 이어 받지 못했습니다. 연결을 확인해 주세요.':'기본 화면이 준비되었습니다. 과거 자료를 이어 불러오는 중…'}</span>${store.hydrationError?btn('다시 시도',()=>{store.ensureFullSnapshot().catch(()=>{});render();}):''}${btn('로그아웃',async()=>{await store.logout();render();})}</aside><div class="boot-preview" inert aria-busy="true">${shell}</div>`:shell;
  if(store.partial&&!store.hydrationError&&!store.fullLoad&&!hydrationScheduled){hydrationScheduled=true;requestAnimationFrame(()=>{hydrationScheduled=false;store.ensureFullSnapshot().catch(()=>{});});}
  syncQuickComposerDialog();
  syncNavGlassPills(navGlassBefore);
  bindQuickInput();
  animateSelectionMotion(selectionBefore);
  bindTimetableDrag();
  loadedScreen('economy')?.syncGroupBuyDialog();
  syncFinanceTimer();
  syncMeetingRefresh();
}
window.addEventListener('startoday-sync', () => {
  if (state.locked) {
    const top = document.querySelector('.lockscreen')?.scrollTop || 0,
      roster = document.querySelector('.classroom-students')?.scrollTop || 0;
    screenAction('classroom','classroom').catch(error=>toast(error.message));
    requestAnimationFrame(() => {
      const screen = document.querySelector('.lockscreen'),
        grid = document.querySelector('.classroom-students');
      if (screen) screen.scrollTop = top;
      if (grid) grid.scrollTop = roster;
    });
    return;
  }
  if (state.studentUser && !state.impersonatingStudentId && ['demo', 'local'].includes(store.mode)) {
    const student = db()?.students.find(s => s.id === state.studentUser.id && !s.deletedAt);
    if (!student) return;
    state.studentSnapshot = loadedScreen('student')?.studentSnapshot(db(), student);
    state.studentUser = state.studentSnapshot.student;
  }
  if (state.tab === '설정' && loadedScreen('settings')?.refreshRosterNicknames()) return;
  render();
});
window.addEventListener('startoday-auth', () => {
  state.quickComposerOpen=false;
  state.selected = [];
  render();
});
window.addEventListener('startoday-error', e => toast(e.detail));
window.addEventListener('online', () => {toast('네트워크가 연결되었습니다. 새로고침으로 최신 자료를 확인하세요.');settleClassScoreWeek();});
window.addEventListener('offline', () => toast('네트워크 연결이 끊겼습니다. 클라우드 저장은 연결 후 다시 시도하세요.'));
let finishBoot;
export const appReady=new Promise(resolve=>{finishBoot=resolve;});
export async function boot() {
  store.connecting=true;
  renderLogin();
  try {
    await store.connect();
    store.connecting=false;
    render();
  } catch (e) {
    store.connecting=false;
    if (!store.db?.settings?.length) store.db = null;
    render();
    toast(e.message + ' · SQL 적용 및 config.js 설정을 확인하세요.');
  }finally{finishBoot();}
}
installGlobalEvents();
installTeacherRefresh(store,state);
setInterval(settleClassScoreWeek,30000);
window.addEventListener('focus',settleClassScoreWeek);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)settleClassScoreWeek();});
registerReloadGuard(()=>!!(store.busy||store.syncLoading||store.fullLoad));
setupPwa();
boot();
function sectionNav(label,tabs,current,select,counts={}){return `<nav class="teacher-section-tabs" aria-label="${label}">${tabs.map(tab=>btn(`<span>${tab}</span>${pendingBadge(counts[tab])}`,()=>navigate(select(tab)),'choice-chip'+(current===tab?' active':''),`aria-label="${tab}" ${counts[tab]?`aria-description="처리 대기 ${counts[tab]}건"`:''} aria-pressed="${current===tab}"`)).join('')}</nav>`;}
// 기록·살피기: 전체 기록 → 사건 묶기 → 학생 분석 → 마음 지도 분석 → 칭찬·신고 순서로,
// 하루 기록이 사건·분석·행발 초안으로 이어지는 흐름을 한 메뉴에 둔다.
// 대시보드의 대기 칩은 '기록·살피기/칭찬·신고'로 바로 들어와 여기서 승인·반려·확인을 끝낸다.
function recordsWorkspace(){return sectionNav('기록·살피기 구역',['전체 기록','사건','학생 분석','마음 지도 분석','칭찬·신고'],state.recordsSection,tab=>tab==='전체 기록'?'기록·살피기':'기록·살피기/'+tab,{'전체 기록':teacherPending(db()).records,'칭찬·신고':teacherPending(db()).records})+quickInput()+(state.recordsSection==='사건'?lazyView('incidents','incidentsView'):state.recordsSection==='학생 분석'?lazyView('students','studentsView'):state.recordsSection==='마음 지도 분석'?lazyView('surveys','teacherSurveys'):state.recordsSection==='칭찬·신고'?lazyView('praise','praiseReviewSection'):lazyView('records','recordsView'));}
function scheduleWorkspace(){return sectionNav('준비하기 구역',['일정','알림장'],state.scheduleSection,tab=>tab==='일정'?'준비하기':'준비하기/알림장')+(state.scheduleSection==='알림장'?lazyView('notices','noticesView'):lazyView('schedule','calendarView'));}
function toolsWorkspace(){return sectionNav('수업도구 구역',['도구','자리'],state.toolsSection,tab=>tab==='도구'?'수업도구':'수업도구/자리')+`<div class="tools-notice-action">${btn('알림장 보기',()=>openNoticeBoard(db()))}</div>`+(state.toolsSection==='자리'?lazyView('seats','seatsView'):lazyView('tools','toolsView'));}
function renderTab() {
  if(store.partial&&state.tab!=='오늘')return '<section class="panel" role="status">전체 자료를 이어 불러오고 있습니다…</section>';
  return ({'오늘':dashboard,'기록·살피기':recordsWorkspace,'우리 반':()=>{const module=loadedScreen('square');if(module&&state.squareSection){module.setTeacherSquareTab(state.squareSection);state.squareSection='';}return lazyView('square','teacherSquareView');},'준비하기':scheduleWorkspace,'살림':()=>lazyView('economy','economyView'),'수업도구':toolsWorkspace,'설정':()=>lazyView('settings','settingsView')}[state.tab]||dashboard)();
}
