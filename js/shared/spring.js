// 2차 감쇠 스프링 — CSS 이징 대신 질량·강성·감쇠로 움직임을 적분한다.
// 프레임 간격이 튀어도 궤적이 달라지지 않도록 1/240초 하위 스텝으로 나누어 적분하고,
// 기기·브라우저마다 결과가 같은 requestAnimationFrame 위에서만 돌린다.
export const SPRING = {
  // 날짜 알약이 날짜 칸 사이를 미끄러질 때
  pill: {stiffness: 460, damping: 38, mass: 0.7},
  // 팝오버·오버레이가 열릴 때
  popover: {stiffness: 520, damping: 38, mass: 0.7},
  // 밀어서 확정 손잡이가 스냅할 때
  snap: {stiffness: 430, damping: 24, mass: 0.75}
};

export const prefersReducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

const REST_DISTANCE = 0.0008;
const REST_VELOCITY = 0.008;

/**
 * @param {object} options from·to(값), velocity(초기 속도), stiffness·damping·mass, onFrame(x, v), onDone(x)
 * @returns {{cancel: () => void}} 진행 중인 스프링을 멈춘다.
 */
export function spring({from = 0, to = 1, velocity = 0, stiffness = 460, damping = 38, mass = 0.7, onFrame, onDone, maxMs = 1000} = {}) {
  let x = from;
  let v = velocity;
  let raf = 0;
  let started = 0;
  let last = 0;
  let cancelled = false;
  const finish = () => {
    if (cancelled) return;
    cancelled = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    onFrame?.(to, 0);
    onDone?.(to);
  };
  const step = now => {
    if (cancelled) return;
    if (!started) {
      started = now;
      last = now;
    }
    let dt = Math.min(64, now - last) / 1000;
    last = now;
    while (dt > 0) {
      const h = Math.min(1 / 240, dt);
      const accel = (-stiffness * (x - to) - damping * v) / mass;
      v += accel * h;
      x += v * h;
      dt -= h;
    }
    onFrame?.(x, v);
    if (Math.abs(x - to) < REST_DISTANCE && Math.abs(v) < REST_VELOCITY) return finish();
    if (now - started > maxMs) return finish();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return {
    cancel() {
      if (cancelled) return;
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}
