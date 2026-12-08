import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {switchField} from '../js/components/switch.js';
import {rgba,composite,luminance,contrast} from './color-contrast.js';
const css=readFileSync(new URL('../css/common.css',import.meta.url),'utf8');
const token=name=>{const value=css.match(new RegExp('--'+name+':\\s*([^;]+);'))?.[1];assert(value,name);return rgba(value);};

test('선택·미선택 칩의 잉크와 선택 테두리는 밝은 배경 전반에서 읽힌다',()=>{
 for(const background of ['#D2E8FF','#E0F0FF','#FFFFFF','#F4F8FF','#FBFAF8'].map(rgba)){
  const off=composite(token('st-choice-bg'),background),on=composite(token('st-selected-bg'),background);
  assert(contrast(token('st-choice-text'),off)>=4.5,'미선택 글자 대비');
  assert(contrast(token('st-selected-text'),on)>=4.5,'선택 글자 대비');
  // A안은 밝기 차 대신 식별 가능한 테두리(#8F887F)·굵은 글자로 선택을 알린다
  assert(contrast(token('st-selected-border'),on)>=3,'선택 테두리 대비');
  assert(contrast(token('st-selected-border'),off)>=3,'선택 테두리와 미선택 칩의 구분');
 }
});
test('칩 상태색은 밝은 흰 유리를 유지하며 스위치는 두 상태 모두 노브가 구별된다',()=>{
 for(const name of ['st-choice-bg','st-selected-bg'])assert(token(name)[3]>=.85&&token(name)[3]<=1);
 assert(contrast(token('st-switch-off-thumb'),token('st-switch-off-bg'))>=3);
 assert(contrast(token('st-switch-on-thumb'),token('st-switch-on-bg'))>=3);
 assert.notDeepEqual(token('st-switch-off-bg'),token('st-switch-on-bg'));
});
test('스위치는 원래 폼 이름·값·비활성 속성을 보존하고 라벨에 상태 문구를 넣지 않는다',()=>{
 const html=switchField('알바 활동이라면 체크해 주세요','praiseAreas',true,'value="알바" disabled');
 assert.match(html,/<input type="checkbox" role="switch" name="praiseAreas" checked value="알바" disabled>/);
 assert.match(html,/aria-hidden="true"/);
 assert(!/사용 중|켜짐|끄기|aria-checked/.test(html));
 const off=switchField('사용','enabled',false);assert(!/\schecked[\s>]/.test(off));
});
test('스위치 라벨·폼 이름·추가 클래스는 HTML로 실행되지 않는다',()=>{
 const html=switchField('<img src=x onerror=alert(1)>','" autofocus onfocus="x',false,'','" onclick="x');
 assert(!html.includes('<img'));assert(html.includes('&lt;img'));
 assert(html.includes('name="&quot; autofocus onfocus=&quot;x"'));assert(html.includes('ui-switch &quot; onclick=&quot;x'));
});
