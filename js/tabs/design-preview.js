// 2026-12-05 임시 '디자인' 탭.
// 색감 시안을 고르면 화면 뿌리(html[data-design])에 바로 적용되어, 이 탭에 그대로 그린
// 실제 대시보드와 다른 탭 화면이 같은 색으로 바뀐다. 비교가 끝나면 docs/design-theme-tab-2026-12-05.md
// 순서대로 지운다. 저장 경로(DB)는 건드리지 않고 state.designTheme만 쓴다.
import { render } from '../app.js';
import { state } from '../shared/state.js';
import { btn, esc } from '../shared/ui.js';
import { DESIGN_THEMES, applyDesignTheme } from '../shared/design-theme.js';
import { dashboard } from './dashboard.js';
import { icon } from '../components/icons.js';

const SWATCHES = {
  sky: [['바탕', '#F4F8FF'], ['하늘빛', '#D2E8FF'], ['히어로', '#10274A'], ['포인트', '#F6C344']],
  sage: [['바탕', '#FAF8F3'], ['세이지', '#4E7261'], ['딥 네이비', '#182B49'], ['별 골드', '#F6C344'], ['미완료', '#B4736A']]
};

export function designView() {
  const current = state.designTheme === 'sage' ? 'sage' : 'sky';
  const head = `<header class="design-compare-head"><div class="design-compare-title"><h2>디자인 비교 <small>임시 탭</small></h2><p>색감만 바꿔 봅니다. 고른 색감은 대시보드·기록·설정 등 실제 화면 전체에 바로 적용돼요. 비교가 끝나면 알려 주세요.</p></div><div class="design-switch" role="group" aria-label="색감 시안">${DESIGN_THEMES.map(theme => btn(theme.label, () => {
    state.designTheme = theme.key;
    applyDesignTheme(theme.key);
    render();
  }, current === theme.key ? 'active' : '', `data-design-theme="${theme.key}" aria-pressed="${current === theme.key}"`)).join('')}</div></header>`;
  const palette = DESIGN_THEMES.map(theme => `<li class="design-swatch-row${current === theme.key ? ' is-current' : ''}"><strong>${esc(theme.label)}</strong><span class="design-swatch-note">${esc(theme.note)}</span><span class="design-swatch-chips">${(SWATCHES[theme.key] || []).map(([name, value]) => `<span class="design-swatch" title="${esc(name)} ${esc(value)}"><i style="background:${esc(value)}" aria-hidden="true"></i>${esc(name)}</span>`).join('')}</span></li>`).join('');
  return `<section class="design-compare-page" data-design-current="${current}">
    ${head}
    <ul class="design-swatch-list" aria-label="시안 색 값">${palette}</ul>
    <div class="design-compare-live">
      <div class="design-compare-live-head">${icon('dashboard')}<span>지금 화면 그대로 · 실제 대시보드</span></div>
      <div class="design-live-frame">${dashboard()}</div>
    </div>
  </section>`;
}
