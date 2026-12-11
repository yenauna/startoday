// 학생·교사 화면의 큰 탭과 우리 반 안쪽 탭 이름을 한곳에 모아 두어 문구를 쉽게 바꿀 수 있게 한다.
// icon은 교사 화면과 같은 1.5px 라인 SVG 이름이다(js/components/icons.js).
// B안 최종 구조: 학생 오늘 / 할 일 / 모으기 / 우리 반.
// '오늘'과 '우리 반'은 교사 화면과 이름·순서를 맞추고, 책방·담벼락·내 소식함 위치도 같다.
export const STUDENT_MAIN_TABS = [
  {key: 'home', label: '오늘', icon: 'home'},
  {key: 'tasks', label: '할 일', icon: 'assignments'},
  {key: 'economy', label: '모으기', icon: 'market'},
  {key: 'square', label: '우리 반', icon: 'plaza'}
];
// 학생 화면에는 캐릭터(아바타) 탭을 따로 두지 않는다. 옷장은 프로필 카드의
// '내 옷장' 버튼으로만 들어가고, 옷 가게도 옷장 안에서만 갈 수 있다.
// 투표·회의록은 '학급회의' 한 탭으로 합쳤다(안쪽에서 투표·회의록을 나눈다).
// '자료실'은 '우리 반 담벼락'으로 이름을 바꿨다. 비밀자료(내 소식함)는 담벼락과 따로 둔다.
export const STUDENT_SQUARE_TABS = [
  {key: 'meetings', label: '학급회의'},
  {key: 'books', label: '책방'},
  {key: 'resources', label: '우리 반 담벼락'},
  {key: 'constitution', label: '학급 헌법'},
  {key: 'praise', label: '칭찬·신고'},
  {key: 'survey', label: '설문'},
  {key: 'songs', label: '노래 신청'}
];
// 위치와 이름은 공유하고 책방 안쪽 내용은 역할별로 그린다.
export const TEACHER_SQUARE_TABS = [...STUDENT_SQUARE_TABS];
// 설정에서 '우리 반 노래 신청'을 끄면 두 화면 모두 이 함수로 구역 목록에서 '노래 신청'을 뺀다.
// 숨긴 구역의 기록(song_requests)은 그대로 두고, 주소로 그 구역에 들어와도 첫 구역으로 돌려보낸다.
export function squareTabs(enabled = true, teacher = false) {
  const tabs=teacher?TEACHER_SQUARE_TABS:STUDENT_SQUARE_TABS;
  return enabled === false ? tabs.filter(tab => tab.key !== 'songs') : [...tabs];
}
export function firstSquareTab(enabled = true, teacher = false) {
  return squareTabs(enabled,teacher)[0]?.key || 'votes';
}
export function isSquareTab(key, enabled = true, teacher = false) {
  return squareTabs(enabled,teacher).some(tab => tab.key === key);
}
export function revealSelectedSquareTab(nav) {
  const active=nav?.querySelector('[aria-pressed="true"]');
  if(!active||nav.scrollWidth<=nav.clientWidth)return;
  const a=active.getBoundingClientRect(),n=nav.getBoundingClientRect();
  nav.scrollLeft+=a.left<n.left?a.left-n.left:a.right>n.right?a.right-n.right:0;
}
