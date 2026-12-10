import {icon} from '../components/icons.js';
import { revealCards } from '../shared/card-reveal.js';
import { preferredKoreanVoice } from '../shared/tools-core.js';
import { createFormatCards } from '../components/format-cards.js';
import { formatToolRange } from '../shared/tool-rich.js';
import { requestPwaInstall } from '../shared/pwa.js';
import * as C from '../core.js';
import { state, store } from '../shared/state.js';
import { toolCandidates, parseToolList, shuffledTools, remainingTools, toolClockValue, formatToolTime, clampToolWindow, defaultToolRect, restoreToolRect, resizeToolWindow, makeToolPegs, createToolRaceBalls, stepToolRace, SOUND_LIGHT_LAMPS, soundLightSignal, soundLightLevel, smoothSoundLevel } from '../shared/tools-core.js';
import { toolQrMatrix } from '../shared/tools-qr.js';
// This board never calls Store.commit. Only explicitly saved phrases/custom lists
// are written to its own local key. Roster names are read fresh from memory.
// 도구 이름과 1.5px 라인 아이콘. 이모지 대신 같은 선 굵기의 SVG를 쓴다.
const TOOL_TYPES = {
  timer: {label: '타이머', icon: 'timer'},
  stopwatch: {label: '스톱워치', icon: 'stopwatch'},
  board: {label: '타이핑 판서', icon: 'board'},
  speech: {label: '음성 안내', icon: 'speech'},
  random: {label: '랜덤뽑기', icon: 'dice'},
  qr: {label: 'QR코드', icon: 'qr'},
  soundLight: {label: '소리신호등', icon: 'sound'}
};
const toolLabel = type => TOOL_TYPES[type]?.label || '도구';
// 소리신호등 램프 안의 표정. OS 이모지 대신 1.5~2.6px 선의 작은 얼굴을 직접 그린다.
// 초록=편안한 웃음, 노랑=귀 기울이며 살짝 긴장, 빨강=깜짝 놀람.
const SOUND_FACES = {
  green: '<path d="M13.5 23.5c2.4-3.4 4.8-3.4 7.2 0"/><path d="M27.3 23.5c2.4-3.4 4.8-3.4 7.2 0"/><path d="M17.2 29.4c3.2 4.2 10.4 4.2 13.6 0"/><path d="M11.4 27.6c1.2.8 2 .8 3.2 0" opacity=".5"/><path d="M33.4 27.6c1.2.8 2 .8 3.2 0" opacity=".5"/>',
  yellow: '<circle cx="18.6" cy="23.4" r="2.6"/><circle cx="29.4" cy="23.4" r="2.6"/><circle cx="19.1" cy="23.9" r="1.05" fill="currentColor" stroke="none"/><circle cx="29.9" cy="23.9" r="1.05" fill="currentColor" stroke="none"/><path d="M13.6 17.4c2.6-2.2 5.4-2.2 7.6-.6"/><path d="M26.8 16.8c2.2-1.6 5-1.6 7.6.6"/><path d="M20.6 31.6h6.8"/>',
  red: '<circle cx="18.6" cy="22.6" r="3.1"/><circle cx="29.4" cy="22.6" r="3.1"/><circle cx="19.2" cy="23.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="30" cy="23.2" r="1.1" fill="currentColor" stroke="none"/><ellipse cx="24" cy="31.2" rx="3.4" ry="3.8"/><path d="M37.4 5.6c1.2 1.4 1.5 2.3 1.5 2.9a1.5 1.5 0 1 1-3 0c0-.6.3-1.5 1.5-2.9Z" stroke-width="1.5"/>'
};
function soundFace(lamp) {
  return '<svg class="tool-sound-face" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (SOUND_FACES[lamp] || '') + '</svg>';
}
const TOOL_PHRASES = ['자리에 앉아 바른 자세로 준비하세요.', '자리 정리하고 줄 서세요.', '선생님을 보세요. 주목!', '이야기를 멈추고 조용히 해 주세요.', '활동을 마무리하고 제자리로 돌아가세요.'];
let toolRoot = null,
  toolCanvas = null,
  toolScope = '',
  toolOverlay = false,
  toolZ = 1,
  toolSerial = 0,
  toolFrame = 0,
  toolAudio = null;
const toolWindows = new Map();
let toolBoardObserver = null;
let toolSpeechOwner = null,
  toolSpeechGeneration = 0,
  toolSpeechDelay = 0;
