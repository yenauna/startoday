// 시안 비교용 색감 이름표. 실제 색 값은 css/nebula.css의 html[data-design="sage"] 블록 하나에 있다.
// 'sky'는 지금 앱의 기본 결(맑은 하늘 · 블루 화이트)이고 아무것도 덮지 않는다.
export const DESIGN_THEMES = [
  {key: 'sky', label: '현재 · 맑은 하늘', note: '바탕 #F4F8FF · 하늘빛 방사형 · 진한 남색 히어로'},
  {key: 'sage', label: '시안 B · 웜 아이보리 & 세이지 민트', note: '바탕 #FAF8F3 · 세이지 #4E7261 · 딥 네이비 #182B49 · 별 골드 #F6C344 · 미완료 테라 로즈'}
];
export function designThemeKey(value) {
  return DESIGN_THEMES.some(theme => theme.key === value) ? value : 'sky';
}
/** 화면 뿌리에 지금 고른 색감을 표시한다. 'sky'는 표시를 지워 기본 색으로 돌아간다. */
export function applyDesignTheme(value, root = document?.documentElement) {
  const key = designThemeKey(value);
  if (!root) return key;
  if (key === 'sky') root.removeAttribute('data-design');
  else root.setAttribute('data-design', key);
  return key;
}
