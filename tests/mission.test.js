import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';

function missionDb() {
  const db = C.demoDB();
  const mission = db.assignments.find(a => a.submissionMode === 'text' && !a.isQuest);
  const check = db.assignments.find(a => a.submissionMode === 'check' && !a.isQuest);
  const quest = db.assignments.find(a => a.isQuest);
  return {db, mission, check, quest};
}

test('미션 제출은 글·링크를 남기고 상태·별점을 바꾸지 않는다', () => {
  const {db, mission} = missionDb();
  const student = db.students[10];
  const ops = C.missionSubmissionOps(db, mission, mission.date, student.id, {text: '우리 동네 공원이 좋아요.', link: 'https://example.com/park'});
  assert.equal(ops.length, 1);
  const next = C.applyOps(db, ops);
  const state = next.assignmentStates.find(s => s.id === C.stateId(mission.id, mission.date, student.id));
  assert.equal(state.status, '진행중');
  assert.equal(state.submissionStatus, 'submitted');
  assert.equal(state.submission.text, '우리 동네 공원이 좋아요.');
  assert.equal(state.submission.link, 'https://example.com/park');
  assert.equal(next.records.length, db.records.length);
});

test('미션 제출은 빈 내용·체크 과제·도전을 거부한다', () => {
  const {db, mission, check, quest} = missionDb();
  const student = db.students[10];
  assert.throws(() => C.missionSubmissionOps(db, mission, mission.date, student.id, {text: ' ', link: ''}), /보낼 글 또는 링크/);
  assert.throws(() => C.missionSubmissionOps(db, mission, mission.date, student.id, {text: '글', link: 'example.com/x'}), /링크는 http/);
  assert.throws(() => C.missionSubmissionOps(db, check, check.date, student.id, {text: '글'}), /글 제출 과제/);
  assert.throws(() => C.missionSubmissionOps(db, quest, quest.date, student.id, {text: '글'}), /도전은 과제 제출/);
});

test('미션 검토는 댓글·다시 하기·승인으로 나뉘고 승인만 완료(+별)를 만든다', () => {
  const {db, mission} = missionDb();
  const student = db.students[10];
  let next = C.applyOps(db, C.missionSubmissionOps(db, mission, mission.date, student.id, {text: '제출합니다.'}));
  const other = db.students[11];
  assert.throws(() => C.missionReviewOps(next, mission, mission.date, other.id, 'approve'), /검토할 제출이 없습니다/);
  const recordsBefore = next.records.length;
  next = C.applyOps(next, C.missionReviewOps(next, mission, mission.date, student.id, 'comment', '사진도 함께 보내 주세요.'));
  let state = next.assignmentStates.find(s => s.id === C.stateId(mission.id, mission.date, student.id));
  assert.equal(state.submissionStatus, 'submitted');
  assert.equal(state.reviewComment, '사진도 함께 보내 주세요.');
  assert.equal(state.status, '진행중');
  assert.equal(next.records.length, recordsBefore);
  next = C.applyOps(next, C.missionReviewOps(next, mission, mission.date, student.id, 'redo', '다시 보내 주세요.'));
  state = next.assignmentStates.find(s => s.id === C.stateId(mission.id, mission.date, student.id));
  assert.equal(state.submissionStatus, 'redo');
  assert.equal(state.status, '진행중');
  next = C.applyOps(next, C.missionSubmissionOps(next, mission, mission.date, student.id, {text: '고쳐서 보냅니다.'}));
  state = next.assignmentStates.find(s => s.id === C.stateId(mission.id, mission.date, student.id));
  assert.equal(state.submissionStatus, 'submitted');
  next = C.applyOps(next, C.missionReviewOps(next, mission, mission.date, student.id, 'approve', '잘했어요!'));
  state = next.assignmentStates.find(s => s.id === C.stateId(mission.id, mission.date, student.id));
  assert.equal(state.submissionStatus, 'approved');
  assert.equal(state.status, '완료');
  assert.equal(state.reviewComment, '잘했어요!');
  assert.equal(next.records.length, recordsBefore + 1);
  assert.equal(next.records.find(r => r.autoRef === state.id)?.kind, '칭찬');
  assert.throws(() => C.missionSubmissionOps(next, mission, mission.date, student.id, {text: '또 보내기'}), /이미 승인된 과제/);
});

test('과제 상태만 바꿔도 미션 제출물이 지워지지 않는다', () => {
  const {db, mission} = missionDb();
  const student = db.students[10];
  let next = C.applyOps(db, C.missionSubmissionOps(db, mission, mission.date, student.id, {text: '제출합니다.'}));
  next = C.applyOps(next, C.taskStateOps(next, mission, mission.date, student.id, '진행중', ''));
  const state = next.assignmentStates.find(s => s.id === C.stateId(mission.id, mission.date, student.id));
  assert.equal(state.submissionStatus, 'submitted');
  assert.equal(state.submission.text, '제출합니다.');
});

test('체험 시드에는 글 제출 미션 1종과 제출·다시 하기 예시 상태가 있다', () => {
  const db = C.demoDB();
  const mission = db.assignments.find(a => a.title === '우리 동네 자랑하기');
  assert.equal(mission.submissionMode, 'text');
  assert.equal(mission.isQuest, false);
  const submitted = db.assignmentStates.filter(s => s.assignmentId === mission.id && s.submissionStatus === 'submitted');
  const redo = db.assignmentStates.filter(s => s.assignmentId === mission.id && s.submissionStatus === 'redo');
  assert.ok(submitted.length >= 4);
  assert.equal(redo.length, 1);
  assert.equal(redo[0].reviewComment, '사진도 함께 보내 주면 더 좋겠어요.');
  assert.equal(C.missionSubmissionLabel('submitted'), '선생님이 보고 있어요');
  assert.equal(C.missionSubmissionLabel('redo'), '다시 보내 주세요');
  assert.equal(C.missionSubmissionLabel('approved'), '승인됐어요');
});
