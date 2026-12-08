import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBookSearchHandler} from '../supabase/functions/kakao-book-search/handler.mjs';
const request=(data,headers={})=>new Request('https://edge.example/books',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://yenauna.github.io',...headers},body:JSON.stringify(data)});
const opts={apiKey:'server-only-key',databaseUrl:'https://database.example',anonKey:'public-key'};
test('검색은 인증 RPC를 먼저 호출하고 서버 키는 외부 API 요청에만 사용한다',async()=>{
 const calls=[],handler=createBookSearchHandler({...opts,fetcher:async(url,init)=>{calls.push({url:String(url),init});return calls.length===1?Response.json({allowed:true}):Response.json({documents:[{title:'만화 이야기',authors:['작가'],publisher:'출판',thumbnail:'https://search1.kakaocdn.net/book',contents:'소개',isbn:'9781234567890',secret:'never'}],meta:{is_end:false}});}});
 const response=await handler(request({query:'이야기',identity:{p_school:'학교',p_name:'가온',p_no:1,p_password:'비밀하나1'}}));const b=await response.json();
 assert.equal(response.status,200);assert.equal(calls.length,2);assert(calls[0].url.endsWith('/rpc/startoday_book_search_access'));assert(!calls[0].url.includes('비밀'));assert.equal(calls[0].init.headers.Authorization,'Bearer public-key');assert.equal(calls[1].init.headers.Authorization,'KakaoAK server-only-key');assert.equal(b.books[0].comicWarning,true);assert(!JSON.stringify(b).includes('secret'));assert(!JSON.stringify(b).includes('server-only-key'));assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal(b.hasMore,true);
});
test('미인증·초기 비밀번호·과다 검색은 책 검색 API에 도달하지 못한다',async()=>{
 for(const [response,code] of [[Response.json({}, {status:401}),401],[Response.json(null),401],[Response.json({allowed:false,reason:'RATE_LIMIT'}),429]]){
  let calls=0;const handler=createBookSearchHandler({...opts,fetcher:async()=>{calls++;return response;}});assert.equal((await handler(request({query:'책'}))).status,code);assert.equal(calls,1);
 }
});
test('입력·본문 크기·출처·메서드·오류 응답을 제한하고 키·인증 정보를 노출하지 않는다',async()=>{
 let calls=0;const handler=createBookSearchHandler({...opts,fetcher:async()=>{calls++;throw Error('server-only-key');}});
 for(const data of [{query:''},{query:'가'.repeat(101)},{query:'책',page:0},{query:'책',page:1.5},{query:'책',padding:'x'.repeat(9000)}])assert.equal((await handler(request(data))).status,400);
 assert.equal((await handler(request({query:'책'},{Origin:'https://evil.test'}))).status,403);assert.equal(calls,0);
 assert.equal((await handler(new Request('https://edge.example'))).status,405);
 const error=await handler(request({query:'책'}));assert.equal(error.status,503);assert(!await error.text().then(t=>t.includes('server-only-key')));
 assert.equal((await createBookSearchHandler({})(request({query:'책'}))).status,503);
});
test('네 만화 키워드·소개 경고와 표지 URL allowlist, 페이지 한도를 유지한다',async()=>{
 const handler=createBookSearchHandler({...opts,fetcher:async url=>String(url).includes('/rpc/')?Response.json({allowed:true}):Response.json({documents:['만화','코믹','웹툰','코믹스'].map(contents=>({title:'책',contents,authors:[],thumbnail:'https://evil.test/track'})),meta:{is_end:false}})});
 const data=await (await handler(request({query:'책',page:20}))).json();assert.equal(data.books.length,4);assert(data.books.every(b=>b.comicWarning&&b.thumbnail===''));assert.equal(data.hasMore,false);
});
