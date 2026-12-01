import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const stamp = '2026-11-29T09:00:00Z',
  day = '2026-11-29';
function fixture() {
  const d = C.initialDB();
  d.students = [1, 2, 3].map(no => ({
    id: 's' + no,
    no,
    name: '학생' + no
  }));
  return d;
}
const act = (d, studentId, action, payload = {}, time = stamp, date = day) => C.applyOps(d, C.praiseOps(d, studentId, action, payload, time, date));
const review = (d, action, payload = {}, time = stamp, date = day) => C.applyOps(d, C.praiseReviewOps(d, action, payload, time, date));
const send = (d, studentId, targetId = studentId, areas = ['관계'], text = '친구를 도와줌') => act(d, studentId, 'praise', {
  targetId,
  areas,
  text
});
test('칭찬요청은 본인·친구를 합쳐 하루 1건만 보낼 수 있고 다음 날 다시 보낼 수 있다', () => {
  let d = send(fixture(), 's1');
  assert.equal(d.praise_requests.length, 1);
  assert.equal(d.praise_requests[0].status, 'pending');
  assert.equal(d.praise_requests[0].date, day);
  assert.throws(() => send(d, 's1', 's2'), /오늘은 이미/);
  d = act(d, 's1', 'praise', {
    targetId: 's1',
    areas: ['관계'],
    text: '다시'
  }, stamp, '2026-11-30');
  assert.equal(d.praise_requests.length, 2);
  assert.equal(C.praiseStudentBoard(d, 's1', day).canSend, false);
  assert.equal(C.praiseStudentBoard(d, 's1', '2026-11-30').canSend, false);
  assert.equal(C.praiseStudentBoard(d, 's2', day).canSend, true);
});
test('학생 화면에는 내가 보낸 칭찬요청·신고만 보이고 다른 학생의 글은 섞이지 않는다', () => {
  let d = send(fixture(), 's1');
  d = act(d, 's2', 'praise', {
    targetId: 's3',
    areas: ['학습'],
    text: 's2만의 비밀 글'
  });
  d = act(d, 's2', 'report', {
    targetId: 's3',
    text: 's2만의 신고 내용'
  });
  const board = C.praiseStudentBoard(d, 's1', day),
    serialized = JSON.stringify(board);
  assert.equal(board.requests.length, 1);
  assert.equal(board.reports.length, 0);
  assert(!serialized.includes('s2만의 비밀 글'));
  assert(!serialized.includes('s2만의 신고 내용'));
  assert.deepEqual(board.classmates.map(s => s.id), ['s1', 's2', 's3']);
  assert.equal(board.classmates[0].self, true);
});
test('대상·분야·내용을 검증하고 지운 학생에게는 보낼 수 없다', () => {
  const d = fixture();
  assert.throws(() => act(d, 's1', 'praise', {
    targetId: 'nope',
    areas: ['관계'],
    text: '내용'
  }), /대상을 우리 반/);
  // 분야를 고르지 않은 칭찬요청(알바 체크 없음)은 빈 분야로 보내고, 교사가 승인할 때 분야를 정한다.
  assert.deepEqual(act(d, 's1', 'praise', {
    targetId: 's1',
    areas: [],
    text: '분야 없이 보낸 칭찬'
  }).praise_requests[0].areas, []);
  assert.deepEqual(act(d, 's1', 'praise', {
    targetId: 's1',
    areas: ['없는분야'],
    text: '없는 분야만 고른 칭찬'
  }).praise_requests[0].areas, []);
  assert.deepEqual(act(d, 's1', 'praise', {
    targetId: 's1',
    areas: ['알바'],
    text: '알바 활동을 했어요'
  }).praise_requests[0].areas, ['알바']);
  assert.throws(() => act(d, 's1', 'praise', {
    targetId: 's1',
    areas: ['관계'],
    text: '   '
  }), /내용을 입력/);
  assert.throws(() => act(d, 's1', 'praise', {
    targetId: 's1',
    areas: ['관계'],
    text: 'ㄱ'.repeat(C.PRAISE_TEXT_LIMIT + 1)
  }), /1000자/);
  const removed = {
    ...d,
    students: d.students.map(s => s.id === 's3' ? {
      ...s,
      deletedAt: stamp
    } : s)
  };
  assert.throws(() => act(removed, 's1', 'praise', {
    targetId: 's3',
    areas: ['관계'],
    text: '내용'
  }), /대상을 우리 반/);
});
test('신고는 대상 없이도 접수되고 교사 확인 전에는 접수됨으로 남는다', () => {
  const d = act(fixture(), 's1', 'report', {
    text: '쉬는 시간에 도움이 필요해 보여요.'
  });
  assert.equal(d.student_reports.length, 1);
  assert.equal(d.student_reports[0].targetId, null);
  assert.equal(d.student_reports[0].status, 'received');
  assert.equal(C.praiseStudentBoard(d, 's1', day).reports[0].status, 'received');
  assert.equal(C.praiseTeacherBoard(d).openReports, 1);
});
test('분야 없이 보낸 칭찬요청은 교사가 분야를 1개 이상 골라야 승인되고, 승인 뒤 요청·기록에 그 분야가 남는다', () => {
  let d = act(fixture(), 's1', 'praise', {
    targetId: 's2',
    areas: [],
    text: '알바 체크 없이 보낸 칭찬'
  });
  const id = d.praise_requests[0].id;
  assert.deepEqual(d.praise_requests[0].areas, []);
  assert.throws(() => review(d, 'approve', {
    id
  }), /분야를 1개 이상/);
  d = review(d, 'approve', {
    id,
    areas: ['알바']
  });
  assert.deepEqual(d.records[0].areas, ['알바']);
  assert.deepEqual(d.praise_requests[0].areas, ['알바']);
});
test('교사가 승인하면 수정한 문장·분야로 일반 칭찬 기록이 생기고 요청은 승인됨이 된다', () => {
  let d = send(fixture(), 's1', 's2', ['관계'], '처음 문장');
  const id = d.praise_requests[0].id;
  d = review(d, 'approve', {
    id,
    text: '다듬은 칭찬 문장',
    areas: ['관계', '생활']
  });
  const record = d.records[0];
  assert.equal(d.records.length, 1);
  assert.equal(record.kind, '칭찬');
  assert.equal(record.text, '다듬은 칭찬 문장');
  assert.deepEqual(record.areas, ['관계', '생활']);
  assert.deepEqual(record.studentIds, ['s2']);
  assert.equal(record.date, day);
  assert.equal(record.printIncluded, true);
  assert.equal(d.praise_requests[0].status, 'approved');
  assert.equal(d.praise_requests[0].text, '다듬은 칭찬 문장');
  assert.equal(C.scores(d, 's2', '', day).total, 1);
  assert.equal(C.praisePendingCount(d), 0);
  assert.throws(() => review(d, 'approve', {
    id
  }), /이미 처리한/);
});
test('교사가 반려와 확인 완료를 처리하면 대기 건수가 줄어든다', () => {
  let d = send(fixture(), 's1');
  d = act(d, 's2', 'report', {
    targetId: 's1',
    text: '신고 내용'
  });
  assert.equal(C.praisePendingCount(d), 2);
  d = review(d, 'reject', {
    id: d.praise_requests[0].id
  });
  assert.equal(d.praise_requests[0].status, 'rejected');
  assert.equal(d.records.length, 0);
  d = review(d, 'report_check', {
    id: d.student_reports[0].id
  });
  assert.equal(d.student_reports[0].status, 'checked');
  assert.equal(C.praisePendingCount(d), 0);
  assert.throws(() => review(d, 'report_check', {
    id: C.uid()
  }), /찾지 못했습니다/);
  assert.throws(() => review(d, 'reject', {
    id: d.praise_requests[0].id
  }), /이미 처리한/);
});
test('교사 승인은 지운 학생에게는 기록을 만들지 않는다', () => {
  let d = send(fixture(), 's1', 's2');
  const id = d.praise_requests[0].id;
  d = {
    ...d,
    students: d.students.map(s => s.id === 's2' ? {
      ...s,
      deletedAt: stamp
    } : s)
  };
  assert.throws(() => review(d, 'approve', {
    id
  }), /대상 학생을 확인할 수 없어/);
  assert.equal(d.records.length, 0);
});
test('클라우드 교사 스냅샷의 praiseCenter와 로컬 표를 같은 모양으로 읽는다', () => {
  let d = send(fixture(), 's1');
  d = act(d, 's1', 'report', {
    text: '신고'
  });
  const cloudShape = C.normalizeDB({
    ...d,
    praiseCenter: {
      requests: d.praise_requests,
      reports: d.student_reports
    },
    praise_requests: undefined,
    student_reports: undefined
  });
  assert.equal(C.praisePendingCount(cloudShape), 2);
  assert.equal(C.praiseStudentBoard(cloudShape, 's1', day).requests.length, 1);
  assert.equal(C.praiseStudentBoard(cloudShape, 's1', day).reports.length, 1);
  assert.equal(C.praiseTeacherBoard(cloudShape).pendingPraise, 1);
});
test('오류 코드는 학생이 읽을 수 있는 문장으로 바뀐다', () => {
  assert.match(C.praiseMessage(new Error('PRAISE_ALREADY_TODAY')), /오늘은 이미/);
  assert.match(C.praiseMessage({code: 'PGRST202'}), /schema\.sql/);
  assert.equal(C.praiseMessage(new Error('직접 쓴 메시지')), '직접 쓴 메시지');
});
