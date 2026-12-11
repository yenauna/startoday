import {quietStarlight} from './starlight.js';
const logoMarkup='<img src="assets/logo-icon.webp" class="logo" alt="로고" style="width:54px;height:54px;border-radius:12px;margin-bottom:18px;object-fit:cover">';

// 저장된 로그인 흔적: supabase-js가 세션을 남기는 `sb-<ref>-auth-token`(또는 조각 `.0`, `.1`…) 키.
// 이 키가 있으면 세션 복원을 기다리는 동안 로그인 버튼 화면 대신 준비 화면을 보여 준다.
export function savedLoginTrace(storage,url){
 let target=storage;
 if(target===undefined){try{target=window.localStorage;}catch{return false;}}
 if(!target)return false;
 const link=url===undefined?(window.STARTODAY_CONFIG?.supabaseUrl||''):url;
 const ref=(String(link||'').match(/^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/)||[])[1];
 if(!ref)return false;
 const base=`sb-${ref}-auth-token`;
 try{
  for(let i=0;i<target.length;i++){
   const key=target.key(i);
   if(key!==base&&!key.startsWith(base+'.'))continue;
   if(String(target.getItem(key)||'').trim())return true;
  }
 }catch{}
 return false;
}
export function loadingShell({message='학급을 준비하고 있습니다…'}={}){
 return `<div class="panel login login-boot" role="status" aria-live="polite" aria-busy="true">${logoMarkup}<h1>오늘의 별</h1><p class="login-boot-status"><span class="login-boot-dot" aria-hidden="true"></span>${message}</p></div>`;
}
export function loginShell({ready=false,connecting=false,error=''}={}){
 return `<div class="panel login">${quietStarlight()}${logoMarkup}<h1>오늘의 별</h1><p>오늘의 작은 행동을 기록하고,<br>아이들의 성장을 함께 살펴보세요.</p><p>생활지도 기록 · 과제와 매일 챙기기 · 시간표와 일정<br>선생님의 학급 운영을 한곳에서 관리합니다.</p>${connecting?'<p role="status">로그인 정보를 확인하고 있습니다…</p>':ready?'<button type="button" class="teacher-login-entry">선생님 로그인</button>':'<div class="notice">아직 연결 전입니다. 클라우드 연결 설정을 확인하세요.</div>'}<button type="button" class="primary student-login-entry">학생 로그인</button><button type="button" class="demo-login-entry">가상 명단으로 먼저 살펴보기</button><small>연결 전 체험 자료와 로그인 후 학급 자료는 별도로 관리됩니다.</small><p class="field-error login-load-error" role="alert" ${error?'':'hidden'}></p></div>`;
}
export function bindLoginShell(root,actions){
 for(const [selector,key] of [['.teacher-login-entry','teacher'],['.student-login-entry','student'],['.demo-login-entry','demo']])root.querySelector(selector)?.addEventListener('click',async()=>{try{await actions[key]();}catch(error){if(actions.error)actions.error(error);else{const field=root.querySelector('.login-load-error');if(field){field.hidden=false;field.textContent=error.message||'화면을 열지 못했습니다. 다시 시도하세요.';}}}});
}
