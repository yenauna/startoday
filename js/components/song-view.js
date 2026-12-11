import * as C from '../core.js';
import {render} from '../app.js';
import {store} from '../shared/state.js';
import {btn, esc, run, toast} from '../shared/ui.js';
import {reviewInbox,refreshReviewInbox} from './review-inbox.js';
import {matchesReviewSearch,nextReviewId,selectedReviewId} from '../shared/review-queue.js';

// ── 학생: 우리 반 > 노래 신청 ──────────────────────────────────────────────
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
  // 수업 시간에는 검색·신청을 막고, 1분 안에 다시 확인해 쉬는 시간이 되면 저절로 열린다.
  const open = board.accepting !== false;
  scheduleSongWindowCheck(act, open);
  const left = board.remaining;
  return `<section class="student-card student-song" data-song-accepting="${open}"><div class="student-song-head"><div><h2>노래 신청</h2><p class="student-song-notice">${esc(C.SONG_NOTICE)}</p></div><p class="student-song-count" role="status" data-song-remaining="${left}"><strong>${left}</strong>곡<span>더 신청할 수 있어요</span><small>하루 ${board.limit}곡 · 같은 곡은 하루에 한 번</small></p></div>${open ? '' : `<div class="student-song-closed" role="status"><strong>${esc(C.SONG_LESSON_NOTICE)}</strong>${board.period ? `<small>지금은 ${esc(board.period)}</small>` : ''}${btn('지금 신청할 수 있는지 다시 확인', () => run(() => act('refresh')), 'student-song-recheck')}</div>`}<form class="student-song-search" id="student-song-search" role="search"><label class="student-song-search-field">곡명이나 가수<input name="keyword" type="search" value="${esc(songQuery)}" placeholder="예) 아이유, 밤편지" autocomplete="off" maxlength="60" aria-label="곡명이나 가수 검색" ${open ? '' : 'disabled'}><button type="submit" class="primary" ${left && open ? '' : 'disabled'}>검색</button></label><p class="muted">${esc(C.SONG_RESULT_NOTICE)}</p></form><div id="song-search-results" aria-live="polite">${open ? songResultList(act, left) : ''}</div><h3 class="student-section-heading">오늘 우리 반 신청곡 <small>${board.today.length}곡</small></h3><div class="student-song-list">${board.today.map(row => `<article class="student-song-entry" data-song-request="${esc(row.id)}">${songCover(row)}<div class="student-song-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small><span class="student-song-who">${esc(row.studentNo ? row.studentNo + '. ' : '')}${esc(row.studentName)}${row.mine ? ' (나)' : ''}</span></div><span class="badge">${esc(C.SONG_STATUS[row.status] || row.status)}</span></article>`).join('') || '<p class="student-empty">오늘 신청된 곡이 아직 없어요.</p>'}</div><h3 class="student-section-heading">내가 신청한 곡 <small>오늘 ${board.mine.length}곡</small></h3><div class="student-song-list">${board.mine.map(row => `<article class="student-song-entry" data-my-song="${esc(row.id)}">${songCover(row)}<div class="student-song-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small></div><span class="badge">${esc(C.SONG_STATUS[row.status] || row.status)}</span></article>`).join('') || '<p class="student-empty">아직 신청한 곡이 없어요.</p>'}</div></section>`;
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
// 수업 시간으로 잠긴 동안에는 1분에 한 번 조용히 새로 확인해, 쉬는 시간이 되면 저절로 열리게 한다.
let songWindowTimer = null;
function scheduleSongWindowCheck(act, open) {
  clearTimeout(songWindowTimer);
  if (open) return;
  songWindowTimer = setTimeout(() => {
    if (!document.querySelector('.student-song[data-song-accepting="false"]')) return;
    run(() => act('refresh'));
  }, 60000);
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
    if (currentBoard?.accepting === false) {
      songNotice = C.SONG_LESSON_NOTICE;
      songRows = [];
      renderSongResults(act);
      return;
    }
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

// ── 교사: 우리 반 > 노래 신청 ─────────────────────────────────────────────
let teacherSongAll = false, teacherSongBusy = false,
  teacherSongStatus = 'pending', teacherSongQuery = '', teacherSongSelected = null, teacherSongScope = '';
export function teacherSongReset() {
  teacherSongAll = false;
  teacherSongStatus = 'pending';
  teacherSongQuery = '';
  teacherSongSelected = null;
}
function teacherSongRows() {
  return C.songTeacherBoard(store.db).requests
    .filter(row => (teacherSongAll || row.date === C.today()) && (teacherSongStatus === 'all' || row.status === teacherSongStatus))
    .filter(row => matchesReviewSearch(`${C.songRequesterLabel(store.db,row.studentId)} ${row.title} ${row.artist}`,teacherSongQuery))
    .sort((a,b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
}
function teacherSongAct(action, payload) {
  return run(async () => {
    if (teacherSongBusy) throw Error('처리 중입니다. 잠시 후 다시 시도해 주세요.');
    teacherSongBusy = true;
    const next = nextReviewId(teacherSongRows(),payload.id);
    try {
      await store.songAction(action, payload);
      teacherSongSelected = next;
      toast(action === 'played' ? '재생 완료로 표시했어요.' : action === 'pending' ? '대기로 되돌렸어요.' : '목록에서 거절했어요.');
      refreshReviewInbox('songs',render,true);
    } finally {
      teacherSongBusy = false;
    }
  });
}
function teacherSongRow(row) {
  const original=(store.db.song_requests||store.db.songRequests||[]).find(item=>item.id===row.id);
  const story=original?.reason||original?.story||'';
  return `<article class="song-teacher-entry${row.status==='rejected'?' is-rejected':''}" data-teacher-song="${esc(row.id)}">${songCover(row)}<div class="song-teacher-entry-body"><strong>${esc(row.title)}</strong><small>${songMeta(row)}</small><span class="song-teacher-who">${esc(C.songRequesterLabel(store.db, row.studentId))} · ${esc(C.formatTimestamp(row.createdAt))}</span></div><span class="badge">${esc(C.SONG_STATUS[row.status] || row.status)}</span><div class="song-teacher-story"><h3>사연</h3><p>${esc(story||'등록된 사연이 없습니다.')}</p></div><div class="song-teacher-actions"><a class="song-open-link" href="${esc(C.youtubeMusicUrl(row.title, row.artist))}" target="_blank" rel="noopener noreferrer">음악 검색에서 열기</a><div class="row song-teacher-status">${row.status === 'pending' ? btn('재생 완료', () => teacherSongAct('played', {id: row.id}), 'primary') : btn('대기로', () => teacherSongAct('pending', {id: row.id}))}${row.status === 'rejected' ? '' : btn('거절', () => teacherSongAct('rejected', {id: row.id}), 'danger')}</div></div></article>`;
}
export function teacherSongPane() {
  const scope=`${store.mode}:${store.classId}:${store.db?.settings?.[0]?.academicYear}`;
  if(teacherSongScope!==scope){teacherSongScope=scope;teacherSongReset();}
  const board=C.songTeacherBoard(store.db), rows=teacherSongRows();
  teacherSongSelected=selectedReviewId(rows,teacherSongSelected);
  const filters=`<div class="row" role="group" aria-label="노래 신청 상태">${[['pending','대기'],['played','재생 완료'],['rejected','거절'],['all','전체']].map(([key,label])=>btn(label,()=>{teacherSongStatus=key;refreshReviewInbox('songs',render);},'schedule-filter '+(teacherSongStatus===key?'is-on':'is-off'),`data-review-filter="${key}" aria-pressed="${teacherSongStatus===key}"`)).join('')}</div><div class="row">${btn(teacherSongAll?'오늘만 보기':'지난 신청까지 보기',()=>{teacherSongAll=!teacherSongAll;refreshReviewInbox('songs',render);},'',`data-review-filter="history" aria-pressed="${teacherSongAll}"`)}${btn('새로고침',async()=>{await store.load();refreshReviewInbox('songs',render);})}</div>`;
  return `<section class="panel song-teacher" data-song-section="teacher"><div class="toolbar"><div><h2>노래 신청</h2><small>학생은 하루 ${C.SONG_DAILY_LIMIT}곡까지 신청하고, 같은 곡은 하루에 한 번만 신청됩니다.</small></div><div class="song-teacher-summary"><span class="badge tone-yellow">대기 ${board.pending}</span><span class="badge">재생 완료 ${board.played}</span><span class="badge">거절 ${board.rejected}</span></div></div>${reviewInbox({
    key:'songs',label:'노래 신청',filters,query:teacherSongQuery,searchLabel:'학생·곡명·가수 검색',rows,selectedId:teacherSongSelected,
    onSelect:id=>{teacherSongSelected=id;},onSearch:value=>{teacherSongQuery=value;refreshReviewInbox('songs',render);},
    rowInfo:row=>({student:C.songRequesterLabel(store.db,row.studentId),title:row.title,status:C.SONG_STATUS[row.status],meta:`${row.artist} · ${C.formatDate(row.date)}`}),
    detail:teacherSongRow,emptyText:'이 상태의 신청곡이 없습니다.'
  })}</section>`;
}
