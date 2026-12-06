import {createCouponTextures} from './coupon-paper.js';
export function createCapsuleTextures(transaction){
 const sources=createCouponTextures(transaction);if(!sources)return null;
 sources.patterns=Array.from({length:4},(_,i)=>{
  const c=document.createElement('canvas');c.width=256;c.height=128;const x=c.getContext('2d');x.fillStyle='#ffffff';x.fillRect(0,0,256,128);
  if(i===2){x.strokeStyle='#4c8d9966';x.lineWidth=9;for(let n=-128;n<384;n+=32){x.beginPath();x.moveTo(n,0);x.lineTo(n+128,128);x.stroke();}}
  if(i===3){x.fillStyle='#a576508f';for(let row=0;row<3;row++)for(let col=0;col<5;col++){const px=col*53+(row%2)*20,py=row*48+16;x.beginPath();for(let n=0;n<10;n++){const a=-Math.PI/2+n*Math.PI/5,r=n%2?3:7;n?x.lineTo(px+Math.cos(a)*r,py+Math.sin(a)*r):x.moveTo(px+Math.cos(a)*r,py+Math.sin(a)*r);}x.closePath();x.fill();}}
  return c;
 });
 const label=document.createElement('canvas');label.width=512;label.height=96;const c=label.getContext('2d');c.fillStyle='#f0f6fd';c.fillRect(0,0,512,96);c.fillStyle='#284860';c.textAlign='center';c.textBaseline='middle';c.font='800 54px '+getComputedStyle(document.body).fontFamily;c.fillText('오늘의 별',256,48);sources.label=label;
 return sources;
}
