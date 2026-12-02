import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function fixture({controlled=true}={}){
 const events={document:{},window:{},worker:{}},timers=new Map();let next=0,now=0,reloads=0,throwReload=false,fields=[],modal=false;
 const on=(kind)=>(type,fn)=>(events[kind][type]??=[]).push(fn);
 const document={visibilityState:'visible',baseURI:'https://app.test/',querySelector:()=>modal?{}:null,querySelectorAll:()=>fields,addEventListener:on('document')};
 const worker={controller:controlled?{}:null,addEventListener:on('worker'),register:async()=>({update:async()=>{}})};
 const context={document,window:{addEventListener:on('window')},navigator:{serviceWorker:worker},location:{protocol:'https:',hostname:'app.test',reload(){if(throwReload){throwReload=false;throw Error('retry');}reloads++;}},URL,setTimeout(fn,delay=0){const id=++next;timers.set(id,{fn,at:now+delay});return id;},clearTimeout:id=>timers.delete(id)};
 vm.createContext(context);vm.runInContext(readFileSync(new URL('../js/shared/pwa.js',import.meta.url),'utf8').replace(/^export /gm,'')+'\nglobalThis.api={setupPwa,safeToReload,registerReloadGuard};',context);
 const emit=(kind,type,target)=>{for(const fn of events[kind][type]||[])fn({type,target,preventDefault(){}});};
 const tick=(ms=1000)=>{now+=ms;for(let n=0;n<20;n++){const due=[...timers].filter(([,t])=>t.at<=now);if(!due.length)return;for(const[id,t]of due){timers.delete(id);t.fn();}}throw Error('timer loop');};
 return{api:context.api,document,worker,emit,tick,set fields(value){fields=value;},set modal(value){modal=value;},set throwReload(value){throwReload=value;},get reloads(){return reloads;},get pendingTimers(){return timers.size;}};
}
function field({value='',type='text',tagName='INPUT',form=true,filter=false,managed=false,content=false}={}){
 return{value,defaultValue:value,type,tagName,checked:false,defaultChecked:false,isContentEditable:content,innerHTML:value,offsetParent:{},closest(selector){if(selector==='input,textarea,select,[contenteditable=true]')return this;if(selector==='form')return form?{}:null;if(selector==='[hidden]')return null;if(selector==='[data-pwa-managed]')return managed?{}:null;return filter?{}:null;}};
}
test('기본 날짜·조회 필터·변경 없는 설정 값은 갱신을 막지 않고 실제 수정은 막는다',()=>{
 const f=fixture(),date=field({value:'2026-12-02',type:'date',form:false}),query=field({value:'가온',filter:true}),setting=field({value:'우리 반'});date.id='dash-date';f.fields=[date,query,setting];f.api.setupPwa();assert(f.api.safeToReload());
 f.emit('document','focusin',setting);setting.value='바꾼 반';f.emit('document','input',setting);assert(!f.api.safeToReload());setting.value='우리 반';assert(f.api.safeToReload());
 const check=field({type:'checkbox'});f.fields=[check];check.checked=true;f.emit('document','change',check);assert(!f.api.safeToReload());
});
test('이미 제어 중인 앱은 조회 날짜만 있는 숨김 상태에서 한 번만 갱신한다',()=>{
 const f=fixture(),date=field({type:'date',value:'2026-12-02',form:false});date.id='dash-date';f.fields=[date];f.api.setupPwa();f.document.visibilityState='hidden';f.emit('worker','controllerchange');assert.equal(f.reloads,1);f.emit('worker','controllerchange');f.tick();assert.equal(f.reloads,1);assert.equal(f.pendingTimers,0);
});
test('모달로 보류한 업데이트는 닫힌 뒤 재시도하고 표시 중인 화면은 먼저 새로고침하지 않는다',()=>{
 const f=fixture();f.api.setupPwa();f.modal=true;f.emit('worker','controllerchange');f.tick();assert.equal(f.reloads,0);f.document.visibilityState='hidden';f.emit('document','visibilitychange');assert.equal(f.reloads,0);f.modal=false;f.emit('document','close');f.tick(0);assert.equal(f.reloads,1);
});
test('초안·저장 가드가 풀리면 숨김 상태에서 타이머로 재시도한다',()=>{
 const f=fixture();let dirty=true;const remove=f.api.registerReloadGuard(()=>dirty);f.api.setupPwa();f.document.visibilityState='hidden';f.emit('worker','controllerchange');f.tick();assert.equal(f.reloads,0);dirty=false;f.tick();assert.equal(f.reloads,1);remove();
});
test('작성값 삭제도 초안으로 보호하고 저장 후 DOM 교체 또는 다음 전환에서 재시도한다',()=>{
 const f=fixture(),text=field({type:'textarea',tagName:'TEXTAREA',value:'기존 내용'});f.fields=[text];f.api.setupPwa();f.emit('document','focusin',text);text.value='';f.emit('document','input',text);f.emit('worker','controllerchange');f.document.visibilityState='hidden';f.emit('document','visibilitychange');assert.equal(f.reloads,0);f.fields=[field({type:'textarea',tagName:'TEXTAREA',value:''})];f.document.visibilityState='visible';f.emit('document','visibilitychange');f.tick();assert.equal(f.reloads,0);f.document.visibilityState='hidden';f.emit('document','visibilitychange');assert.equal(f.reloads,1);
});
test('리렌더된 작성 화면과 contenteditable도 보호하고 최초 설치와 다음 업데이트를 구분한다',()=>{
 const f=fixture({controlled:false});let dirty=true;f.api.registerReloadGuard(()=>dirty);f.fields=[field({value:'리렌더된 초안',managed:true})];f.api.setupPwa();f.document.visibilityState='hidden';f.emit('worker','controllerchange');assert.equal(f.reloads,0);f.worker.controller={};f.emit('worker','controllerchange');assert.equal(f.reloads,0);dirty=false;f.tick();assert.equal(f.reloads,1);
 const editor=fixture(),el=field({content:true,value:'기존 글'});editor.api.setupPwa();editor.fields=[el];editor.emit('document','focusin',el);el.innerHTML='바뀐 글';editor.emit('document','input',el);assert(!editor.api.safeToReload());
});
test('갱신 예외가 발생해도 재시도하며 중복 초기화는 리스너를 중복시키지 않는다',()=>{
 const f=fixture();f.api.setupPwa();f.api.setupPwa();f.document.visibilityState='hidden';f.throwReload=true;f.emit('worker','controllerchange');assert.equal(f.reloads,0);f.tick();assert.equal(f.reloads,1);assert.equal(f.pendingTimers,0);
});
