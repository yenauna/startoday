import {classScoreRolloverOps,today} from '../core.js';
const teacherReady=(store,state)=>!!store.db&&!store.partial&&!store.archiveYear&&!store.busy&&!store.syncLoading&&['cloud','demo','local'].includes(store.mode)&&!state.studentUser&&!state.impersonatingStudentId&&state.viewMode!=='student';
export async function refreshClassScoreWeek(store,state,{date=today(),canApply=()=>true}={}){
 if(!teacherReady(store,state)||!canApply()||!classScoreRolloverOps(store.db,date).length)return false;
 const scope=store.mode+':'+store.classId+':'+(store.user?.id||'');
 await store.commit(database=>!store.archiveYear&&!state.studentUser&&!state.impersonatingStudentId&&state.viewMode!=='student'&&canApply()&&scope===store.mode+':'+store.classId+':'+(store.user?.id||'')?classScoreRolloverOps(database,date):[]);
 return true;
}
