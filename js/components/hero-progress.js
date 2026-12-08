export function heroProgressDots(completed, present) {
  const total = Math.max(0, Math.trunc(present) || 0);
  const done = Math.min(total, Math.max(0, Math.trunc(completed) || 0));
  const label = `완료 ${done} / ${total}명`;
  return `<div class="hero-progress" role="img" aria-label="${label}" title="${label}"><span class="hero-progress-dots" aria-hidden="true">${Array.from({length: total}, (_, i) => `<span class="hero-progress-dot${i < done ? ' is-complete' : ''}"></span>`).join('')}</span><span class="hero-progress-label" aria-hidden="true">${label}</span></div>`;
}
