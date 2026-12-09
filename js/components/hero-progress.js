import {LOGO_STAR_PATH} from './icons.js';

export function heroProgressDots(completed, present) {
  const total = Math.max(0, Math.trunc(present) || 0);
  const done = Math.min(total, Math.max(0, Math.trunc(completed) || 0));
  const label = `완료 ${done} / ${total}명`;
  return `<div class="hero-progress" role="img" aria-label="${label}" title="${label}"><span class="hero-progress-dots" aria-hidden="true">${Array.from({length: total}, (_, i) => `<svg class="hero-progress-dot${i < done ? ' is-complete' : ''}" width="10" height="10" viewBox="0 0 100 100" focusable="false"><path d="${LOGO_STAR_PATH}"/></svg>`).join('')}</span><span class="hero-progress-label" aria-hidden="true">${label}</span></div>`;
}
