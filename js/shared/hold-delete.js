// 길게 눌러 삭제: 누르는 동안 버튼 테두리를 따라 링이 차오르고, 다 찬 순간에만 실행한다.
// 버튼 크기·자리(z-index·transform)는 누르는 동안에도 바뀌지 않는다. 예전처럼 1.4배로 커지며
// 양옆 버튼을 밀거나 손가락에 가려지는 일이 없도록, 진행은 테두리 링에서만 보여 준다.
import {holdRing, paintHoldRing} from './hold-ring.js';
const active = new Set();
// A completed hold can remove its touch target before pointerup. Swallow only
// that sequence's synthetic click, so it cannot hit the undo button underneath.
const completedPointers = new Set();
let suppressClickUntil = 0;
document.addEventListener('pointerdown', e => {suppressClickUntil = 0; completedPointers.delete(e.pointerId);}, true);
document.addEventListener('pointerup', e => {
  if (completedPointers.delete(e.pointerId)) {suppressClickUntil = performance.now() + 500; e.preventDefault();}
}, true);
document.addEventListener('click', e => {
  if (e.detail && performance.now() < suppressClickUntil) {suppressClickUntil = 0; e.preventDefault(); e.stopImmediatePropagation();}
}, true);
const stopActive = () => active.forEach(control => control.stop());
window.addEventListener('blur', stopActive);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopActive(); });

export function attachHoldDelete(btn, onConfirm) {
  if (btn._holdDelete) return;
  btn._holdDelete = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const holdSec = 1.2;
  // 진행률만 스프링으로 다룬다. 다 찬 뒤나 손을 뗀 뒤에는 부드럽게 잦아든다.
  const S = (x, k = 400, c = 30) => ({x, v: 0, t: x, k, c: reduce ? 2 * Math.sqrt(k) : c});
  const p = S(0, 260, 14);
  let mode = 'idle', holding = false, raf = 0, last = 0, pointer = null, key = null, ring = null;
  const control = {stop};
  function resetPaint() {
    paintHoldRing(ring, 0);
    btn.classList.remove('is-holding');
  }
  function tick(now) {
    if (!btn.isConnected || btn.disabled && mode !== 'done') {
      holding = false; raf = 0; active.delete(control); resetPaint(); mode = 'idle'; p.x = p.v = p.t = 0; return;
    }
    const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
    for (let k = 0; k < 4; k++) {
      const sub = dt / 4;
      if (holding) {
        p.x = Math.min(1, p.x + sub / holdSec); p.v = 0; p.t = p.x;
        if (p.x >= 1) { complete(); break; }
      } else {
        const a = -p.k * (p.x - p.t) - p.c * p.v;
        p.v += a * sub; p.x += p.v * sub;
        if (Math.abs(p.x - p.t) < .001 && Math.abs(p.v) < .001) { p.x = p.t; p.v = 0; }
      }
    }
    paintHoldRing(ring, p.x);
    if (mode === 'done') { raf = 0; active.delete(control); return; }
    const settled = !holding && p.x <= .001 && Math.abs(p.v) < .001;
    if (settled) { raf = 0; active.delete(control); resetPaint(); return; }
    raf = requestAnimationFrame(tick);
  }
  function ensureLoop() { if (!raf) { active.add(control); last = performance.now(); raf = requestAnimationFrame(tick); } }
  function start() {
    if (mode !== 'idle' || btn.disabled) return;
    holding = true; mode = 'holding';
    ring = holdRing(btn, 'circle');
    btn.classList.add('is-holding');
    paintHoldRing(ring, 0.001);
    ensureLoop();
  }
  function stop() {
    if (mode !== 'holding') return;
    holding = false; mode = 'idle'; pointer = null; key = null;
    btn.classList.remove('is-holding');
    if (p.x < 1) { p.t = 0; p.k = 260; p.c = reduce ? 2 * Math.sqrt(260) : 14; }
    if (reduce) { p.x = p.v = 0; paintHoldRing(ring, 0); return; }
    ensureLoop();
  }
  function complete() {
    holding = false; mode = 'done';
    paintHoldRing(ring, 1);
    if (pointer !== null) completedPointers.add(pointer);
    // No circle morph or extra delay: persistence begins on the full frame.
    Promise.resolve().then(onConfirm).catch(error => { console.error(error); }).finally(() => {
      if (!btn.isConnected) return;
      mode = 'idle'; p.x = p.v = p.t = 0; resetPaint();
    });
  }
  btn.addEventListener('pointerdown', e => {if (e.button !== 0 || !e.isPrimary) return; pointer = e.pointerId; start(); try {btn.setPointerCapture(e.pointerId);} catch {}});
  btn.addEventListener('pointerup', e => {if (e.pointerId === pointer) stop();});
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('lostpointercapture', stop);
  btn.addEventListener('blur', stop);
  btn.addEventListener('keydown', e => {if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {e.preventDefault(); key = e.key; start();}});
  btn.addEventListener('keyup', e => {if (e.key === key) {e.preventDefault(); stop();}});
  btn.addEventListener('click', e => {e.preventDefault(); e.stopPropagation();});
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
