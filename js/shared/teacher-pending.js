import {praiseTeacherBoard} from '../praise.js';
import {songPendingCount} from '../songs.js';
export function teacherPending(database) {
  const board=praiseTeacherBoard(database);
  const praise=board.pendingPraise,reports=board.openReports,songs=songPendingCount(database);
  return {praise,reports,songs,records:praise+reports,total:praise+reports+songs};
}
