import assert from 'node:assert/strict';
export async function finishCapsuleWithKeyboard(page){
 await page.waitForFunction(()=>document.querySelector('.capsule-reveal')?.dataset.renderer!=='loading');
 if(await page.locator('.capsule-reveal[data-renderer=fallback]').count())return;
 await page.waitForFunction(()=>Number(document.querySelector('.capsule-webgl')?.dataset.frames)>0);
 await page.locator('.capsule-dial').press('Enter');await page.locator('.capsule-reveal[data-stage=capsule]').waitFor();
 await page.locator('.capsule-open').press('Enter');await page.locator('.capsule-reveal[data-stage=revealed]').waitFor();
 assert.equal(await page.locator('.capsule-prize h3').evaluate(e=>document.activeElement===e),true);
}
