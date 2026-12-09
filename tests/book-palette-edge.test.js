import {test} from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import png from 'pngjs';
import {createCoverDecoder,coverThumbnail,imagePalette,createCoverPaletteReader,coverPalettes} from '../supabase/functions/kakao-book-search/cover-palette.mjs';
import {createBookSearchHandler} from '../supabase/functions/kakao-book-search/handler.mjs';
const decode=createCoverDecoder(jpeg.decode,bytes=>png.PNG.sync.read(Buffer.from(bytes)));
function fixture(){const width=48,height=48,data=Buffer.alloc(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4;data.set([[194,68,58],[62,134,99],[59,92,153]][Math.floor(x/16)],i);data[i+3]=255;}return {width,height,data};}
const pixels=fixture(),pngBytes=png.PNG.sync.write(pixels),jpegBytes=jpeg.encode(pixels,95).data;
const request=data=>new Request('https://edge.example/books',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://yenauna.github.io'},body:JSON.stringify(data)});
const opts={apiKey:'server-key',databaseUrl:'https://db.example',anonKey:'public-key',decodeImage:decode};
const url='https://search1.kakaocdn.net/cover.jpg';
const image=(bytes=jpegBytes,mime='image/jpeg')=>new Response(bytes,{headers:{'Content-Type':mime}});

test('실제 JPEG·PNG를 제한된 메모리로 디코딩하고 서로 다른 표지색 세 가지를 얻는다',()=>{
 for(const bytes of [jpegBytes,pngBytes]){
  const palette=imagePalette(decode(bytes));assert.equal(palette.length,3);assert.equal(new Set(palette).size,3);assert(palette.every(v=>/^#[\da-f]{6}$/.test(v)));assert.deepEqual(imagePalette(decode(bytes)),palette);
 }
 assert.throws(()=>decode(new TextEncoder().encode('<svg>'+''.padEnd(30)+'<script>')),/IMAGE_UNSUPPORTED/);
 const huge=Buffer.from(pngBytes);huge.writeUInt32BE(1025,16);huge.writeUInt32BE(1025,20);assert.throws(()=>decode(huge),/IMAGE_INVALID/);
 const interlaced=Buffer.from(pngBytes);interlaced[28]=1;assert.throws(()=>decode(interlaced),/IMAGE_INVALID/);
 assert.throws(()=>decode(new Uint8Array(384*1024+1)),/IMAGE_INVALID/);
 assert.deepEqual(imagePalette({width:1,height:1,data:Uint8Array.of(0,0,0,0)}),[]);
 assert.equal(imagePalette({width:1,height:1,data:Uint8Array.of(80,80,80,255)}).length,3);
});

test('검색 결과에 서버 추출 팔레트를 포함하고 동일 표지를 중복 다운로드하지 않는다',async()=>{
 const calls=[],handler=createBookSearchHandler({...opts,fetcher:async(target,init)=>{
  calls.push({url:String(target),init});if(String(target).includes('/rpc/'))return Response.json({allowed:true});if(String(target).includes('/search/book'))return Response.json({documents:[{title:'첫 책',authors:['저자'],thumbnail:url},{title:'두 책',authors:['저자'],thumbnail:url}],meta:{is_end:true}});return image();
 }});
 const response=await handler(request({query:'책',identity:{p_password:'개인비밀1'}})),data=await response.json();assert.equal(response.status,200);assert.equal(data.books.length,2);assert.equal(data.books[0].palette.length,3);assert.deepEqual(data.books[0].palette,data.books[1].palette);assert.equal(calls.length,3);
 const cover=calls[2];assert.equal(cover.url,url);assert.equal(cover.init.redirect,'error');assert.equal(cover.init.credentials,'omit');assert.deepEqual(cover.init.headers,{Accept:'image/jpeg, image/png'});assert(!JSON.stringify(cover).includes('개인비밀'));assert(!JSON.stringify(data).includes('server-key'));
});

test('기존 책 표지 경량 조회도 먼저 인증하며 검색 키 없이 동일 팔레트를 반환한다',async()=>{
 const calls=[],handler=createBookSearchHandler({...opts,apiKey:null,fetcher:async(target,init)=>{calls.push({url:String(target),init});return String(target).includes('/rpc/')?Response.json({allowed:true}):image(pngBytes,'image/png');}});
 const first=await handler(request({action:'palette',thumbnail:url,classId:'class'}));assert.equal(first.status,200);const data=await first.json();assert.equal(data.palettes[0].thumbnail,url);assert.equal(data.palettes[0].palette.length,3);assert.equal(calls.length,2);
 await handler(request({action:'palette',thumbnails:[url,url],classId:'class'}));assert.equal(calls.length,3,'캐시 재사용이어도 각 요청 인증은 생략하지 않는다');assert(calls[2].url.includes('/rpc/'));
 for(const permission of [{allowed:false},{allowed:false,reason:'RATE_LIMIT'}]){
  let hits=0;const denied=createBookSearchHandler({...opts,fetcher:async()=>{hits++;return Response.json(permission);}});assert.equal((await denied(request({action:'palette',thumbnail:url}))).status,permission.reason?429:401);assert.equal(hits,1);
 }
});

test('표지 주소·개수·리다이렉트·타입·스트림 크기를 제한하고 추출 실패는 빈 팔레트로 격리한다',async()=>{
 const bad=['http://search1.kakaocdn.net/a','https://search1.kakaocdn.net:444/a','https://search1.kakaocdn.net.evil.test/a','https://user@search1.kakaocdn.net/a','http://127.0.0.1/a','https://evil.test/a'];
 for(const value of bad)assert.equal(coverThumbnail(value),'');
 let hits=0;const handler=createBookSearchHandler({...opts,fetcher:async()=>{hits++;return Response.json({allowed:true});}});
 for(const thumbnails of [[],Array(7).fill(url),[url,...bad]])assert.equal((await handler(request({action:'palette',thumbnails}))).status,400);assert.equal(hits,0);
 for(const response of [new Response(null,{status:302,headers:{Location:'http://127.0.0.1/private'}}),image(jpegBytes,'image/svg+xml'),image(new Uint8Array(384*1024+1)),image(Uint8Array.of(1,2,3)),new Response(null,{headers:{'Content-Type':'image/jpeg','Content-Length':String(384*1024+1)}})]){
  let decodes=0;const read=createCoverPaletteReader({fetcher:async()=>response,decodeImage:bytes=>{decodes++;return decode(bytes);}});assert.deepEqual(await read(url),[]);assert(decodes<=1);
 }
 let cancelled=false;const large=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(200000));controller.enqueue(new Uint8Array(200000));},cancel(){cancelled=true;}});
 const read=createCoverPaletteReader({fetcher:async()=>new Response(large,{headers:{'Content-Type':'image/jpeg'}}),decodeImage:()=>{throw Error('must not decode');}});assert.deepEqual(await read(url),[]);assert(cancelled);
});

test('표지 요청은 세 개씩 처리하고 캐시 만료·동시 요청·음수 캐시를 유지한다',async()=>{
 let active=0,max=0,hits=0,time=0;
 const read=createCoverPaletteReader({now:()=>time,decodeImage:decode,fetcher:async()=>{hits++;active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,2));active--;return image();}});
 const urls=Array.from({length:6},(_,i)=>url+'?'+i);const rows=await coverPalettes(urls,read);assert.equal(rows.length,6);assert(max<=3);assert(rows.every(r=>r.palette.length===3));
 await Promise.all([read(urls[0]),read(urls[0])]);assert.equal(hits,6);time=86400001;await Promise.all([read(urls[0]),read(urls[0])]);assert.equal(hits,7);
 let failures=0;const failing=createCoverPaletteReader({now:()=>time,decodeImage:decode,fetcher:async()=>{failures++;throw Error('unavailable');}});await failing(url);await failing(url);assert.equal(failures,1);time+=300001;await failing(url);assert.equal(failures,2);
});
