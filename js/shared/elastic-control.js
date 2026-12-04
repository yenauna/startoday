// Elastic Stepper / Slider — 수량 스텝퍼와 감도 슬라이더가 스프링처럼 살짝 튀었다가 자리 잡는다.
// 마크업: <div class="elastic-stepper" data-elastic-stepper data-step-field="amount">
//          <button data-step="-1">−</button><input name="amount"><button data-step="1">+</button></div>
// 슬라이더: <input type="range" data-elastic-range>
const reduce = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const SPRING = {k: 340, c: 18};

function bump(node) {
  if (!node || reduce()) return;
  node.classList.remove('is-bumping');
  void node.offsetWidth;
  node.classList.add('is-bumping');
}
function stepField(stepper, direction) {
  const field = stepper.querySelector(stepper.dataset.stepField ? `[name="${stepper.dataset.stepField}"]` : 'input');
  if (!field || field.disabled) return;
  const step = Number(field.step) || Number(stepper.dataset.step) || 1;
  const min = field.min === '' ? -Infinity : Number(field.min);
  const max = field.max === '' ? Infinity : Number(field.max);
  const current = Number(field.value) || 0;
  const next = Math.min(max, Math.max(min, current + direction * step));
  if (next === current) return;
  field.value = String(next);
  field.dispatchEvent(new Event('input', {bubbles: true}));
  field.dispatchEvent(new Event('change', {bubbles: true}));
  bump(stepper);
  bump(field);
}
document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-elastic-stepper] [data-step]');
  if (!button) return;
  event.preventDefault();
  stepField(button.closest('[data-elastic-stepper]'), Number(button.dataset.step) >= 0 ? 1 : -1);
});

// 슬라이더: 채워진 비율과 손잡이 튐을 한 프레임 루프에서 함께 처리한다.
const running = new Set();
function paintRange(input) {
  const min = Number(input.min || 0), max = Number(input.max || 100);
  const ratio = max === min ? 0 : (Number(input.value) - min) / (max - min);
  input.style.setProperty('--range-progress', String(Math.max(0, Math.min(1, ratio))));
}
function springThumb(input) {
  const state = input._elastic || (input._elastic = {value: 1, velocity: 0});
  state.value = 1;
  state.velocity = reduce() ? 0 : 6;
  if (running.has(input)) return;
  running.add(input);
  let last = performance.now();
  const step = now => {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    for (let i = 0; i < 4; i++) {
      const h = dt / 4;
      state.velocity += (-SPRING.k * state.value - SPRING.c * state.velocity) * h;
      state.value += state.velocity * h;
    }
    if (Math.abs(state.value) < 0.002 && Math.abs(state.velocity) < 0.02) {
      state.value = 0;
      state.velocity = 0;
      input.style.setProperty('--thumb-bump', '0');
      running.delete(input);
      return;
    }
    input.style.setProperty('--thumb-bump', String(state.value));
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
document.addEventListener('input', event => {
  const input = event.target.closest?.('input[data-elastic-range]');
  if (!input) return;
  paintRange(input);
  springThumb(input);
}, true);
document.addEventListener('pointerdown', event => {
  const input = event.target.closest?.('input[data-elastic-range]');
  if (!input) return;
  paintRange(input);
  springThumb(input);
}, true);
function paintAll(root = document) {
  root.querySelectorAll?.('input[data-elastic-range]').forEach(paintRange);
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => paintAll(), {once: true});
  else paintAll();
  window.addEventListener('startoday-sync', () => paintAll(), {passive: true});
}
