import {praiseTeacherBoard} from '../praise.js';
export function pendingBadge(count) {
  return Number.isSafeInteger(count)&&count>0?`<span class="teacher-pending-count" aria-hidden="true">${count}</span>`:'';
}
// 대시보드 '처리 대기'는 실제로 손이 필요한 것만 센다.
// 노래 신청은 교실에서 그때그때 보는 목록이라 대기 알림에서 뺐다(학생 화면에서 수업 시간 신청도 막는다).
// 과제는 학생이 보내 검토를 기다리는 제출물(submitted)만 센다.
export function teacherPending(database) {
  const board=praiseTeacherBoard(database);
  const praise=board.pendingPraise,reports=board.openReports;
  const books=(database?.book_logs||[]).filter(b=>b.status==='pending'&&!b.deletedAt&&(!database.students||database.students.some(s=>s.id===b.studentId&&!s.deletedAt))).length;
  const missionIds=new Set((database?.assignments||[]).filter(a=>!a.deletedAt&&!a.isQuest&&['text','photo'].includes(a.submissionMode)).map(a=>a.id));
  const missions=(database?.assignmentStates||[]).filter(row=>missionIds.has(row.assignmentId)&&row.submissionStatus==='submitted'&&(!database.students||database.students.some(s=>s.id===row.studentId&&!s.deletedAt))).length;
  return {praise,reports,books,missions,records:praise+reports,total:praise+reports+books+missions};
}
