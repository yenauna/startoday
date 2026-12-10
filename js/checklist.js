// 기기별 점검 초안과 기록 미리보기. 학생 원자료는 바꾸지 않는다.
import {recordLabel} from './core.js';
const own=(object,key)=>Object.hasOwn(object||{},key);
// 저장 키는 기존 기록·점수 계약을 유지하고 화면 이름은 기록 목록과 공유한다.
export const CHECK_KINDS=['칭찬','관찰','지도'].map(kind=>[kind,recordLabel({kind})]);
export const CHECK_PRESET_KEY='startoday-check-presets-v1';
export function checklistDraft(saved,ids=[]){
 const source=saved&&!Array.isArray(saved)&&typeof saved==='object'?saved:{checks:Array.isArray(saved)?saved:ids};
 const validStages=Array.isArray(source.stages)&&source.stages.length>=2&&source.stages.length<=5;
 return {version:2,mode:source.mode==='detailed'?'detailed':'simple',presentation:source.presentation==='free'?'free':'stages',stageInput:source.stageInput==='select'?'select':'cycle',freeInput:source.freeInput==='direct'?'direct':'stepper',stages:validStages?source.stages.map(x=>String(x).slice(0,24)):['잘함','보통','노력요함'],checks:Array.isArray(source.checks)?source.checks.filter(id=>typeof id==='string'):ids,stageValues:source.stageValues&&typeof source.stageValues==='object'?{...source.stageValues}:{},freeValues:source.freeValues&&typeof source.freeValues==='object'?{...source.freeValues}:{},groupRules:source.groupRules&&typeof source.groupRules==='object'?source.groupRules:{},freeRule:source.freeRule||{kind:'관찰',areas:[],text:''},numericRules:source.numericRules===true,bands:Array.isArray(source.bands)?source.bands.slice(0,10):[{min:'100',max:'',kind:'칭찬',areas:[],text:''},{min:'50',max:'99',kind:'관찰',areas:[],text:''},{min:'0',max:'49',kind:'지도',areas:[],text:''}]};
}
export function checklistStages(values){
 if(!Array.isArray(values)||values.length<2||values.length>5)throw Error('단계는 2~5개로 정해 주세요.');
 const stages=values.map(x=>String(x).trim());if(stages.some(x=>!x||Array.from(x).length>24)||new Set(stages).size!==stages.length)throw Error('단계 이름은 겹치지 않게 1~24자로 적어 주세요.');return stages;
}
export function checklistNumber(value){const text=String(value??'').trim();if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return null;const number=Number(text);return Number.isFinite(number)&&Math.abs(number)<=1e9?number:null;}
export function checklistBands(bands){
 if(!Array.isArray(bands)||!bands.length||bands.length>10)throw Error('숫자 구간은 1~10개로 정해 주세요.');
 const result=bands.map(b=>{const min=String(b.min??'').trim()===''?-Infinity:checklistNumber(b.min),max=String(b.max??'').trim()===''?Infinity:checklistNumber(b.max);if(min===null||max===null||min>max)throw Error('숫자 구간의 최소·최대 값을 확인해 주세요.');return {...b,min,max};});
 const sorted=[...result].sort((a,b)=>a.min-b.min);if(sorted.some((b,i)=>i&&b.min<=sorted[i-1].max))throw Error('숫자 구간이 겹치지 않게 정해 주세요.');return result;
}
export function checklistGroups(draft,students){
 if(draft.presentation==='stages')return [...draft.stages.map((label,index)=>({key:String(index),label,students:students.filter(s=>String(draft.stageValues[s.id]??'')===String(index))})),{key:'unset',label:'미입력',students:students.filter(s=>!own(draft.stageValues,s.id)||draft.stageValues[s.id]===''||!draft.stages[Number(draft.stageValues[s.id])])}];
 const bands=draft.numericRules?checklistBands(draft.bands):[];
 const groups=[...bands.map((b,index)=>({key:'band:'+index,label:(b.min===-Infinity?'':b.min+' 이상')+(b.min!==-Infinity&&b.max!==Infinity?' · ':'')+(b.max===Infinity?'':b.max+' 이하'),rule:b,students:[]})),{key:'base',label:draft.numericRules?'그 밖의 값 · 글자 · 미입력':'입력한 값 · 미입력',rule:draft.freeRule,students:[]}];
 for(const student of students){const value=checklistNumber(draft.freeValues[student.id]),index=value===null?-1:bands.findIndex(b=>value>=b.min&&value<=b.max);groups[index<0?groups.length-1:index].students.push(student);}return groups;
}
export function checklistRecordRows(draft,students,areas=[]){
 if(draft.presentation==='stages')checklistStages(draft.stages);
 const rows=[];let skipped=0;
 for(const group of checklistGroups(draft,students)){
  const rule=group.rule||draft.groupRules[group.key]||{},template=String(rule.text||'').trim();
  if(!template){skipped+=group.students.length;continue;}
  if(!CHECK_KINDS.some(([kind])=>kind===rule.kind)||template.length>5000||!Array.isArray(rule.areas)||rule.areas.some(area=>!areas.includes(area)))throw Error('기록 종류·분야·문구를 확인해 주세요.');
  for(const student of group.students){const value=String(draft.freeValues[student.id]??'').trim();if(value.length>80)throw Error('입력값은 80자 이내로 적어 주세요.');if(draft.presentation==='free'&&!value&&template.includes('{값}')){skipped++;continue;}const text=template.replaceAll('{값}',()=>draft.presentation==='free'?value:group.label);if(text.length>5000)throw Error('완성된 문구는 5000자 이내로 적어 주세요.');rows.push({studentId:student.id,kind:rule.kind,areas:[...rule.areas],text,group:group.label});}
 }
 return {rows,skipped};
}
export function checklistPreset(name,stages){name=String(name||'').trim();if(!name||Array.from(name).length>30)throw Error('구성 이름을 1~30자로 적어 주세요.');return {name,stages:checklistStages(stages)};}
