import {resourcesView} from '../components/resources-view.js';
import {teacherBooksView} from '../components/books-teacher.js';
import {teacherConstitutionView} from '../components/constitution-view.js';
import {db, commit, up} from '../shared/data.js';
import {store} from '../shared/state.js';
import {teacherSurveys,teacherSurveyStatus} from './surveys.js';
import {meetingsView} from './meetings.js';
import {teacherPraisePane} from '../components/praise-view.js';
import {teacherSongPane} from '../components/song-view.js';
import {squareTabs, firstSquareTab, isSquareTab,revealSelectedSquareTab} from '../shared/student-tabs.js';
import {settings} from '../shared/data.js';
import * as C from '../core.js';
import {render} from '../app.js';
import {teacherPending,pendingBadge} from '../shared/teacher-pending.js';
import {btn, esc} from '../shared/ui.js';
import {screenAction} from '../shared/lazy-screens.js';

const openReportRecord=(...args)=>screenAction('records','recordEditor',...args);

// 교사 우리 반은 공통 구역과 책방 승인 관리를 한 탭에 모은다.
// 학급회의는 투표·회의록을 한 구역에 모아 그리고, 칭찬·신고는 기록 탭 처리 창과 같은 내용을 그대로 쓴다.
// 마음 지도 분석은 기록·살피기 탭으로 옮겼고, 여기서는 제출 현황만 한 줄로 보여 준다.
let teacherSquareTab = 'meetings';
function keepSquareTabVisible(){
  revealSelectedSquareTab(document.querySelector('.teacher-square>.square-subtabs'));
}
window.addEventListener('resize',keepSquareTabVisible,{passive:true});
function songRequestsOn() {
  return C.isSongRequestsEnabled(settings());
}
export function teacherSquareTabKey() {
  return teacherSquareTab;
}
export function setTeacherSquareTab(key) {
  // '노래 신청'을 끈 학급은 그 주소로 들어와도 첫 번째 보이는 구역으로 보낸다.
  teacherSquareTab = isSquareTab(key, songRequestsOn(),true) ? key : firstSquareTab(songRequestsOn(),true);
}
export function teacherSquareView() {
  setTimeout(keepSquareTabVisible,0);
  const enabled = songRequestsOn();
  const pending=teacherPending(db()),counts={praise:pending.records,songs:pending.songs,books:pending.books};
  if (!isSquareTab(teacherSquareTab, enabled,true)) teacherSquareTab = firstSquareTab(enabled,true);
  const nav = `<nav class="economy-subtabs square-subtabs" aria-label="우리 반 구역">${squareTabs(enabled,true).map(({key, label}) => btn(`<span>${esc(label)}</span>${pendingBadge(counts[key])}`, () => {
    teacherSquareTab = key;
    render();
  }, teacherSquareTab === key ? 'active' : '', `aria-label="${esc(label)}" ${counts[key]?`aria-description="처리 대기 ${counts[key]}건"`:''} aria-pressed="${teacherSquareTab === key}" data-square-tab="${key}"`)).join('')}</nav>`;
  const body = teacherSquareTab === 'resources' ? resourcesView(C.resourceProjection(db(),null,true),teacherResourceAct,render,store.mode+':'+store.classId+':'+settings().academicYear,C.activeStudents(db())) : teacherSquareTab === 'books' ? teacherBooksView() : teacherSquareTab === 'constitution' ? teacherConstitutionView(settings(),text=>commit([up('settings',{...db().settings[0],classConstitution:text})]),render,store.mode+':'+store.classId+':'+settings().academicYear) : teacherSquareTab === 'meetings' ? meetingsView() : teacherSquareTab === 'praise' ? teacherPraisePane(openReportRecord) : teacherSquareTab === 'survey' ? teacherSurveyStatus() : teacherSquareTab === 'songs' ? teacherSongPane() : meetingsView();
  return `<main class="teacher-square" data-square-section="${esc(teacherSquareTab)}">${nav}<div class="teacher-square-body">${body}</div></main>`;
}

let resourceSaving=false;
async function teacherResourceAct(action,payload={}){
 if(resourceSaving)throw Error('처리 중입니다. 잠시 후 다시 시도하세요.');resourceSaving=true;
 try{await store.resourcesAction(action,payload);render();}catch(error){throw Error(C.resourcesMessage(error));}finally{resourceSaving=false;}
}
