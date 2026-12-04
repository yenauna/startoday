// Pure classroom-tool helpers. No app/database writes or browser globals required.
export function toolCandidates(students, privateNames = false) {
  return students.filter(s => !s.deletedAt).sort((a, b) => a.no - b.no).map(s => ({
    id: String(s.id),
    label: privateNames ? s.alias || `${s.no}번` : `${s.no}. ${s.name}`
  }));
}
export function parseToolList(text) {
  return String(text).split(/[,，\r\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 200).map((label, index) => ({
    id: `item-${index}`,
    label: label.slice(0, 100)
  }));
}
export function shuffledTools(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function remainingTools(items, drawn, replacement = false) {
  return replacement ? [...items] : items.filter(item => !drawn.has(item.id));
}
export function toolClockValue(clock, instant) {
  return Math.max(0, clock.elapsed + (clock.started == null ? 0 : instant - clock.started));
}
export function formatToolTime(milliseconds, hundredths = false) {
  const centis = Math.floor(Math.max(0, milliseconds) / 10),
    seconds = Math.floor(centis / 100),
    minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}${hundredths ? '.' + String(centis % 100).padStart(2, '0') : ''}`;
}
export function clampToolWindow(rect, width, height) {
  const w = Math.max(Math.min(260, width), Math.min(rect.width, Math.max(260, width))),
    h = Math.max(200, Math.min(rect.height, Math.max(200, height)));
  return {
    left: Math.max(0, Math.min(rect.left, width - 60)),
    top: Math.max(0, Math.min(rect.top, height - 44)),
    width: w,
    height: h
  };
}
export const TOOL_RESIZE_DIRECTIONS = Object.freeze(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']);
// Drags one edge or corner by (dx, dy). The opposite edge stays put, so growing
// from the left or top moves the window instead of pushing its far side away.
export function resizeToolWindow(before, direction, dx, dy, width, height) {
  const dir = TOOL_RESIZE_DIRECTIONS.includes(direction) ? direction : 'se',
    base = {
      left: Number(before?.left) || 0,
      top: Number(before?.top) || 0,
      width: Math.max(0, Number(before?.width) || 0),
      height: Math.max(0, Number(before?.height) || 0)
    };
  const rect = {
    ...base
  };
  if (dir.includes('e')) rect.width = base.width + dx;
  if (dir.includes('w')) {
    rect.width = base.width - dx;
    rect.left = base.left + dx;
  }
  if (dir.includes('s')) rect.height = base.height + dy;
  if (dir.includes('n')) {
    rect.height = base.height - dy;
    rect.top = base.top + dy;
  }
  const clamped = clampToolWindow(rect, width, height);
  if (dir.includes('w')) clamped.left = Math.max(0, base.left + base.width - clamped.width);
  if (dir.includes('n')) clamped.top = Math.max(0, base.top + base.height - clamped.height);
  return clamped;
}
// Semi-implicit integration and circle/peg contacts for the canvas drop race.
export function stepToolRace(balls, pegs, dt, width, bottom, options = {}) {
  const {
    left = 0,
    right = width,
    random = Math.random
  } = options;
  const finishers = [];
  for (const b of balls) {
    if (b.rank) continue;
    const previousY = b.y;
    b.vy += 300 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < left + b.r) {
      b.x = left + b.r;
      b.vx = Math.abs(b.vx) * .78;
    }
    if (b.x > right - b.r) {
      b.x = right - b.r;
      b.vx = -Math.abs(b.vx) * .78;
    }
    for (const p of pegs) {
      let dx = b.x - p.x,
        dy = b.y - p.y,
        radius = b.r + p.r;
      if (Math.abs(dx) >= radius || Math.abs(dy) >= radius) continue;
      let dist = Math.hypot(dx, dy);
      if (dist < radius) {
        if (dist < .01) {
          dx = .1;
          dy = -1;
          dist = Math.hypot(dx, dy);
        }
        const nx = dx / dist,
          ny = dy / dist;
        b.x = p.x + nx * (radius + .1);
        b.y = p.y + ny * (radius + .1);
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 1.5 * dot * nx;
          b.vy -= 1.5 * dot * ny;
          b.collisions = (b.collisions || 0) + 1;
          b.contactRows = (b.contactRows || 0) | 1 << (p.row || 0);
          b.vx += (random() - .5) * 70;
        }
        b.vx += dx >= 0 ? 9 : -9;
        if (b.x < left + 24) b.vx = Math.abs(b.vx) + 20;
        if (b.x > right - 24) b.vx = -Math.abs(b.vx) - 20;
        b.vx = Math.max(-170, Math.min(170, b.vx));
      }
    }
    if (b.y >= bottom) {
      finishers.push({
        ball: b,
        fraction: (bottom - previousY) / Math.max(.0001, b.y - previousY)
      });
      b.y = bottom;
    }
  }
  let rank = balls.filter(b => b.rank).length;
  finishers.sort((a, b) => a.fraction - b.fraction).forEach(({
    ball
  }) => ball.rank = ++rank);
  return balls.every(b => b.rank);
}
export function defaultToolRect(index, width, height) {
  if (index === 0) return {
    left: 0,
    top: 0,
    width,
    height
  };
  const w = Math.min(width, Math.max(360, width * .58)),
    h = Math.min(height, Math.max(300, height * .78));
  return {
    left: Math.min(index * 26, Math.max(0, width - w)),
    top: Math.min(index * 24, Math.max(0, height - h)),
    width: w,
    height: h
  };
}
export function makeToolPegs(width = 640) {
  const pegs = [],
    left = 40,
    right = width - 40,
    spacing = 48;
  for (let row = 0; row < 9; row++) {
    const xs = [left, right];
    for (let x = left + (row % 2 ? spacing / 2 : spacing); x < right - 12; x += spacing) xs.push(x);
    for (const x of [...new Set(xs)].sort((a, b) => a - b)) pegs.push({
      x,
      y: 86 + row * 39,
      r: 6,
      row
    });
  }
  return pegs;
}
export function createToolRaceBalls(items, pegs, random = Math.random) {
  const lanes = pegs.filter(p => p.row === 0);
  if (!lanes.length) throw Error('출발 레인에 핀이 필요합니다.');
  const left = Math.min(...lanes.map(p => p.x)),
    right = Math.max(...lanes.map(p => p.x));
  return shuffledTools(items, random).map((item, i) => {
    const lane = lanes[Math.min(lanes.length - 1, Math.floor(random() * lanes.length))];
    return {
      ...item,
      x: Math.max(left + 12, Math.min(right - 12, lane.x + (random() - .5) * 8)),
      y: 18 - i * 28,
      vx: 0,
      vy: 12 + random() * 16,
      r: 12,
      rank: 0,
      collisions: 0
    };
  });
}
export function restoreToolRect(saved, index, width, height) {
  const valid = saved && ['left', 'top', 'width', 'height'].every(key => Number.isFinite(saved[key])) && saved.width > 0 && saved.height > 0;
  return clampToolWindow(valid ? saved : defaultToolRect(index, width, height), width, height);
}
// 소리신호등: 마이크 파형의 RMS를 0~100 음량으로 옮기고, 모드·민감도에 따라 램프 단계를 정한다.
// 램프 순서는 캡슐 안의 왼쪽부터 초록(0) · 노랑(1) · 빨강(2)이다.
export const SOUND_LIGHT_MODES = Object.freeze(['noise', 'speak']);
export const SOUND_LIGHT_LAMPS = Object.freeze(['green', 'yellow', 'red']);
// 소음 버전은 조용할 때 초록, 기준을 넘으면 노랑, 크게 넘으면 빨강.
// 발표 버전은 기준 이상으로 들리면 초록, 중간이면 노랑, 작으면 빨강.
export const SOUND_LIGHT_TEXTS = Object.freeze({
  noise: ['조용해요', '조금 커요', '목소리를 낮춰 주세요'],
  speak: ['잘 들려요!', '조금 더 크게!', '목소리가 작아요']
});
// -65dBFS를 0, -20dBFS를 100으로 두어 교실 마이크의 작은 소리부터 큰 소리까지 고르게 편다.
export function soundLightLevel(rms) {
  const value = Number(rms);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const db = 20 * Math.log10(Math.min(1, value) + 1e-6);
  return Math.max(0, Math.min(100, Math.round((db + 65) / 45 * 100)));
}
// 민감도 1(둔함) → 기준 65, 5 → 45, 10(예민함) → 20.
export function soundLightThreshold(sensitivity = 5) {
  const value = Number(sensitivity),
    step = Number.isFinite(value) ? Math.max(1, Math.min(10, Math.round(value))) : 5;
  return 70 - step * 5;
}
export function soundLightSignal(mode, level, sensitivity = 5) {
  const kind = mode === 'speak' ? 'speak' : 'noise',
    measure = Math.max(0, Math.min(100, Math.round(Number(level) || 0))),
    threshold = soundLightThreshold(sensitivity),
    index = kind === 'speak'
      ? (measure >= threshold ? 0 : measure >= threshold - 22 ? 1 : 2)
      : (measure < threshold ? 0 : measure < threshold + 22 ? 1 : 2);
  return {
    mode: kind,
    level: measure,
    threshold,
    index,
    lamp: SOUND_LIGHT_LAMPS[index],
    text: SOUND_LIGHT_TEXTS[kind][index]
  };
}
// 표본 사이의 음량이 튀지 않게 천천히 따라가게 한다(새 값 25%).
export function smoothSoundLevel(previous, next, weight = .25) {
  const before = Number.isFinite(Number(previous)) ? Number(previous) : 0;
  return before + (Number(next) - before) * weight;
}
export function preferredKoreanVoice(voices = []) {
  return voices.filter(v => /^ko(?:[-_]|$)/i.test(v.lang || '')).map((v, i) => ({
    v,
    i,
    quality: /natural|neural|신경망/i.test((v.name || '') + ' ' + (v.voiceURI || '')) ? 4 : /online|고품질/i.test((v.name || '') + ' ' + (v.voiceURI || '')) ? 3 : v.default ? 1 : 0
  })).sort((a, b) => b.quality - a.quality || a.i - b.i)[0]?.v || null;
}
