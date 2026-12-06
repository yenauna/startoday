import {test} from 'node:test';
import assert from 'node:assert/strict';
import {constitutionPages,DEFAULT_CLASS_CONSTITUTION} from '../js/constitution.js';
import {layoutBookPages,BOOK_BODY_SIZE,BOOK_PAGE_WIDTH,BOOK_TEXTURE_WIDTH,BOOK_TEXTURE_HEIGHT} from '../js/components/constitution-book-layout.js';
import {bookPagePoint,createBookLeaf,deformBookLeaf,createBookLeafEdge,updateBookLeafEdge} from '../js/components/constitution-book-geometry.js';
import {createBookModel} from '../js/components/constitution-book-model.js';
import {bookPrintTexture} from '../js/components/constitution-book-textures.js';
import {CanvasTexture,LinearFilter,SRGBColorSpace} from '../vendor/coupon-three-0.180.0.js';
const measure=(text,size)=>Array.from(text).reduce((sum,c)=>sum+size*(/\s/u.test(c)?.32:/[a-z0-9]/i.test(c)?.65:1),0);

test('실물 크기로 나눈 본문은 교사 원문·조항·한글·이모지를 빠짐없이 보존한다',()=>{
 for(const text of [DEFAULT_CLASS_CONSTITUTION,'우리 반의 새 약속\n제1조 '+('같이 지켜요🌟 <script> '.repeat(500)),'제1편 제목뿐인 헌법']){
  const source=constitutionPages(text),pages=layoutBookPages(source,measure);
  assert(pages.length>=source.length);assert.equal(pages.flatMap(p=>p.blocks.map(b=>b.text)).join(''),source.flatMap(p=>p.blocks.map(b=>b.text)).join(''));
  for(const page of pages)for(const line of page.lines){assert(line.y<=1800);assert(measure(line.text,BOOK_BODY_SIZE)<=1260-(line.type==='clause'?64:0));}
 }
});
test('페이지 컬은 단순 회전판과 달리 굽고, 속도·잡은 위치를 따라 달라진다',()=>{
 const a=bookPagePoint(1,.5,0),b=bookPagePoint(1,.5,1);assert(Math.abs(a.x-BOOK_PAGE_WIDTH)<1e-8);assert(Math.abs(b.x+BOOK_PAGE_WIDTH)<1e-8);
 const middle=bookPagePoint(1,.5,.5),root=bookPagePoint(0,.5,.5);assert(Math.hypot(middle.x-root.x,middle.z-root.z)<BOOK_PAGE_WIDTH-.2);
 assert.notDeepEqual(bookPagePoint(.7,.8,.4,0),bookPagePoint(.7,.8,.4,2));assert.notDeepEqual(bookPagePoint(.7,.8,.4,1,.1),bookPagePoint(.7,.8,.4,1,.9));
});
test('세분화한 양면 종이와 단면은 모든 굴곡에서 유한한 정점·단위 법선을 갖는다',()=>{
 const leaf=createBookLeaf(),edge=createBookLeafEdge(leaf);try{
  assert(leaf.attributes.position.count>1400);
  for(const p of [0,.01,.2,.5,.9,1]){deformBookLeaf(leaf,p,1.4,.8);updateBookLeafEdge(edge,leaf);for(const g of [leaf,edge]){assert([...g.attributes.position.array].every(Number.isFinite));const n=g.attributes.normal;for(let i=0;i<n.count;i++)assert(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.001);}}
 }finally{leaf.dispose();edge.dispose();}
});
test('양장 표지·종이 40층·제본 골·책갈피·금박은 실제 입체 기하와 재질이다',()=>{
 const m=createBookModel();try{
  const front=m.cover.getObjectByName('front-hardcover');assert(front.material.isMeshPhysicalMaterial);front.geometry.computeBoundingBox();assert(front.geometry.boundingBox.max.z-front.geometry.boundingBox.min.z>.14);
  assert.equal(m.layerBatches.length,2);assert(m.layerBatches.every(n=>n.isInstancedMesh&&n.count===20));assert(m.cover.getObjectByName('gold-star-seal').material.metalness>.8);
  const p=m.gutter.geometry.attributes.position;assert(p.getZ(Math.floor(p.count/2))<p.getZ(0));assert([...m.ribbon.geometry.attributes.position.array].some((v,i)=>i%3===1&&v<-2.2));
  m.spread(0,true);m.opening(1);assert(Math.abs(m.cover.rotation.y+Math.PI)<1e-9);assert(m.left.visible&&m.pageRight.visible);m.beginFlip(1);m.curl(.5);assert(m.leaf.visible&&m.depth>1);
 }finally{m.dispose();}
});
test('고해상도 글씨 면은 밉맵·굴곡 노이즈·조명 오염 없이 최대 필터를 사용한다',()=>{
 assert(BOOK_TEXTURE_WIDTH>=1536&&BOOK_TEXTURE_HEIGHT>=2048);const map=bookPrintTexture({width:BOOK_TEXTURE_WIDTH,height:BOOK_TEXTURE_HEIGHT},16);assert.equal(map.colorSpace,SRGBColorSpace);assert.equal(map.minFilter,LinearFilter);assert.equal(map.magFilter,LinearFilter);assert.equal(map.generateMipmaps,false);assert.equal(map.anisotropy,16);map.dispose();
 const m=createBookModel();try{assert(m.pageRight.material.isMeshBasicMaterial);assert(!m.pageRight.material.bumpMap);assert.equal(m.pageRight.receiveShadow,false);}finally{m.dispose();}
});
test('긴 헌법도 페이지 텍스처 캐시를 여섯 장으로 제한하고 모두 해제한다',()=>{
 let made=0,disposed=0;const m=createBookModel({total:100,pageTexture:()=>{made++;const t=new CanvasTexture({width:1536,height:2048});t.addEventListener('dispose',()=>disposed++);return t;}});
 for(let index=0;index<50;index+=2){m.spread(index,true);m.opening(1);m.beginFlip(1);m.curl(.5);assert(m.cachedPages<=6);}
 assert(disposed>0);m.dispose();assert.equal(disposed,made);assert.equal(m.book.children.length,0);
});
