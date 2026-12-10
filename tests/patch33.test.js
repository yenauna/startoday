import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import * as C from '../js/core.js';
function fixture(){const d=C.initialDB();d.students=[{id:'s',name:'가온',no:1},{id:'other',name:'나래',no:2}];d.shop_items=[{id:C.uid(),name:'쿠폰',category:'혜택',price:1,stock:3}];return d;}
test('아바타 구매는 카탈로그 가격만 차감하며 중복·미보유·잘못된 아이템·잔액부족을 차단',()=>{
 let d=fixture();assert.throws(()=>C.avatarOps(d,'s','hair_1','buy'),/잔액/);d=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100));
 const before=C.studentBalance(d,'s');d=C.applyOps(d,C.avatarOps(d,'s','hair_1','buy'));
 assert.equal(C.studentBalance(d,'s'),before-10);assert.deepEqual(C.avatarSnapshot(d.students[0]).owned,['hair_1']);assert.equal(d.economy_tx.at(-1).type,'아바타구매');
 assert.throws(()=>C.avatarOps(d,'s','hair_1','buy'),/이미/);assert.throws(()=>C.avatarOps(d,'other','hair_1','equip'),/보유/);assert.throws(()=>C.avatarOps(d,'s','bad','buy'));assert.throws(()=>C.avatarOps(d,'s','hair_1','refund'));
 d=C.applyOps(d,C.avatarOps(d,'s','hair_1','equip'));assert.equal(C.avatarSnapshot(d.students[0]).equipped['머리'],'hair_1');d=C.applyOps(d,C.avatarOps(d,'s','hair_1','equip'));assert.deepEqual(C.avatarSnapshot(d.students[0]).equipped,{});
 // 마스코트: 기본은 크림별, 토끼 30에 구매하면 잔액이 30 줄고 장착하면 무대가 토끼로 바뀐다.
 assert.equal(C.avatarMascotImage(C.avatarSnapshot(d.students[0])),'assets/avatar/mascot_star.webp');
 d=C.applyOps(d,C.avatarOps(d,'s','mascot_bunny','buy'));assert.equal(C.studentBalance(d,'s'),60);assert.deepEqual(C.avatarSnapshot(d.students[0]).owned,['hair_1','mascot_bunny']);
 d=C.applyOps(d,C.avatarOps(d,'s','mascot_bunny','equip'));assert.equal(C.avatarSnapshot(d.students[0]).equipped['캐릭터'],'mascot_bunny');assert.equal(C.avatarMascotImage(C.avatarSnapshot(d.students[0])),'assets/avatar/mascot_bunny.webp');
 // 인기 펭귄 60을 사면 잔액이 0이 되고, 이미 가진 마스코트끼리 바꾸는 건 무료다.
 d=C.applyOps(d,C.avatarOps(d,'s','mascot_penguin','buy'));assert.equal(C.studentBalance(d,'s'),0);
 // 새로 추가된 사자(60)는 잔액이 0이면 살 수 없다.
 assert.throws(()=>C.avatarOps(d,'s','mascot_lion','buy'),/잔액/);assert.equal(C.AVATAR_CATALOG.find(x=>x.id==='mascot_lion').price,60);
 // 스페셜 용 5종(100)은 잔액이 0이면 살 수 없고, 카탈로그에 전부 있다.
 for(const id of ['mascot_dragon_fire','mascot_dragon_wood','mascot_dragon_glowing','mascot_dragon_water','mascot_dragon_cloud'])assert.equal(C.AVATAR_CATALOG.find(x=>x.id===id).price,100);assert.throws(()=>C.avatarOps(d,'s','mascot_dragon_fire','buy'),/잔액/);
 // 고양이 3종(30)은 일반 마스코트 가격이다.
 for(const id of ['mascot_cat_persian','mascot_cat_siamese','mascot_cat_scottish'])assert.equal(C.AVATAR_CATALOG.find(x=>x.id===id).price,30);
 // 배경 24종: 일반 12종 30, 인기 7종 60, 특별 5종 100. 배경도 월급으로 사고
 // 옷장에서 장착하며, 가진 배경끼리 바꾸는 건 무료다. 구매만으로는 장착되지 않는다.
 for(const id of ['bg_pastel_meadow','bg_sunny_window','bg_blue_sky','bg_green_forest','bg_beach','bg_snowy_field','bg_autumn_leaves','bg_night_sky','bg_library','bg_playground','bg_camping','bg_classroom_sunset'])assert.equal(C.AVATAR_CATALOG.find(x=>x.id===id).price,30);
 for(const id of ['bg_aurora_sky','bg_cherry_blossom','bg_savanna_sunset','bg_underwater_sea','bg_christmas_village','bg_halloween_night','bg_rainbow_bridge'])assert.equal(C.AVATAR_CATALOG.find(x=>x.id===id).price,60);
 for(const id of ['bg_rainbow_castle','bg_galaxy','bg_magic_castle','bg_dragon_palace','bg_jewel_cave'])assert.equal(C.AVATAR_CATALOG.find(x=>x.id===id).price,100);
 let d2=fixture();d2=C.applyOps(d2,C.teacherBalanceAdjustOps(d2,'s',100));
 d2=C.applyOps(d2,C.avatarOps(d2,'s','bg_night_sky','buy'));assert.equal(C.studentBalance(d2,'s'),70);
 assert.deepEqual(C.avatarSnapshot(d2.students[0]).equipped,{}); // 구매만으로는 장착 안 됨
 d2=C.applyOps(d2,C.avatarOps(d2,'s','bg_night_sky','equip'));assert.equal(C.avatarSnapshot(d2.students[0]).equipped['배경'],'bg_night_sky');
 assert.equal(C.avatarBackgroundImage(C.avatarSnapshot(d2.students[0])),'assets/background/bg_night_sky.webp');
 assert.throws(()=>C.avatarOps(d2,'s','bg_galaxy','buy'),/잔액/); // 잔액 70으로는 특별 배경 100을 못 삼
 d2=C.applyOps(d2,C.teacherBalanceAdjustOps(d2,'s',30));d2=C.applyOps(d2,C.avatarOps(d2,'s','bg_galaxy','buy'));
 d2=C.applyOps(d2,C.avatarOps(d2,'s','bg_galaxy','equip'));assert.equal(C.avatarSnapshot(d2.students[0]).equipped['배경'],'bg_galaxy');assert.equal(C.studentBalance(d2,'s'),0);
 d2=C.applyOps(d2,C.avatarOps(d2,'s','bg_night_sky','equip'));assert.equal(C.avatarSnapshot(d2.students[0]).equipped['배경'],'bg_night_sky');assert.equal(C.studentBalance(d2,'s'),0); // 가진 배경끼리 바꾸는 건 무료
 d2=C.applyOps(d2,C.avatarOps(d2,'s','bg_night_sky','equip'));assert.deepEqual(C.avatarSnapshot(d2.students[0]).equipped,{});
 d=C.applyOps(d,C.avatarOps(d,'s','mascot_penguin','equip'));assert.equal(C.studentBalance(d,'s'),0);assert.equal(C.avatarSnapshot(d.students[0]).equipped['캐릭터'],'mascot_penguin');
 d=C.applyOps(d,C.avatarOps(d,'s','mascot_penguin','equip'));assert.deepEqual(C.avatarSnapshot(d.students[0]).equipped,{});assert.equal(C.avatarMascotImage(C.avatarSnapshot(d.students[0])),'assets/avatar/mascot_star.webp');
 assert.doesNotThrow(()=>C.validateBackup({app:'startoday',version:1,data:d}));assert.deepEqual(C.avatarSnapshot(JSON.parse(JSON.stringify(d.students[0]))).owned,['hair_1','mascot_bunny','mascot_penguin']);
 d=C.applyOps(d,[{table:'students',id:'s',data:{id:'s',name:'가온 수정',no:1}}]);assert.deepEqual(C.avatarSnapshot(d.students[0]).owned,['hair_1','mascot_bunny','mascot_penguin']);
 for(const item of C.AVATAR_CATALOG)assert(existsSync(new URL('../'+item.image,import.meta.url)));
});
test('물품 사용은 원래 구입 시각을 유지하고 별도 현재시각 사용 거래를 1회 추가',()=>{
 let d=fixture();d=C.applyOps(d,C.teacherGiftOps(d,'s',d.shop_items[0].id));const gift=d.economy_tx.at(-1);gift.createdAt='2020-01-01T00:00:00Z';const balance=C.studentBalance(d,'s');
 d=C.applyOps(d,C.shopUseOps(d,'s',gift.id));const use=d.economy_tx.at(-1),old=d.economy_tx.find(t=>t.id===gift.id);
 assert.equal(old.createdAt,gift.createdAt);assert.equal(old.status,'사용완료');assert.equal(use.type,'사용');assert.equal(use.amount,0);assert.equal(use.originalTxId,gift.id);assert.equal(use.itemName,'쿠폰');assert.equal(use.itemCategory,'혜택');assert(Date.parse(use.createdAt)>Date.parse(old.createdAt));assert.equal(C.studentBalance(d,'s'),balance);assert.throws(()=>C.shopUseOps(d,'s',gift.id));assert.doesNotThrow(()=>C.validateBackup({app:'startoday',version:1,data:d}));
});
test('교사 거래내역은 4열이며 아이템명만 표시하고 지급·차감은 사유와 부호 금액 표시',()=>{
 const ctx={registerReloadGuard(){},C,esc:C.esc,points:value=>C.esc(C.formatPoints(value,{pointUnit:'콩'})),name:()=> '가온',document:{addEventListener(){}}};vm.createContext(ctx);vm.runInContext(readFileSync(new URL('../js/tabs/economy.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,''),ctx);
 const html=ctx.economyHistory([{type:'구매',itemName:'스티커',amount:-987},{type:'사용',itemName:'쿠폰',amount:0},{type:'지급',memo:'도움',amount:5},{type:'차감',memo:'',amount:-3}],true);
 assert.equal((html.match(/<th>/g)||[]).length,4);assert(html.includes('도움 (+5콩)'));assert(html.includes('>-3콩<'));assert(!html.includes('987'));assert(!html.includes('<th>상태</th>'));
});
