import {teacherConstitutionView} from '../components/constitution-view.js';
import {db, commit, up} from '../shared/data.js';
import {store} from '../shared/state.js';
import {teacherSurveys} from './surveys.js';
import {meetingsView} from './meetings.js';
import {teacherPraisePane} from '../components/praise-view.js';
import {teacherSongPane} from '../components/song-view.js';
import {squareTabs, firstSquareTab, isSquareTab} from '../shared/student-tabs.js';
import {settings} from '../shared/data.js';
import * as C from '../core.js';
import {render} from '../app.js';
import {btn, esc} from '../shared/ui.js';

// 교사 화면의 광장: 학생 화면과 같은 다섯 구역을 한 탭에 모은다.
// 투표·회의록은 학급회의 화면을 구역만 바꿔 그리고, 칭찬·신고는 기록 탭 처리 창과 같은 내용을 그대로 쓴다.
let teacherSquareTab = 'votes';
function songRequestsOn() {
  return C.isSongRequestsEnabled(settings());
}
export function teacherSquareTabKey() {
  return teacherSquareTab;
}
export function setTeacherSquareTab(key) {
  // '노래 신청'을 끈 학급은 그 주소로 들어와도 첫 번째 보이는 구역으로 보낸다.
  teacherSquareTab = isSquareTab(key, songRequestsOn()) ? key : firstSquareTab(songRequestsOn());
}
export function teacherSquareView() {
  const enabled = songRequestsOn();
  if (!isSquareTab(teacherSquareTab, enabled)) teacherSquareTab = firstSquareTab(enabled);
  const nav = `<nav class="economy-subtabs square-subtabs" aria-label="광장 구역">${squareTabs(enabled).map(({key, label}) => btn(label, () => {
    teacherSquareTab = key;
    render();
  }, teacherSquareTab === key ? 'active' : '', `aria-pressed="${teacherSquareTab === key}" data-square-tab="${key}"`)).join('')}</nav>`;
  const body = teacherSquareTab === 'constitution' ? teacherConstitutionView(settings(),text=>commit([up('settings',{...db().settings[0],classConstitution:text})]),render,store.mode+':'+store.classId+':'+settings().academicYear) : teacherSquareTab === 'minutes' ? meetingsView('minutes') : teacherSquareTab === 'praise' ? teacherPraisePane() : teacherSquareTab === 'survey' ? teacherSurveys() : teacherSquareTab === 'songs' ? teacherSongPane() : meetingsView('votes');
  return `<main class="teacher-square" data-square-section="${esc(teacherSquareTab)}">${nav}<div class="teacher-square-body">${body}</div></main>`;
}
