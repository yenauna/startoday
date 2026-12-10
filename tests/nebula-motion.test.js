import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {rootTokens,resolveTokens} from './css-tokens.js';
const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const css = readFileSync(path.join(root, 'css/nebula.css'), 'utf8');
const palette=rootTokens(readFileSync(path.join(root,'css/common.css'),'utf8'),css);
const sky = resolveTokens(css.slice(css.indexOf('  .sky-light {'), css.indexOf('Neutral reading surfaces')),palette);

test('배경은 화이트 맑은 하늘로 고정되고 애니메이션이 없다', () => {
  assert.match(sky, /background-color: #FBFAF8;/);
  for (const color of ['#FBFAF8', '#FFFFFF']) assert.ok(sky.includes(color), color);
  // 시안 비교 탭의 호흡·표류·꽃무리와 스크롤 패럴랙스는 실제 배경에 넣지 않는다
  assert.equal(sky.match(/animation:/g), null, 'sky animation');
  assert.equal(css.match(/@keyframes sky-/g), null, 'sky keyframes');
  assert.doesNotMatch(css, /sky-bloom|sky-orbits|sky-breathe|sky-drift/);
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal(html.match(/data-speed/g), null, 'parallax speeds');
  assert.doesNotMatch(readFileSync(path.join(root, 'js/app.js'), 'utf8'), /initNebulaParallax/);
});

test('하늘은 화면 전체에 고정되고 색 경계가 보이지 않게 투명으로 흘린다', () => {
  assert.match(css, /\.sky-parallax \{\n    position: fixed;\n    inset: 0;\n    z-index: -1;/);
  // 확대·이동 값 없이 한 장으로 고정한다
  assert.equal(sky.match(/scale:|translate:/g), null);
  const radial = sky.match(/radial-gradient\(/g) || [];
  // 흰 빛 한 층 + 살구·크림 빛번짐 두 층(각 2~4% 수준)만 둔다
  assert.equal(radial.length, 3, 'white light + two faint warm washes');
  assert.match(sky, /#FFFFFF00 76%\)/);
  assert.match(sky, /rgba\(246, 226, 210, \.20\), transparent 68%\)/);
  assert.match(sky, /rgba\(250, 240, 226, \.18\), transparent 66%\)/);
  assert.match(sky, /linear-gradient\(176deg, #FFFFFF 0%, #FBFAF8 58%, #FDFBF8 100%\)/);
});

test('움직임을 줄이기 설정에서는 하늘 레이어가 이동하지 않는다', () => {
  const reduce = css.match(/@media \(prefers-reduced-motion: reduce\) \{\n    \.sky-layer[\s\S]*?\n  \}/)[0];
  assert.match(reduce, /\.sky-layer \{ transform: none; \}/);
});

test('하늘 팔레트는 진한 색 없이 거의 흰 중립색만 쓴다', () => {
  const colors = sky.match(/#[0-9A-F]{6}/gi) || [];
  assert.ok(colors.length >= 4, String(colors.length));
  // 옛 라벤더·로즈·피치 덩어리는 남기지 않는다
  for (const color of ['#D8CBF3', '#F8D7E3', '#D6D6F5', '#FBDCD4', '#D2CBF2', '#FBDCCF', '#D3C5F0',
    '#CEBFEC', '#DACFF5', '#E2D9F7', '#F8CAD9', '#F5C9C4', '#F9DCE8', '#D8D4F4', '#FFF4EC']) {
    assert.ok(!css.includes(color), color);
  }
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hue = ([r, g, b]) => {
    [r, g, b] = [r / 255, g / 255, b / 255];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return null;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  for (const hex of colors) {
    const [r, g, b] = rgb(hex);
    // 아주 밝은 톤만 쓴다
    assert.ok((r + g + b) / 3 >= 248, `${hex} is too dark for the clear sky`);
    // 흰빛을 뺀 색은 포슬린 웜톤(15~45도)이고, 하늘빛·분홍·보라(185~350)는 없다
    const h = hue([r, g, b]);
    if (h !== null && Math.max(r, g, b) - Math.min(r, g, b) > 4) {
      assert.ok(h >= 15 && h <= 45, `${hex} hue ${Math.round(h)}`);
    }
  }
});

test('필름 그레인은 맑은 하늘을 흐리지 않게 아주 옅게만 남는다', () => {
  const grain = css.match(/\.sky-light::after \{([\s\S]*?)\n  \}/)[1];
  const opacity = Number('0.' + grain.match(/opacity: \.(\d+)/)[1]);
  assert.ok(opacity >= 0.025 && opacity <= 0.035, String(opacity));
  assert.match(grain, /feTurbulence/);
});

test('카드 유리는 뒤 배경이 비치는 포슬린 화이트 유리이고 미완료 카드는 맑은 핑크 틴트다', () => {
  // A안(2026-12-09 확정): 따뜻한 흰 유리 72~88% + 블러. 뒤 배경이 비쳐 유리 결은 남는다.
  assert.match(css, /--nebula-glass: linear-gradient\(135deg, #FFFFFFE0 0%, #FFFFFFBA 55%, #FFFFFFCE 100%\)/);
  for (const hex of ['E0', 'BA', 'CE']) {
    const alpha = parseInt(hex, 16) / 255;
    assert.ok(alpha >= 0.72 && alpha <= 0.88, `${hex} glass should stay translucent porcelain white`);
  }
  // 표·설정처럼 읽기 전용 패널은 가독성을 위해 조금 더 불투명한 유리를 그대로 쓴다
  assert.match(css, /--nebula-reading-glass: linear-gradient\(145deg, #FFFFFFF5, #FBF9F6EC\)/);
  const unfinished=css.match(/\.unfinished:not\(\.excluded\) \{\n([\s\S]*?)\n  \}/)[1];
  assert.match(unfinished,/background: var\(--student-pending-glass\) !important/);
  assert.match(unfinished,/border-color: var\(--student-pending-edge\)/);
  // 완료 카드는 단색이 아니라 --nebula-glass 그라데이션 유리를 그대로 쓴다
  assert.match(css,/--student-complete-glass: var\(--nebula-glass\)/);
  const completeRule=css.match(/\.student\[data-student-id\]:not\(\.unfinished\):not\(\.excluded\),[\s\S]*?\n  \}/)[0];
  assert.match(completeRule,/border-color: var\(--nebula-edge\)/);
  // 미완료 카드도 단색이 아니라 맑은 핑크 유리 그라데이션(스톱마다 36~56% 투명도)
  const pink=css.match(/--student-pending-glass: linear-gradient\(150deg, ([^;]*)\);/);
  assert(pink);
  const stops=[...pink[1].matchAll(/rgba\((\d+), (\d+), (\d+), \.(\d+)\)/g)].map(m=>({r:Number(m[1]),g:Number(m[2]),b:Number(m[3]),a:Number('0.'+m[4])}));
  assert.equal(stops.length,3);
  for(const stop of stops){assert(stop.r>stop.b&&stop.b>stop.g,'pink tint');assert(stop.a>=.36&&stop.a<=.56,String(stop.a));}
  // 테두리는 진한 자줏빛 대신 맑은 흰 유리 테두리이고, 핑크 글로우는 더 쓰지 않는다
  assert.match(css,/--student-pending-edge: rgba\(255, 255, 255, \.90\)/);
  assert.doesNotMatch(css,/--student-pending-glow/);

});


test('학생 홈·시장은 공통 유리 재질을 사용하고 상점가 장식은 생성하지 않는다',()=>{
 const css=readFileSync(new URL('../css/nebula.css',import.meta.url),'utf8'),common=readFileSync(new URL('../css/common.css',import.meta.url),'utf8'),market=readFileSync(new URL('../js/tabs/economy.js',import.meta.url),'utf8');
 assert.doesNotMatch(common,/assets\/shop\/|--sh-stone|--sh-plaster/);
 assert.doesNotMatch(market,/class="village-(?:stone-arch|awning|lantern)/);
 assert.match(css,/\.village-categories \{ background: var\(--nebula-glass\)/);
 assert.match(css,/\.village-shop \.village-ledger \{ background: var\(--nebula-reading-glass\)/);
 assert.match(css,/\.student-task\.is-complete:not\(\.is-overdue\)\{background:var\(--student-complete-glass\)\}/);
 assert.match(css,/\.student-task\.is-pending:not\(\.is-overdue\)\{background:var\(--student-pending-glass\)\}/);
});
