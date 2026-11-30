// 학생·교사 화면의 큰 탭과 광장 안쪽 탭 이름을 한곳에 모아 두어 문구를 쉽게 바꿀 수 있게 한다.
export const STUDENT_MAIN_TABS = [
  {key: 'home', label: '별빛 교실'},
  {key: 'economy', label: '경제'},
  {key: 'square', label: '광장'}
];
export const STUDENT_SQUARE_TABS = [
  {key: 'votes', label: '투표'},
  {key: 'minutes', label: '회의록'},
  {key: 'praise', label: '칭찬·신고'},
  {key: 'survey', label: '설문'},
  {key: 'songs', label: '노래 신청'}
];
// 교사 화면도 같은 다섯 구역을 쓴다. 두 화면의 이름이 어긋나지 않게 같은 목록을 공유한다.
export const TEACHER_SQUARE_TABS = STUDENT_SQUARE_TABS;
