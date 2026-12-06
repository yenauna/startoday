// 학생이 '완료'를 누른 자리에서 터지는 별빛 파티클. 버튼의 유리 디자인은 그대로 두고
// 화면 위에 <canvas> 한 장을 겹쳐 중력 입자만 그린다.
import {prefersReducedMotion} from './spring.js';

const PARTICLE_COUNT = 36;
const PARTICLE_PALETTE = ['#FFFFFF', '#F4F4F5', '#E4E4E7', '#FDE047', '#93C5FD'];

let canvas = null, ctx = null, particles = [], frame = 0, dpr = 1;

function surface() {
  if (canvas?.isConnected) return canvas;
  canvas = document.createElement('canvas');
  canvas.className = 'burst-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  ctx = canvas.getContext('2d');
  return canvas;
}

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
}

// 휴대폰에서는 1, 큰 화면에서는 조금 더 크게 터지도록 화면 폭에 맞춰 scale만 곱한다.
const burstScale = () => Math.max(0.9, Math.min(1.5, window.innerWidth / 420));

function step() {
  const alive = [];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(dpr, dpr);
  for (const particle of particles) {
    particle.vx *= 0.98;
    particle.vy = particle.vy * 0.98 + 0.16;
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.life -= 1;
    if (particle.life <= 0) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    alive.push(particle);
  }
  ctx.restore();
  particles = alive;
  if (!particles.length) {
    frame = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  frame = requestAnimationFrame(step);
}

export function particleBurst(x, y, {scale = burstScale()} = {}) {
  if (prefersReducedMotion()) return;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  surface();
  if (canvas.width !== Math.round(window.innerWidth * Math.min(2, window.devicePixelRatio || 1))) resize();
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = (2.4 + Math.random() * 4.2) * scale;
    const life = 42 + Math.random() * 32;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - 1.8 * scale,
      life,
      maxLife: life,
      size: (1.5 + Math.random() * 2.2) * scale,
      color: PARTICLE_PALETTE[Math.floor(Math.random() * PARTICLE_PALETTE.length)]
    });
  }
  if (!frame) frame = requestAnimationFrame(step);
}

// 버튼 한가운데(키보드로 눌렀을 때)에서 터뜨린다.
export function burstFromControl(element) {
  const rect = element?.getBoundingClientRect?.();
  if (!rect) return;
  particleBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
}

export function burstFromEvent(event) {
  const element = event?.currentTarget || event?.target;
  const x = event?.clientX || 0, y = event?.clientY || 0;
  if (x || y) particleBurst(x, y);
  else burstFromControl(element?.closest?.('button') || element);
}
