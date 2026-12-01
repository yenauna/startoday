import * as C from './core.js';

// 학생이 보내는 '칭찬요청'과 '신고'는 교사 기록(records)과 분리된 전용 표에 쌓는다.
// 학생 화면에는 자기 줄만, 교사 화면에는 학급 전체가 보인다.
export const PRAISE_TABLES = ['praise_requests', 'student_reports'];
export const PRAISE_TEXT_LIMIT = 1000;
export const PRAISE_NOTICE = '스스로 노력한 일이나 친구에게 고마웠던 일을 적어 주세요. 평소 늘 하는 당연한 일은 빼고, 하루에 한 번만 보낼 수 있어요.';
export const REPORT_NOTICE = '선생님께 전하고 싶은 일이나 도움이 필요한 일을 적어 주세요. 작성한 내용은 선생님만 확인할 수 있습니다.';
export const PRAISE_STATUS = {
  pending: '대기 중',
  approved: '승인됨',
  rejected: '반려됨'
};
export const REPORT_STATUS = {
  received: '접수됨',
  checked: '확인 완료'
};
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const praiseRequestsOf = database => database?.praiseCenter?.requests || database?.praise_requests || [];
const praiseReportsOf = database => database?.praiseCenter?.reports || database?.student_reports || [];
const praiseRowId = value => UUID.test(String(value || '')) ? String(value) : C.uid();
const praiseLine = (database, id) => C.activeStudents(database).find(student => student.id === id) || null;
const praiseSort = rows => [...rows].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.id).localeCompare(String(a.id)));
const praiseAreasOf = row => (Array.isArray(row.areas) ? row.areas : []).map(area => C.areaName(area)).filter(Boolean);

