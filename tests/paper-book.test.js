import {test} from 'node:test';
import assert from 'node:assert/strict';
import {constitutionPages,constitutionSections,DEFAULT_CLASS_CONSTITUTION} from '../js/constitution.js';
test('종이 법전은 장과 생활법 소제목·두 단계를 여러 쪽으로 나누고 교사 세 편은 보존',()=>{
 const pages=constitutionPages(DEFAULT_CLASS_CONSTITUTION);
 assert(pages.length>=9);assert.equal(constitutionSections(DEFAULT_CLASS_CONSTITUTION).length,3);
 for(const title of ['제1장 총강','제2장 권리와 의무','제3장 국회·정부','도로교통법','교육법','형사·환경보호법','1단계 · 그 자리에서 다시 해보기','2단계 · 조언 기록'])assert(pages.some(p=>p.title===title));
 assert(pages.every(p=>Array.from(p.body).length<=310));
 for(const line of DEFAULT_CLASS_CONSTITUTION.split('\n').filter(t=>t.trim()))assert(pages.some(p=>p.part===line||p.title===line||p.blocks.some(b=>b.text===line)),line);
 assert(pages.some(p=>p.blocks.some(b=>b.type==='clause')));assert(pages.some(p=>p.blocks.some(b=>b.type==='article')));
});
test('임의 교사 원문·긴 문단·한글과 이모지를 누락 없이 분량별로 나눔',()=>{
 const long='함께 존중해요🌟 '.repeat(140),pages=constitutionPages(long);
 assert(pages.length>3);assert.equal(pages.flatMap(p=>p.blocks.map(b=>b.text)).join(''),long.trim());
 const simple='제목 없는\n새 약속';assert.equal(constitutionPages(simple).length,1);assert.equal(constitutionPages(simple)[0].body,simple);
 const custom=constitutionPages('우리의 약속\n제1조 친구의 생각을 끝까지 듣고 서로를 존중하는 태도로 함께 배우고 생활합니다.\n\n배움의 약속\n제2조 다른 사람의 배움을 방해하지 않고 준비물을 챙겨 함께 수업을 준비합니다.');
 assert.equal(custom.length,2);assert.equal(custom[1].title,'배움의 약속');
 assert.equal(constitutionPages('제1편 첫 약속\n제2편 다음 약속').length,2);assert.equal(constitutionPages('제1장 첫 약속\n제2장 다음 약속').length,2);
 const hostile=constitutionPages('<script>alert(1)</script>');assert(hostile[0].body.includes('<script>'));
});
