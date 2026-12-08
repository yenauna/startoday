import * as C from '../core.js';
import {switchField} from './switch.js';
import {render} from '../app.js';
import {db} from '../shared/data.js';
import {store} from '../shared/state.js';
import {btn,bindLater,esc,toast} from '../shared/ui.js';
import {registerReloadGuard} from '../shared/pwa.js';

const drafts=new Map(),memos=new Map(),saving=new Set();
const scope=()=>`${store.mode}:${store.classId}:${db()?.settings?.[0]?.academicYear}`;
registerReloadGuard(()=>!!(drafts.get(scope())?.dirty||memos.get(scope())||saving.has(scope())));
const range=band=>band.min===band.max?String(band.min):`${band.min}~${band.max}`;
const number=value=>String(value).trim()===''?NaN:Number(value);
const currentConfig=()=>C.classScoreForDate(db().settings[0]);
function draft(){
 const key=scope();let value=drafts.get(key);
 if(!value||!value.dirty&&!value.busy){const config=C.classScoreConfig(db().settings[0]);value={enabled:config.enabled,startScore:String(config.startScore),bands:config.bands.map(b=>({...b,min:String(b.min),max:String(b.max)})),errors:{},dirty:false,busy:false};drafts.set(key,value);}
 return value;
}
function field(label,path,value,type='text',attrs=''){
 const error=drafts.get(scope())?.errors[path]||'',id='class-score-'+path.replaceAll('.','-');
 return `<label for="${id}">${label}<input id="${id}" name="${esc(path)}" data-class-score-field="${esc(path)}" type="${type}" value="${esc(value)}" aria-invalid="${!!error}" ${error?`aria-describedby="${id}-error"`:''} ${attrs}><small id="${id}-error" class="field-error" ${error?'':'hidden'}>${esc(error)}</small></label>`;
}
export function classScoreSettingsPanel(){
 const value=draft(),integerAttrs='required step="1" min="-2147483648" max="2147483647"';
 return `<section class="panel class-score-settings" data-settings-category="학급 점수" hidden><h3 id="class-score-settings-title">학급 점수</h3><p class="muted">개인 별·포인트와 별개입니다. 점수는 월요일에 초기화하고, 금요일에 확정한 다음 주 규칙만 월요일부터 적용합니다.</p><form id="class-score-form" aria-labelledby="class-score-settings-title" data-pwa-managed novalidate><div class="row">${switchField('학급 점수 사용','enabled',value.enabled,'id="class-score-enabled" data-class-score-field="enabled"')}${field('월요일 시작 점수','startScore',value.startScore,'number',integerAttrs)}</div><p class="muted">구간은 겹침·빈틈 없이 연결하고, 규칙 문구를 모두 채워 주세요. 시작 점수 변경은 다음 주부터 반영합니다.</p><div class="class-score-band-editor">${value.bands.map((band,index)=>`<div class="class-score-band-row" role="group" aria-label="구간 ${index+1}">${field('최소 점수',`bands.${index}.min`,band.min,'number',integerAttrs)}${field('최대 점수',`bands.${index}.max`,band.max,'number',integerAttrs)}${field('규칙 문구 (필수)',`bands.${index}.rule`,band.rule,'text','required maxlength="80"')}${btn('구간 삭제',()=>{const value=draft();value.bands.splice(index,1);value.dirty=true;value.errors={};render();},'class-score-band-delete',`aria-label="구간 ${index+1} 삭제"`)}</div>`).join('')}</div><div class="row class-score-settings-actions">${btn('구간 추가',()=>{const value=draft(),top=Math.max(-1,...value.bands.map(b=>number(b.max)).filter(Number.isFinite))+1;value.bands.push({min:String(top),max:String(top),rule:''});value.dirty=true;value.errors={};render();requestAnimationFrame(()=>document.querySelector('.class-score-band-row:last-child input')?.focus());})}<button class="primary" type="submit" ${value.busy?'disabled':''}>학급 점수 저장</button></div><p id="class-score-form-error" class="field-error" role="alert" tabindex="-1" ${value.errors.form?'':'hidden'}>${esc(value.errors.form||'')}</p><p class="muted" role="status">${value.busy?'저장 중입니다.':value.dirty?'아직 저장하지 않은 변경이 있습니다.':'이 항목은 [학급 점수 저장]을 눌러야 저장됩니다.'}</p></form></section>${bindLater('class-score-form','input',editField)}${bindLater('class-score-form','change',editField)}${bindLater('class-score-form','submit',saveSettings)}`;
}
function editField(event){
 const input=event.target,path=input.dataset.classScoreField;if(!path)return;
 const value=draft();value.dirty=true;
 if(path==='enabled')value.enabled=input.checked;
 else if(path==='startScore')value.startScore=input.value;
 else{const [,index,key]=path.split('.');value.bands[Number(index)][key]=input.value;}
 delete value.errors[path];delete value.errors.form;input.setCustomValidity('');input.setAttribute('aria-invalid','false');input.removeAttribute('aria-describedby');
 const error=document.getElementById(input.id+'-error');if(error){error.textContent='';error.hidden=true;}
 const general=document.getElementById('class-score-form-error');if(general)general.hidden=true;
 const status=document.querySelector('#class-score-form [role=status]');if(status)status.textContent='아직 저장하지 않은 변경이 있습니다.';
}
async function saveSettings(event){
 event.preventDefault();const value=draft(),key=scope();if(value.busy)return;
 value.errors={};value.dirty=true;
 const values={enabled:value.enabled,startScore:number(value.startScore),bands:value.bands.map(b=>({min:number(b.min),max:number(b.max),rule:b.rule}))};
 try{C.classScoreSettingsOps(db(),values);}
 catch(error){
  const fieldPath=error.field==='bands'?'bands.0.min':error.field;
  value.errors[fieldPath&&document.querySelector(`[data-class-score-field="${fieldPath}"]`)?fieldPath:'form']=error.message;
  render();requestAnimationFrame(()=>{const input=document.querySelector('#class-score-form [aria-invalid=true]')||document.getElementById('class-score-form-error');input?.focus();});return;
 }
 value.busy=true;saving.add(key);event.target.querySelectorAll('input,button').forEach(input=>input.disabled=true);
 try{await store.commit(current=>C.classScoreSettingsOps(current,values));value.dirty=false;toast('학급 점수 설정을 저장했습니다.');}
 catch(error){value.errors.form=error.message.includes('INVALID_CLASS_SCORE')?'학급 점수 형식을 확인하세요.':error.message;}
 finally{value.busy=false;saving.delete(key);if(scope()===key)render();}
}
async function scoreAction(action){
 const key=scope();if(saving.has(key))return;saving.add(key);
 document.querySelectorAll('[data-class-score-action]').forEach(button=>button.disabled=true);
 try{
  await store.commit(current=>action==='confirm'?C.classScoreConfirmOps(current):C.classScoreAdjustOps(current,action,memos.get(key)||''));
  if(action!=='confirm')memos.delete(key);
  toast(action==='confirm'?'다음 주 규칙을 확정했습니다. 월요일부터 적용합니다.':'학급 점수를 저장했습니다.');
 }finally{saving.delete(key);if(scope()===key)render();}
}
export function classScoreDashboard(){
 const config=currentConfig();if(!config.enabled)return '';
 const date=C.today(),band=C.classScoreBand(config),applied=config.applied&&config.bands[config.applied.bandIndex],pending=config.pending&&config.bands[config.pending.bandIndex],locked=store.archiveYear||store.partial||saving.has(scope());
 const weekday=![0,6].includes(C.weekday(date)),friday=C.weekday(date)===5;
 return `<section class="panel class-score-dashboard" aria-labelledby="class-score-dashboard-title"><div class="class-score-compact-main"><h3 id="class-score-dashboard-title">학급 점수</h3><output class="class-score-total" aria-label="현재 학급 점수">${config.current.score}</output><div class="row class-score-step-buttons">${btn('+1',()=>scoreAction(1),'',`data-class-score-action aria-label="학급 점수 1점 올리기" ${locked||!weekday?'disabled':''}`)}${btn('-1',()=>scoreAction(-1),'',`data-class-score-action aria-label="학급 점수 1점 내리기" ${locked||!weekday?'disabled':''}`)}</div><label class="class-score-memo-field" for="class-score-memo"><span>메모</span><input id="class-score-memo" maxlength="200" placeholder="사유 메모 (선택)" value="${esc(memos.get(scope())||'')}"></label><small>${esc(C.formatShortDate(config.current.weekStart))}~${esc(C.formatShortDate(C.addDays(config.current.weekStart,4)))}</small></div><div class="class-score-compact-status"><p class="class-score-applied" title="${esc(applied?.rule||'아직 확정된 규칙이 없습니다.')}"><small>이번 주</small><strong>${applied?esc(applied.rule):'규칙 미확정'}</strong></p><div class="class-score-confirm">${btn('이번 주 규칙 확정',()=>scoreAction('confirm'),'',`data-class-score-action title="${esc((band?'현재 구간: '+range(band)+' · '+band.rule+' / ':'')+(friday?'다음 주 월요일부터 적용':'금요일 하교 때 확정'))}" ${locked||!friday||!band?'disabled':''}`)}<small class="${pending?'class-score-pending':''}">${pending?'다음 주 확정: '+esc(pending.rule)+' · '+esc(C.formatShortDate(config.pending.weekStart))+'부터':friday?'다음 주 월요일부터 적용':'금요일에 다음 주 규칙 확정'}</small></div><details class="class-score-log"><summary>내역 ${config.current.log.length}건</summary><ol>${[...config.current.log].reverse().map(entry=>`<li><time>${esc(C.formatTimestamp(entry.at))}</time><strong>${entry.delta>0?'+1':'-1'}</strong><span>${esc(entry.memo||'메모 없음')}</span></li>`).join('')||'<li>아직 변경 내역이 없습니다.</li>'}</ol></details></div></section>${bindLater('class-score-memo','input',event=>{memos.set(scope(),event.target.value);})}`;
}
export function classScoreClassroomCard(config){
 const digits=String(config.current.score).length;
 return `<aside class="panel class-score-classroom" aria-label="학급 점수"><div class="class-score-classroom-metric"><span>학급 점수</span><output class="class-score-total" aria-label="현재 학급 점수" style="--score-scale:${Math.max(1,digits/2)}">${config.current.score}</output></div>${classScoreClassroomRules(config)}</aside>`;
}
export function classScoreClassroomRules(config){
 const count=config.bands.length;
 return `<ol class="class-score-rules ${count>8?'many-bands':''}" aria-label="학급 점수 전체 규칙" tabindex="0" style="--rule-count:${count};--rule-half:${Math.ceil(count/2)}">${config.bands.map((band,index)=>`<li class="class-score-rule ${config.applied?.bandIndex===index?'is-applied':''}" ${config.applied?.bandIndex===index?'aria-current="true"':''}><strong>${esc(range(band))}점</strong><span> · ${esc(band.rule)}</span></li>`).join('')}</ol>`;
}
