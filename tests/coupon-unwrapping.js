import assert from 'node:assert/strict';
export async function untieRibbon(page) {
 await page.waitForFunction(()=>document.querySelector('.coupon-reveal')?.dataset.renderer!=='loading');
 if(await page.locator('.coupon-reveal[data-renderer=fallback]').count())return;
 if(await page.locator('.coupon-reveal[data-unwrapping=ribbon]').count())await page.getByRole('button',{name:'리본 풀기',exact:true}).press('Enter');
 await page.locator('.coupon-reveal[data-unwrapping=paper]').waitFor();
}
export async function finishPaperWithKeyboard(page) {
 await untieRibbon(page);if(await page.locator('.coupon-reveal[data-renderer=fallback]').count())return;await page.locator('.coupon-tear-surface').focus();
 for(const [horizontal,vertical,pull] of [[-3,-4,'ArrowLeft'],[3,-4,'ArrowRight'],[-3,4,'ArrowLeft'],[3,4,'ArrowRight'],[0,0,'ArrowRight'],[0,-3,'ArrowUp']]){
  if(await page.locator('.coupon-reveal.is-revealed').count())break;
  await page.keyboard.press('Home');for(let i=0;i<Math.abs(horizontal);i++)await page.keyboard.press(horizontal<0?'ArrowLeft':'ArrowRight');for(let i=0;i<Math.abs(vertical);i++)await page.keyboard.press(vertical<0?'ArrowUp':'ArrowDown');
  const box=await page.locator('.coupon-tear-surface').boundingBox(),steps=Math.ceil(80/(box.width/300*34));
  await page.keyboard.press('Enter');for(let i=0;i<steps;i++)await page.keyboard.press(pull);await page.keyboard.press('Enter');
 }
 assert.equal(await page.locator('.coupon-reveal.is-revealed').count(),1,'큰 종이 조각을 키보드로 잡고 당겨 놓아 공개');
}
export async function tearWithPointer(page,{touch=false}={}) {
 await untieRibbon(page);if(await page.locator('.coupon-reveal[data-renderer=fallback]').count())return;const cdp=touch?await page.context().newCDPSession(page):null;
 for(const [fx,fy,dx,dy] of [[.14,.14,-65,-45],[.86,.14,65,-45],[.14,.86,-65,45],[.86,.86,65,45],[.5,.5,75,0],[.5,.2,0,-75]]){
  if(await page.locator('.coupon-reveal.is-revealed').count())break;
  const box=await page.locator('.coupon-tear-surface').boundingBox(),x=box.x+box.width*fx,y=box.y+box.height*fy;
  if(touch){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:10});await page.mouse.up();}
 }
 assert.equal(await page.locator('.coupon-reveal.is-revealed').count(),1);
}
