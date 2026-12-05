import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
function fixture() {
 let d=C.initialDB();d.students=[{id:'s',no:1,name:'가온'},{id:'other',no:2,name:'나래'}];
 d.settings[0].randomCoupon={enabled:true,title:'반짝 선물',price:10};
 d.shop_items=[{id:C.uid(),name:'작은 선물',category:'쿠폰',price:10,stock:3,randomCouponEligible:true},{id:C.uid(),name:'큰 선물',category:'혜택',price:30,stock:null,randomCouponEligible:true}];
 return C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100,'체험 지급'));
}
test('헌법 기본 초안은 세 편·권리·1인1표·생활법률·2단계 조언을 포함하고 이전 설정도 읽힌다',()=>{
 const text=C.classConstitution({}),pages=C.constitutionPages(text);assert(pages.length>3);assert.equal(C.constitutionSections(text).length,3);
 for(const term of ['민주','주권','평등권','자유권','참정권','1인 1표','청구권','사회권','1/2','우측','연필과 샤프','8:55','핸드폰','1단계','2단계','조언','0포인트'])assert(text.includes(term),term);
 assert.equal(C.classConstitution({classConstitution:'새 약속'}),'새 약속');assert.equal(C.constitutionPages('제목 없는\n새 약속').length,1);
 assert.equal(C.validateClassConstitution(' 새\r\n약속 '),'새\n약속');for(const bad of ['',null,4,'x'.repeat(30001)])assert.throws(()=>C.validateClassConstitution(bad));
});
test('헌법과 쿠폰 설정은 기존 settings 저장·백업 검증을 따르고 잘못된 설정을 거부한다',()=>{
 const d=fixture(),next=C.applyOps(d,[{table:'settings',id:'main',data:{...d.settings[0],classConstitution:'제1편 우리 반\n서로 존중한다.'}}]);assert.equal(d.settings[0].classConstitution,undefined);assert(next.settings[0].classConstitution.includes('존중'));
 for(const patch of [{classConstitution:''},{randomCoupon:{enabled:'true',title:'선물',price:10}},{randomCoupon:{enabled:true,title:'',price:10}},{randomCoupon:{enabled:true,title:'선물',price:1.5}},{randomCoupon:{enabled:true,title:'선물',price:-1}}])assert.throws(()=>C.applyOps(d,[{table:'settings',id:'main',data:{...d.settings[0],...patch}}]));
 assert.equal(C.randomCouponConfig({}).enabled,false);assert.equal(C.randomCouponConfig({}).price,10);
});
test('역수 확률은 가격 10:30에서 75:25이며 무선택·품절·삭제·공동구매·음수·비정상 재고를 제외한다',()=>{
 const d=fixture();d.shop_items.push(...[{randomCouponEligible:false},{stock:0},{deletedAt:C.now()},{isGroupBuy:true},{price:-1},{price:NaN},{stock:-1}].map(p=>({...d.shop_items[0],id:C.uid(),...p})));
 const rows=C.randomCouponCandidates(d.shop_items);assert.equal(rows.length,2);assert.equal(rows[0].probability,.75);assert.equal(rows[1].probability,.25);assert.equal(rows.reduce((n,r)=>n+r.probability,0),1);
 const zeros=C.randomCouponCandidates([{...d.shop_items[0],price:0},{...d.shop_items[1],price:1}]);assert.equal(zeros[0].probability,.5);
});
test('추첨 경계·잔액·재고·보유함·원본 불변·요청 재시도와 충돌을 함께 검증한다',()=>{
 const d=fixture(),before=JSON.stringify(d),id=C.uid();assert.throws(()=>C.shopRandomCouponOps(d,'s',C.uid(),()=>0,7),/가격/);
 for(const [roll,index] of [[0,0],[.749999,0],[.75,1],[.999999,1]]){const ops=C.shopRandomCouponOps(d,'s',C.uid(),()=>roll),tx=ops.find(op=>op.table==='economy_tx').data;assert.equal(tx.itemId,d.shop_items[index].id);assert.equal(tx.amount,-10);assert.equal(tx.randomCoupon,true);}
 const next=C.applyOps(d,C.shopRandomCouponOps(d,'s',id,()=>0));assert.equal(C.studentBalance(next,'s'),90);assert.equal(next.shop_items[0].stock,2);assert.equal(C.studentHoldings(next,'s').length,1);assert.deepEqual(C.shopRandomCouponOps(next,'s',id,()=>{throw Error('retry must not draw');}),[]);assert.throws(()=>C.shopRandomCouponOps(next,'other',id),/다릅니다/);assert.equal(JSON.stringify(d),before);
 const snapshot=C.studentEconomySnapshot(next,'s');assert(snapshot.randomCoupon.enabled);assert.equal(snapshot.transactions.at(-1).randomCoupon,true);assert.equal(snapshot.items[0].randomCouponEligible,true);
 for(const value of [-1,1,NaN,Infinity])assert.throws(()=>C.shopRandomCouponOps(d,'s',C.uid(),()=>value));
});
test('꺼짐·후보 없음·부족한 잔액은 원자적으로 거절하고 무료 쿠폰은 가능하지만 랜덤 쿠폰 선물은 환불되지 않는다',()=>{
 const d=fixture();for(const patch of [{settings:[{...d.settings[0],randomCoupon:{enabled:false,title:'선물',price:10}}]},{shop_items:[]},{economy_tx:[]}])assert.throws(()=>C.shopRandomCouponOps({...d,...patch},'s'));
 d.settings[0].randomCoupon.price=0;let next=C.applyOps(d,C.shopRandomCouponOps(d,'s',C.uid(),()=>0));assert.equal(C.studentBalance(next,'s'),100);
 d.settings[0].randomCoupon.price=7;const id=C.uid();next=C.applyOps(d,C.shopRandomCouponOps(d,'s',id,()=>.9));assert.equal(C.studentBalance(next,'s'),93);
 assert.throws(()=>C.shopRefundOps(next,'s',id,true),/랜덤 쿠폰으로 받은 선물은 환불할 수 없습니다/);assert.equal(C.studentBalance(next,'s'),93);
 const bought=C.applyOps(d,C.shopBuyOps(d,'s',d.shop_items[0].id)),boughtId=bought.economy_tx.at(-1).id;assert.equal(C.studentBalance(bought,'s'),90);
 assert.equal(C.studentBalance(C.applyOps(bought,C.shopRefundOps(bought,'s',boughtId,true)),'s'),100);
});
test('유한 재고 후보가 품절되면 다음 추첨에서 제외한다',()=>{
 const d=fixture();d.shop_items=[{...d.shop_items[0],stock:1}];const next=C.applyOps(d,C.shopRandomCouponOps(d,'s'));assert.equal(next.shop_items[0].stock,0);assert.throws(()=>C.shopRandomCouponOps(next,'s'));assert.equal(C.studentBalance(next,'s'),90);
});

test('교사 대리 접속의 클라우드 구매는 소유자 RPC와 요청 ID를 사용하고 서버 스냅샷을 반영한다',async()=>{
 const {Store}=await import('../js/store.js'),store=new Store();store.mode='cloud';store.classId='class';store.user={id:'owner'};store.db=fixture();const id=C.uid();let request;
 store.publishSync=()=>{};store.client={rpc:async(method,args)=>{request={method,args};const next=C.applyOps(store.db,C.shopRandomCouponOps(store.db,'s',args.p_target,()=>0));return {data:{data:next,revision:2,transactionId:args.p_target}};}};
 assert.equal(await store.economyAction('random','s',id,10),id);assert.equal(request.method,'startoday_economy_action');assert.equal(request.args.p_target,id);assert.equal(request.args.p_action,'random');assert.equal(C.studentBalance(store.db,'s'),90);assert.equal(store.busy,false);
});
