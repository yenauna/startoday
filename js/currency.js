export function validatePointUnit(value){
 const unit=typeof value==='string'?value.trim():'';
 if(!unit||Array.from(unit).length>12||/[<>"'&\p{Cc}]/u.test(unit))throw Error('화폐 단위는 특수 태그 없이 1~12자로 입력하세요.');
 return unit;
}
export function pointUnit(source={}){
 const config=source?.settings?.[0]||source?.economy||source||{},value=config.pointUnit??config.randomCoupon?.pointUnit;
 try{return validatePointUnit(value);}catch{return '포인트';}
}
export function formatPoints(value,source={}){
 const amount=typeof value==='number'?value.toLocaleString('ko-KR'):String(value??0);
 return amount+pointUnit(source);
}
export function withPointUnit(config,unit){
 const value=validatePointUnit(unit);
 // 기존 학생 payload의 공개 가격 설정을 통해 표시 단위만 동기화한다.
 const coupon=config.randomCoupon||{enabled:false,title:'랜덤 쿠폰',price:10,openingMode:'box'};
 return {...config,pointUnit:value,randomCoupon:{...coupon,pointUnit:value}};
}
