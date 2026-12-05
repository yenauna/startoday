// Slide to Pay — 학생이 포인트를 쓰는 확정은 손잡이를 끝까지 밀어야 한다.
// 마우스·터치로 끌거나, 키보드로 초점을 두고 Space/Enter를 누르면 끝까지 밀린 뒤 실행된다.
const jobs = new Map();
let seq = 0;
const reduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const esc = text => String(text).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

export function slideAction(label, onConfirm, {done = '처리 중…', cls = '', attrs = '', description = '끝까지 밀면 확정됩니다.'} = {}) {
  const id = 'slide-action-' + (++seq);
  jobs.set(id, {onConfirm, done, label, description});
  return `<button type="button" class="slide-action${cls ? ' ' + cls : ''}" data-slide-action="${id}" aria-label="${esc(label)}" aria-description="${esc(description)}" ${attrs}><span class="slide-action-track"><span class="slide-action-fill" aria-hidden="true"></span><span class="slide-action-hint">${esc(label)}</span><span class="slide-action-thumb" aria-hidden="true">${arrow()}</span></span></button>`;
}
function arrow() {
  return '<svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12h14m-5.5-5.5L19 12l-5.5 5.5"/></svg>';
}
const live = new WeakMap();
function geometry(button) {
  const thumb = button.querySelector('.slide-action-thumb');
  return {width: button.clientWidth, thumb: thumb?.offsetWidth || 44};
}
function paint(button, progress) {
  const {width, thumb} = geometry(button);
  const travel = Math.max(0, width - thumb - 8);
  const clamp = Math.max(0, Math.min(1, progress));
  button.style.setProperty('--slide-progress', String(clamp));
  button.style.setProperty('--slide-x', `${clamp * travel}px`);
  button.classList.toggle('is-ready', clamp >= 0.86);
}
function settle(button, to, done) {
  const from = live.get(button)?.value ?? 0;
  cancelAnimationFrame(live.get(button)?.raf || 0);
  if (reduce()) {
    live.set(button, {value: to, raf: 0});
    paint(button, to);
    if (done) done();
    return;
  }
  const started = performance.now(), duration = to > from ? 320 : 260;
  const step = now => {
    const t = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const value = from + (to - from) * eased;
    // 마지막 프레임은 다음 프레임을 예약하지 않는다. 예약해 두면 같은 완료 콜백이
    // 한 번 더 불려 결제·기부가 두 번 실행될 수 있다.
    if (t < 1) { live.set(button, {value, raf: requestAnimationFrame(step)}); paint(button, value); return; }
    live.set(button, {value: to, raf: 0});
    paint(button, to);
    if (done) done();
  };
  live.set(button, {value: from, raf: requestAnimationFrame(step)});
}
function complete(button) {
  const job = jobs.get(button.dataset.slideAction);
  if (!job || button.dataset.sliding === 'done') return;
  button.dataset.sliding = 'done';
  button.classList.add('is-done');
  button.setAttribute('aria-busy', 'true');
  const hint = button.querySelector('.slide-action-hint');
  if (hint) hint.textContent = job.done;
  Promise.resolve().then(job.onConfirm).catch(error => console.error(error)).finally(() => {
    if (!button.isConnected) return;
    button.dataset.sliding = 'idle';
    button.classList.remove('is-done');
    button.removeAttribute('aria-busy');
    if (hint) hint.textContent = job.label;
    settle(button, 0);
  });
}
document.addEventListener('pointerdown', event => {
  const button = event.target.closest?.('[data-slide-action]');
  if (!button || event.button !== 0 || !event.isPrimary) return;
  if (button.disabled || button.dataset.sliding === 'done') return;
  const {thumb} = geometry(button);
  const startX = event.clientX;
  const from = live.get(button)?.value ?? 0;
  button.classList.add('is-dragging');
  try { button.setPointerCapture(event.pointerId); } catch {}
  const move = moveEvent => {
    const travel = Math.max(1, button.clientWidth - thumb - 8);
    const value = Math.max(0, Math.min(1, from + (moveEvent.clientX - startX) / travel));
    live.set(button, {value, raf: 0});
    paint(button, value);
  };
  const up = () => {
    button.removeEventListener('pointermove', move);
    button.removeEventListener('pointerup', up);
    button.removeEventListener('pointercancel', up);
    button.classList.remove('is-dragging');
    const value = live.get(button)?.value ?? 0;
    if (value >= 0.86) settle(button, 1, () => complete(button));
    else settle(button, 0);
  };
  button.addEventListener('pointermove', move);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
}, true);
document.addEventListener('keydown', event => {
  const button = event.target.closest?.('[data-slide-action]');
  if (!button || (event.key !== ' ' && event.key !== 'Enter') || event.repeat) return;
  if (button.disabled || button.dataset.sliding === 'done') return;
  event.preventDefault();
  button.classList.add('is-dragging');
  settle(button, 1, () => {
    button.classList.remove('is-dragging');
    complete(button);
  });
}, true);
