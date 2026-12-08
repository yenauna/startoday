import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DIAL_TICK,DIAL_TURN_RADIANS,DIAL_MAX_RADIANS,dialVisualAngle,dialTurned,dialProgress} from '../js/components/capsule-dial.js';

test('캡슐 다이얼은 150~180도는 실제로 돌려야 캡슐이 나온다',()=>{
 const degrees=DIAL_TURN_RADIANS*180/Math.PI;
 assert(degrees>=150&&degrees<=180,String(degrees));
 assert.equal(dialTurned(0),false);
 assert.equal(dialTurned(Math.PI/2),false);                 // 90도는 모자라다
 assert.equal(dialTurned(150*Math.PI/180),false);
 assert.equal(dialTurned(170*Math.PI/180),true);
 assert.equal(dialTurned(-170*Math.PI/180),true);           // 반대로 돌려도 같다
 assert.equal(dialTurned(NaN),false);
 assert.equal(dialProgress(DIAL_TURN_RADIANS),1);
 assert.equal(dialProgress(10),1);
 assert.equal(dialProgress(0),0);
});

test('다이얼은 손보다 묵직하게 따라가고 45도마다 딸깍 걸린다',()=>{
 assert.equal(dialVisualAngle(0),0);
 const samples=[];for(let i=0;i<=400;i++){const raw=DIAL_MAX_RADIANS*i/400;samples.push([raw,dialVisualAngle(raw)]);}
 for(let i=1;i<samples.length;i++)assert(samples[i][1]>=samples[i-1][1]-1e-12);      // 되돌아가지 않는다
 for(const [raw,visual] of samples)if(raw>0)assert(visual>0&&visual<raw);             // 손 각도보다 덜 돈다
 assert.equal(dialVisualAngle(-0.8),-dialVisualAngle(0.8));                          // 좌우 대칭
 assert.equal(dialVisualAngle(50),dialVisualAngle(DIAL_MAX_RADIANS));                // 끝에서 멈춘다
 // 틱 경계에서는 손을 덜 따라가고(걸림) 구간 가운데에서는 더 따라간다(풀림).
 const step=DIAL_TICK/64;
 const atNotch=dialVisualAngle(step)-dialVisualAngle(0);
 const midTick=dialVisualAngle(DIAL_TICK/2+step)-dialVisualAngle(DIAL_TICK/2);
 assert(atNotch<midTick*.75,`notch ${atNotch} mid ${midTick}`);
});
