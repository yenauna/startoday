import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as C from '../js/core.js';

function fixture(n=22){
  const d=C.initialDB();
  d.students=Array.from({length:n},(_,i)=>({id:'s'+i,no:i+1,name:['가온','나래','다온','라온','마루'][i]||'친구'+i}));
  d.records=[];d.surveys=[];d.survey_responses=[];
  return d;
}
function record(d,studentIds,date='2026-11-20',text='같이 정리함',extra={}){
  const r={id:'r'+String(d.records.length).padStart(2,'0'),studentIds,date,kind:'관찰',extraType:'',areas:['관계'],text,createdAt:date+'T01:00:00Z',...extra};
  d.records.push(r);
  return r;
}

test('두 학생이 함께 나온 기록만 모으고 학급 일괄·삭제 기록은 뺀다',()=>{
  const d=fixture(22),a='s0',b='s1';
  const pair=record(d,[a,b],'2026-11-20','둘이 함께 정리함');
  record(d,[a],'2026-11-21','혼자 한 일');
  const group=record(d,[a,b,'s2'],'2026-11-25','모둠 활동');
  record(d,[a,b,...Array.from({length:10},(_,i)=>'s'+(i+2))],'2026-11-26','반 전체 안내');
  record(d,[a,b,'s2','s3','s4','s5'],'2026-11-27','여섯 명 기록');
  record(d,[a,b],'2026-11-28','지운 기록',{deletedAt:'2026-11-29T00:00:00Z'});
  const ids=C.pairedRecords(d,a,b).map(r=>r.id);
  assert.deepEqual(ids,[group.id,pair.id]);
  // 두 학생 중 한 명만 들어간 기록은 어느 쪽에서도 잡히지 않는다.
  assert.equal(C.pairedRecords(d,a,'s9').length,0);
  // 복수 학생 기록은 반대 방향으로도 같은 결과다.
  assert.deepEqual(C.pairedRecords(d,b,a).map(r=>r.id),ids);
});

test('짝 기록은 날짜 최신순, 같은 날은 작성 시각 최신순으로 정렬하고 원본을 바꾸지 않는다',()=>{
  const d=fixture(10),a='s0',b='s1';
  record(d,[a,b],'2026-11-20','이른 기록',{id:'r-old',createdAt:'2026-11-20T01:00:00Z'});
  record(d,[a,b],'2026-11-20','늦은 기록',{id:'r-new',createdAt:'2026-11-20T05:00:00Z'});
  record(d,[a,b],'2026-11-19','전날 기록',{id:'r-day'});
  const before=JSON.stringify(d);
  assert.deepEqual(C.pairedRecords(d,a,b).map(r=>r.id),['r-new','r-old','r-day']);
  assert.deepEqual(C.pairedRecords(d,a,b,{limit:2}).map(r=>r.id),['r-new','r-old']);
  assert.deepEqual(C.pairedRecords(d,a,b,{limit:0}),[]);
  assert.equal(JSON.stringify(d),before);
});

test('짝이 없거나 같은 학생이면 기록이 없다',()=>{
  const d=fixture(4);
  record(d,['s0','s1'],'2026-11-20');
  assert.deepEqual(C.pairedRecords(d,'s0','s0'),[]);
  assert.deepEqual(C.pairedRecords(d,'','s1'),[]);
  assert.deepEqual(C.pairedRecords(d,'s0'),[]);
  assert.deepEqual(C.pairedRecords({records:[]},'s0','s1'),[]);
  assert.deepEqual(C.pairedRecords(C.initialDB(),'a','b'),[]);
});

