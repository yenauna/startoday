import {test} from 'node:test';import assert from 'node:assert/strict';
import {savedLoginTrace,loadingShell,loginShell} from '../js/components/login-shell.js';
const url='https://huacfojbbkfzkkiynizt.supabase.co';
const storage=entries=>{const map=new Map(Object.entries(entries));return{get length(){return map.size;},key:i=>[...map.keys()][i]??null,getItem:key=>map.has(key)?map.get(key):null};};
test('저장된 Supabase 세션이 있으면 로그인 흔적으로 본다',()=>{
 assert.equal(savedLoginTrace(storage({'sb-huacfojbbkfzkkiynizt-auth-token':JSON.stringify({access_token:'a',refresh_token:'r'})}),url),true);
 assert.equal(savedLoginTrace(storage({'sb-huacfojbbkfzkkiynizt-auth-token.0':'{"access_token":"a",','sb-huacfojbbkfzkkiynizt-auth-token.1':'"refresh_token":"r"}'}),url),true);
});
test('세션이 아닌 키나 빈 값·다른 프로젝트는 로그인 흔적으로 보지 않는다',()=>{
 assert.equal(savedLoginTrace(storage({'sb-huacfojbbkfzkkiynizt-auth-token-code-verifier':'verifier'}),url),false);
 assert.equal(savedLoginTrace(storage({'sb-huacfojbbkfzkkiynizt-auth-token':''}),url),false);
 assert.equal(savedLoginTrace(storage({'sb-otherotherproject-auth-token':'{}'}),url),false);
 assert.equal(savedLoginTrace(storage({'startoday-demo-v1':'{}'}),url),false);
 assert.equal(savedLoginTrace(storage({}),url),false);
 assert.equal(savedLoginTrace(storage({'sb-huacfojbbkfzkkiynizt-auth-token':'{}'}),''),false);
 assert.equal(savedLoginTrace(storage({'sb-huacfojbbkfzkkiynizt-auth-token':'{}'}),'https://example.com'),false);
});
test('준비 화면에는 로그인 버튼이 없고 안내 문구만 있다',()=>{
 const markup=loadingShell();
 assert.match(markup,/학급을 준비하고 있습니다…/);
 assert.match(markup,/오늘의 별/);
 assert.match(markup,/role="status"/);
 assert.equal(markup.includes('<button'),false);
 assert.equal(markup.includes('student-login-entry'),false);
 assert.equal(markup.includes('demo-login-entry'),false);
});
test('로그인 화면은 기존 로그인 버튼을 그대로 둔다',()=>{
 const markup=loginShell({ready:true,connecting:false});
 assert.match(markup,/teacher-login-entry/);
 assert.match(markup,/student-login-entry/);
 assert.match(markup,/demo-login-entry/);
});
