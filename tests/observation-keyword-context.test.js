import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {parseCSV} from '../js/shared/csv.js';

const from='2026-03-02',to='2026-03-09';
function fixture(){
  const database=C.initialDB();
  database.students=Array.from({length:6},(_,i)=>({id:'context-student-'+i,no:i+1,name:['김가온','이나래','박다온','최라온','정마루','한나무'][i],nickname:i===0?'별고래':''}));
  Object.assign(database.settings[0],{schoolName:'우리별초등학교',teacherName:'김선생'});
  return database;
}
function add(database,text,{date=from,kind='칭찬',areas=['관계'],...fields}={}){
  const record={id:'context-record-'+database.records.length,studentIds:[database.students[0].id],date,kind,areas,text,createdAt:date+'T01:00:00Z',...fields};
  database.records.push(record);
  return record;
}
const keyword=(keywords,word='배려',kind='praise')=>keywords[kind].find(row=>row.text===word);

test('함께 나온 말은 같은 기록에서 중복해도 한 번씩 세고 자기 자신 없이 세 개만 담는다',()=>{
  const d=fixture();
  add(d,'배려 배려 모둠 모둠 양보');
  add(d,'배려 모둠 양보 양보 경청',{date:'2026-03-03'});
  add(d,'배려 준비',{date:'2026-03-04'});
  add(d,'배려 경청',{date:'2026-03-05'});
  const all=C.behaviorKeywords(d,d.records),word=keyword(all);
  assert.equal(word.count,4);
  assert.deepEqual(word.cooccurrences,[{text:'경청',count:2},{text:'모둠',count:2},{text:'양보',count:2}]);
  assert(!word.cooccurrences.some(row=>row.text==='배려'));
  const single=C.behaviorKeywords(d,d.records,1).praise;
  assert.equal(single.length,1);
  assert.deepEqual(single[0].cooccurrences,word.cooccurrences);
});

test('분야는 기록마다 한 번씩 세며 기존 분야 변환을 적용하고 빈도순 세 개로 묶는다',()=>{
  const d=fixture();
  add(d,'배려 모둠',{areas:['관계','관계','학습태도']});
  add(d,'배려 양보',{areas:['관계','생활']});
  add(d,'배려 준비',{areas:['생활','도전']});
  add(d,'배려 경청',{areas:['생활']});
  assert.deepEqual(keyword(C.behaviorKeywords(d,d.records)).areas,[{area:'생활',count:3},{area:'관계',count:2},{area:'도전',count:1}]);
  assert(keyword(C.behaviorKeywords(d,[d.records[0]])).areas.some(row=>row.area==='학습'));
  const oldArea=add(d,'배려 실천',{areas:null,area:'학습태도'});
  assert.deepEqual(keyword(C.behaviorKeywords(d,[oldArea])).areas,[{area:'학습',count:1}]);
});

test('원문은 날짜와 작성 시각이 최신인 두 건만 복사하고 원본과 원본 순서를 바꾸지 않는다',()=>{
  const d=fixture();
  add(d,'배려 첫 기록',{date:'2026-03-02'});
  const latest=add(d,'배려 최신\n원문',{date:'2026-03-05',areas:['관계','생활'],createdAt:'2026-03-05T09:00:00Z',action:'추가내용'});
  const second=add(d,'배려 같은 날 이른 기록',{date:'2026-03-05',createdAt:'2026-03-05T01:00:00Z'});
  add(d,'배려 중간 기록',{date:'2026-03-04'});
  const before=JSON.stringify(d),sources=keyword(C.behaviorKeywords(d,d.records)).records;
  assert.deepEqual(sources,[latest,second].map(({date,areas,text})=>({date,kind:'칭찬',areas,text})));
  assert.equal(JSON.stringify(d),before);
  sources[0].areas.push('독립된 복사');
  assert.deepEqual(latest.areas,['관계','생활']);
});

test('칭찬·조언·기록은 서로 섞지 않고 기존 낱말·조사 규칙과 종류별 네 개 제한을 유지한다',()=>{
  const d=fixture();
  for(const kind of ['칭찬','지도','관찰']){
    add(d,'배려 모둠 양보 경청 준비 연습 정리',{kind});
    add(d,'배려',{kind,date:'2026-03-03'});
  }
  const result=C.behaviorKeywords(d,d.records);
  for(const kind of ['praise','advice','record']){
    assert.equal(result[kind].length,4);
    assert.equal(keyword(result,'배려',kind).count,2);
    assert(result[kind].every(row=>row.cooccurrences.length<=3&&row.areas.length<=3&&row.records.length<=2));
  }
  assert.equal(keyword(result,'배려','advice').records[0].kind,'조언');
  assert.equal(keyword(result,'배려','record').records[0].kind,'기록');
  add(d,'배려만 양보하며 2교시 과학 시간에 말을 두고',{date:'2026-03-04'});
  const words=C.behaviorKeywords(d,d.records,30).praise;
  assert(words.some(row=>row.text==='양보'));
  for(const noise of ['교시','시간','말을','두고'])assert(!words.some(row=>row.text===noise));
});