test('학급 일괄 판정은 기록의 고유 학생 수와 활성 반 인원으로만 정한다',()=>{
  const big=fixture(22);
  const bulk=(count,roster=big)=>C.isClassBulkRecord(roster,{studentIds:Array.from({length:count},(_,i)=>'s'+i)});
  assert.equal(bulk(2),false);
  assert.equal(bulk(5),false);
  assert.equal(bulk(6),true);
  assert.equal(bulk(12),true);
  // 같은 학생이 여러 번 적혀도 인원은 한 명으로 센다.
  assert.equal(C.isClassBulkRecord(big,{studentIds:['s0','s0','s1','s1','s2']}),false);
  // 나간 학생은 반 인원에서 빠지므로 남은 8명 중 4명도 과반 일괄로 본다.
  const shrunk=fixture(22);
  shrunk.students.slice(8).forEach(s=>{s.deletedAt='2026-01-01';});
  assert.equal(C.isClassBulkRecord(shrunk,{studentIds:shrunk.students.slice(0,4).map(s=>s.id)}),true);
  // 아주 작은 반(4명 미만 기준선)에서는 짝 기록을 과반 규칙으로 잃지 않는다.
  const tiny=fixture(5);
  assert.equal(C.isClassBulkRecord(tiny,{studentIds:tiny.students.map(s=>s.id)}),false);
  assert.equal(C.isClassBulkRecord(tiny,{studentIds:[]}),false);
  assert.equal(C.isClassBulkRecord(tiny,undefined),false);
});

test('기록 앞부분은 줄바꿈·연속 공백을 한 칸으로 접고 40자에서 자른다',()=>{
  assert.equal(C.pairRecordExcerpt('  같이\n\n정리함  '),'같이 정리함');
  const long='가'.repeat(60);
  const cut=C.pairRecordExcerpt(long);
  assert.equal(cut.length,40);
  assert(cut.endsWith('…'));
  assert.equal(C.pairRecordExcerpt(long,10).length,10);
  assert.equal(C.pairRecordExcerpt('짧음',40),'짧음');
  assert.equal(C.pairRecordExcerpt(null),'');
  assert.equal(C.pairRecordExcerpt(undefined),'');
});

test('짝 신호는 탭 없이 최신 회차를 스스로 고르고 원본 응답을 바꾸지 않는다',()=>{
  const d=fixture(4);
  d.surveys=[{id:'old',title:'1차',status:'closed',createdAt:'2026-11-01T00:00:00Z'},{id:'now',title:'2차',status:'closed',createdAt:'2026-11-20T00:00:00Z'}];
  d.survey_responses=[
    {surveyId:'now',studentId:'s0',placements:[{targetId:'s1',x:90,y:80,reason:'같이 놀이'}]},
    {surveyId:'now',studentId:'s1',placements:[{targetId:'s0',x:85,y:75,reason:''}]},
    {surveyId:'old',studentId:'s0',placements:[{targetId:'s1',x:10,y:10}]}
  ];
  const before=JSON.stringify(d);
  const latest=C.surveyPairSignals(d);
  assert.equal(latest.survey.id,'now');
  assert.equal(latest.pairs.length,1);
  assert.deepEqual([latest.pairs[0].a,latest.pairs[0].b],['s0','s1']);
  assert.deepEqual(latest.pairs[0].types,['상호 친밀']);
  assert.deepEqual(latest.submitted.sort(),['s0','s1']);
  assert.deepEqual(latest.missing.map(s=>s.id),['s2','s3']);
  assert.equal(C.surveyPairSignals(d,'old').survey.id,'old');
  assert.deepEqual(C.surveyPairSignals(d,'missing').survey.id,'now');
  assert.deepEqual(C.surveyPairSignals(fixture(2)),{survey:null,pairs:[],submitted:[],missing:[]});
  assert.equal(JSON.stringify(d),before);
});

// 화면 블록: 기존 마크업 테스트처럼 import 줄을 떼고 stub 문맥에서 실행한다.
function component(database){
  const opened=[],buttons=[];
  const context={
    C,
    esc:C.esc,
    db:()=>database,
    btn:(label,fn,cls='')=>{buttons.push({label,fn,cls});return `<button type="button" class="${cls}" data-label="${label}">${label}</button>`;},
    modal:(title,body)=>opened.push({title,body}),
    document:{addEventListener(){}}
  };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../js/components/pair-records.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),context);
  return {context,opened,buttons};
}

