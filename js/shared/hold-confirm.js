// Hold to Delete — 되돌릴 수 없는 초기화 버튼을 1.2초 동안 누르면 안쪽이 차오르고,
// 차오른 순간에만 실행한다. 손을 떼면 스프링처럼 줄어들어 실수로 눌리지 않는다.
const jobs = new Map();
let seq = 0;
const HOLD_MS = 1200;
const reduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const esc = text => String(text).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

export function holdConfirm(label, onConfirm, {done = '처리 중…', cls = '', attrs = '', description = '길게 누르면 실행됩니다.'} = {}) {
  const id = 'hold-confirm-' + (++seq);
  jobs.set(id, {onConfirm, done});
  return `<button type="button" class="hold-confirm${cls ? ' ' + cls : ''}" data-hold-confirm="${id}" aria-description="${esc(description)}" ${attrs}><span class="hold-confirm-fill" aria-hidden="true"></span><span class="hold-confirm-text"><span class="hold-confirm-label">${label}</span><span class="hold-confirm-done" aria-hidden="true">${done}</span></span></button>`;
}

const timers = new WeakMap();
function paint(button, value) {
  const fill = button.querySelector('.hold-confirm-fill');
  if (fill) fill.style.transform = `scaleX(${Math.max(0, Math.min(1, value))})`;
}
function release(button, immediate) {
  const state = timers.get(button);
  if (!state?.holding) return;
  state.holding = false;
  cancelAnimationFrame(state.raf);
  if (!state.succeeded) {
    button.classList.remove('is-holding');
    if (immediate || reduce()) paint(button, 0);
    else {
      // 손을 떼면 남아 있던 만큼이 짧게 튀어 오른 뒤 0으로 잦아든다.
      const from = state.value;
      const started = performance.now();
      const settle = now => {
        const t = Math.min(1, (now - started) / 220);
        paint(button, from * (1 - t) * (1 - t));
        if (t < 1) timers.set(button, {...state, raf: requestAnimationFrame(settle)});
        else paint(button, 0);
      };
      timers.set(button, {...state, raf: requestAnimationFrame(settle)});
    }
  }
}
function begin(button, pointerId) {
  const job = jobs.get(button.dataset.holdConfirm);
  if (!job || button.disabled || timers.get(button)?.holding) return;
  const state = {holding: true, value: 0, succeeded: false, raf: 0, started: performance.now(), pointerId};
  button.classList.add('is-holding');
  const step = now => {
    const current = timers.get(button);
    if (!current?.holding || !button.isConnected) return;
    const elapsed = reduce() ? HOLD_MS : now - current.started;
    current.value = Math.min(1, elapsed / HOLD_MS);
    paint(button, current.value);
    if (current.value >= 1) {
      current.holding = false;
      current.succeeded = true;
      button.classList.remove('is-holding');
      button.classList.add('is-done');
      button.setAttribute('aria-busy', 'true');
      const done = button.querySelector('.hold-confirm-done');
      if (done) done.textContent = job.done;
      Promise.resolve().then(job.onConfirm).catch(error => console.error(error)).finally(() => {
        if (!button.isConnected) return;
        button.classList.remove('is-done');
        button.removeAttribute('aria-busy');
        paint(button, 0);
      });
      return;
    }
    current.raf = requestAnimationFrame(step);
    timers.set(button, current);
  };
  state.raf = requestAnimationFrame(step);
  timers.set(button, state);
  try { if (pointerId !== undefined) button.setPointerCapture(pointerId); } catch {}
}
document.addEventListener('pointerdown', event => {
  const button = event.target.closest?.('[data-hold-confirm]');
  if (!button || event.button !== 0 || !event.isPrimary) return;
  event.preventDefault();
  begin(button, event.pointerId);
}, true);
document.addEventListener('pointerup', event => {
  const button = event.target.closest?.('[data-hold-confirm]');
  if (button) release(button);
  else document.querySelectorAll('[data-hold-confirm].is-holding').forEach(node => release(node));
}, true);
document.addEventListener('pointercancel', event => {
  document.querySelectorAll('[data-hold-confirm].is-holding').forEach(node => release(node, true));
}, true);
window.addEventListener('blur', () => document.querySelectorAll('[data-hold-confirm].is-holding').forEach(node => release(node, true)));
document.addEventListener('keydown', event => {
  const button = event.target.closest?.('[data-hold-confirm]');
  if (!button || (event.key !== ' ' && event.key !== 'Enter') || event.repeat) return;
  event.preventDefault();
  begin(button);
}, true);
document.addEventListener('keyup', event => {
  const button = event.target.closest?.('[data-hold-confirm]');
  if (!button || (event.key !== ' ' && event.key !== 'Enter')) return;
  event.preventDefault();
  release(button);
}, true);
