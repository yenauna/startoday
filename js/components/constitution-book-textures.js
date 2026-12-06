import * as T from '../../vendor/coupon-three-0.180.0.js';
import {BOOK_TEXTURE_WIDTH as W,BOOK_TEXTURE_HEIGHT as H,BOOK_BODY_SIZE,BOOK_INK,BOOK_PAPER,wrapBookLines} from './constitution-book-layout.js';
const canvas=(width,height)=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c;};

export function bookPrintTexture(source,maxAnisotropy=1){
 const t=new T.CanvasTexture(source);t.colorSpace=T.SRGBColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.anisotropy=Math.max(1,maxAnisotropy);return t;
}
export function drawBookPage(page,index,total,font){
 const c=canvas(W,H),x=c.getContext('2d');x.fillStyle=BOOK_PAPER;x.fillRect(0,0,W,H);x.textBaseline='middle';
 x.fillStyle='#5a5042';x.font='650 54px '+font;x.fillText(page.part||'우리 반 헌법',138,134);
 x.fillStyle=BOOK_INK;x.font='800 132px '+font;const title=wrapBookLines(page.title,t=>x.measureText(t).width,1260).slice(0,2);title.forEach((line,i)=>x.fillText(line.trim(),138,252+i*140));
 x.strokeStyle='#bcaa8a';x.lineWidth=2;x.beginPath();x.moveTo(138,476);x.lineTo(W-138,476);x.stroke();
 x.font='550 '+BOOK_BODY_SIZE+'px '+font;
 for(const line of page.lines){
  if(line.first&&line.type==='article'){const mark=line.text.match(/^제\s*\d+\s*조/)?.[0];if(mark){const width=x.measureText(mark).width+24;x.fillStyle='#eee4d3';x.fillRect(line.x-12,line.y-BOOK_BODY_SIZE*.52,width,BOOK_BODY_SIZE*1.04);}}
  x.fillStyle=BOOK_INK;x.fillText(line.text,line.x,line.y);
 }
 x.textAlign='center';x.fillStyle='#574a38';x.font='650 64px '+font;x.fillText(`${index+1} / ${total}`,W/2,1924);return c;
}
export function createBookCloth(){
 const c=canvas(256,256),x=c.getContext('2d');x.fillStyle='#808080';x.fillRect(0,0,256,256);
 let seed=43;const random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
 for(let i=0;i<12000;i++){const a=Math.round(90+random()*90);x.strokeStyle=`rgb(${a},${a},${a})`;x.lineWidth=.5;x.beginPath();const px=random()*256,py=random()*256;x.moveTo(px,py);x.lineTo(px+random()*2.5,py+random()*.5);x.stroke();}return c;
}
export function createBookFoilMask(font){
 const c=canvas(W,H),x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,W,H);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font='850 170px '+font;x.fillText('우리 반',W/2,700);x.fillText('헌법',W/2,918);x.font='650 54px '+font;x.fillText('함께 읽고, 함께 지키는 약속',W/2,1660);return c;
}
