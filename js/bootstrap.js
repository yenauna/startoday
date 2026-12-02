import {setupPwa} from './shared/pwa.js';
import {waitForRuntime} from './shared/runtime-ready.js';
import {loginShell,loadingShell,bindLoginShell,savedLoginTrace} from './components/login-shell.js';
const root=document.querySelector('#app'),config=window.STARTODAY_CONFIG||{};
let chosen=false,ready=false,connecting=!!(config.supabaseUrl&&config.supabaseKey),lastError='';
// 저장된 세션이 있으면 로그인 버튼 화면을 먼저 그리지 않고, 준비 화면에서 세션 복원·자료 로드가 끝나면 바로 대시보드로 넘어간다.
let restoring=connecting&&savedLoginTrace();
async function activate(action){
 if(chosen)return;chosen=true;restoring=false;
 root.querySelectorAll('.login button').forEach(button=>button.disabled=true);
 try{
  const app=await import('./app.js');await app.appReady;
  const {store}=await import('./shared/state.js');
  if(action==='demo'){store.demo();app.render();}
  else if(action==='student'){const screen=await import('./tabs/student-view.js');screen.studentLoginDialog();}
  else if(action==='teacher')await store.login();
 }catch(error){chosen=false;lastError=error.message||'화면을 열지 못했습니다. 다시 시도하세요.';restoring=false;draw();}
}
function draw(){
 if(restoring){root.innerHTML=loadingShell();return;}
 root.innerHTML=loginShell({ready,connecting,error:lastError});const field=root.querySelector('.login-load-error');if(field)field.textContent=lastError;bindLoginShell(root,{teacher:()=>activate('teacher'),student:()=>activate('student'),demo:()=>activate('demo')});}
function drawLogin(){restoring=false;draw();}
draw();
setupPwa();
const runtime=(async()=>{
 if(!connecting)return{client:null,user:null};
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(config.supabaseUrl))throw Error('클라우드 연결 주소를 확인하세요.');
 await waitForRuntime();const client=window.supabase.createClient(config.supabaseUrl,config.supabaseKey),session=await client.auth.getSession();if(session.error)throw session.error;return{client,user:session.data.session?.user||null};
})();
window.STARTODAY_BOOT_RUNTIME=runtime;
runtime.then(result=>{ready=!!result.client;connecting=false;if(!chosen){if(result.user)activate('restore');else drawLogin();}}).catch(error=>{connecting=false;lastError=error.message;if(!chosen)drawLogin();});
