import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBookPaletteCache,paletteThumbnail} from '../js/shared/book-palettes.js';
const url='https://search1.kakaocdn.net/cover.jpg',palette=['#112233','#d5b37a','#97b6a6'];
function storage(){const map=new Map();return {getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),map};}

test('공개 표지 URL과 검증된 2~3색만 저장하며 새 화면에서도 캐시를 재사용한다',()=>{
 const saved=storage(),cache=createBookPaletteCache({storage:saved,now:()=>100});cache.put([{thumbnail:url,palette},{thumbnail:'https://evil.test',palette},{thumbnail:url+'?bad',palette:['red','blue']}]);assert.deepEqual(cache.get(url),palette);assert.equal(cache.get(url+'?bad'),null);assert.deepEqual(createBookPaletteCache({storage:saved,now:()=>200}).get(url),palette);assert.equal(createBookPaletteCache({storage:saved,now:()=>31*86400000}).get(url),null);
 assert.equal(paletteThumbnail(url+'#fragment'),url);assert.equal(paletteThumbnail('https://search1.kakaocdn.net:444/a'),'');assert.equal(paletteThumbnail('https://search1.kakaocdn.net@evil.test/a'),'');
 const text=[...saved.map.values()].join('');assert(!text.includes('student'));assert(!text.includes('password'));
});

test('동일 표지는 요청을 합치고 캐시·인증과 무관한 외부 응답은 무시한다',async()=>{
 const cache=createBookPaletteCache(),books=[{thumbnail:url},{thumbnail:url}],calls=[];let resolve;
 const loader=urls=>{calls.push(urls);return new Promise(r=>{resolve=r;});};
 const a=cache.load(books,loader),b=cache.load(books,loader);await Promise.resolve();resolve({palettes:[{thumbnail:url,palette},{thumbnail:url+'?unsolicited',palette}]});await Promise.all([a,b]);assert.equal(calls.length,1);assert.deepEqual(calls[0],[url]);assert.deepEqual(cache.get(url),palette);assert.equal(cache.get(url+'?unsolicited'),null);await cache.load(books,loader);assert.equal(calls.length,1);
});

test('실패는 폴백을 유지하고 시간 뒤 재시도하며 저장소 거부도 화면을 막지 않는다',async()=>{
 let time=0,calls=0;const cache=createBookPaletteCache({now:()=>time,storage:{getItem(){throw Error('denied');},setItem(){throw Error('denied');}}});
 const loader=()=>{calls++;throw Error('offline');};await cache.load([{thumbnail:url}],loader);await cache.load([{thumbnail:url}],loader);assert.equal(calls,1);assert.equal(cache.get(url),null);time=30*60000+1;await cache.load([{thumbnail:url}],async()=>{calls++;return {palettes:[{thumbnail:url,palette}]};});assert.equal(calls,2);assert.deepEqual(cache.get(url),palette);
});

test('URL이 길어도 본문 크기를 넘지 않도록 묶고 저장 개수를 제한한다',async()=>{
 const saved=storage(),cache=createBookPaletteCache({storage:saved}),batches=[];
 const books=Array.from({length:8},(_,i)=>({thumbnail:url+'?'+i+'x'.repeat(1800)}));await cache.load(books,async urls=>{batches.push(urls);return {palettes:urls.map(thumbnail=>({thumbnail,palette}))};});assert(batches.length>=3);for(const batch of batches){assert(batch.length<=6);assert(JSON.stringify(batch).length<6200);}
 cache.put(Array.from({length:210},(_,i)=>({thumbnail:url+'?new'+i,palette})));assert.equal(JSON.parse([...saved.map.values()][0]).length,200);
});