export function praiseText(value) {
  const text = String(value ?? '').trim();
  if (!text) throw Error('내용을 입력해 주세요.');
  if (text.length > PRAISE_TEXT_LIMIT) throw Error(`내용은 ${PRAISE_TEXT_LIMIT}자 이내로 적어 주세요.`);
  return text;
}
// 학생 칭찬요청은 분야 없이(빈 배열) 보낼 수 있고, 교사 승인 기록은 분야가 1개 이상이어야 한다.
export function praiseAreas(database, values, {allowEmpty = false} = {}) {
  if (!Array.isArray(values)) {
    if (allowEmpty) return [];
    throw Error('분야를 1개 이상 선택해 주세요.');
  }
  const allowed = C.areaNames(database),
    picked = [...new Set(values.map(value => C.areaName(String(value ?? '').trim())).filter(value => allowed.includes(value)))];
  if (!picked.length && !allowEmpty) throw Error('분야를 1개 이상 선택해 주세요.');
  return picked;
}
// 도배 방지: 신청한 학생 기준 한국 시간 오늘 하루 칭찬요청은 1건뿐이다(본인·친구 대상 합산).
export function praiseSentToday(database, studentId, date = C.today()) {
  return praiseRequestsOf(database).some(row => row.studentId === studentId && row.date === date);
}
export function praiseStudentBoard(database, studentId, date = C.today()) {
  const student = praiseLine(database, studentId);
  if (!student) return null;
  const mine = praiseSort(praiseRequestsOf(database).filter(row => row.studentId === studentId)).map(row => ({
    id: row.id,
    date: row.date,
    targetId: row.targetId,
    areas: praiseAreasOf(row),
    text: row.text || '',
    status: PRAISE_STATUS[row.status] ? row.status : 'pending'
  }));
  const reports = praiseSort(praiseReportsOf(database).filter(row => row.studentId === studentId)).map(row => ({
    id: row.id,
    date: row.date,
    targetId: row.targetId || null,
    text: row.text || '',
    status: REPORT_STATUS[row.status] ? row.status : 'received'
  }));
  return {
    date,
    canSend: !praiseSentToday(database, studentId, date),
    areas: C.areaNames(database),
    classmates: [{
      id: student.id,
      no: student.no,
      name: student.name,
      self: true
    }, ...C.activeStudents(database).filter(row => row.id !== student.id).map(({ id, no, name }) => ({
      id,
      no,
      name,
      self: false
    }))],
    requests: mine,
    reports
  };
}
export function praiseTeacherBoard(database) {
  const requests = praiseSort(praiseRequestsOf(database)).map(row => ({
    id: row.id,
    studentId: row.studentId,
    targetId: row.targetId,
    areas: praiseAreasOf(row),
    text: row.text || '',
    status: PRAISE_STATUS[row.status] ? row.status : 'pending',
    date: row.date,
    createdAt: row.createdAt,
    reviewedAt: row.reviewedAt || null
  }));
  const reports = praiseSort(praiseReportsOf(database)).map(row => ({
    id: row.id,
    studentId: row.studentId,
    targetId: row.targetId || null,
    text: row.text || '',
    status: REPORT_STATUS[row.status] ? row.status : 'received',
    date: row.date,
    createdAt: row.createdAt,
    checkedAt: row.checkedAt || null
  }));
  return {
    requests,
    reports,
    pendingPraise: requests.filter(row => row.status === 'pending').length,
    openReports: reports.filter(row => row.status === 'received').length
  };
}
export function praisePendingCount(database) {
  const board = praiseTeacherBoard(database);
  return board.pendingPraise + board.openReports;
}
// 학생 작업: 하루 1건 칭찬요청, 신고는 언제든 1건씩 접수.
export function praiseOps(database, studentId, action, payload = {}, stamp = C.now(), date = C.today()) {
  const student = praiseLine(database, studentId);
  if (!student) throw Error('학생 로그인을 다시 확인해 주세요.');
  if (action === 'refresh') return [];
  if (action === 'praise') {
    if (praiseSentToday(database, studentId, date)) throw Error('오늘은 이미 칭찬요청을 보냈어요. 내일 다시 보낼 수 있어요.');
    const target = praiseLine(database, payload.targetId);
    if (!target) throw Error('대상을 우리 반 학생 중에서 골라 주세요.');
    const id = praiseRowId(payload.id);
    return [{
      table: 'praise_requests',
      id,
      data: {
        id,
        studentId,
        targetId: target.id,
        areas: praiseAreas(database, payload.areas, {allowEmpty: true}),
        text: praiseText(payload.text),
        status: 'pending',
        date,
        createdAt: stamp,
        reviewedAt: null
      }
    }];
  }
  if (action === 'report') {
    let targetId = null;
    if (payload.targetId) {
      const target = praiseLine(database, payload.targetId);
      if (!target) throw Error('대상을 우리 반 학생 중에서 고르거나 선택 안 함으로 두세요.');
      targetId = target.id;
    }
    const id = praiseRowId(payload.id);
    return [{
      table: 'student_reports',
      id,
      data: {
        id,
        studentId,
        targetId,
        text: praiseText(payload.text),
        status: 'received',
        date,
        createdAt: stamp,
        checkedAt: null
      }
    }];
  }
  throw Error('칭찬·신고 작업을 확인해 주세요.');
}
// 교사 처리: 승인은 수정한 문장·분야로 일반 칭찬 기록을 함께 만든다.
export function praiseReviewOps(database, action, payload = {}, stamp = C.now(), date = C.today()) {
  if (action === 'approve') {
    const row = praiseRequestsOf(database).find(item => item.id === payload.id);
    if (!row) throw Error('칭찬요청을 찾지 못했습니다.');
    if (row.status !== 'pending') throw Error('이미 처리한 칭찬요청입니다.');
    const target = praiseLine(database, row.targetId);
    if (!target) throw Error('대상 학생을 확인할 수 없어 승인하지 못했습니다.');
    const recordId = praiseRowId(payload.recordId);
    return [{
      table: 'records',
      id: recordId,
      data: {
        id: recordId,
        date,
        period: '',
        studentIds: [target.id],
        areas: praiseAreas(database, payload.areas?.length ? payload.areas : row.areas),
        kind: '칭찬',
        extraType: null,
        incidentId: null,
        notified: false,
        printIncluded: true,
        text: praiseText(payload.text ?? row.text),
        action: '',
        autoRef: null,
        createdAt: stamp,
        updatedAt: stamp
      }
    }, {
      table: 'praise_requests',
      id: row.id,
      data: {
        ...row,
        areas: praiseAreas(database, payload.areas?.length ? payload.areas : row.areas),
        text: praiseText(payload.text ?? row.text),
        status: 'approved',
        reviewedAt: stamp
      }
    }];
  }
  if (action === 'reject') {
    const row = praiseRequestsOf(database).find(item => item.id === payload.id);
    if (!row) throw Error('칭찬요청을 찾지 못했습니다.');
    if (row.status !== 'pending') throw Error('이미 처리한 칭찬요청입니다.');
    return [{ table: 'praise_requests', id: row.id, data: { ...row, status: 'rejected', reviewedAt: stamp } }];
  }
  if (action === 'report_check') {
    const row = praiseReportsOf(database).find(item => item.id === payload.id);
    if (!row) throw Error('신고를 찾지 못했습니다.');
    return [{ table: 'student_reports', id: row.id, data: { ...row, status: 'checked', checkedAt: row.checkedAt || stamp } }];
  }
  throw Error('칭찬·신고 처리 작업을 확인해 주세요.');
}
export function praiseMessage(error) {
  const text = error?.message || '';
  const known = Object.entries({
    PRAISE_AUTH_REQUIRED: '학생 로그인 정보를 다시 확인해 주세요.',
    PRAISE_FORBIDDEN: '이 작업을 할 권한이 없습니다.',
    PRAISE_ALREADY_TODAY: '오늘은 이미 칭찬요청을 보냈어요. 내일 다시 보낼 수 있어요.',
    PRAISE_INVALID_TEXT: '내용을 1자 이상 1000자 이내로 적어 주세요.',
    PRAISE_INVALID_TARGET: '대상을 우리 반 학생 중에서 골라 주세요.',
    PRAISE_INVALID_AREAS: '분야를 1개 이상 선택해 주세요.',
    PRAISE_NOT_FOUND: '칭찬요청이나 신고를 찾지 못했습니다.',
    PRAISE_ALREADY_REVIEWED: '이미 처리한 칭찬요청입니다.',
    PRAISE_INVALID_ACTION: '칭찬·신고 작업을 확인해 주세요.',
    PRAISE_INVALID_DATA: '보내는 내용을 확인해 주세요.',
    PRAISE_DUPLICATE: '오늘은 이미 칭찬요청을 보냈어요. 내일 다시 보낼 수 있어요.'
  }).find(([code]) => text.includes(code));
  if (known) return known[1];
  if (['PGRST202', '42883'].includes(error?.code) || text.includes('PGRST202')) return '칭찬·신고 기능을 쓰려면 선생님이 최신 schema.sql을 적용해야 합니다.';
  return text || '칭찬·신고 작업을 마치지 못했습니다.';
}
