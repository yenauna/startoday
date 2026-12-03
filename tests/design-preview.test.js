import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 임시 '디자인' 탭은 실제 화면에서 배경 3안을 비교하는 용도다. DB·저장 경로를 건드리지 않고
// 1안(고정) / 2안(잔별 반짝임) / 3안(빠르지 않은 빛무리 흐름)이 그대로 남아 있는지 소스로 확인한다.
const moduleSource = readFileSync(new URL('../js/tabs/design-preview.js', import.meta.url), 'utf8');
const cssSource = readFileSync(new URL('../css/nebula.css', import.meta.url), 'utf8');
const navSource = readFileSync(new URL('../js/shared/teacher-navigation.js', import.meta.url), 'utf8');

test('임시 디자인 탭은 세 가지 배경 시안과 실제 학생 카드 예시를 그린다', () => {
  for (const id of ['clear', 'night', 'blue']) assert.match(moduleSource, new RegExp(`id: '${id}'`));
  assert.match(moduleSource, /#F4F8FF/);
  assert.match(moduleSource, /#182B49/);
  assert.match(moduleSource, /#13233E~#1D3458/);
  assert.match(cssSource, /#BAD6FA|rgba\(186,214,250/);
  assert.match(cssSource, /#13233E/);
  assert.match(moduleSource, /design-theme="\$\{theme\.id\}"/);
  // 완료(흰 유리 + 금빛 별빛)·미완료(분홍 유리) 카드가 실제 대시보드 class를 그대로 쓴다.
  assert.match(moduleSource, /class="student design-card/);
  assert.match(moduleSource, /scoreStar\(\)/);
  assert.match(moduleSource, /unfinished/);
  assert.equal((moduleSource.match(/sampleCard\(\{no:/g) || []).length, 6);
  // 시안 전환은 state.designTheme만 바꾸고 저장·기록 경로를 호출하지 않는다.
  assert.match(moduleSource, /state\.designTheme = item\.id/);
  assert.doesNotMatch(moduleSource, /store\.|saveDirectRecords|localStorage/);
});

test('1안은 움직이지 않고 2안은 잔별, 3안은 느린 빛무리로 움직인다', () => {
  // 1안에는 움직이는 층이 없다.
  assert.match(moduleSource, /data-theme="clear"/);
  assert.match(moduleSource, /return '<div class="design-sky" data-theme="clear" aria-hidden="true"><\/div>';/);
  // 2안은 잔별 반짝임.
  assert.match(cssSource, /design-twinkle/);
  assert.match(moduleSource, /--delay:\$\{delay\}s/);
  // 3안은 20초 이상의 느린 표류.
  for (const seconds of [24, 20, 26, 22, 25, 23, 27, 19, 28]) assert.match(cssSource, new RegExp(`design-drift-[abc] ${seconds}s`));
  assert.match(cssSource, /@keyframes design-drift-a/);
  assert.match(cssSource, /@keyframes design-drift-b/);
  assert.match(cssSource, /@keyframes design-drift-c/);
});

test('동작 줄이기 설정에서는 시안 애니메이션을 끈다', () => {
  const reduced = cssSource.slice(cssSource.indexOf('@media(prefers-reduced-motion:reduce){\n #app .design-sky'));
  assert.match(reduced, /#app \.design-sky \.design-glow:nth-child\(n\)\{animation:none/);
  assert.match(reduced, /#app \.design-sky \.design-star\{animation:none/);
});

test('디자인 탭은 교사 주 메뉴에서 바로 열 수 있다', () => {
  assert.match(navSource, /TEACHER_MENU = \['대시보드','기록','일정','경제','광장','설정','디자인'\]/);
});
