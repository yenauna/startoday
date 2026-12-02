import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const forms=['010-1234-5678','01012345678','010 1234 5678','010.1234.5678','010\t1234\t5678','+82 10-1234-5678','+82-10-1234-5678','+82 (10) 1234 5678','+82(0)10-1234-5678','82 10 1234 5678','82-10-1234-5678','821012345678','+821012345678','82 010 1234 5678','+82\u00a010\u202f1234\u202f5678','+82 10–1234–5678','０１０－１２３４－５６７８','＋８２ １０ １２３４ ５６７８','02-123-4567','031 1234 5678','+82-2-1234-5678','82 31 123 4567','070-1234-5678','050-1234-5678','0501-1234-5678','+82 501 1234 5678','+1 (415) 555-2671','+44 20 1234 5678'];
test('국내·국제·국가코드 82·괄호·공백·하이픈·전각 연락처를 공통 마스킹한다',()=>{
 for(const number of forms){assert.equal(C.maskContactNumbers(number),'[연락처]',number);assert.equal(C.maskContactNumbers('연락처'+number),'연락처[연락처]',number);}
 assert.equal(C.maskContactNumbers(forms.join(' / ')),forms.map(()=>'[연락처]').join(' / '));
 for(const text of ['2026-12-02','수학 82점 · 10번 · 100점','3/4 이상 · 26.12.02.(수)','가로 1280 세로 900','0123456789012345','id01012345678'])assert.equal(C.maskContactNumbers(text),text,text);
});
test('프롬프트·AI CSV는 기록·추가내용·사건·출결·마음지도 속 모든 연락처를 가리고 원본은 보존한다',()=>{
 const d=C.initialDB(),date='2026-12-02',id='student-contact';d.students=[{id,no:1,name:'김가온'},{id:'friend-contact',no:2,name:'이나래'}];d.records=[{id:'r',studentIds:[id],date,createdAt:date+'T09:00:00Z',kind:'관찰',areas:['생활'],text:forms.join(' / '),action:'+82-10-9876-5432'}];d.attendance=[{id:'a',studentId:id,date,type:'지각',memo:'82 10 2222 3333'}];d.incidents=[{id:'i',date,title:'+82 2 2222 3333',studentIds:[id],guidance:'010-4444-5555',recordIds:['r']}];d.surveys=[{id:'survey',title:'확인',status:'closed',createdAt:date+'T00:00:00Z'}];d.survey_responses=[{id:'response',surveyId:'survey',studentId:id,placements:[{targetId:'friend-contact',x:80,y:80,reason:'+82 10-6666-7777',tags:[]}]}];const before=JSON.stringify(d);
 const prompt=C.behaviorPrompt(d,[id],date,date),csv=C.behaviorAnalysisCSV(d,[id],date,date);
 for(const text of[prompt,csv]){for(const phone of[...forms,'+82-10-9876-5432','82 10 2222 3333','+82 2 2222 3333','010-4444-5555','+82 10-6666-7777'])assert(!text.includes(phone),phone);assert(text.includes('[연락처]'));assert(!text.includes('김가온'));assert(!text.includes('이나래'));}
 assert.equal(JSON.stringify(d),before);assert.equal(csv.charCodeAt(0),0xFEFF);
});
test('배포용 학생 보고서 redact도 연락처를 가리고 본인 이름·날짜·점수는 유지한다',()=>{
 const d=C.initialDB();d.students=[{id:'s1',no:1,name:'김가온'},{id:'s2',no:2,name:'이나래'}];
 assert.equal(C.redact('김가온과 이나래 2026-12-02 수학 82점, +82 10-1234-5678',d,'s1'),'김가온과 다른 학생 2026-12-02 수학 82점, [연락처]');
});
