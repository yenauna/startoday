export async function refreshTeacherRevision(store,{visible=true,online=true,isTeacher=true,editing=false,canApply=()=>true}={}){
 if(!visible||!online||!isTeacher||editing||!canApply()||store.mode!=='cloud'||!store.user?.id||!store.classId||!store.db||store.partial||store.archiveYear||store.busy||store.syncLoading||!store.client?.from)return false;
 const owner=store.user.id,classId=store.classId,epoch=store.loadEpoch;
 try{
  const {data,error}=await store.client.from('startoday_classes').select('revision').eq('id',classId).eq('owner_id',owner).maybeSingle();
  if(error||!canApply()||store.mode!=='cloud'||store.user?.id!==owner||store.classId!==classId||store.loadEpoch!==epoch)return false;
  const revision=Number(data?.revision);
  if(Number.isFinite(revision)&&revision>Number(store.revision)){store.queueSync();return true;}
 }catch{}
 return false;
}
export function installTeacherRefresh(store,state){
 let running=false;
 const available=()=>!document.hidden&&navigator.onLine!==false&&!document.activeElement?.closest?.('input,textarea,select,[contenteditable=true]')&&!(state.locked||state.studentUser||state.impersonatingStudentId||state.viewMode==='student');
 const refresh=async()=>{if(running)return;running=true;try{await refreshTeacherRevision(store,{canApply:available});}finally{running=false;}};
 const timer=setInterval(refresh,10000);
 window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
 return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
}
