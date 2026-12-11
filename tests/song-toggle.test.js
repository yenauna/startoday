import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {squareTabs, firstSquareTab, isSquareTab, STUDENT_SQUARE_TABS} from '../js/shared/student-tabs.js';
import {teacherPending} from '../js/shared/teacher-pending.js';
import {teacherRoute} from '../js/shared/teacher-navigation.js';
function fixture() {
  const d = C.initialDB();
  d.students = [1, 2].map(no => ({
    id: 's' + no,
    no,
    name: '학생' + no
  }));
  return d;
}
test('학급 설정 기본값은 우리 반 노래 신청을 켠 상태이고, 값이 없으면 켠 것으로 본다', () => {
  assert.equal(C.initialDB().settings[0].songRequestsEnabled, true);
  assert.equal(C.isSongRequestsEnabled(undefined), true);
  assert.equal(C.isSongRequestsEnabled({}), true);
  assert.equal(C.isSongRequestsEnabled({songRequestsEnabled: true}), true);
  assert.equal(C.isSongRequestsEnabled({songRequestsEnabled: false}), false);
});
test('노래 신청을 끄면 우리 반 구역 목록에서만 빠지고 순서와 나머지 구역은 그대로다', () => {
  assert.deepEqual(squareTabs(true).map(tab => tab.key), STUDENT_SQUARE_TABS.map(tab => tab.key));
  assert.deepEqual(squareTabs(false).map(tab => tab.key), ['meetings', 'books', 'resources', 'constitution', 'praise', 'survey']);
  assert.deepEqual(squareTabs(false).map(tab => tab.label), ['학급회의', '책방', '우리 반 담벼락', '학급 헌법', '칭찬·신고', '설문']);
  assert.equal(firstSquareTab(false), 'meetings');
  assert.equal(isSquareTab('songs', false), false);
  assert.equal(isSquareTab('songs', true), true);
  assert.equal(isSquareTab('설문', false), false);
});
test('노래 신청은 처리 대기 알림에서 빠지고, 신청 기록은 그대로 남는다', () => {
  const d = fixture();
  d.song_requests = [{id: 'song', studentId: 's1', status: 'pending', date: C.today(), title: '밤편지', artist: '아이유', createdAt: C.now()}];
  const pending = teacherPending(d);
  assert.equal('songs' in pending, false, '대시보드 대기 알림에는 노래 신청을 세지 않는다');
  assert.equal(pending.total, pending.records);
  assert.equal(d.song_requests.length, 1);
  assert.equal(C.songPendingCount(d), 1, '신청 기록 자체는 삭제하지 않는다');
  assert.equal(C.songTeacherBoard(d).pending, 1);
  d.settings[0].songRequestsEnabled = false;
  assert.equal(teacherPending(d).total, teacherPending(d).records);
  assert.equal(C.songPendingCount(d), 1);
});
test("'우리 반/노래 신청' 경로는 끈 학급에서 우리 반 첫 구역으로 떨어진다", () => {
  assert.equal(teacherRoute('우리 반/노래 신청').squareSection, 'songs');
  assert.equal(teacherRoute('우리 반/노래 신청').hash, '우리 반/노래 신청');
  const off = teacherRoute('우리 반/노래 신청', {songRequestsEnabled: false});
  assert.equal(off.tab, '우리 반');
  assert.equal(off.squareSection, '');
  assert.equal(off.hash, '우리 반');
  assert.equal(teacherRoute('우리 반/설문', {songRequestsEnabled: false}).squareSection, 'survey');
});