function readToolLayouts() {
  try {
    const value = JSON.parse(localStorage.getItem('startoday-tool-layouts-v1'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function saveToolLayout(w) {
  try {
    const layouts = readToolLayouts();
    layouts[w.type] = {
      ...w.rect
    };
    localStorage.setItem('startoday-tool-layouts-v1', JSON.stringify(layouts));
  } catch {
    toolNotice(w, '창 배치를 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.');
  }
}
function setToolDrawer(collapsed) {
  closeToolSettings();
  toolRoot.classList.toggle('tools-drawer-collapsed',collapsed);
  toolRoot.querySelector('.tools-top-bar').inert=collapsed;
  toolRoot.querySelector('.tools-reveal').hidden=!collapsed;
  toolRoot.querySelector('.tools-drawer-toggle').setAttribute('aria-expanded',String(!collapsed));
}
// 도구 바 설정(도구 바 위치·앱 설치)은 톱니바퀴를 눌렀을 때만 연다. 메뉴는 막대 밖(보드)에 붙여
// 막대의 가로 스크롤에 잘리지 않게 하고, 톱니바퀴 위치에 맞춰 보드 안쪽으로 밀어 넣는다.
function closeToolSettings(){
  const menu=toolRoot?.querySelector('.tools-settings-menu'),toggle=toolRoot?.querySelector('.tools-settings-toggle');
  if(!menu||menu.hidden)return;
  menu.hidden=true;
  toggle?.setAttribute('aria-expanded','false');
}
function openToolSettings(){
  const menu=toolRoot?.querySelector('.tools-settings-menu'),toggle=toolRoot?.querySelector('.tools-settings-toggle');
  if(!menu||!toggle)return;
  menu.hidden=false;
  toggle.setAttribute('aria-expanded','true');
  const board=toolRoot.getBoundingClientRect(),spot=toggle.getBoundingClientRect(),bar=toolRoot.querySelector('.tools-top-bar').getBoundingClientRect(),dock=toolRoot.dataset.dock||'top';
  menu.style.left='0px';menu.style.top='0px';
  const width=menu.offsetWidth,height=menu.offsetHeight,pad=8;
  let left=Math.round(spot.left-board.left),top=Math.round(Math.max(spot.bottom,bar.bottom)-board.top+6);
  if(dock==='left'||dock==='right'){left=Math.round(dock==='right'?spot.left-board.left-width-6:spot.right-board.left+6);top=Math.round(spot.top-board.top);}
  if(dock==='bottom')top=Math.round(Math.min(spot.top,bar.top)-board.top-height-6);
  if(left+width>board.width-pad)left=Math.round(board.width-pad-width);
  if(left<pad)left=pad;
  if(top+height>board.height-pad)top=Math.round(Math.min(spot.top,bar.top)-board.top-height-6);
  if(top<pad)top=pad;
  menu.style.left=left+'px';menu.style.top=top+'px';
}
function toggleToolSettings(){
  const menu=toolRoot?.querySelector('.tools-settings-menu');
  if(menu?.hidden)openToolSettings();else closeToolSettings();
}
function setToolDock(position,persist=true){
  const dock=['top','bottom','left','right'].includes(position)?position:'top';
  toolRoot.dataset.dock=dock;
  toolRoot.querySelectorAll('[data-tools-dock]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.toolsDock===dock));});
  if(persist)try{localStorage.setItem('startoday_tools_dock',dock);}catch{}
  closeToolSettings();
}
async function toggleToolBoardScreen() {
  if (document.fullscreenElement === toolRoot) {
    await document.exitFullscreen();
    return;
  }
  if (toolRoot.classList.contains('tools-board-screen')) {
    toolRoot.classList.remove('tools-board-screen');
    return;
  }
  toolRoot.classList.add('tools-board-screen');
  try {
    if (!toolRoot.requestFullscreen) throw Error('unsupported');
    await toolRoot.requestFullscreen();
  } catch {
    toolRoot.querySelector('.tools-board-status').textContent = '이 브라우저는 전체화면을 제한합니다. 앱 설치 또는 브라우저 전체화면을 이용하세요.';
  }
}
document.addEventListener('fullscreenchange', () => {
  if (toolRoot && document.fullscreenElement !== toolRoot) toolRoot.classList.remove('tools-board-screen');
});
function toolTeacher() {
  return !!store.db && state.viewMode !== 'student' && !state.studentUser && !state.studentPasswordPending;
}
function currentToolScope() {
  return `${store.mode}:${store.classId}:${store.user?.id || ''}`;
}
function toolElement(tag, cls = '', text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function toolButton(label, handler, cls = '') {
  const b = toolElement('button', cls, label);
  b.type = 'button';
  if(label==='닫기'||cls==='tools-window-close'){b.innerHTML=icon('close');b.setAttribute('aria-label','닫기');b.title='닫기';}
  b.onclick = handler;
  return b;
}
function toolIconButton(label,name,handler,cls='') {
  const button=toolButton('',handler,cls+' icon-button');
  button.innerHTML=icon(name);button.setAttribute('aria-label',label);button.title=label;
  return button;
}
function toolNotice(widget, message) {
  widget.status.textContent = message;
}
function toolSafe(handler, widget) {
  return async () => {
    try {
      await handler();
    } catch (error) {
      toolNotice(widget, error.message || '도구를 실행하지 못했습니다.');
    }
  };
}
function toolSaved() {
  try {
    const value = JSON.parse(localStorage.getItem('startoday-tools-v1'));
    return {
      phrases: Array.isArray(value?.phrases) ? value.phrases.filter(x => typeof x === 'string').slice(0, 30) : [],
      lists: Array.isArray(value?.lists) ? value.lists.filter(x => typeof x.name === 'string' && typeof x.text === 'string').slice(0, 30) : []
    };
  } catch {
    return {
      phrases: [],
      lists: []
    };
  }
}
function writeToolSaved(data) {
  localStorage.setItem('startoday-tools-v1', JSON.stringify(data));
}
export function toolsView() {
  setTimeout(() => {
    const host = document.getElementById('tools-tab-host');
    if (host && toolTeacher() && state.tab === '수업도구' && state.toolsSection!=='자리') mountToolBoard(host, false);
  }, 0);
  return '<div id="tools-tab-host"></div>';
}
export function openToolsOverlay() {
  if (!toolTeacher()) return;
  if (toolOverlay && toolRoot?.isConnected) {
    hideToolBoard();
    return;
  }
  mountToolBoard(document.body, true);
}
export function syncToolsVisibility() {
  if (!toolRoot) return;
  if (!toolTeacher() || toolScope !== currentToolScope()) {
    destroyToolBoard();
    return;
  }
  if (toolOverlay && !state.locked || !toolOverlay && (state.locked || state.tab !== '수업도구' || state.toolsSection==='자리')) hideToolBoard();
}
function mountToolBoard(host, overlay) {
  if (toolScope && toolScope !== currentToolScope()) destroyToolBoard();
  toolScope = currentToolScope();
  toolOverlay = overlay;
  if (!toolRoot) {
    toolRoot = toolElement('section', 'tools-board');
    toolRoot.setAttribute('aria-label', '교실 수업도구 캔버스');
    const heading = toolElement('div', 'tools-top-bar');
    const actions = toolElement('div', 'tool-controls');
    actions.setAttribute('role','group');actions.setAttribute('aria-label','도구 제어');
    const install = toolButton('앱 설치', async () => {
      closeToolSettings();
      if (!(await requestPwaInstall())) toolRoot.querySelector('.tools-board-status').textContent = '브라우저 메뉴의 앱 설치 / 홈 화면에 추가를 이용하세요.';
    }, 'tools-settings-install');
    const docks=toolElement('div','tools-dock-options');docks.setAttribute('role','group');docks.setAttribute('aria-label','도구 바 위치');
    for(const [key,label] of [['top','상'],['bottom','하'],['left','좌'],['right','우']]){const button=toolButton(label,()=>setToolDock(key));button.dataset.toolsDock=key;button.setAttribute('aria-label','도구 바 '+label);docks.append(button);}
    const settingsMenu=toolElement('div','tools-settings-menu');
    settingsMenu.hidden=true;
    settingsMenu.setAttribute('role','group');
    settingsMenu.setAttribute('aria-label','도구 설정');
    settingsMenu.append(toolElement('p','tools-settings-title','도구 바 위치'),docks,install);
    const settings=toolElement('div','tools-settings');
    const settingsToggle=toolIconButton('도구 설정','settings',toggleToolSettings,'tools-settings-toggle');
    settingsToggle.setAttribute('aria-label','도구 설정');
    settingsToggle.setAttribute('title','도구 설정');
    settingsToggle.setAttribute('aria-haspopup','true');
    settingsToggle.setAttribute('aria-expanded','false');
    settings.append(settingsToggle);
    const drawer = toolIconButton('도구 숨기기','hide', () => setToolDrawer(!toolRoot.classList.contains('tools-drawer-collapsed')), 'tools-drawer-toggle');
    drawer.setAttribute('aria-expanded', 'true');
    const boardStatus = toolElement('small', 'tools-board-status');
    boardStatus.setAttribute('role', 'status');
    const toolbar = toolElement('div', 'tools-toolbar');
    toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','수업도구 추가');
    for (const [type, meta] of Object.entries(TOOL_TYPES)) {
      const button = toolButton(meta.label, () => createToolWindow(type), 'tools-add');
      button.insertAdjacentHTML('afterbegin', icon(meta.icon));
      toolbar.append(button);
    }
    toolCanvas = toolElement('div', 'tools-canvas');
    toolCanvas.append(toolElement('p', 'tools-empty', '위에서 도구를 골라 함께 배치해 보세요.'));
    actions.append(toolIconButton('전체화면','fullscreen', toggleToolBoardScreen, 'tools-board-fullscreen'), drawer, settings, toolIconButton('닫기','close',hideToolBoard,'tools-overlay-close'));
    const reveal=toolButton('도구',()=>setToolDrawer(false),'tools-reveal');reveal.hidden=true;reveal.setAttribute('aria-label','도구 보이기');
    const divider=toolElement('div','tools-control-separator');divider.setAttribute('role','separator');
    heading.append(toolbar,divider,actions);
    toolRoot.append(toolCanvas,heading,boardStatus,settingsMenu,reveal);
    toolRoot.addEventListener('pointerdown', event => {
      if (!event.target.closest?.('.tools-settings, .tools-settings-menu')) closeToolSettings();
    });
    toolRoot.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeToolSettings();
    });
    let dock='top';try{dock=localStorage.getItem('startoday_tools_dock')||'top';}catch{}setToolDock(dock,false);
    toolBoardObserver = new ResizeObserver(() => {
      if (!toolRoot?.isConnected || !toolCanvas.clientWidth) return;
      for (const w of toolWindows.values()) {
        if (!w.maximized) w.rect = clampToolWindow(w.rect, toolCanvas.clientWidth, toolCanvas.clientHeight);
        applyToolRect(w);
      }
    });
    toolBoardObserver.observe(toolCanvas);
  }
  toolRoot.classList.toggle('tools-overlay', overlay);
  host.append(toolRoot);
  for (const w of toolWindows.values()) {
    if (!w.maximized) w.rect = clampToolWindow(w.rect, toolCanvas.clientWidth, toolCanvas.clientHeight);
    applyToolRect(w);
  }
  if (!toolFrame) toolFrame = requestAnimationFrame(tickToolBoard);
}
function hideToolBoard() {
  if (document.fullscreenElement === toolRoot) document.exitFullscreen?.().catch(() => {});
  toolRoot?.classList.remove('tools-board-screen');
  closeToolSettings();
  stopToolSpeech();
  for (const w of toolWindows.values()) {
    saveToolLayout(w);
    if (w.clock?.started != null) {
      w.clock.elapsed = toolClockValue(w.clock, performance.now());
      w.clock.started = null;
    }
    w.cancelAnimation?.();
    w.stopMic?.();
  }
  toolRoot?.remove();
  toolOverlay = false;
  cancelAnimationFrame(toolFrame);
  toolFrame = 0;
}
function destroyToolBoard() {
  hideToolBoard();
  for (const w of toolWindows.values()) {
    w.cleanup?.();
    w.observer?.disconnect();
  }
  toolWindows.clear();
  toolBoardObserver?.disconnect();
  toolBoardObserver = null;
  toolRoot = null;
  toolCanvas = null;
  toolScope = '';
}
function applyToolRect(w) {
  if (w.maximized) {
    Object.assign(w.el.style, {
      left: '0px',
      top: '0px',
      width: '100%',
      height: '100%'
    });
    return;
  }
  Object.assign(w.el.style, {
    left: w.rect.left + 'px',
    top: w.rect.top + 'px',
    width: w.rect.width + 'px',
    height: w.collapsed ? '' : w.rect.height + 'px'
  });
}
function createToolWindow(type) {
  if (!toolTeacher() || !toolCanvas) return;
  const index = toolWindows.size,
    id = 'tool-' + ++toolSerial,
    w = {
      id,
      type,
      rect: restoreToolRect(readToolLayouts()[type], index, toolCanvas.clientWidth, toolCanvas.clientHeight),
      maximized: false,
      collapsed: false
    };
  w.el = toolElement('article', 'tools-widget');
  w.el.dataset.toolId = id;
  w.el.dataset.toolType = type;
  w.el.setAttribute('aria-label', toolLabel(type));
  const head = toolElement('div', 'tools-window-head');
  const grip = toolElement('span', 'tools-window-grip', '⋮⋮');
  grip.setAttribute('aria-hidden', 'true');
  const headTitle = toolElement('strong', 'tools-window-title', toolLabel(type));
  headTitle.insertAdjacentHTML('afterbegin', icon(TOOL_TYPES[type]?.icon || 'tools'));
  head.append(grip, headTitle);
  const collapse = toolButton('—', () => toggleToolCollapse(w), 'tools-collapse');
  collapse.setAttribute('aria-label', '접어두기');
  collapse.setAttribute('aria-expanded', 'true');
  collapse.title = '접어두기 / 펴기';
  const maximize = toolButton('⛶', () => toggleToolMaximize(w), 'tools-maximize');
  maximize.setAttribute('aria-label', '캔버스 꽉 채우기/복원');
  maximize.title = '캔버스 꽉 채우기/복원';
  maximize.setAttribute('aria-pressed', 'false');
  const close = toolButton('✕', () => closeToolWindow(w), 'tools-window-close');
  close.setAttribute('aria-label', '닫기');
  head.append(collapse, maximize, close);
  w.body = toolElement('div', 'tools-window-body');
  w.status = toolElement('div', 'tools-status');
  w.status.setAttribute('role', 'status');
  w.el.append(head, w.body, w.status);
  w.handles = [];
  const directions = [['n', '위쪽'], ['s', '아래쪽'], ['e', '오른쪽'], ['w', '왼쪽'], ['ne', '오른쪽 위'], ['nw', '왼쪽 위'], ['se', '오른쪽 아래'], ['sw', '왼쪽 아래']];
  for (const [direction, label] of directions) {
    const handle = toolElement('div', `tools-resize-handle tools-resize-${direction}` + (direction === 'se' ? ' tools-resize' : ''));
    handle.dataset.resize = direction;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-label', direction === 'se' ? '크기 조절' : label + ' 크기 조절');
    handle.tabIndex = 0;
    bindToolResize(w, handle, direction);
    w.el.append(handle);
    w.handles.push(handle);
  }
  toolCanvas.querySelector('.tools-empty')?.remove();
  toolCanvas.append(w.el);
  toolWindows.set(id, w);
  w.rect = clampToolWindow(w.rect, toolCanvas.clientWidth, Math.max(600, toolCanvas.clientHeight));
  applyToolRect(w);
  w.el.onpointerdown = () => w.el.style.zIndex = String(++toolZ);
  bindToolMove(w, head);
  if (type === 'timer' || type === 'stopwatch') buildToolClock(w);
  if (type === 'board') buildToolWriting(w);
  if (type === 'speech') buildToolSpeech(w);
  if (type === 'random') buildToolRandom(w);
  if (type === 'qr') buildToolQr(w);
  if (type === 'soundLight') buildToolSoundLight(w);
  w.el.style.zIndex = String(++toolZ);
  avoidToolDock(w,head);
}
function avoidToolDock(w,head) {
  const canvas=toolCanvas.getBoundingClientRect(),bar=toolRoot.querySelector('.tools-top-bar').getBoundingClientRect();
  if(!bar.height)return;
  const box={left:bar.left-canvas.left,right:bar.right-canvas.left,top:bar.top-canvas.top,bottom:bar.bottom-canvas.top},height=head.offsetHeight;
  const covered=rect=>rect.left<box.right&&rect.left+rect.width>box.left&&rect.top<box.bottom&&rect.top+height>box.top;
  if(!covered(w.rect))return;
  const candidates=[{top:box.bottom+8},{left:box.right+8},{left:box.left-w.rect.width-8},{top:box.top-height-8}].map(pos=>clampToolWindow({...w.rect,...pos},toolCanvas.clientWidth,toolCanvas.clientHeight)).filter(rect=>!covered(rect));
  candidates.sort((a,b)=>Math.hypot(a.left-w.rect.left,a.top-w.rect.top)-Math.hypot(b.left-w.rect.left,b.top-w.rect.top));
  if(candidates[0]){w.rect=candidates[0];applyToolRect(w);}
}
function bindToolMove(w, head) {
  head.onpointerdown = e => {
    if (e.target.closest('button,input,select') || w.maximized) return;
    e.preventDefault();
    const x = e.clientX,
      y = e.clientY,
      before = {
        ...w.rect
      };
    head.setPointerCapture(e.pointerId);
    w.el.classList.add('tools-moving');
    const move = event => {
      const dx = event.clientX - x,
        dy = event.clientY - y;
      w.rect = clampToolWindow({
        ...before,
        left: before.left + dx,
        top: before.top + dy
      }, toolCanvas.clientWidth, Math.max(600, toolCanvas.scrollHeight));
      applyToolRect(w);
    };
    const end = () => {
      w.el.classList.remove('tools-moving');
      saveToolLayout(w);
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', end);
      head.removeEventListener('pointercancel', end);
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  };
}
function bindToolResize(w, handle, direction) {
  const bounds = () => [toolCanvas.clientWidth, Math.max(600, toolCanvas.scrollHeight)];
  const apply = (before, dx, dy) => {
    const [width, height] = bounds();
    return resizeToolWindow(before, direction, dx, dy, width, height);
  };
  handle.onpointerdown = e => {
    if (e.button !== 0 || w.maximized || w.collapsed) return;
    e.preventDefault();
    e.stopPropagation();
    const x = e.clientX,
      y = e.clientY,
      before = {
        ...w.rect
      };
    handle.setPointerCapture(e.pointerId);
    w.el.classList.add('tools-resizing');
    const move = event => {
      w.rect = apply(before, event.clientX - x, event.clientY - y);
      applyToolRect(w);
    };
    const end = () => {
      w.el.classList.remove('tools-resizing');
      saveToolLayout(w);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };
  handle.onkeydown = e => {
    if (!e.key.startsWith('Arrow') || w.maximized || w.collapsed) return;
    e.preventDefault();
    const step = e.shiftKey ? 40 : 20,
      dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0,
      dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
    w.rect = apply({
      ...w.rect
    }, dx, dy);
    applyToolRect(w);
    saveToolLayout(w);
  };
}
function toggleToolCollapse(w) {
  w.collapsed = !w.collapsed;
  w.el.classList.toggle('tools-collapsed', w.collapsed);
  const button = w.el.querySelector('.tools-collapse');
  if (button) {
    button.textContent = w.collapsed ? '▢' : '—';
    button.setAttribute('aria-label', w.collapsed ? '펴기' : '접어두기');
    button.setAttribute('aria-expanded', String(!w.collapsed));
  }
  if (!w.collapsed) w.el.style.zIndex = String(++toolZ);
  applyToolRect(w);
}
function toggleToolMaximize(w) {
  if (!w.maximized && w.collapsed) toggleToolCollapse(w);
  w.maximized = !w.maximized;
  w.el.classList.toggle('tools-maximized', w.maximized);
  w.el.querySelector('.tools-maximize').setAttribute('aria-pressed', String(w.maximized));
  w.el.style.zIndex = String(++toolZ);
  if (w.maximized) {
    toolCanvas.scrollTop = 0;
    toolCanvas.scrollLeft = 0;
  } else w.rect = clampToolWindow(w.rect, toolCanvas.clientWidth, toolCanvas.clientHeight);
  applyToolRect(w);
}
function closeToolWindow(w) {
  saveToolLayout(w);
  w.cleanup?.();
  w.cancelAnimation?.();
  if (toolSpeechOwner === w) stopToolSpeech();
  w.observer?.disconnect();
  w.el.remove();
  toolWindows.delete(w.id);
  if (!toolWindows.size) toolCanvas.append(toolElement('p', 'tools-empty', '위에서 도구를 골라 함께 배치해 보세요.'));
}
function tickToolBoard(now) {
  toolFrame = 0;
  if (!toolRoot?.isConnected) return;
  for (const w of toolWindows.values()) {
    if (w.clock) updateToolClock(w, now);
  }
  toolFrame = requestAnimationFrame(tickToolBoard);
}
function primeToolAudio() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    toolAudio ||= new Audio();
    if (toolAudio.state === 'suspended') toolAudio.resume().catch(() => {});
    return toolAudio;
  } catch {
    return null;
  }
}
function ringToolChime(w) {
  const audio = primeToolAudio();
  if (!audio) {
    toolNotice(w, '시간이 끝났습니다. 이 브라우저에서는 알림음을 사용할 수 없습니다.');
    return;
  }
  for (const [index, frequency] of [784, 988, 1175].entries()) {
    const oscillator = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime + index * .22;
    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(.15, t + .02);
    gain.gain.exponentialRampToValueAtTime(.001, t + .5);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(t);
    oscillator.stop(t + .52);
  }
}
function buildToolClock(w) {
  w.clock = {
    elapsed: 0,
    started: null
  };
  w.duration = 180000;
  w.notified = false;
  const display = toolElement('div', 'tool-clock-display');
  w.time = toolElement('output', 'tool-clock-number', '00:00');
  if (w.type === 'timer') {
    display.innerHTML = '<svg class="tool-clock-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-track"/><circle cx="60" cy="60" r="52" class="ring-progress"/></svg>';
    w.progress = display.querySelector('.ring-progress');
  }
  display.append(w.time);
  w.body.append(display);
  const controls = toolElement('div', 'tool-controls');
  if (w.type === 'timer') {
    const minutes = document.createElement('input'),
      seconds = document.createElement('input');
    minutes.type = seconds.type = 'number';
    minutes.min = seconds.min = '0';
    minutes.max = '999';
    seconds.max = '59';
    minutes.value = '3';
    seconds.value = '0';
    minutes.setAttribute('aria-label', '타이머 분');
    seconds.setAttribute('aria-label', '타이머 초');
    const set = () => {
      const m = Number(minutes.value),
        s = Number(seconds.value);
      if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || m > 999 || s < 0 || s > 59) {
        toolNotice(w, '분 0~999, 초 0~59를 입력하세요.');
        return;
      }
      w.duration = (m * 60 + s) * 1000;
      resetClock();
    };
    minutes.onchange = seconds.onchange = set;
    controls.append(minutes, toolElement('span', '', '분'), seconds, toolElement('span', '', '초'));
    for (const n of [1, 3, 5, 10]) controls.append(toolButton('+' + n + '분', () => {
      w.duration = Math.min(59999000, w.duration + n * 60000);
      minutes.value = String(Math.floor(w.duration / 60000));
      seconds.value = String(Math.floor(w.duration / 1000) % 60);
      w.notified = false;
    }));
  }
  const start = toolButton('시작', () => {
    if (w.clock.started == null) {
      if (w.type === 'timer' && toolClockValue(w.clock, performance.now()) >= w.duration) resetClock();
      w.clock.started = performance.now();
      w.notified = false;
      primeToolAudio();
      toolNotice(w, '실행 중');
    }
  });
  controls.append(start, toolButton('일시정지', () => {
    w.clock.elapsed = toolClockValue(w.clock, performance.now());
    w.clock.started = null;
    updateToolClock(w, performance.now());
    toolNotice(w, '일시정지');
  }), toolButton('리셋', () => resetClock()));
  const resetClock = () => {
    w.clock.elapsed = 0;
    w.clock.started = null;
    w.notified = false;
    if (w.laps) {
      w.laps.replaceChildren();
      w.lapCount = 0;
    }
    toolNotice(w, '준비');
    updateToolClock(w, performance.now());
  };
  if (w.type === 'stopwatch') {
    w.laps = toolElement('ol', 'tool-laps');
    w.lapCount = 0;
    controls.append(toolButton('랩타임', () => {
      if (w.clock.started == null) return;
      if (w.lapCount >= 10) {
        toolNotice(w, '랩타임은 최대 10개까지 기록합니다.');
        return;
      }
      w.lapCount++;
      w.laps.append(toolElement('li', '', formatToolTime(toolClockValue(w.clock, performance.now()), true)));
    }));
  }
  w.body.append(controls);
  if (w.laps) w.body.append(w.laps);
  updateToolClock(w, performance.now());
}
function updateToolClock(w, now) {
  const elapsed = toolClockValue(w.clock, now),
    timer = w.type === 'timer';
  if (timer && w.clock.started != null && elapsed >= w.duration && !w.notified) {
    w.clock.started = null;
    w.clock.elapsed = w.duration;
    w.notified = true;
    toolNotice(w, '시간이 끝났습니다!');
    ringToolChime(w);
  }
  w.time.textContent = formatToolTime(timer ? Math.ceil(Math.max(0, w.duration - elapsed) / 1000) * 1000 : elapsed, !timer);
  if (w.progress) {
    const ratio = w.duration ? Math.max(0, 1 - elapsed / w.duration) : 0;
    w.progress.style.strokeDasharray = '326.73';
    w.progress.style.strokeDashoffset = String(326.73 * (1 - ratio));
  }
}
function buildToolWriting(w) {
  const controls = toolElement('div', 'tool-controls tool-rich-controls'),
    editor = toolElement('div', 'tool-writing-preview tool-rich-editor theme-chalk');
  editor.contentEditable = 'true';
  editor.setAttribute('role', 'textbox');
  editor.setAttribute('aria-label', '판서 내용');
  editor.setAttribute('aria-multiline', 'true');
  editor.dataset.placeholder = '여기를 클릭해 안내를 바로 입력하세요.';
  editor.spellcheck = false;
  let remembered = null;
  const remember = () => {
    const selection = getSelection();
    if (selection.rangeCount && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode)) remembered = selection.getRangeAt(0).cloneRange();
  };
  document.addEventListener('selectionchange', remember);
  w.cleanup = () => document.removeEventListener('selectionchange', remember);
  const format = styles => {
    remembered = formatToolRange(editor, remembered, styles);
    if (!remembered) toolNotice(w, '서식을 바꿀 글자를 먼저 선택하세요.');
  };
  controls.append(createFormatCards({
    beforeOpen: remember,
    onSize: size => format({
      fontSize: size + 'pt'
    }),
    onColor: color => format({
      color
    })
  }));
  controls.append(toolButton('형광펜', () => format({
    backgroundColor: '#FFE066',
    color: '#172033'
  })), toolButton('B', () => {
    const node = remembered?.startContainer,
      element = node?.nodeType === 1 ? node : node?.parentElement;
    format({
      fontWeight: element && Number(getComputedStyle(element).fontWeight) >= 700 ? '400' : '800'
    });
  }, 'tool-rich-bold'));
  controls.onpointerdown = event => {
    if (event.target.closest('button')) event.preventDefault();
  };
  const theme = document.createElement('select');
  theme.setAttribute('aria-label', '칠판 테마');
  theme.innerHTML = '<option value="chalk">초록 칠판</option><option value="white">화이트보드</option><option value="dark">다크모드</option>';
  theme.onchange = () => editor.className = 'tool-writing-preview tool-rich-editor theme-' + theme.value;
  controls.append(theme);
  const plain = event => {
    event.preventDefault();
    const text = (event.clipboardData || event.dataTransfer)?.getData('text/plain');
    if (text) {
      editor.focus();
      const selection = getSelection(),
        range = selection.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0) : document.createRange();
      if (!editor.contains(range.startContainer)) {
        range.selectNodeContents(editor);
        range.collapse(false);
      }
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      remember();
    }
  };
  editor.onpaste = editor.ondrop = plain;
  w.body.append(controls, editor);
}
function stopToolSpeech() {
  toolSpeechGeneration++;
  clearTimeout(toolSpeechDelay);
  toolSpeechDelay = 0;
  window.speechSynthesis?.cancel();
  if (toolSpeechOwner) toolNotice(toolSpeechOwner, '정지');
  toolSpeechOwner = null;
}
function speakToolText(w, text) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    toolNotice(w, '이 브라우저는 음성 안내를 지원하지 않습니다.');
    return;
  }
  if (!text.trim()) {
    toolNotice(w, '읽을 문장을 입력하세요.');
    return;
  }
  stopToolSpeech();
  toolSpeechOwner = w;
  const generation = toolSpeechGeneration;
  const speak = () => {
    if (generation !== toolSpeechGeneration || toolSpeechOwner !== w || !w.el.isConnected) return;
    const utterance = new SpeechSynthesisUtterance(w.speechText.value.trim() || text);
    utterance.lang = 'ko-KR';
    utterance.rate = Number(w.voiceRate?.value || 1);
    utterance.pitch = Number(w.voicePitch?.value || 1);
    const voices = window.speechSynthesis.getVoices().filter(v => /^ko(?:[-_]|$)/i.test(v.lang));
    const voice = voices.find(v => (v.voiceURI || v.name) === w.voiceSelect?.value) || preferredKoreanVoice(voices);
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      if (generation !== toolSpeechGeneration) return;
      if (w.repeat.checked) toolSpeechDelay = setTimeout(speak, 2500);else {
        toolNotice(w, '낭독 완료');
        toolSpeechOwner = null;
      }
    };
    utterance.onerror = () => {
      if (generation === toolSpeechGeneration) {
        toolNotice(w, '음성을 재생하지 못했습니다. 브라우저 음성 설정을 확인하세요.');
        toolSpeechOwner = null;
      }
    };
    toolNotice(w, '음성 안내 중');
    window.speechSynthesis.speak(utterance);
  };
  speak();
}
function buildToolSpeech(w) {
  const voiceControls = toolElement('div', 'tool-controls tool-voice-controls');
  w.voiceSelect = document.createElement('select');
  w.voiceSelect.setAttribute('aria-label', '목소리 선택');
  const refreshVoices = () => {
    const previous = w.voiceSelect.value;
    w.voiceSelect.replaceChildren();
    const automatic = toolElement('option', '', '기기 기본 한국어 음성');
    automatic.value = '';
    w.voiceSelect.append(automatic);
    for (const voice of window.speechSynthesis?.getVoices() || []) if (/^ko(?:[-_]|$)/i.test(voice.lang)) {
      const option = toolElement('option', '', voice.name || voice.voiceURI || '한국어');
      option.value = voice.voiceURI || voice.name;
      w.voiceSelect.append(option);
    }
    const selected = w.voiceUserSelected && [...w.voiceSelect.options].some(o => o.value === previous) && previous ? previous : preferredKoreanVoice(window.speechSynthesis?.getVoices() || [])?.voiceURI || preferredKoreanVoice(window.speechSynthesis?.getVoices() || [])?.name || '';
    w.voiceSelect.value = selected;
  };
  w.voiceSelect.onchange = () => w.voiceUserSelected = !!w.voiceSelect.value;
  refreshVoices();
  window.speechSynthesis?.addEventListener?.('voiceschanged', refreshVoices);
  w.cleanup = () => window.speechSynthesis?.removeEventListener?.('voiceschanged', refreshVoices);
  w.voiceRate = document.createElement('select');
  w.voiceRate.setAttribute('aria-label', '낭독 속도');
  for (const speed of [.8, .95, 1, 1.2]) {
    const option = toolElement('option', '', String(speed) + 'x');
    option.value = String(speed);
    w.voiceRate.append(option);
  }
  w.voiceRate.value = '0.95';
  w.voicePitch = document.createElement('input');
  w.voicePitch.type = 'range';
  w.voicePitch.min = '0.5';
  w.voicePitch.max = '1.5';
  w.voicePitch.step = '0.1';
  w.voicePitch.value = '1';
  w.voicePitch.setAttribute('aria-label', '음조');
  voiceControls.append(w.voiceSelect, w.voiceRate, toolElement('span', '', '음조'), w.voicePitch);
  w.body.append(voiceControls);
  w.speechText = document.createElement('textarea');
  w.speechText.placeholder = '읽어 줄 문장을 입력하세요.';
  w.speechText.setAttribute('aria-label', '음성 안내 문장');
  const label = toolElement('label', 'tool-repeat'),
    repeat = document.createElement('input');
  repeat.type = 'checkbox';
  repeat.onchange = () => {
    if (!repeat.checked) {
      clearTimeout(toolSpeechDelay);
      toolSpeechDelay = 0;
    }
  };
  w.repeat = repeat;
  label.append(repeat, document.createTextNode('무한 반복 · 낭독 후 2.5초 간격'));
  const controls = toolElement('div', 'tool-controls');
  controls.append(toolButton('즉시 읽기', () => speakToolText(w, w.speechText.value)), toolButton('정지', stopToolSpeech), toolButton('내 문장으로 저장', toolSafe(() => {
    const value = w.speechText.value.trim();
    if (!value) throw Error('저장할 문장을 입력하세요.');
    const saved = toolSaved();
    if (!saved.phrases.includes(value) && saved.phrases.length >= 30) throw Error('내 문장은 최대 30개입니다. 기존 문장을 삭제하세요.');
    if (!saved.phrases.includes(value)) saved.phrases.push(value.slice(0, 1000));
    writeToolSaved(saved);
    refresh();
  }, w)));
  const presets = toolElement('div', 'tool-speech-presets');
  const refresh = () => {
    presets.replaceChildren();
    for (const [index, text] of [...TOOL_PHRASES, ...toolSaved().phrases].entries()) {
      const row = toolElement('div', 'tool-speech-row');
      row.append(toolButton(text, () => {
        w.speechText.value = text;
        speakToolText(w, text);
      }));
      if (index >= TOOL_PHRASES.length) row.append(toolButton('삭제', toolSafe(() => {
        const saved = toolSaved();
        saved.phrases = saved.phrases.filter(p => p !== text);
        writeToolSaved(saved);
        refresh();
      }, w)));
      presets.append(row);
    }
  };
  w.body.append(w.speechText, label, controls, presets);
  refresh();
}
function buildToolQr(w) {
  const input = document.createElement('textarea');
  input.placeholder = 'URL 또는 공지 텍스트를 입력하세요.';
  input.setAttribute('aria-label', 'QR 내용');
  const canvas = document.createElement('canvas');
  canvas.className = 'tool-qr-canvas';
  canvas.setAttribute('aria-label', '생성된 QR코드');
  w.body.append(input, canvas);
  const draw = () => {
    if (!input.value) {
      canvas.hidden = true;
      toolNotice(w, '내용을 입력하면 QR코드가 나타납니다.');
      return;
    }
    try {
      const matrix = toolQrMatrix(input.value),
        scale = 8,
        size = matrix.length + 8;
      canvas.width = canvas.height = size * scale;
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = '#000';
      matrix.forEach((row, y) => row.forEach((dark, x) => {
        if (dark) c.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
      }));
      canvas.hidden = false;
      toolNotice(w, '기기 카메라로 스캔하세요. ⛶ 버튼으로 캔버스에 꽉 채워 볼 수 있어요.');
    } catch (error) {
      canvas.hidden = true;
      toolNotice(w, error.message);
    }
  };
  input.oninput = draw;
  draw();
}
function buildToolSoundLight(w) {
  w.sound = {
    mode: 'noise',
    sensitivity: 5,
    level: 0,
    running: false,
    busy: false,
    stream: null,
    ctx: null,
    analyser: null,
    data: null,
    frame: 0
  };
  const stage = toolElement('div', 'tool-sound-stage');
  stage.dataset.soundMode = 'noise';
  const capsule = toolElement('div', 'tool-sound-capsule');
  capsule.setAttribute('role', 'img');
  capsule.setAttribute('aria-label', '소음 버전 · 조용해요');
  const lamps = SOUND_LIGHT_LAMPS.map(lamp => {
    const el = toolElement('span', 'tool-sound-lamp');
    el.dataset.lamp = lamp;
    el.insertAdjacentHTML('afterbegin', soundFace(lamp));
    capsule.append(el);
    return el;
  });
  const readout = toolElement('p', 'tool-sound-state', '조용해요');
  readout.dataset.soundState = 'green';
  readout.setAttribute('aria-live', 'polite');
  const gauge = toolElement('div', 'tool-sound-gauge');
  gauge.setAttribute('aria-hidden', 'true');
  const fill = toolElement('span', 'tool-sound-gauge-fill'),
    mark = toolElement('span', 'tool-sound-gauge-mark');
  gauge.append(fill, mark);
  const controls = toolElement('div', 'tool-sound-controls');
  const modes = toolElement('div', 'tool-sound-modes');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', '소리신호등 버전');
  const modeButtons = [['noise', '소음 버전'], ['speak', '발표 버전']].map(([mode, label]) => {
    const button = toolButton(label, () => setMode(mode), 'choice-chip');
    button.dataset.soundVersion = mode;
    modes.append(button);
    return button;
  });
  const sensitivity = document.createElement('input');
  sensitivity.type = 'range';
  sensitivity.min = '1';
  sensitivity.max = '10';
  sensitivity.step = '1';
  sensitivity.value = '5';
  // 감도 슬라이더: 손잡이가 스프링처럼 살짝 튀며 따라온다(js/shared/elastic-control.js).
  sensitivity.dataset.elasticRange = '';
  sensitivity.className = 'elastic-range';
  sensitivity.setAttribute('aria-label', '기준 민감도');
  const sensitivityValue = toolElement('output', 'tool-sound-sensitivity-value', '5');
  const sensitivityLabel = toolElement('label', 'tool-sound-sensitivity');
  sensitivityLabel.append(toolElement('span', '', '기준 민감도'), sensitivity, sensitivityValue);
  const toggle = toolButton('마이크 시작', toolSafe(toggleMic, w), 'primary tool-sound-toggle');
  toggle.setAttribute('aria-pressed', 'false');
  controls.append(modes, sensitivityLabel, toggle);
  const note = toolElement('small', 'tool-sound-note', '마이크는 이 도구를 켜 둔 동안에만 쓰고, 창을 닫거나 다른 화면으로 옮기면 바로 멈춥니다.');
  stage.append(capsule, readout, gauge, controls, note);
  w.body.append(stage);

  // 램프·문구·게이지·기준선을 한 번에 다시 칠한다. 값이 그대로일 때는 DOM을 건드리지 않는다.
  function paint() {
    const signal = soundLightSignal(w.sound.mode, w.sound.level, w.sound.sensitivity);
    lamps.forEach((el, index) => el.classList.toggle('is-on', index === signal.index));
    stage.dataset.soundLamp = signal.lamp;
    if (readout.textContent !== signal.text) readout.textContent = signal.text;
    readout.dataset.soundState = signal.lamp;
    if (!w.sound.running) {
      fill.style.width = '0%';
    } else fill.style.width = signal.level + '%';
    mark.style.left = signal.threshold + '%';
    capsule.setAttribute('aria-label', `${signal.mode === 'speak' ? '발표' : '소음'} 버전 · ${signal.text}`);
  }
  function setMode(mode) {
    w.sound.mode = mode === 'speak' ? 'speak' : 'noise';
    modeButtons.forEach(button => {
      const active = button.dataset.soundVersion === w.sound.mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    stage.dataset.soundMode = w.sound.mode;
    paint();
  }
  sensitivity.oninput = () => {
    w.sound.sensitivity = Number(sensitivity.value) || 5;
    sensitivityValue.textContent = String(w.sound.sensitivity);
    paint();
  };
  // 마이크 정지는 창 닫기·탭 이동(bindToolSoundLifecycle의 w.stopMic)·연결 끊김에서 모두 같은 함수를 쓴다.
  function stopMic(message = '') {
    if (w.sound.frame) cancelAnimationFrame(w.sound.frame);
    w.sound.frame = 0;
    try {
      w.sound.stream?.getTracks().forEach(track => track.stop());
    } catch {}
    try {
      w.sound.source?.disconnect?.();
      w.sound.ctx?.close?.();
    } catch {}
    w.sound.stream = null;
    w.sound.ctx = null;
    w.sound.source = null;
    w.sound.analyser = null;
    w.sound.data = null;
    w.sound.running = false;
    w.sound.level = 0;
    toggle.textContent = '마이크 시작';
    toggle.classList.remove('is-running');
    toggle.setAttribute('aria-pressed', 'false');
    paint();
    if (message) toolNotice(w, message);
  }
  async function toggleMic() {
    if (w.sound.running) {
      stopMic('마이크를 멈췄어요.');
      return;
    }
    if (w.sound.busy) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      toolNotice(w, '이 브라우저에서는 마이크를 쓸 수 없어요. 마이크를 지원하는 브라우저(크롬·엣지 최신 버전)에서 https 주소로 열어 주세요.');
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      toolNotice(w, '이 브라우저에서는 소리를 분석하지 못해요. 크롬·엣지 최신 버전에서 열어 주세요.');
      return;
    }
    w.sound.busy = true;
    toggle.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
      if (!w.el.isConnected) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const ctx = new AudioCtor();
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream),
        analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = .6;
      source.connect(analyser);
      Object.assign(w.sound, {stream, ctx, source, analyser, data: new Float32Array(analyser.fftSize), running: true, level: 0});
      stream.getAudioTracks().forEach(track => track.addEventListener('ended', () => {
        if (w.sound.stream === stream) stopMic('마이크 연결이 끊겨 신호를 멈췄어요.');
      }));
      toggle.textContent = '마이크 정지';
      toggle.classList.add('is-running');
      toggle.setAttribute('aria-pressed', 'true');
      toolNotice(w, '마이크가 켜졌어요. 기준 민감도를 우리 반 교실에 맞춰 주세요.');
      const loop = () => {
        if (!w.sound.running || !w.sound.analyser) return;
        w.sound.analyser.getFloatTimeDomainData(w.sound.data);
        let sum = 0;
        for (const value of w.sound.data) sum += value * value;
        w.sound.level = smoothSoundLevel(w.sound.level, soundLightLevel(Math.sqrt(sum / w.sound.data.length)), .3);
        paint();
        w.sound.frame = requestAnimationFrame(loop);
      };
      w.sound.frame = requestAnimationFrame(loop);
    } catch (error) {
      stopMic();
      toolNotice(w, soundLightMicMessage(error));
    } finally {
      w.sound.busy = false;
      toggle.disabled = false;
    }
  }
  // 창을 닫거나 다른 화면으로 옮길 때 tools.js가 이 함수를 부른다.
  w.stopMic = () => stopMic();
  w.cleanup = () => stopMic();
  setMode('noise');
}
function soundLightMicMessage(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return '마이크 권한을 허용해야 소리신호등을 쓸 수 있어요. 주소창의 마이크 표시에서 허용으로 바꾼 뒤 다시 시작해 주세요.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '마이크를 찾지 못했어요. 마이크가 연결되어 있는지 확인해 주세요.';
  if (name === 'NotReadableError' || name === 'AbortError') return '다른 앱이 마이크를 쓰고 있어요. 그 앱을 닫고 다시 시도해 주세요.';
  return '마이크를 시작하지 못했어요. 브라우저의 마이크 권한을 확인한 뒤 다시 시도해 주세요.';
}
function buildToolRandom(w) {
  w.drawn = new Set();
  w.randomItems = [];
  w.randomMode = 'boxes';
  w.randomBusy = false;
  const source = document.createElement('select');
  source.setAttribute('aria-label', '뽑기 대상');
  source.innerHTML = '<option value="students">우리반 학생</option><option value="custom">새로 만들기</option><option value="saved">저장된 목록</option>';
  const method = document.createElement('select');
  method.setAttribute('aria-label', '뽑기 연출');
  method.innerHTML = '<option value="boxes">📦 상자 열기</option><option value="cards">✨ 카드 드로우 (한 명씩)</option><option value="wheel">🎡 돌림판(룰렛)</option><option value="race">🎳 장애물 낙하 레이스</option>';
  const field = (label, control, cls = '') => {
    const box = toolElement('label', 'tool-random-field ' + cls);
    box.append(toolElement('span', 'tool-random-label', label), control);
    return box;
  };
  const privacy = toolButton('이름', () => {
    w.privateNames = !w.privateNames;
    privacy.textContent = w.privateNames ? '별명/번호' : '이름';
    refresh(false);
  }, 'tool-random-toggle');
  privacy.setAttribute('aria-pressed', 'false');
  const replacement = toolButton('뽑힌 사람 제외', () => {
    w.replacement = !w.replacement;
    replacement.textContent = w.replacement ? '계속 리셋 · 중복 허용' : '뽑힌 사람 제외';
    replacement.setAttribute('aria-pressed', String(!!w.replacement));
    refresh(false);
  }, 'tool-random-toggle');
  const count = toolElement('small', 'tool-remaining');
  count.setAttribute('role', 'status');
  const resetButton = toolButton('목록 리셋', () => refresh(true), 'tool-random-reset');
  const action = toolButton('전체 열기', () => startToolDraw(w), 'primary tool-random-go');
  const panel = toolElement('div', 'tool-random-panel'),
    sourceRow = toolElement('div', 'tool-random-source tool-random-row'),
    methodRow = toolElement('div', 'tool-random-method tool-random-row');
  sourceRow.append(field('뽑기 대상', source), privacy, replacement, resetButton, count);
  methodRow.append(field('뽑기 연출', method), action);
  const custom = toolElement('div', 'tool-custom-list tool-random-list'),
    input = document.createElement('textarea'),
    listName = document.createElement('input'),
    saved = document.createElement('select');
  input.placeholder = '후보를 쉼표 또는 줄바꿈으로 입력하세요.';
  input.setAttribute('aria-label', '뽑기 후보');
  listName.placeholder = '저장할 목록 이름';
  listName.setAttribute('aria-label', '목록 이름');
  saved.setAttribute('aria-label', '저장된 뽑기 목록');
  const loadSaved = () => {
    const selected = saved.value;
    saved.replaceChildren();
    toolSaved().lists.forEach((list, index) => {
      const option = toolElement('option', '', list.name);
      option.value = String(index);
      saved.append(option);
    });
    if ([...saved.options].some(o => o.value === selected)) saved.value = selected;
  };
  const saveList = toolButton('목록 저장', toolSafe(() => {
    if (!parseToolList(input.value).length || !listName.value.trim()) throw Error('목록 이름과 후보를 입력하세요.');
    const data = toolSaved(),
      name = listName.value.trim().slice(0, 60),
      old = data.lists.find(l => l.name === name);
    if (!old && data.lists.length >= 30) throw Error('저장 목록은 최대 30개입니다. 기존 목록을 삭제하세요.');
    if (old) old.text = input.value.slice(0, 20000);else data.lists.push({
      name,
      text: input.value.slice(0, 20000)
    });
    writeToolSaved(data);
    loadSaved();
    toolNotice(w, '이 브라우저에 목록을 저장했습니다.');
  }, w));
  const savedRow = toolElement('div', 'tool-random-saved tool-random-row');
  savedRow.append(field('저장된 목록', saved), toolButton('불러오기', () => refresh(true)), toolButton('저장 목록 삭제', toolSafe(() => {
    const data = toolSaved();
    data.lists.splice(Number(saved.value), 1);
    writeToolSaved(data);
    loadSaved();
    refresh(true);
  }, w)));
  custom.append(field('새 후보 목록', input), field('목록 이름', listName), saveList);
  panel.append(sourceRow, methodRow, custom, savedRow);
  const stage = toolElement('div', 'tool-random-stage'),
    result = toolElement('div', 'tool-random-result');
  result.setAttribute('role', 'status');
  w.body.append(panel, stage, result);
  w.randomStage = stage;
  w.randomResult = result;
  const refresh = reset => {
    w.cancelAnimation?.();
    if (reset) w.drawn.clear();
    custom.hidden = source.value !== 'custom';
    savedRow.hidden = source.value !== 'saved';
    privacy.hidden = source.value !== 'students';
    w.randomItems = source.value === 'students' ? toolCandidates(store.db.students, w.privateNames) : parseToolList(source.value === 'saved' ? toolSaved().lists[Number(saved.value)]?.text || '' : input.value);
    w.randomSource = source.value;
    w.randomMode = method.value;
    action.textContent = method.value === 'boxes' ? '전체 열기' : method.value === 'cards' ? '카드 한 장 뽑기' : method.value === 'wheel' ? '돌림판 돌리기' : '레이스 시작';
    methodRow.dataset.mode = method.value;
    result.replaceChildren();
    w.el.querySelector('.tool-wheel-popup')?.remove();
    toolNotice(w, '');
    w.remainingUpdate = () => count.textContent = `남은 ${remainingTools(w.randomItems, w.drawn, w.replacement).length} / ${w.randomItems.length}개`;
    w.remainingUpdate();
    renderToolDraw(w);
  };
  input.oninput = () => refresh(true);
  source.onchange = () => {
    loadSaved();
    refresh(true);
  };
  saved.onchange = () => refresh(true);
  method.onchange = () => refresh(false);
  loadSaved();
  refresh(true);
}
function renderToolDraw(w) {
  const items = remainingTools(w.randomItems, w.drawn, w.replacement);
  w.randomStage.replaceChildren();
  if (!items.length) {
    w.randomStage.append(toolElement('p', '', '후보가 없거나 모두 뽑았습니다. 목록을 입력하거나 리셋하세요.'));
    return;
  }
  if (w.randomMode === 'cards') {
    const deck = toolElement('div', 'tool-card-deck');
    const card = toolButton('', () => startToolDraw(w), 'tool-draw-card');
    card.append(toolElement('span', 'tool-card-face', '✦'));
    card.setAttribute('aria-label', '다음 카드 뽑기');
    deck.append(card);
    w.randomStage.append(deck);
  } else if (w.randomMode === 'boxes') {
    const grid = toolElement('div', 'tool-box-grid');
    for (const item of shuffledTools(items)) {
      const button = toolButton('?', () => revealToolBox(w, button, item), 'tool-mystery-box');
      button.setAttribute('aria-label', '물음표 상자 열기');
      button.dataset.candidateId = item.id;
      button.replaceChildren(toolElement('span', 'tool-card-face', '?'));
      grid.append(button);
    }
    w.randomStage.append(grid);
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = w.randomMode === 'wheel' ? 640 : 480;
    canvas.className = 'tool-random-canvas';
    canvas.setAttribute('aria-label', w.randomMode === 'wheel' ? '돌림판' : '핀볼 낙하 레이스');
    w.randomStage.append(canvas);
    w.randomCanvas = canvas;
    if (w.randomMode === 'wheel') {
      canvas.setAttribute('role', 'button');
      canvas.setAttribute('aria-label', '돌림판 돌리기');
      canvas.tabIndex = 0;
      canvas.onclick = () => startToolDraw(w);
      canvas.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); startToolDraw(w); } };
      paintToolWheel(canvas, items, 0);
    } else paintToolRace(canvas, [], makeToolPegs());
  }
}
// 뽑기 결과에 이름과 함께 크게 보여 줄 마스코트 이미지. 학생 대상 뽑기일 때만
// 학생을 찾아 마스코트를 돌려주고, 직접 입력·저장 목록이면 null이다.
function toolWinnerMascot(w, item, cls = 'tool-random-winner-mascot') {
  if (w.randomSource !== 'students') return null;
  const src = C.drawWinnerMascot(store.db, item.id);
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.className = cls;
  img.draggable = false;
  return img;
}
function finishToolResult(w, items) {
  for (const item of items) if (!w.replacement) w.drawn.add(item.id);
  w.remainingUpdate();
  w.randomResult.replaceChildren();
  items.forEach((item, index) => {
    const row = toolElement('div', 'tool-random-winner');
    const mascot = toolWinnerMascot(w, item);
    if (mascot) row.append(mascot);
    row.append(toolElement('span', 'tool-random-winner-mark', items.length > 1 ? String(index + 1) : '🎉'), toolElement('strong', 'tool-random-winner-name', item.label));
    w.randomResult.append(row);
  });
  if (w.randomMode === 'wheel' && items.length === 1) {
    w.el.querySelector('.tool-wheel-popup')?.remove();
    const popup = toolElement('div', 'tool-wheel-popup'),
      card = toolElement('div', 'tool-wheel-card');
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', '뽑기 결과');
    const close = toolButton('확인', () => {
      popup.remove();
      w.el.querySelector('.tool-random-go')?.focus();
    });
    const mascot = toolWinnerMascot(w, items[0], 'tool-wheel-card-mascot');
    if (mascot) card.append(mascot);
    card.append(toolElement('span', 'tool-wheel-card-kicker', '오늘의 뽑기 결과'), toolElement('strong', '', items[0].label), close);
    popup.append(card);
    w.el.append(popup);
    close.focus();
  }
}
function animateToolCards(w, cards, reveal) {
  w.randomBusy = true;
  const cancel = revealCards(cards, () => {
    if (!w.el.isConnected) return w.cancelAnimation?.();
    reveal();
  }, () => {
    w.randomBusy = false;
    w.cancelAnimation = null;
  });
  w.cancelAnimation = () => {
    cancel();
    w.randomBusy = false;
    w.cancelAnimation = null;
  };
}
function revealToolCandidate(card, item) {
  card.querySelector('.tool-card-face').textContent = item.label;
  card.title = item.label;
  card.style.setProperty('--candidate-length', Math.max(3, [...item.label].length));
}
function revealToolBox(w, button, item) {
  if (w.randomBusy || button.disabled) return;
  animateToolCards(w, [button], () => {
    revealToolCandidate(button, item);
    button.classList.add('is-revealed');
    button.disabled = !w.replacement;
    finishToolResult(w, [item]);
  });
}
function startToolDraw(w) {
  if (w.randomBusy) return;
  const items = remainingTools(w.randomItems, w.drawn, w.replacement);
  if (!items.length) return toolNotice(w, '남은 후보가 없습니다. 목록을 리셋하세요.');
  if (w.randomMode === 'cards') {
    const card = w.randomStage.querySelector('.tool-draw-card');
    const item = shuffledTools(items)[0];
    card.classList.remove('is-drawn');
    card.querySelector('.tool-card-face').textContent = '✦';
    animateToolCards(w, [card], () => {
      revealToolCandidate(card, item);
      card.classList.add('is-drawn');
      finishToolResult(w, [item]);
    });
    return;
  }
  if (w.randomMode === 'boxes') {
    const buttons = [...w.randomStage.querySelectorAll('button:not(:disabled)')];
    animateToolCards(w, buttons, () => {
      const revealed = [];
      for (const b of buttons) {
        const item = items.find(i => i.id === b.dataset.candidateId);
        if (item) {
          revealToolCandidate(b, item);
          b.classList.add('is-revealed');
          b.disabled = !w.replacement;
          revealed.push(item);
        }
      }
      finishToolResult(w, revealed);
    });
    return;
  }
  if (w.randomMode === 'wheel') runToolWheel(w, items);else runToolRace(w, items);
}
function paintToolWheel(canvas, items, rotation) {
  const c = canvas.getContext('2d'),
    center = 320,
    radius = 285,
    step = Math.PI * 2 / items.length,
    tones = ['#EFE3F9', '#E0E9FB', '#DFF1EA', '#FBEDDD', '#F8E5EC', '#E8E4F8'];
  c.clearRect(0, 0, 640, 640);
  c.beginPath();
  c.arc(center, center, radius + 26, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,.72)';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,.95)';
  c.lineWidth = 3;
  c.stroke();
  for (let i = 0; i < items.length; i++) {
    const angle = rotation + i * step;
    c.beginPath();
    c.moveTo(center, center);
    c.arc(center, center, radius, angle, angle + step);
    c.closePath();
    c.fillStyle = tones[i % tones.length];
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.92)';
    c.lineWidth = 2;
    c.stroke();
    c.save();
    c.translate(center, center);
    c.rotate(angle + step / 2);
    c.textAlign = 'right';
    c.fillStyle = '#3E4B62';
    c.font = '600 20px "Pretendard Variable", Pretendard, sans-serif';
    c.fillText(items[i].label.length > 12 ? items[i].label.slice(0, 11) + '…' : items[i].label, radius - 30, 7);
    c.restore();
  }
  c.beginPath();
  c.arc(center, center, radius - 2, 0, Math.PI * 2);
  c.strokeStyle = 'rgba(255,255,255,.78)';
  c.lineWidth = 4;
  c.stroke();
  c.beginPath();
  c.moveTo(306, 6);
  c.lineTo(334, 6);
  c.lineTo(320, 34);
  c.closePath();
  c.fillStyle = '#C7B183';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,.9)';
  c.lineWidth = 2;
  c.stroke();
  c.beginPath();
  c.arc(center, center, 31, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,.9)';
  c.fill();
  c.strokeStyle = 'rgba(199,177,131,.65)';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#A98D52';
  c.textAlign = 'center';
  c.font = '600 24px "Pretendard Variable", Pretendard, sans-serif';
  c.fillText('✦', center, center + 9);
}
function runToolWheel(w, items) {
  w.randomBusy = true;
  const winner = Math.floor(Math.random() * items.length),
    step = Math.PI * 2 / items.length,
    target = Math.PI * 2 * 7 - Math.PI / 2 - (winner + .5) * step,
    start = performance.now();
  let frame;
  const cancel = () => {
    cancelAnimationFrame(frame);
    w.randomBusy = false;
  };
  w.cancelAnimation = cancel;
  const tick = now => {
    const t = Math.min(1, (now - start) / 3600),
      ease = t < .2 ? Math.pow(t / .2, 2) * .08 : .08 + .92 * (1 - Math.pow(1 - (t - .2) / .8, 3));
    paintToolWheel(w.randomCanvas, items, target * ease);
    if (t < 1) frame = requestAnimationFrame(tick);else {
      w.randomBusy = false;
      finishToolResult(w, [items[winner]]);
      w.cancelAnimation = null;
    }
  };
  frame = requestAnimationFrame(tick);
}
function paintToolRace(canvas, balls, pegs) {
  const c = canvas.getContext('2d'),
    sky = c.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#F4F9FF');
  sky.addColorStop(.55, '#FBF7FF');
  sky.addColorStop(1, '#FFF9F1');
  c.clearRect(0, 0, 640, 480);
  c.fillStyle = sky;
  c.fillRect(0, 0, 640, 480);
  for (const p of pegs) {
    c.beginPath();
    c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    c.fillStyle = '#C9D6E7';
    c.fill();
    c.beginPath();
    c.arc(p.x - 1.5, p.y - 2, p.r * .42, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.fill();
  }
  c.beginPath();
  c.roundRect ? c.roundRect(140, 438, 360, 30, 15) : c.rect(140, 438, 360, 30);
  c.fillStyle = 'rgba(226,239,249,.92)';
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,.95)';
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = '#49637F';
  c.font = '600 16px "Pretendard Variable", Pretendard, sans-serif';
  c.textAlign = 'center';
  c.fillText('🏁 결승 바구니', 320, 460);
  c.textAlign = 'left';
  for (const [i, b] of balls.entries()) {
    c.beginPath();
    c.fillStyle = `hsl(${i * 137.5 % 360} 46% 80%)`;
    c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.9)';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#33415A';
    c.font = '600 12px "Pretendard Variable", Pretendard, sans-serif';
    c.textAlign = 'center';
    c.fillText(b.label.match(/^\d+/)?.[0] || String(i + 1), b.x, b.y + 4);
    c.font = '11px "Pretendard Variable", Pretendard, sans-serif';
    c.fillText(b.label.slice(0, 10), b.x, b.y - b.r - 5);
  }
  c.textAlign = 'left';
}
function runToolRace(w, items) {
  w.randomBusy = true;
  const pegs = makeToolPegs(),
    balls = createToolRaceBalls(items, pegs),
    start = performance.now();
  let last = start,
    frame;
  w.cancelAnimation = () => {
    cancelAnimationFrame(frame);
    w.randomBusy = false;
  };
  const tick = now => {
    const dt = Math.min(.04, (now - last) / 1000);
    last = now;
    for (let i = 0; i < 4; i++) stepToolRace(balls, pegs, dt / 4, 640, 440, {
      left: 40,
      right: 600
    });
    paintToolRace(w.randomCanvas, balls, pegs);
    if (balls.every(b => b.rank)) {
      const ranked = balls.slice().sort((a, b) => a.rank - b.rank);
      w.randomBusy = false;
      finishToolResult(w, ranked);
      w.cancelAnimation = null;
    } else frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}
