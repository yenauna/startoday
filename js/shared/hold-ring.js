// 길게 눌러 실행하는 버튼의 진행 표시를 '테두리 링'으로 그린다.
// 버튼 크기·여백·글자 위치는 그대로 두고, 테두리를 따라 선이 차오르기만 한다.
// 그래야 누르는 동안 버튼이 커지거나 흔들려 양옆 버튼을 밀지 않고, 손가락에 진행이 가려지지도 않는다.
// 진행률은 pathLength=1로 정규화해 0~1만 넘긴다(버튼 크기가 달라도 같은 코드).
const NS = 'http://www.w3.org/2000/svg';

function size(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function layout(button, shape, track, bar) {
  const width = size(button.offsetWidth) || size(button.clientWidth);
  const height = size(button.offsetHeight) || size(button.clientHeight);
  if (!width || !height) return false;
  if (shape === 'circle') {
    const r = Math.max(1, Math.min(width, height) / 2 - 1.5);
    for (const node of [track, bar]) {
      if (!node) continue;
      node.setAttribute('cx', String(width / 2));
      node.setAttribute('cy', String(height / 2));
      node.setAttribute('r', String(r));
    }
  } else {
    // 테두리 안쪽 1px에 맞춘 둥근 사각형. 둥글기는 버튼의 실제 모서리를 따른다.
    const radius = Math.max(0, parseFloat(globalThis.getComputedStyle?.(button)?.borderTopLeftRadius || '0') || 0);
    const w = Math.max(1, width - 2), h = Math.max(1, height - 2);
    const r = Math.max(0, Math.min(radius > 0 ? radius - 1 : 0, w / 2, h / 2));
    for (const node of [track, bar]) {
      if (!node) continue;
      node.setAttribute('x', '1');
      node.setAttribute('y', '1');
      node.setAttribute('width', String(w));
      node.setAttribute('height', String(h));
      node.setAttribute('rx', String(r));
    }
  }
  button.querySelector?.(':scope > .hold-ring')?.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return true;
}

function build(shape) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'hold-ring');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const tag = shape === 'circle' ? 'circle' : 'rect';
  const track = document.createElementNS(NS, tag);
  track.setAttribute('class', 'hold-ring-track');
  const bar = document.createElementNS(NS, tag);
  bar.setAttribute('class', 'hold-ring-bar');
  for (const node of [track, bar]) {
    node.setAttribute('fill', 'none');
    node.setAttribute('pathLength', '1');
  }
  bar.setAttribute('stroke-dasharray', '1');
  bar.style.strokeDashoffset = '1';
  svg.append(track, bar);
  svg.style.opacity = '0';
  return svg;
}

// 버튼에 링을 준비한다. 이미 있으면 크기만 다시 맞춘다(누르기 직전에 부른다).
export function holdRing(button, shape = 'rect') {
  if (!button || typeof document === 'undefined' || typeof document.createElementNS !== 'function') return null;
  let svg = button.querySelector?.(':scope > .hold-ring');
  if (!svg) {
    svg = build(shape);
    button.insertBefore(svg, button.firstChild);
    button.classList?.add('has-hold-ring');
  }
  const track = svg.querySelector('.hold-ring-track');
  const bar = svg.querySelector('.hold-ring-bar');
  if (!bar) return null;
  layout(button, shape, track, bar);
  return {svg, bar};
}

export function paintHoldRing(ring, value) {
  if (!ring?.bar) return;
  const amount = Math.max(0, Math.min(1, Number(value) || 0));
  ring.bar.style.strokeDashoffset = String(1 - amount);
  if (ring.svg) ring.svg.style.opacity = amount > 0 ? '1' : '0';
}
