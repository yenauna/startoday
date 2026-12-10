import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rootTokens,resolveTokens} from './css-tokens.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('본문·브라우저 테마·설치 화면은 같은 포슬린 화이트 바탕을 쓴다',()=>{
 const palette=rootTokens(read('css/common.css'),read('css/nebula.css'));
 const page=resolveTokens('var(--nebula-page)',palette).toUpperCase();
 const theme=read('index.html').match(/<meta name="theme-color" content="([^"]+)"/)[1];
 const manifest=JSON.parse(read('manifest.json'));
 assert.equal(page,'#FBFAF8');assert.equal(theme.toUpperCase(),page);assert.equal(manifest.theme_color.toUpperCase(),page);assert.equal(manifest.background_color.toUpperCase(),page);
});

test('공통 토큰은 자기 참조나 순환 참조 없이 기본값으로 풀린다',()=>{
 const palette=rootTokens(read('css/common.css'),read('css/nebula.css'));
 for(const [key,value] of palette)assert.doesNotThrow(()=>resolveTokens(value,palette,[key]),key);
 for(const key of ['--st-ink-secondary','--st-primary-bg','--st-primary-start','--st-primary-hover','--st-input-bg','--st-input-edge','--nebula-page','--nebula-ink','--nebula-muted'])assert(!resolveTokens('var('+key+')',palette).includes('var('),key);
});
