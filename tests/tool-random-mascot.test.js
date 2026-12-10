import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function fixture(){
  const d=C.initialDB();
  d.students=[
    {id:'with',no:1,name:'가온',nickname:'',avatarOwned:['mascot_bunny'],avatarEquipped:{'캐릭터':'mascot_bunny'}},
    {id:'plain',no:2,name:'다온',nickname:'',avatarOwned:[],avatarEquipped:{}}
  ];
  return d;
}

test('뽑기 결과용 마스코트는 장착한 마스코트, 없으면 기본 별, 학생이 아니면 null',()=>{
  const d=fixture();
  assert.equal(C.drawWinnerMascot(d,'with'),'assets/avatar/mascot_bunny.webp');
  assert.equal(C.drawWinnerMascot(d,'plain'),'assets/avatar/mascot_star.webp');
  assert.equal(C.drawWinnerMascot(d,'item-0'),null);
  assert.equal(C.drawWinnerMascot(d,'nobody'),null);
  assert.equal(C.drawWinnerMascot(null,'with'),null);
});

// finishToolResult를 vm으로 돌리기 위한 최소 DOM 흉내.
class FakeElement{
  constructor(tag){this.tagName=tag;this.className='';this.textContent='';this.children=[];}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(){}
  querySelector(){return null;}
  remove(){}
  focus(){}
}
function loadDrawFunctions(d){
  const source=readFileSync(new URL('../js/tabs/tools.js',import.meta.url),'utf8');
  const slice=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to));
  const context={
    document:{createElement:tag=>new FakeElement(tag)},
    store:{db:d},
    C,
    icon:()=>''
  };
  vm.createContext(context);
  vm.runInContext(slice('function toolElement(tag','function toolButton(label'),context);
  vm.runInContext(slice('function toolButton(label','function toolIconButton'),context);
  vm.runInContext(slice('function toolWinnerMascot(w','function finishToolResult'),context);
  vm.runInContext(slice('function finishToolResult(w','function animateToolCards'),context);
  return context;
}
function drawWidget(mode,source){
  return {
    drawn:new Set(),replacement:false,randomMode:mode,randomSource:source,
    randomResult:new FakeElement('div'),remainingUpdate:()=>{},el:new FakeElement('div')
  };
}

test('뽑기 결과 행에 뽑힌 학생의 이름과 마스코트 이미지가 함께 나온다',()=>{
  const d=fixture(),ctx=loadDrawFunctions(d);
  const w=drawWidget('boxes','students');
  ctx.finishToolResult(w,[{id:'with',label:'1. 가온'},{id:'plain',label:'2. 다온'}]);
  assert.equal(w.randomResult.children.length,2);
  const [first,second]=w.randomResult.children;
  const firstImg=first.children.find(c=>c.tagName==='img');
  assert(firstImg);
  assert.equal(firstImg.src,'assets/avatar/mascot_bunny.webp');
  assert.equal(firstImg.className,'tool-random-winner-mascot');
  assert(first.children.some(c=>c.tagName==='strong'&&c.textContent==='1. 가온'));
  const secondImg=second.children.find(c=>c.tagName==='img');
  assert(secondImg);
  assert.equal(secondImg.src,'assets/avatar/mascot_star.webp');
  assert(second.children.some(c=>c.tagName==='strong'&&c.textContent==='2. 다온'));
});

test('직접 입력 목록 뽑기에는 마스코트가 나오지 않는다',()=>{
  const d=fixture(),ctx=loadDrawFunctions(d);
  const w=drawWidget('boxes','custom');
  ctx.finishToolResult(w,[{id:'item-0',label:'칭찬 쿠폰'}]);
  assert.equal(w.randomResult.children.length,1);
  assert(!w.randomResult.children[0].children.some(c=>c.tagName==='img'));
  assert(w.randomResult.children[0].children.some(c=>c.tagName==='strong'&&c.textContent==='칭찬 쿠폰'));
});

test('돌림판 팝업에도 뽑힌 학생의 마스코트가 이름과 함께 크게 나온다',()=>{
  const d=fixture(),ctx=loadDrawFunctions(d);
  const w=drawWidget('wheel','students');
  ctx.finishToolResult(w,[{id:'with',label:'1. 가온'}]);
  const popup=w.el.children[0];
  assert(popup);
  const card=popup.children[0];
  const img=card.children.find(c=>c.tagName==='img');
  assert(img);
  assert.equal(img.src,'assets/avatar/mascot_bunny.webp');
  assert.equal(img.className,'tool-wheel-card-mascot');
  assert(card.children.some(c=>c.tagName==='strong'&&c.textContent==='1. 가온'));
});

test('뽑기 마스코트는 크게 보이고 교실화면에는 마스코트 스타일이 남지 않는다',()=>{
  const commonCss=readFileSync(new URL('../css/common.css',import.meta.url),'utf8');
  assert(/\.tool-random-winner-mascot\s*\{[^}]*width:96px/.test(commonCss));
  assert(/\.tool-wheel-card-mascot\s*\{[^}]*width:120px/.test(commonCss));
  const classroomCss=readFileSync(new URL('../css/classroom.css',import.meta.url),'utf8');
  assert(!classroomCss.includes('classroom-mascot'));
  const classroomJs=readFileSync(new URL('../js/tabs/classroom.js',import.meta.url),'utf8');
  assert(!classroomJs.includes('classroom-mascot'));
  assert(!classroomJs.includes('avatarMascotImage'));
});
