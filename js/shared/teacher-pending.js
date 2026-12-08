import {praiseTeacherBoard} from '../praise.js';
import {songPendingCount} from '../songs.js';
import {isSongRequestsEnabled} from '../core.js';
export function pendingBadge(count) {
  return Number.isSafeInteger(count)&&count>0?`<span class="teacher-pending-count" aria-hidden="true">${count}</span>`:'';
}
export function teacherPending(database) {
  const board=praiseTeacherBoard(database);
  const praise=board.pendingPraise,reports=board.openReports,
    // '노래 신청'을 끈 학급은 처리 대기 알림에서도 노래 칩을 빼고, 신청 기록은 그대로 둔다.
    songs=isSongRequestsEnabled(database?.settings?.[0])?songPendingCount(database):0;
  const books=(database?.book_logs||[]).filter(b=>b.status==='pending'&&!b.deletedAt&&(!database.students||database.students.some(s=>s.id===b.studentId&&!s.deletedAt))).length;
  return {praise,reports,songs,books,records:praise+reports,total:praise+reports+songs+books};
}
