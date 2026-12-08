// 캡슐 다이얼의 손맛만 계산하는 순수 함수들. 화면(three.js)과 입력 처리가 함께 쓴다.
// 손으로 돌린 각도(raw)를 그대로 비추지 않고, 묵직하게 감쇠시키면서
// 45도마다 한 번씩 기계식 틱에 걸리는 시각 각도로 바꾼다.
export const DIAL_TICK=Math.PI/4;                  // 45도마다 딸깍
export const DIAL_TURN_RADIANS=Math.PI*0.93;       // 약 167도: 이만큼 실제로 돌려야 캡슐이 나온다
export const DIAL_RESISTANCE=0.86;                 // 손 각도의 86%만 돌아가는 묵직한 감쇠
export const DIAL_NOTCH=0.35;                      // 틱 경계에서 걸리는 정도
export const DIAL_MAX_RADIANS=DIAL_TURN_RADIANS*1.25;

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function dialVisualAngle(raw){
 const value=Number.isFinite(raw)?clamp(raw,-DIAL_MAX_RADIANS,DIAL_MAX_RADIANS):0;
 const direction=value<0?-1:1,magnitude=Math.abs(value);
 // 틱 경계에서는 손보다 덜 따라가고, 구간 가운데에서 따라잡는다(걸렸다 풀리는 느낌).
 const notch=Math.sin(magnitude/DIAL_TICK*Math.PI*2)*DIAL_TICK/(Math.PI*2)*DIAL_NOTCH;
 return direction*Math.max(0,magnitude-notch)*DIAL_RESISTANCE;
}
export function dialTurned(raw){
 return Math.abs(Number.isFinite(raw)?raw:0)>=DIAL_TURN_RADIANS;
}
export function dialProgress(raw){
 const value=Number.isFinite(raw)?Math.abs(raw):0;
 return clamp(value/DIAL_TURN_RADIANS,0,1);
}
