import * as C from './core.js';

export const BOOK_MILESTONES = [15, 30, 45];
export const BOOK_TEXT_LIMITS = {summary: [80, 100], reflection: [120, 140]};
export const bookTextLength = text => Array.from(String(text ?? '').replace(/\r\n?/g, '\n')).length;
export const bookComicWarning = book => /만화|코믹|웹툰|코믹스/u.test(`${book.title || ''} ${book.contents || ''}`);
export function bookThumbnail(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /^(?:search[1-4]\.kakaocdn\.net|t1\.daumcdn\.net)$/.test(url.hostname) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
export function bookIdentity(book) {
  const isbn = String(book.isbn || '').match(/\b(?:\d{13}|\d{9}[\dXx])\b/g) || [];
  return isbn.find(v => v.length === 13) || isbn[0]?.toUpperCase() || `${book.title}::${book.authors}`.trim().replace(/\s+/gu, ' ').toLowerCase();
}
export function normalizeBook(input) {
  const b = {};
  for (const key of ['title', 'authors', 'publisher', 'contents', 'isbn']) b[key] = String(input[key] ?? '').trim();
  b.thumbnail = bookThumbnail(input.thumbnail);
  for (const key of Object.keys(BOOK_TEXT_LIMITS)) b[key] = String(input[key] ?? '').replace(/\r\n?/g, '\n');
  if (!b.title || bookTextLength(b.title) > 200 || !b.authors || bookTextLength(b.authors) > 300 || bookTextLength(b.publisher) > 200 || bookTextLength(b.contents) > 4000 || bookTextLength(b.isbn) > 100) throw Error('책 제목과 저자를 확인하세요.');
  for (const [key, [min, max]] of Object.entries(BOOK_TEXT_LIMITS)) if (!b[key].trim() || bookTextLength(b[key]) < min || bookTextLength(b[key]) > max) throw Error(`${key === 'summary' ? '줄거리 요약' : '느낀점'}은 공백 포함 ${min}~${max}자로 작성하세요.`);
  b.bookKey = bookIdentity(b);
  b.comicWarning = bookComicWarning(b);
  return b;
}
export function approvedBookCount(database, studentId) {
  return (database.book_logs || []).filter(b => b.studentId === studentId && b.status === 'approved' && !b.deletedAt).length;
}
export function bookProjection(database, studentId, targetId = studentId) {
  const students = C.activeStudents(database), student = students.find(s => s.id === studentId), target = students.find(s => s.id === targetId);
  if (!student || !target) throw Error('책장을 볼 학생을 확인하세요.');
  const rows = (database.book_logs || []).filter(b => !b.deletedAt);
  const publicBook = b => {
    const {id, title, authors, publisher, thumbnail, contents, isbn, comicWarning, summary, reflection, reviewedAt, status} = b;
    return {id, title, authors, publisher, thumbnail, contents, isbn, comicWarning, summary, reflection, reviewedAt, status};
  };
  return {
    mine: rows.filter(b => b.studentId === studentId).map(b => ({...publicBook(b), createdAt: b.createdAt, reviewReason: b.reviewReason || ''})),
    roster: students.map(s => ({id: s.id, no: s.no, name: s.name, approvedCount: approvedBookCount(database, s.id)})),
    shelf: {student: {id: target.id, no: target.no, name: target.name}, books: rows.filter(b => b.studentId === targetId && b.status === 'approved').map(publicBook)}
  };
}
export function bookSubmitOps(database, studentId, payload) {
  if (!C.activeStudents(database).some(s => s.id === studentId)) throw Error('학생을 확인하세요.');
  if (typeof payload.id !== 'string' || !/^[\w:-]{1,100}$/.test(payload.id)) throw Error('제출 정보를 확인하세요.');
  const book = normalizeBook(payload), existing = (database.book_logs || []).find(b => b.id === payload.id);
  if (existing) {
    if (existing.studentId === studentId && Object.keys(book).every(k => existing[k] === book[k])) return [];
    throw Error('이미 사용한 제출 번호입니다. 다시 열어 제출하세요.');
  }
  if ((database.book_logs || []).some(b => b.studentId === studentId && b.bookKey === book.bookKey && ['pending', 'approved'].includes(b.status) && !b.deletedAt)) throw Error('이미 제출했거나 책장에 있는 책이에요.');
  const at = C.now();
  return [{table: 'book_logs', id: payload.id, data: {...book, id: payload.id, studentId, status: 'pending', reviewReason: '', reviewedAt: null, createdAt: at, updatedAt: at, version: 1}}];
}
export function bookReviewOps(database, action, payload) {
  const book = (database.book_logs || []).find(b => b.id === payload.id && !b.deletedAt);
  if (!book || !C.activeStudents(database).some(s => s.id === book.studentId)) throw Error('독서기록을 찾을 수 없습니다.');
  const status = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : null;
  if (!status) throw Error('처리 방법을 확인하세요.');
  if (book.status === status) return [];
  if (book.status !== 'pending' || Number(payload.version) !== book.version) throw Error('이미 처리되었거나 변경된 독서기록입니다. 새로 확인하세요.');
  const reason = status === 'rejected' ? String(payload.reason || '').trim() : '';
  if (status === 'rejected' && (!reason || bookTextLength(reason) > 300)) throw Error('거절 사유를 1~300자로 적어 주세요.');
  const at = C.now(), ops = [{table: 'book_logs', id: book.id, data: {...book, status, reviewReason: reason, reviewedAt: at, updatedAt: at, version: book.version + 1}}];
  if (status !== 'approved') return ops;
  const count = approvedBookCount(database, book.studentId) + 1;
  for (const milestone of BOOK_MILESTONES) {
    const id = `${book.studentId}:${milestone}`, recordId = `book-milestone:${id}`;
    if (count < milestone || (database.book_awards || []).some(a => a.id === id)) continue;
    const area = C.areaRows(database, true).find(a => a.id === 'area-1')?.name || '학습';
    ops.push({table: 'book_awards', id, data: {id, studentId: book.studentId, milestone, recordId, createdAt: at}});
    ops.push({table: 'records', id: recordId, data: {id: recordId, studentIds: [book.studentId], date: C.today(), period: '방과후', kind: '칭찬', areas: [area], text: `책 읽고 간단한 독서기록문 남기기 ${milestone}권 달성`, guidance: '', incidentId: null, autoRef: null, printIncluded: true, bookMilestone: milestone, createdAt: at, updatedAt: at}});
  }
  return ops;
}
export function booksOps(database, studentId, action, payload = {}, teacher = false) {
  if (action === 'submit') return bookSubmitOps(database, studentId, payload);
  if (!teacher) throw Error('교사만 독서기록을 승인·거절할 수 있습니다.');
  return bookReviewOps(database, action, payload);
}
export function validateBooksState(database) {
  const ids = new Set((database.students || []).map(s => s.id)), activeKeys = new Set();
  for (const b of database.book_logs || []) {
    const normal = normalizeBook(b), key = `${b.studentId}:${normal.bookKey}`;
    if (!ids.has(b.studentId) || !['pending', 'approved', 'rejected'].includes(b.status) || !Number.isInteger(b.version) || b.version < 1 || b.bookKey !== normal.bookKey || b.comicWarning !== normal.comicWarning || typeof b.reviewReason !== 'string' || bookTextLength(b.reviewReason) > 300) throw Error('독서기록 형식 오류');
    if (b.status !== 'rejected' && !b.deletedAt) { if (activeKeys.has(key)) throw Error('중복 독서기록입니다.'); activeKeys.add(key); }
  }
  for (const a of database.book_awards || []) if (!ids.has(a.studentId) || !BOOK_MILESTONES.includes(a.milestone) || a.id !== `${a.studentId}:${a.milestone}` || a.recordId !== `book-milestone:${a.id}`) throw Error('독서 달성 이력 형식 오류');
}