test('키워드와 함께 나온 말은 기존 익명화 뒤 추출하고 교사에게 보여줄 원문은 그대로 둔다',()=>{
  const d=fixture(),text='김가온 별고래 이나래 2번 김선생 우리별초등학교 +82 10-1234-5678 test@example.com 배려 모둠';
  add(d,text);
  const result=C.behaviorKeywords(d,d.records,30),word=keyword(result);
  assert.equal(word.count,1);
  assert.deepEqual(word.cooccurrences,[{text:'모둠',count:1}]);
  assert.deepEqual(result.praise.map(row=>row.text).sort(),['모둠','배려']);
  assert.equal(word.records[0].text,text);
});

test('교사 맥락에도 단체·삭제·기간 밖·다른 학생·출결 제외일의 기록이 섞이지 않는다',()=>{
  const d=fixture(),sid=d.students[0].id;
  add(d,'배려 양보',{date:'2026-03-03'});
  add(d,'배려 단체전용',{studentIds:d.students.slice(0,3).map(s=>s.id)});
  add(d,'배려 삭제전용',{deletedAt:to});
  add(d,'배려 기간밖',{date:'2026-02-28'});
  add(d,'배려 다른학생',{studentIds:[d.students[1].id]});
  add(d,'배려 결석전용',{date:'2026-03-04'});
  d.attendance=[{studentId:sid,date:'2026-03-04',excluded:true}];
  const before=JSON.stringify(d),analysis=C.behaviorAnalysis(d,from,to,{keywordContext:true}),summary=C.behaviorSummary(d,sid,from,to,analysis),word=keyword(summary.keywords);
  assert.equal(summary.meta.excludedBulkRecords,1);
  assert.equal(word.count,1);
  assert.deepEqual(word.cooccurrences,[{text:'양보',count:1}]);
  assert.equal(word.records.length,1);
  assert.equal(word.records[0].text,'배려 양보');
  assert.equal(JSON.stringify(d),before);
});

test('빈 낱말·함께 나온 말 없음·분야 미지정도 자료를 만들거나 추정하지 않는다',()=>{
  const d=fixture();
  assert.deepEqual(C.behaviorKeywords(d,[]),{praise:[],advice:[],record:[]});
  add(d,'함께 오늘 친구 2교시',{areas:[]});
  assert.deepEqual(C.behaviorKeywords(d,d.records).praise,[]);
  add(d,'배려',{areas:[]});
  const word=keyword(C.behaviorKeywords(d,d.records));
  assert.deepEqual(word.cooccurrences,[]);
  assert.deepEqual(word.areas,[]);
  assert.equal(word.records.length,1);
});

test('화면 맥락 계산 뒤에도 AI 자료·프롬프트·CSV의 키워드 계약과 원문 비식별화는 달라지지 않는다',()=>{
  const d=fixture(),sid=d.students[0].id;
  add(d,'김가온이 이나래와 배려 모둠 +82 10-1234-5678');
  const before=C.behaviorAIData(d,[sid],from,to);
  C.behaviorAnalysis(d,from,to,{keywordContext:true});
  assert.deepEqual(C.behaviorAIData(d,[sid],from,to),before);
  const prompt=C.behaviorPrompt(d,[sid],from,to),csv=C.behaviorAnalysisCSV(d,[sid],from,to);
  const envelope=JSON.parse(prompt.split(C.BEHAVIOR_DATA_MARKER)[1]);
  const summary=JSON.parse(parseCSV(csv).find(row=>row[1]==='요약')[9]);
  for(const data of [before[0],envelope.students[0],summary]){
    assert(data.keywords.praise.length>0);
    for(const row of data.keywords.praise)assert.deepEqual(Object.keys(row),['text','count']);
  }
  for(const output of [prompt,csv]){
    assert(!output.includes('cooccurrences'));
    for(const secret of ['김가온','이나래','1234-5678'])assert(!output.includes(secret));
  }
});
