import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {Store} from '../js/store.js';

function fixture(){
 let d=C.initialDB();d.students=[{id:'s',no:1,name:'가온'},{id:'other',no:2,name:'나래'}];
 d.shop_items=[{id:C.uid(),name:'응급처치권',category:'교사 전용 쿠폰',price:0,stock:2,teacherOnly:true,randomCouponEligible:true},{id:C.uid(),name:'일반 쿠폰',category:'쿠폰',price:1,stock:null,randomCouponEligible:true},{id:C.uid(),name:'다른 쿠폰',category:'쿠폰',price:3,stock:null,teacherOnly:false,randomCouponEligible:true}];
 d.settings[0].randomCoupon={enabled:true,title:'선물',price:2};d=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',50));return d;
}
const save=(d,item)=>C.applyOps(d,[{table:'shop_items',id:item.id,data:item}]);

test('지급 전용 물품만 학생 목록에서 제외하고 과거 물품과 false 값은 유지한다',()=>{
 const d=fixture(),snapshot=C.studentEconomySnapshot(d,'s');assert.deepEqual(snapshot.items.map(i=>i.id),d.shop_items.slice(1).map(i=>i.id));assert(!JSON.stringify(snapshot).includes('응급처치권'));assert.equal(d.shop_items[0].teacherOnly,true);
 const restored=C.validateBackup({app:'startoday',version:1,data:d});assert.equal(restored.shop_items[0].teacherOnly,true);assert.equal(restored.shop_items[1].teacherOnly,undefined);assert.equal(restored.shop_items[2].teacherOnly,false);
});
test('가격 0·품절·잔액과 무관하게 지급 전용 물품의 직접 구매를 차단한다',()=>{
 const d=fixture(),item=d.shop_items[0],before=structuredClone(d);assert.throws(()=>C.shopBuyOps(d,'s',item.id),/판매 중/);assert.deepEqual(d,before);
 item.stock=0;assert.throws(()=>C.shopBuyOps(d,'s',item.id),/판매 중/);item.stock=2;d.economy_tx=[];assert.throws(()=>C.shopBuyOps(d,'s',item.id),/판매 중/);assert.equal(C.studentBalance(d,'s'),0);
});
test('교사 선물은 재고만 차감하고 숨겨진 물품의 이름·분류와 사용 기능을 보존한다',()=>{
 let d=fixture();const item=d.shop_items[0];d=C.applyOps(d,C.teacherGiftOps(d,'s',item.id));const gift=C.studentHoldings(d,'s')[0];assert.equal(d.shop_items[0].stock,1);assert.equal(C.studentBalance(d,'s'),50);assert.equal(gift.type,'선물');assert.equal(gift.amount,0);
 let snapshot=C.studentEconomySnapshot(d,'s');assert(!snapshot.items.some(i=>i.id===item.id));assert.equal(snapshot.transactions.find(t=>t.id===gift.id).itemName,'응급처치권');assert.equal(snapshot.transactions.find(t=>t.id===gift.id).itemCategory,'교사 전용 쿠폰');assert(!C.studentEconomySnapshot(d,'other').transactions.length);
 assert.throws(()=>C.shopUseOps(d,'other',gift.id),/보유/);delete d.economy_tx.find(t=>t.id===gift.id).itemCategory;assert.equal(C.studentEconomySnapshot(d,'s').transactions.find(t=>t.id===gift.id).itemCategory,item.category);
 d.shop_items[0].deletedAt=C.now();d=C.applyOps(d,C.shopUseOps(d,'s',gift.id));snapshot=C.studentEconomySnapshot(d,'s');assert.equal(snapshot.transactions.find(t=>t.id===gift.id).status,'사용완료');assert.equal(snapshot.transactions.at(-1).type,'사용');assert.equal(snapshot.transactions.at(-1).itemName,'응급처치권');assert.equal(C.studentBalance(d,'s'),50);assert.equal(d.shop_items[0].stock,1);assert.throws(()=>C.shopUseOps(d,'s',gift.id),/보유/);
});
test('일반 물품을 지급 전용으로 바꿔도 기존 보유함은 남고 신규 구매만 막힌다',()=>{
 let d=fixture(),item=d.shop_items[1];d=C.applyOps(d,C.shopBuyOps(d,'s',item.id));const holding=C.studentHoldings(d,'s')[0];d=C.applyOps(d,C.shopItemEditOps(d,{...item,teacherOnly:true}));assert(!C.studentEconomySnapshot(d,'s').items.some(i=>i.id===item.id));assert.throws(()=>C.shopBuyOps(d,'s',item.id),/판매 중/);d=C.applyOps(d,C.shopUseOps(d,'s',holding.id));assert.equal(C.studentBalance(d,'s'),49);
});
test('잘못된 teacherOnly 타입과 공동구매 중복을 저장·복원·편집에서 모두 차단한다',()=>{
 const d=fixture(),item=d.shop_items[0];for(const value of [null,'true','false',0,1,[],{},undefined]){const invalid={...item,teacherOnly:value};assert.throws(()=>save(d,invalid),/지급 전용/);assert.throws(()=>C.shopItemEditOps(d,invalid),/지급 전용/);const backup=structuredClone(d);backup.shop_items[0]=invalid;assert.throws(()=>C.validateBackup({app:'startoday',version:1,data:backup}),/지급 전용/);}
 const grouped={...item,isGroupBuy:true,groupGoal:10,groupCollected:0,isFunded:false,isUsed:false,stock:null};assert.throws(()=>save(d,grouped),/공동구매/);assert.throws(()=>C.shopItemEditOps(d,grouped),/공동구매/);const malformed=structuredClone(d);malformed.shop_items[0]=grouped;assert.throws(()=>C.shopFundGroupBuyOps(malformed,'s',grouped.id,1),/판매 중/);
});
test('편집 시 0포인트를 유지하고 지급 전용의 랜덤 후보 플래그를 해제한다',()=>{
 const d=fixture(),item=d.shop_items[0],edited=C.shopItemEditOps(d,item)[0].data;assert.equal(edited.teacherOnly,true);assert.equal(edited.price,0);assert.equal(edited.isGroupBuy,undefined);assert.equal(edited.randomCouponEligible,false);
 const opened=save(d,{...edited,teacherOnly:false});assert(C.studentEconomySnapshot(opened,'s').items.some(i=>i.id===item.id));assert.doesNotThrow(()=>C.shopBuyOps(opened,'s',item.id));
});
test('지급 전용이 랜덤 후보로 지정돼 있어도 확률과 당첨에서 제외한다',()=>{
 const d=fixture();assert.deepEqual(C.randomCouponCandidates(d.shop_items).map(r=>r.item.id),d.shop_items.slice(1).map(i=>i.id));assert.deepEqual(C.randomCouponCandidates(d.shop_items).map(r=>r.probability),[.75,.25]);
 for(const roll of [0,.2,.74,.75,.999]){const next=C.applyOps(d,C.shopRandomCouponOps(d,'s',C.uid(),()=>roll));assert.notEqual(next.economy_tx.at(-1).itemId,d.shop_items[0].id);assert.equal(next.shop_items[0].stock,2);assert.equal(C.studentBalance(next,'s'),48);}
 const hidden=structuredClone(d);hidden.shop_items=[hidden.shop_items[0]];assert.deepEqual(C.randomCouponCandidates(hidden.shop_items),[]);assert.throws(()=>C.shopRandomCouponOps(hidden,'s'),/랜덤 쿠폰/);
});
test('로컬 Store의 실제 구매·선물·사용 경로도 같은 계약을 따른다',async()=>{
 const previous=globalThis.localStorage,map=new Map();globalThis.localStorage={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)};
 try{const store=new Store();store.mode='demo';store.classId='demo';store.db=fixture();map.set('startoday-demo-v1',JSON.stringify(store.db));const item=store.db.shop_items[0];await assert.rejects(store.economyAction('buy','s',item.id),/판매 중/);await store.economyAction('gift','s',item.id);const gift=C.studentHoldings(store.db,'s')[0];assert.equal(store.db.shop_items[0].stock,1);await store.economyAction('use','s',gift.id);assert.equal(C.studentHoldings(store.db,'s').length,0);assert.equal(C.studentBalance(store.db,'s'),50);}finally{globalThis.localStorage=previous;}
});
