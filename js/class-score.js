import {addDays, today, weekday, now} from './core.js';

export const DEFAULT_CLASS_SCORE_BANDS = [[21,21],[20,20],[15,19],[10,14],[5,9],[0,4]].map(([min,max])=>({min,max,rule:''}));
const integer=value=>Number.isInteger(value)&&value>=-2147483648&&value<=2147483647;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const dateValid=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
const monday=value=>dateValid(value)&&weekday(value)===1;
function invalid(message,field){throw Object.assign(Error(message),{field});}

export function classScoreWeekStart(date=today()){
 if(!dateValid(date))invalid('학급 점수 날짜를 확인하세요.','current');
 return addDays(date,-((weekday(date)+6)%7));
}
export function classScoreConfig(settings={},date=today()){
 return structuredClone(settings.classScore??{enabled:false,startScore:17,bands:DEFAULT_CLASS_SCORE_BANDS,current:{weekStart:classScoreWeekStart(date),score:17,log:[]},applied:null,pending:null,history:[]});
}
export function validateClassScore(config){
 if(!object(config)||typeof config.enabled!=='boolean')invalid('학급 점수 사용 설정을 확인하세요.','enabled');
 if(!integer(config.startScore))invalid('시작 점수는 정수로 입력하세요.','startScore');
 if(!Array.isArray(config.bands)||!config.bands.length)invalid('점수 구간을 한 개 이상 등록하세요.','bands');
 config.bands.forEach((band,index)=>{
  if(!object(band)||!integer(band.min))invalid('최소 점수는 정수로 입력하세요.',`bands.${index}.min`);
  if(!integer(band.max))invalid('최대 점수는 정수로 입력하세요.',`bands.${index}.max`);
  if(band.min>band.max)invalid('최소 점수가 최대 점수보다 클 수 없습니다.',`bands.${index}.min`);
  if(typeof band.rule!=='string'||!band.rule.trim()||[...band.rule].length>80)invalid('규칙 문구를 1~80자로 입력하세요.',`bands.${index}.rule`);
 });
 const sorted=config.bands.map((band,index)=>({...band,index})).sort((a,b)=>a.min-b.min);
 for(let i=1;i<sorted.length;i++)if(sorted[i].min!==sorted[i-1].max+1)invalid(sorted[i].min<=sorted[i-1].max?'점수 구간이 겹칩니다. 최소·최대 점수를 확인하세요.':'점수 구간 사이에 빈 점수가 있습니다.',`bands.${sorted[i].index}.min`);
 const current=config.current;
 if(!object(current)||!monday(current.weekStart)||!integer(current.score)||!Array.isArray(current.log)||current.log.length>50)invalid('현재 주의 학급 점수 형식을 확인하세요.','current');
 for(const entry of current.log){
  if(!object(entry)||typeof entry.at!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(entry.at)||!dateValid(entry.at.slice(0,10))||!Number.isFinite(Date.parse(entry.at))||![-1,1].includes(entry.delta)||entry.memo!==undefined&&(typeof entry.memo!=='string'||[...entry.memo].length>200))invalid('점수 변경 내역을 확인하세요.','current');
 }
 for(const key of ['applied','pending']){
  const value=key==='pending'?config.pending??null:config.applied;
  if(value!==null&&(!object(value)||!monday(value.weekStart)||!Number.isInteger(value.bandIndex)||value.bandIndex<0||value.bandIndex>=config.bands.length||!integer(value.fromScore)))invalid('확정된 규칙의 주·점수 구간을 확인하세요.',key);
  if(value!==null&&(value.fromScore<config.bands[value.bandIndex].min||value.fromScore>config.bands[value.bandIndex].max))invalid('확정 점수와 규칙 구간이 맞지 않습니다.',key);
 }
 if(!Array.isArray(config.history)||config.history.length>60||new Set(config.history.map(row=>row?.weekStart)).size!==config.history.length)invalid('주간 점수 이력을 확인하세요.','history');
 for(const row of config.history)if(!object(row)||!monday(row.weekStart)||!integer(row.finalScore))invalid('주간 점수 이력을 확인하세요.','history');
 return structuredClone(config);
}
function remember(config,weekStart,finalScore){
 config.history=[...config.history.filter(row=>row.weekStart!==weekStart),{weekStart,finalScore}].sort((a,b)=>a.weekStart.localeCompare(b.weekStart)).slice(-60);
}
export function classScoreForDate(settings={},date=today()){
 const config=classScoreConfig(settings,date),weekStart=classScoreWeekStart(date);
 if(config.enabled&&config.current.weekStart<weekStart){
  remember(config,config.current.weekStart,config.current.score);
  config.current={weekStart,score:config.startScore,log:[]};
 }
 if(config.enabled&&config.pending&&config.pending.weekStart<=weekStart){config.applied=config.pending;config.pending=null;}
 return config;
}
export function classScoreBand(config,score=config.current.score){
 const index=config.bands.findIndex(band=>score>=band.min&&score<=band.max);
 return index<0?null:{...config.bands[index],index};
}
const update=(database,classScore)=>[{table:'settings',id:database.settings[0].id,data:{...database.settings[0],classScore:validateClassScore(classScore)}}];
export function classScoreRolloverOps(database,date=today()){
 const settings=database.settings[0],config=classScoreForDate(settings,date);
 return config.enabled&&(settings.classScore?.current.weekStart<config.current.weekStart||settings.classScore?.pending&&config.pending===null)?update(database,config):[];
}
export function classScoreAdjustOps(database,delta,memo='',date=today(),at=now()){
 const config=classScoreForDate(database.settings[0],date);
 if(!config.enabled)throw Error('설정에서 학급 점수를 켜 주세요.');
 if([0,6].includes(weekday(date)))throw Error('학급 점수는 월요일부터 금요일까지 조절할 수 있습니다.');
 if(config.current.weekStart>classScoreWeekStart(date))throw Error('현재 주보다 이전 날짜의 학급 점수는 바꿀 수 없습니다.');
 if(![-1,1].includes(delta))throw Error('학급 점수는 한 번에 1점씩 조절하세요.');
 if(typeof memo!=='string'||[...memo].length>200)throw Error('사유 메모는 200자 이내로 입력하세요.');
 config.current.score+=delta;
 config.current.log=[...config.current.log,{at,delta,memo:memo.trim()}].slice(-50);
 return update(database,config);
}
export function classScoreConfirmOps(database,date=today()){
 const config=classScoreForDate(database.settings[0],date),band=classScoreBand(config);
 if(!config.enabled)throw Error('설정에서 학급 점수를 켜 주세요.');
 if(weekday(date)!==5)throw Error('규칙은 금요일 하교 때 직접 확정해 주세요.');
 if(config.current.weekStart>classScoreWeekStart(date))throw Error('현재 주보다 이전 날짜의 규칙은 확정할 수 없습니다.');
 if(!band)throw Error('현재 점수에 맞는 구간이 없습니다. 설정에서 구간을 늘려 주세요.');
 config.pending={weekStart:addDays(config.current.weekStart,7),bandIndex:band.index,fromScore:config.current.score};
 remember(config,config.current.weekStart,config.current.score);
 return update(database,config);
}
export function classScoreSettingsOps(database,values,date=today()){
 const config=classScoreForDate(database.settings[0],date);
 const next={...config,enabled:values.enabled,startScore:values.startScore,bands:values.bands.map(band=>({...band,rule:band.rule.trim()}))};
 validateClassScore({...next,applied:null,pending:null});
 for(const key of ['applied','pending'])if(next[key]){
  const band=classScoreBand(next,next[key].fromScore);
  if(!band)invalid('이미 확정한 점수의 구간을 없앨 수 없습니다. 구간 범위를 확인하세요.',key);
  next[key]={...next[key],bandIndex:band.index};
 }
 if(!database.settings[0].classScore)next.current={weekStart:classScoreWeekStart(date),score:values.startScore,log:[]};
 return update(database,next);
}
export function classScoreStudentSnapshot(settings,date=today()){
 const config=classScoreForDate(settings,date);
 return config.enabled?{enabled:true,startScore:config.startScore,bands:config.bands,current:{weekStart:config.current.weekStart,score:config.current.score},applied:config.applied}:null;
}
