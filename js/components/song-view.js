import * as C from '../core.js';
import {render} from '../app.js';
import {store} from '../shared/state.js';
import {btn, esc, run, toast} from '../shared/ui.js';

// ── 학생: 광장 > 노래 신청 ──────────────────────────────────────────────
// 검색 결과는 이 모듈에만 두어 다시 그려도 사라지지 않게 하고, 입력 중인 검색어도 함께 남긴다.
let songScope = '',
  songQuery = '',
  songRows = [],
  songNotice = '',
  songBusy = false,
  currentBoard = null;

export function songSearchState() {
  return songRows.map(row => row.trackId).join(',');
}
function songCover(row) {
  return row.albumImage
    ? `<img class="song-cover" src="${esc(row.albumImage)}" alt="" width="52" height="52" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : '<span class="song-cover song-cover-empty" aria-hidden="true">♪</span>';
}
function songMeta(row) {
  return `${esc(row.artist)}${row.playTime ? ' · ' + esc(row.playTime) : ''}`;
}
export function studentSongView(board, student, act, rerender) {
  if (!board) return '<section class="student-card student-song"><h2>노래 신청</h2><p class="muted">정보를 불러오지 못했어요. 새로고침한 뒤 선생님께 알려 주세요.</p></section>';
  currentBoard = board;
  const scope = `${student.id}:${board.date}`;
  if (scope !== songScope) {
    songScope = scope;
    songQuery = '';
    songRows = [];
    songNotice = '';
    songBusy = false;
  }
  setTimeout(() => bindSongSearch(act, rerender), 0);
  const left = board.remaining;
  return `<section class="student-card student-song"><div class="student-song-head"><div><h2>노래 신청</h2><p class="student-song-notice">${esc(C.SONG_NOTICE)}</p></div><p class="student-song-count" role="status" data-song-remaining="${left}"><strong>${left}</strong>곡<span>더 신청할 수 있어요</span><small>하루 ${board.limit}곡 · 같은 곡은 하루에 한 번</small></p></div><form class="student-song-search" id="student-song-search" role="search"><label class="student-song-search-field">곡명이나 가수<input name="keyword" type="search" value="${esc(songQuery)}" placeholder="예) 아이유, 밤편지" autocomplete="off" maxlength="60" aria-label="곡명이나 가수 검색"><button type="submit" class="primary" ${left ? '' : 'disabled'}>검색</button></label><p class="muted">${esc(C.SONG_RESULT_NOTICE)}</p></form><div id="song-search-results" aria-live="polite">${songResultList(act, left)}</div><h3 class="student-section-heading">오늘 우리 반 신청곡 <small>${board.today.length}곡</small></h3><div class="student-song-list">${board.today.map(row => `<article class="student-song-entry" data-song-request="${esc(row.id)}">${songCover(row)}<div class="student-song-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small><span class="student-song-who">${esc(row.studentNo ? row.studentNo + '. ' : '')}${esc(row.studentName)}${row.mine ? ' (나)' : ''}</span></div><span class="badge">${esc(C.SONG_STATUS[row.status] || row.status)}</span></article>`).join('') || '<p class="student-empty">오늘 신청된 곡이 아직 없어요.</p>'}</div><h3 class="student-section-heading">내가 신청한 곡 <small>오늘 ${board.mine.length}곡</small></h3><div class="student-song-list">${board.mine.map(row => `<article class="student-song-entry" data-my-song="${esc(row.id)}">${songCover(row)}<div class="student-song-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small></div><span class="badge">${esc(C.SONG_STATUS[row.status] || row.status)}</span></article>`).join('') || '<p class="student-empty">아직 신청한 곡이 없어요.</p>'}</div></section>`;
}
function songResultList(act, left) {
  if (songBusy) return '<p class="muted student-song-message">곡을 찾고 있어요…</p>';
  if (!songRows.length) return songNotice ? `<p class="muted student-song-message">${esc(songNotice)}</p>` : '<p class="muted student-song-message">곡명이나 가수를 검색하면 신청할 수 있는 곡이 나와요.</p>';
  const taken = (currentBoard?.today || []).filter(row => row.status !== 'rejected');
  return `<div class="student-song-results">${songRows.map(row => {
    const already = taken.some(item => item.trackId === row.trackId || item.songKey === row.songKey);
    const disabled = already || !left;
    return `<article class="student-song-entry song-result${already ? ' is-taken' : ''}" data-song-track="${esc(row.trackId)}">${songCover(row)}<div class="student-song-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small>${already ? '<span class="student-song-taken">오늘 이미 신청한 곡</span>' : ''}</div>${btn(already ? '신청됨' : '신청', () => run(() => act('request', row)), already ? '' : 'primary', disabled ? 'disabled aria-disabled="true"' : `aria-label="${esc(row.title)} 신청"`)}</article>`;
  }).join('')}</div>`;
}
function renderSongResults(act) {
  const box = document.querySelector('#song-search-results');
  if (!box) return;
  box.innerHTML = songResultList(act, currentBoard?.remaining ?? 0);
}
function bindSongSearch(act, rerender) {
  const form = document.querySelector('#student-song-search');
  if (!form || form.dataset.bound === '1') return;
  form.dataset.bound = '1';
  const field = form.querySelector('[name=keyword]');
  field.oninput = () => {
    songQuery = field.value;
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (songBusy) return;
    songQuery = field.value;
    let keyword;
    try {
      keyword = C.songSearchKeyword(songQuery);
    } catch (error) {
      songNotice = error.message;
      songRows = [];
      renderSongResults(act);
      return;
    }
    songBusy = true;
    songNotice = '';
    renderSongResults(act);
    try {
      songRows = await C.searchSongs(keyword);
      songNotice = songRows.length ? '' : '검색 결과가 없어요. 다른 곡명이나 가수로 찾아보세요.';
    } catch (error) {
      songRows = [];
      songNotice = error.message;
    } finally {
      songBusy = false;
    }
    if (form.isConnected) renderSongResults(act);
    else rerender();
  };
}

// 앨범 커버를 불러오지 못하면 같은 자리에 빈 표시를 남긴다(깨진 이미지 아이콘 방지).
if (typeof document !== 'undefined') document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.classList.contains('song-cover')) return;
  const empty = document.createElement('span');
  empty.className = 'song-cover song-cover-empty';
  empty.setAttribute('aria-hidden', 'true');
  empty.textContent = '♪';
  image.replaceWith(empty);
}, true);

// ── 교사: 광장 > 노래 신청 ─────────────────────────────────────────────
let teacherSongAll = false,
  teacherSongBusy = false;
export function teacherSongReset() {
  teacherSongAll = false;
}
function teacherSongAct(action, payload) {
  return run(async () => {
    if (teacherSongBusy) throw Error('처리 중입니다. 잠시 후 다시 시도해 주세요.');
    teacherSongBusy = true;
    try {
      await store.songAction(action, payload);
      toast(action === 'played' ? '재생 완료로 표시했어요.' : action === 'pending' ? '대기로 되돌렸어요.' : '목록에서 거절했어요.');
      render();
    } finally {
      teacherSongBusy = false;
    }
  });
}
function teacherSongRow(row) {
  const open = row.status !== 'rejected';
  return `<article class="song-teacher-entry${open ? '' : ' is-rejected'}" data-teacher-song="${esc(row.id)}">${songCover(row)}<div class="song-teacher-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small><span class="song-teacher-who">${esc(C.songRequesterLabel(store.db, row.studentId))} · ${esc(C.formatTimestamp(row.createdAt))}</span></div><span class="badge">${esc(C.SONG_STATUS[row.status] || row.status)}</span><div class="song-teacher-actions"><a class="song-open-link" href="${esc(C.youtubeMusicUrl(row.title, row.artist))}" target="_blank" rel="noopener noreferrer">유튜브 뮤직에서 열기</a><div class="row song-teacher-status">${row.status === 'pending' ? btn('재생 완료', () => teacherSongAct('played', {id: row.id}), 'primary') : row.status === 'played' ? btn('대기로', () => teacherSongAct('pending', {id: row.id})) : ''}${row.status === 'rejected' ? btn('대기로', () => teacherSongAct('pending', {id: row.id})) : btn('거절', () => teacherSongAct('rejected', {id: row.id}), 'danger')}</div></div></article>`;
}
export function teacherSongPane() {
  const board = C.songTeacherBoard(store.db);
  const today = C.today();
  const list = (teacherSongAll ? board.requests : board.requests.filter(row => row.date === today)).filter(row => row.status !== 'rejected');
  const rejected = board.requests.filter(row => row.status === 'rejected' && (teacherSongAll || row.date === today));
  const pendingFirst = [...list].sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  return `<section class="panel song-teacher" data-song-section="teacher"><div class="toolbar"><div><h2>노래 신청</h2><small>학생은 하루 ${C.SONG_DAILY_LIMIT}곡까지 신청하고, 같은 곡은 하루에 한 번만 신청됩니다.</small></div><div class="row">${btn(teacherSongAll ? '오늘만 보기' : '지난 신청까지 보기', () => {
    teacherSongAll = !teacherSongAll;
    render();
  }, '', `aria-pressed="${teacherSongAll}"`)}${btn('새로고침', async () => {
    await store.load();
    render();
  })}</div></div><div class="song-teacher-summary"><span class="badge tone-yellow">대기 ${board.pending}</span><span class="badge">재생 완료 ${board.played}</span><span class="badge">거절 ${board.rejected}</span></div><p class="muted">${esc(C.SONG_NOTICE)} 학생 화면에서는 재생·미리듣기를 할 수 없고, 아래 버튼으로 여는 것은 선생님 화면에서만 됩니다.</p>${pendingFirst.length ? `<div class="song-teacher-list">${pendingFirst.map(teacherSongRow).join('')}</div>` : '<p class="muted">신청된 곡이 없습니다.</p>'}${rejected.length ? `<details class="song-teacher-rejected"><summary>거절한 곡 ${rejected.length}</summary><div class="song-teacher-list">${rejected.map(teacherSongRow).join('')}</div></details>` : ''}</section>`;
}