test('짝 기록 블록은 최근 3건과 전체 보기 버튼을 그리고 0건이면 아무것도 늘리지 않는다',()=>{
  const d=fixture(6),a='s0',b='s1';
  for(let i=0;i<5;i++)record(d,[a,b],'2026-11-2'+i,`함께한 일 ${i}`);
  const {context,buttons}=component(d);
  const html=context.pairRecordsBlock(a,b);
  assert.match(html,/class="pair-records"/);
  assert.match(html,/함께 나온 기록 5건/);
  assert.equal((html.match(/class="pair-records-item"/g)||[]).length,3);
  assert.match(html,/함께한 일 4/);
  assert.match(html,/기록 전체 보기/);
  // 일반 버튼은 글자 폭만 차지한다(가로폭 강제 없음).
  assert(!/style="width:100%|class="[^"]*pair-records-all[^"]*"[^>]*style/.test(html));
  assert.equal(buttons.at(-1).label,'기록 전체 보기');
  // 3건 이하면 전체 보기 버튼이 없다.
  const few=fixture(4);record(few,['s0','s1'],'2026-11-20','한 건');
  const small=component(few);
  assert.doesNotMatch(small.context.pairRecordsBlock('s0','s1'),/기록 전체 보기/);
  // 0건: 기본은 빈 문자열, empty를 주면 그 한 줄만.
  assert.equal(context.pairRecordsBlock(a,'s5'),'');
  assert.equal(context.pairRecordsBlock(a,'s5',{empty:'<p class="muted">함께 나온 기록이 없습니다.</p>'}),'<p class="muted">함께 나온 기록이 없습니다.</p>');
});

test('전체 보기 모달은 짝 기록 전체를 최근 순으로 보여 주고 빈 짝은 안내만 남긴다',()=>{
  const d=fixture(6),a='s0',b='s1';
  for(let i=0;i<5;i++)record(d,[a,b],'2026-11-2'+i,`함께한 일 ${i}`);
  const {context,buttons,opened}=component(d);
  context.pairRecordsBlock(a,b);
  buttons.at(-1).fn();
  assert.equal(opened.length,1);
  assert.match(opened[0].title,/1\. 가온 ↔ 2\. 나래 함께 나온 기록/);
  assert.match(opened[0].body,/5건 · 최근 순/);
  assert.equal((opened[0].body.match(/class="record pair-record-timeline-item"/g)||[]).length,5);
  assert.match(opened[0].body,/함께한 일 0/);
  // 화면에 맞는 기록 카드를 넘기면 그 카드로 그린다(기록 탭은 recordCard를 넘긴다).
  const custom=component(d);
  custom.context.pairRecordsModal(a,b,{renderRecord:r=>`<article class="record" data-custom="${r.id}">${r.text}</article>`});
  assert.equal((custom.opened[0].body.match(/data-custom=/g)||[]).length,5);
  assert.match(custom.opened[0].body,/함께한 일 4/);
  const none=component(d);
  none.context.pairRecordsModal(a,'s5');
  assert.match(none.opened[0].body,/함께 나온 기록이 없습니다\./);
});

test('광장 탭 마음 지도 카드는 그대로 두고 함께 나온 기록은 기록 탭 통계에만 붙인다',()=>{
  const surveys=readFileSync(new URL('../js/tabs/surveys.js',import.meta.url),'utf8'),students=readFileSync(new URL('../js/tabs/students.js',import.meta.url),'utf8');
  assert(!surveys.includes('pairRecords'));
  assert(students.includes('${relationStatistics()}'));
  assert(students.includes('pairRecordsBlock'));
  // 관계 통계는 설문·기록을 읽기만 한다(DB 변경 없음).
  const relation=students.slice(students.indexOf('function relationStatistics'),students.indexOf('export function studentsView'));
  assert(!/commit\(|up\(|applyOps/.test(relation));
});
