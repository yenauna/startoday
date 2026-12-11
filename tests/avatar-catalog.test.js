import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import {Store} from '../js/store.js';
function fixture(){const d=C.initialDB();d.students=[{id:'s',name:'가온',no:1}];return d;}
test('새 카탈로그는 PNG 머리·교복 2개와 마스코트 19종이며 오래된 소유 ID와 잘못된 소유 배열을 노출하지 않음',()=>{
 assert.deepEqual(C.AVATAR_CATALOG.map(x=>[x.id,x.image,x.price]),[['hair_1','assets/avatar/hair_1.png',10],['outfit_1','assets/avatar/outfit_1.png',10],['mascot_bunny','assets/avatar/mascot_bunny.webp',30],['mascot_bear','assets/avatar/mascot_bear.webp',30],['mascot_chick','assets/avatar/mascot_chick.webp',30],['mascot_penguin','assets/avatar/mascot_penguin.webp',60],['mascot_lion','assets/avatar/mascot_lion.webp',60],['mascot_elephant','assets/avatar/mascot_elephant.webp',30],['mascot_shiba','assets/avatar/mascot_shiba.webp',30],['mascot_poodle','assets/avatar/mascot_poodle.webp',30],['mascot_husky','assets/avatar/mascot_husky.webp',30],['mascot_crocodile','assets/avatar/mascot_crocodile.webp',30],['mascot_hedgehog','assets/avatar/mascot_hedgehog.webp',30],['mascot_dragon_fire','assets/avatar/mascot_dragon_fire.webp',100],['mascot_dragon_wood','assets/avatar/mascot_dragon_wood.webp',100],['mascot_dragon_glowing','assets/avatar/mascot_dragon_glowing.webp',100],['mascot_dragon_water','assets/avatar/mascot_dragon_water.webp',100],['mascot_dragon_cloud','assets/avatar/mascot_dragon_cloud.webp',100],['mascot_cat_persian','assets/avatar/mascot_cat_persian.webp',30],['mascot_cat_siamese','assets/avatar/mascot_cat_siamese.webp',30],['mascot_cat_scottish','assets/avatar/mascot_cat_scottish.webp',30],['bg_pastel_meadow','assets/background/bg_pastel_meadow.webp',30], ['bg_sunny_window','assets/background/bg_sunny_window.webp',30], ['bg_blue_sky','assets/background/bg_blue_sky.webp',30], ['bg_green_forest','assets/background/bg_green_forest.webp',30], ['bg_beach','assets/background/bg_beach.webp',30], ['bg_snowy_field','assets/background/bg_snowy_field.webp',30], ['bg_autumn_leaves','assets/background/bg_autumn_leaves.webp',30], ['bg_night_sky','assets/background/bg_night_sky.webp',30], ['bg_library','assets/background/bg_library.webp',30], ['bg_playground','assets/background/bg_playground.webp',30], ['bg_camping','assets/background/bg_camping.webp',30], ['bg_classroom_sunset','assets/background/bg_classroom_sunset.webp',30], ['bg_aurora_sky','assets/background/bg_aurora_sky.webp',60], ['bg_cherry_blossom','assets/background/bg_cherry_blossom.webp',60], ['bg_savanna_sunset','assets/background/bg_savanna_sunset.webp',60], ['bg_underwater_sea','assets/background/bg_underwater_sea.webp',60], ['bg_christmas_village','assets/background/bg_christmas_village.webp',60], ['bg_halloween_night','assets/background/bg_halloween_night.webp',60], ['bg_rainbow_bridge','assets/background/bg_rainbow_bridge.webp',60], ['bg_rainbow_castle','assets/background/bg_rainbow_castle.webp',100], ['bg_galaxy','assets/background/bg_galaxy.webp',100], ['bg_magic_castle','assets/background/bg_magic_castle.webp',100], ['bg_dragon_palace','assets/background/bg_dragon_palace.webp',100], ['bg_jewel_cave','assets/background/bg_jewel_cave.webp',100]]);
 assert.deepEqual(C.AVATAR_CATALOG.filter(x=>x.category==='캐릭터').map(x=>x.name),['분홍 토끼','민트 곰','노란 병아리','파란 펭귄','사자','코끼리','시바','푸들','허스키','악어','고슴도치','불 용','나무 용','빛나는 용','물 용','구름 용','페르시안','샴','스코티시 폴드']);
 assert.deepEqual(C.AVATAR_CATALOG.filter(x=>x.category==='배경').map(x=>[x.name,x.price]),[['파스텔 들판',30],['햇살 창가',30],['푸른 하늘 구름',30],['숲속',30],['해변',30],['눈밭',30],['가을 낙엽',30],['밤하늘 별',30],['도서관',30],['놀이터',30],['캠핑장',30],['석양 교실',30],['오로라 하늘',60],['벚꽃 정원',60],['해질녘 사바나',60],['바닷속',60],['크리스마스 마을',60],['할로윈 밤',60],['무지개 다리',60],['무지개 성',100],['은하수 우주',100],['마법 성',100],['용궁',100],['보석 동굴',100]]);
 assert.equal(C.AVATAR_CATALOG.filter(x=>x.category==='배경').length,24);
 assert.equal(C.avatarBackgroundImage(C.avatarSnapshot({})),null);
 assert.equal(C.avatarBackgroundImage(C.avatarSnapshot({avatarOwned:['bg_night_sky'],avatarEquipped:{'배경':'bg_night_sky'}})),'assets/background/bg_night_sky.webp');
 assert.equal(C.avatarBackgroundImage(C.avatarSnapshot({avatarOwned:['bg_night_sky']})),null);
 assert.equal(C.avatarMascotImage(C.avatarSnapshot({})),'assets/avatar/mascot_star.webp');
 assert.equal(C.avatarMascotMoving(C.avatarSnapshot({})),'assets/avatar/mascot_star_anim.webp');
 assert.equal(C.MASCOT_STAR_ANIM,'assets/avatar/mascot_star_anim.webp');
 assert.equal(C.avatarMascotMoving(C.avatarSnapshot({avatarOwned:['mascot_bunny'],avatarEquipped:{'캐릭터':'mascot_bunny'}})),null);
 assert.equal(C.avatarMascotImage(C.avatarSnapshot({avatarOwned:['mascot_bunny'],avatarEquipped:{'캐릭터':'mascot_bunny'}})),'assets/avatar/mascot_bunny.webp');
 for(const avatarOwned of [undefined,null,{},'hair_1',42])assert.deepEqual(C.avatarSnapshot({avatarOwned}).owned,[]);
 assert.deepEqual(C.avatarSnapshot({avatarOwned:['retired-item','hair_1'],avatarEquipped:{'머리':'retired-item'}}).owned,['hair_1']);
 assert.deepEqual(C.avatarSnapshot({avatarOwned:['hair_1'],avatarEquipped:null}).equipped,{});
});
test('사람용 머리·옷은 카탈로그에 남아 호환되지만 상점 판매 목록에서는 빠진다',()=>{
  // 이미 산 학생의 소유·장착은 그대로 동작해야 한다.
  assert.deepEqual(C.AVATAR_CATALOG.filter(x=>x.shopHidden).map(x=>x.id),['hair_1','outfit_1']);
  assert.deepEqual(C.avatarSnapshot({avatarOwned:['hair_1'],avatarEquipped:{'머리':'hair_1'}}).equipped,{'머리':'hair_1'});
  assert.deepEqual(C.avatarSnapshot({avatarOwned:['hair_1','outfit_1'],avatarEquipped:{'머리':'hair_1','옷':'outfit_1'}}).owned,['hair_1','outfit_1']);
  // 상점 목록(카테고리별 판매 목록)에서는 제외된다.
  assert.deepEqual(C.AVATAR_CATALOG.filter(x=>x.category==='머리' && !x.shopHidden),[]);
  assert.deepEqual(C.AVATAR_CATALOG.filter(x=>x.category==='옷' && !x.shopHidden),[]);
  assert.ok(C.AVATAR_CATALOG.filter(x=>!x.shopHidden).length > 0);
});
test('로컬 구매 factory는 잠금 안의 최신 저장 데이터를 사용해 잔액 부족·중복 구매를 막음',async()=>{
 const previous=globalThis.localStorage,map=new Map();globalThis.localStorage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)};
 try{
  const d=fixture(),store=new Store();store.mode='demo';store.classId='demo';store.db=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100));
  map.set('startoday-demo-v1',JSON.stringify(d));
  await assert.rejects(store.commit(latest=>C.avatarOps(latest,'s','hair_1','buy')),/잔액/);
  map.set('startoday-demo-v1',JSON.stringify(C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100))));
  await store.commit(latest=>C.avatarOps(latest,'s','hair_1','buy'));
  await assert.rejects(store.commit(latest=>C.avatarOps(latest,'s','hair_1','buy')),/이미/);
  assert.equal(C.studentBalance(JSON.parse(map.get('startoday-demo-v1')),'s'),90);
 }finally{globalThis.localStorage=previous;}
});
test('교사 클라우드 구매 factory는 startoday_commit에 직렬화 가능한 ops로 전달',async()=>{
 const d=fixture(),store=new Store(),requests=[];store.mode='cloud';store.classId='c';store.revision=4;store.db=C.applyOps(d,C.teacherBalanceAdjustOps(d,'s',100));store.publishSync=()=>{};
 store.client={rpc:async(method,args)=>{requests.push({method,args});return {data:5};}};
 await store.commit(latest=>C.avatarOps(latest,'s','outfit_1','buy'));
 assert.equal(requests[0].method,'startoday_commit');assert(Array.isArray(requests[0].args.p_ops));assert.doesNotThrow(()=>JSON.stringify(requests));assert.equal(C.studentBalance(store.db,'s'),90);
});
