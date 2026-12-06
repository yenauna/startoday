import assert from 'node:assert/strict';
export async function untieRibbon(page) {
  if(await page.locator('.coupon-reveal[data-unwrapping=ribbon]').count())await page.getByRole('button',{name:'리본 풀기',exact:true}).press('Enter');
  await page.locator('.coupon-reveal[data-unwrapping=paper]').waitFor();
}
export async function finishPaperWithKeyboard(page) {
  await untieRibbon(page);await page.locator('.coupon-tear-surface').focus();await page.keyboard.press('Home');
  const keys=[...Array(6).fill('ArrowUp'),...Array(6).fill('ArrowLeft')];
  for(let row=0;row<6;row++){keys.push(...Array(9).fill(row%2?'ArrowLeft':'ArrowRight'),...Array(2).fill('ArrowDown'));}
  for(const key of keys){if(await page.locator('.coupon-reveal.is-revealed').count())break;await page.keyboard.press(key);}
  assert.equal(await page.locator('.coupon-reveal.is-revealed').count(),1,'실제 키 입력 경로로 충분한 종이를 찢어 공개');
}
export async function tearWithPointer(page, {touch=false}={}) {
  await untieRibbon(page);const surface=page.locator('.coupon-tear-surface');const box=await surface.boundingBox();
  const cdp=touch?await page.context().newCDPSession(page):null;
  for(const row of [30,100,170,240,310]){
    if(await page.locator('.coupon-reveal.is-revealed').count())break;
    const x=box.x+box.width*.04,end=box.x+box.width*.96,y=box.y+box.height*row/360;
    if(touch){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(end-x)*i/12,y:y+Math.sin(i)*2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(end,y+3,{steps:14});await page.mouse.up();}
  }
  assert.equal(await page.locator('.coupon-reveal.is-revealed').count(),1);
}
