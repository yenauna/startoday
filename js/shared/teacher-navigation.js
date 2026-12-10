import {isSettingsCategory,settingsCategoryFor} from './settings-navigation.js';
// 주소 호환과 메뉴 구성을 한곳에서 관리한다.
export const TEACHER_MENU = ['대시보드','기록','일정','경제','광장','설정'];
export function teacherRoute(value='대시보드', options={}) {
  value=typeof value==='string'?value:'대시보드';
  const aliases = {'사건':'기록/사건','통계':'기록/학생 분석','학생':'기록/학생 분석','학생 분석':'기록/학생 분석','학생 종합 분석':'기록/학생 분석/생기부','알림장':'일정/알림장','자리':'수업도구/자리','시간표·일정':'일정','과제':'일정/과제','루틴':'일정/루틴','학급회의':'광장/투표','투표':'광장/투표','회의록':'광장/회의록','설문':'광장/설문','자료실':'광장/자료실'};
  const [candidate,section='',view='']=(Object.hasOwn(aliases,value)?aliases[value]:value).split('/');
  const tab=[...TEACHER_MENU,'수업도구'].includes(candidate)?candidate:'대시보드';
  const recordsSection=tab==='기록'&&['통계','학생 분석'].includes(section)?'학생 분석':tab==='기록'&&section==='사건'?'사건':'전체 기록';
  const analysisSection=recordsSection==='학생 분석'&&['생기부','생기부 · AI 작업'].includes(view)?'ai':'observations';
  const scheduleSection=tab==='일정'&&section==='알림장'?'알림장':'일정';
  const toolsSection=tab==='수업도구'&&section==='자리'?'자리':'도구';
  const scheduleManage=tab==='일정'&&['과제','루틴'].includes(section)?section:'';
  const squareSections={'투표':'votes','회의록':'minutes','학급 헌법':'constitution','설문':'survey','칭찬·신고':'praise','노래 신청':'songs','책방':'books','책방 관리':'books','자료실':'resources'};
  // 설정에서 '광장 노래 신청'을 끈 학급(options.songRequestsEnabled === false)은 그 경로를 받지 않아
  // 광장의 첫 구역으로 떨어진다.
  const songOff=options.songRequestsEnabled===false;
  const squareSection=tab==='광장'&&Object.hasOwn(squareSections,section)&&!(songOff&&squareSections[section]==='songs')?squareSections[section]:'';
  const settingsSection=tab==='설정'&&isSettingsCategory(section)?settingsCategoryFor(section):'';
  const suffix=settingsSection|| (tab==='기록'&&recordsSection!=='전체 기록'?recordsSection:tab==='일정'?(scheduleManage|| (scheduleSection==='알림장'?'알림장':'')):tab==='수업도구'&&toolsSection==='자리'?'자리':squareSection?(squareSection==='books'?'책방':section):'');
  return {...(settingsSection?{settingsSection}:{}),...(recordsSection==='학생 분석'?{analysisSection}:{}),tab,recordsSection,scheduleSection,toolsSection,scheduleManage,squareSection,hash:tab+(suffix?'/'+suffix:'')+(recordsSection==='학생 분석'&&analysisSection==='ai'?'/생기부':'')};
}
export function quickComposerVisible(state) {
  return state.tab==='기록'&&(state.recordsSection||'전체 기록')==='전체 기록'||!!state.quickComposerOpen||!!state.selected?.length;
}
// 기록 탭 '전체 기록'은 본문 안 입력창을 그대로 쓰고, 그 밖의 화면은 팝업으로 띄운다.
export function quickComposerInline(state) {
  const s=state||{};
  if(s.tab==='기록'&&(s.recordsSection||'전체 기록')==='전체 기록')return true;
  return !s.quickComposerOpen&&!!s.selected?.length;
}
export function quickComposerDialog(state) {
  const s=state||{};
  return !!s.quickComposerOpen&&!(s.tab==='기록'&&(s.recordsSection||'전체 기록')==='전체 기록');
}
