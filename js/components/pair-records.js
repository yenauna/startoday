import * as C from '../core.js';
import { db } from '../shared/data.js';
import { btn, esc } from '../shared/ui.js';
import { modal } from './modal.js';

// 두 학생이 함께 나온 기록 블록. 마음 지도(우리 반 탭)와 기록·살피기 탭이 같은 규칙을 쓰도록
// 계산은 core의 pairedRecords/isClassBulkRecord에 두고, 여기서는 그리기만 한다.
// - pairRecordsBlock: '함께 나온 기록 N건' + 최근 limit건. 기록이 0건이면 empty(기본 '')만
//   돌려주므로, 부르는 화면의 레이아웃이 기록 유무로 들쭉날쭉하지 않다.
// - pairRecordsModal: 두 학생의 기록 전체를 최근 순으로. 그 화면에 맞는 기록 카드가 있으면
//   renderRecord로 넘긴다(기록 탭은 `r => recordCard(r, false, true)`를 그대로 넘기면 된다).
//   넘기지 않으면 이 파일의 기본 카드로 그린다.
const DEFAULT_LIMIT = 3;

function studentName(database, id) {
  const s = (database.students || []).find(x => x.id === id);
  return s ? `${s.no}. ${C.studentLabel(s)}` : '(나간 학생)';
}

// 카드 안의 한 줄: 날짜 · 구분 · 내용 앞부분 40자.
export function pairRecordLine(record) {
  return `<li class="pair-records-item"><time datetime="${esc(record.date)}">${esc(C.formatDate(record.date))}</time><span class="pair-records-kind">${esc(C.recordLabel(record))}</span><span class="pair-records-text">${esc(C.pairRecordExcerpt(record.text) || '내용 없음')}</span></li>`;
}

function pairRecordTimelineItem(record) {
  return `<article class="record pair-record-timeline-item"><strong>${esc(C.formatDate(record.date))} · ${esc(C.recordLabel(record))}</strong><p>${esc(record.text || '내용 없음')}</p>${record.action ? `<p>추가내용 · ${esc(record.action)}</p>` : ''}</article>`;
}

export function pairRecordsBlock(a, b, options = {}) {
  const { database = db(), limit = DEFAULT_LIMIT, empty = '', heading = '함께 나온 기록' } = options;
  const records = C.pairedRecords(database, a, b);
  if (!records.length) return empty;
  const shown = records.slice(0, Math.max(1, limit));
  return `<section class="pair-records" data-pair-records="${esc(a)}:${esc(b)}"><h4 class="pair-records-heading">${esc(heading)} ${records.length}건</h4><ul class="pair-records-list">${shown.map(pairRecordLine).join('')}</ul>${records.length > shown.length ? `<div class="row pair-records-more">${btn('기록 전체 보기', () => pairRecordsModal(a, b, options), 'pair-records-all')}</div>` : ''}</section>`;
}

export function pairRecordsModal(a, b, options = {}) {
  const { database = db(), renderRecord = pairRecordTimelineItem, title = '' } = options;
  const records = C.pairedRecords(database, a, b);
  const heading = title || `${studentName(database, a)} ↔ ${studentName(database, b)} 함께 나온 기록`;
  const body = records.length
    ? `<p class="muted">${records.length}건 · 최근 순</p><div class="pair-record-timeline">${records.map(record => renderRecord(record)).join('')}</div>`
    : '<p class="muted">함께 나온 기록이 없습니다.</p>';
  modal(heading, body);
}
