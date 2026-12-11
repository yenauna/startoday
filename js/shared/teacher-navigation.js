import {isSettingsCategory,settingsCategoryFor} from './settings-navigation.js';
// 주소 호환과 메뉴 구성을 한곳에서 관리한다.
// B안 최종 구조: 교사 오늘 / 기록·살피기 / 준비하기 / 우리 반 / 살림 / 설정.
// 별(성장)과 돈(살림)은 끝까지 분리한다.
export const TEACHER_MENU = ['오늘','기록·살피기','준비하기','우리 반','살림','설정'];
export function teacherRoute(value='오늘', options={}) {
  value=typeof value==='string'?value:'오늘';
  // 예전 주소·예전 이름은 새 메뉴로 이어진다. 같은 구역은 같은 해시로 정규화한다.
  const aliases = {'사건':'기록·살피기/사건','통계':'기록·살피기/학생 분석','학생':'기록·살피기/학생 분석','학생 분석':'기록·살피기/학생 분석','학생 종합 분석':'기록·살피기/학생 분석/생기부','칭찬·신고':'기록·살피기/칭찬·신고','칭찬요청':'기록·살피기/칭찬·신고','알림장':'준비하기/알림장','자리':'수업도구/자리','시간표·일정':'준비하기','과제':'준비하기/과제','루틴':'준비하기/루틴','매일 챙기기':'준비하기/루틴','학급회의':'우리 반/학급회의','투표':'우리 반/학급회의','회의록':'우리 반/학급회의','설문':'우리 반/설문','자료실':'우리 반/자료실'};
  const tabAliases = {'대시보드':'오늘','기록':'기록·살피기','일정':'준비하기','경제':'살림','광장':'우리 반'};
  const [rawCandidate,section='',view='']=(Object.hasOwn(aliases,value)?aliases[value]:value).split('/');
  const candidate=tabAliases[rawCandidate]||rawCandidate;
  const tab=[...TEACHER_MENU,'수업도구'].includes(candidate)?candidate:'오늘';
  const recordsSection=tab==='기록·살피기'&&['학생 분석','마음 지도 분석','칭찬·신고'].includes(section)?section:tab==='기록·살피기'&&section==='통계'?'학생 분석':tab==='기록·살피기'&&section==='사건'?'사건':'전체 기록';
  const analysisSection=recordsSection==='학생 분석'&&['생기부','생기부 · AI 작업'].includes(view)?'ai':'observations';
  const scheduleSection=tab==='준비하기'&&section==='알림장'?'알림장':'일정';
  const toolsSection=tab==='수업도구'&&section==='자리'?'자리':'도구';
  const scheduleManage=tab==='준비하기'&&['과제','루틴'].includes(section)?section:'';
  const squareSections={'학급회의':'meetings','투표':'meetings','회의록':'meetings','학급 헌법':'constitution','설문':'survey','칭찬·신고':'praise','노래 신청':'songs','책방':'books','책방 관리':'books','자료실':'resources'};
  // 설정에서 '우리 반 노래 신청'을 끈 학급(options.songRequestsEnabled === false)은 그 경로를 받지 않아
  // 우리 반의 첫 구역으로 떨어진다.
  const songOff=options.songRequestsEnabled===false;
  const squareSection=tab==='우리 반'&&Object.hasOwn(squareSections,section)&&!(songOff&&squareSections[section]==='songs')?squareSections[section]:'';
  const settingsSection=tab==='설정'&&isSettingsCategory(section)?settingsCategoryFor(section):'';
  const suffix=settingsSection|| (tab==='기록·살피기'&&recordsSection!=='전체 기록'?recordsSection:tab==='준비하기'?(scheduleManage|| (scheduleSection==='알림장'?'알림장':'')):tab==='수업도구'&&toolsSection==='자리'?'자리':squareSection?(squareSection==='books'?'책방':squareSection==='meetings'?'학급회의':section):'');
  return {...(settingsSection?{settingsSection}:{}),...(recordsSection==='학생 분석'?{analysisSection}:{}),tab,recordsSection,scheduleSection,toolsSection,scheduleManage,squareSection,hash:tab+(suffix?'/'+suffix:'')+(recordsSection==='학생 분석'&&analysisSection==='ai'?'/생기부':'')};
}
export function quickComposerVisible(state) {
  return state.tab==='기록·살피기'&&(state.recordsSection||'전체 기록')==='전체 기록'||!!state.quickComposerOpen||!!state.selected?.length;
}
// 기록·살피기 탭 '전체 기록'은 본문 안 입력창을 그대로 쓰고, 그 밖의 화면은 팝업으로 띄운다.
export function quickComposerInline(state) {
  const s=state||{};
  if(s.tab==='기록·살피기'&&(s.recordsSection||'전체 기록')==='전체 기록')return true;
  return !s.quickComposerOpen&&!!s.selected?.length;
}
export function quickComposerDialog(state) {
  const s=state||{};
  return !!s.quickComposerOpen&&!(s.tab==='기록·살피기'&&(s.recordsSection||'전체 기록')==='전체 기록');
}
