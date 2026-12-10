import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from '@xmldom/xmldom';
import {zipSync,strToU8} from 'fflate';
import {parseResourceText,prepareResourceImport,resourceCopyLines,resourceItemLabels} from '../js/shared/resource-import.js';
import {readResourceHwpx} from '../js/shared/resource-hwpx.js';
import {readResourceXlsx} from '../js/shared/resource-sheet.js';
import {resourceTableRows} from '../js/shared/resource-table.js';
import {makeHwpx,hwpxTable,hwpxSection,ballotRows} from './resource-import-fixtures.mjs';
const roster = [{id:'s1',no:1,name:'가온'},{id:'s2',no:2,name:'나래'},{id:'s3',no:3,name:'다온'}];

test('CSV 안의 탭·인용된 줄바꿈은 열 구분자가 아닌 원문으로 보존한다',()=>{
 const parsed=parseResourceText('1,"첫째\t둘째\n셋째"\r\n2,"앞자리 000123"');
 assert.deepEqual(parsed,[['1','첫째\t둘째\n셋째'],['2','앞자리 000123']]);
 assert.equal(prepareResourceImport(parsed,roster).matches[0].body,'첫째\t둘째\n셋째');
});

test('탭 없이 줄바꿈으로 깨진 다중 열 표를 연속 번호 간격으로 복원한다', () => {
 const text = '1\n889085\n383218\n933410\n2\n348836\n004567\n567890\n3\n774411\n553322\n886644';
 const result = prepareResourceImport(parseResourceText(text),roster,{labels:'회장, 부회장(남), 부회장(여)'});
 assert.equal(result.columns,4);assert(result.restored);assert(!result.uncertain);assert.equal(result.matches.length,3);
 assert(result.matches.every(row=>!row.error));assert.equal(result.matches[0].body,'회장: 889085\n부회장(남): 383218\n부회장(여): 933410');
 assert.equal(result.matches[1].body,'회장: 348836\n부회장(남): 004567\n부회장(여): 567890');
});
test('이름 열과 머리글도 흩어진 표를 복원하고 이름은 배부 내용에서 제외한다', () => {
 const result=prepareResourceImport(ballotRows.flatMap(row=>row.map(value=>[value])),roster);
 assert.equal(result.columns,5);assert.equal(result.headerRows,1);assert.equal(result.nameColumn,true);
 assert(result.matches.every(row=>!row.error));assert(!result.matches[0].body.includes('가온'));assert.match(result.matches[0].body,/회장: 0889085/);
});
test('자동 추측이 불확실하면 칸 수를 확인하고 번호만으로도 안전하게 맞춘다', () => {
 const other=[{id:'a',no:5,name:'별이'},{id:'b',no:12,name:'달이'}],rows=parseResourceText('5\n001\n002\n003\n12\n004\n005\n006');
 assert(prepareResourceImport(rows,other).uncertain);
 const checked=prepareResourceImport(rows,other,{columns:4,labels:'첫째,둘째,셋째'});
 assert(!checked.uncertain);assert(checked.matches.every(row=>!row.error));assert.equal(checked.matches[1].studentId,'b');
 assert.match(checked.matches[1].body,/둘째: 005/);
});
test('이름 유무·머리글 줄 수·항목명을 조정해도 원본 값과 번호를 보존한다', () => {
 const withoutName=ballotRows.map(row=>[row[0],...row.slice(2)]),result=prepareResourceImport(withoutName,roster);
 assert.equal(result.nameColumn,false);assert.match(result.matches[0].body,/회장: 0889085/);
 const merged=[['번호','이름','투표','투표','투표'],...ballotRows],multi=prepareResourceImport(merged,roster);
 assert.equal(multi.headerRows,2);assert(multi.matches.every(row=>!row.error));assert.match(multi.matches[0].body,/부회장\(여\): 933410/);
 const adjusted=prepareResourceImport([['머리글','설명'],['1','가온'],['2','나래']],roster,{headerRows:1,nameColumn:'no',labels:'배부 내용'});
 assert.equal(adjusted.matches[0].body,'배부 내용: 가온');
 const wrong=structuredClone(ballotRows);wrong[1][1]='나래';assert.match(prepareResourceImport(wrong,roster).matches[0].error,/번호와 이름/);
 assert.match(prepareResourceImport(wrong.slice(1),roster).matches[0].error,/번호와 이름/);
});
test('누락·중복·지나친 칸 수와 항목명은 저장 전 확인할 오류로 남긴다', () => {
 const bad=prepareResourceImport([['1','123','456'],['1','789','000'],['9','값','값'],['2','칸 부족']],roster);
 assert.match(bad.matches[1].error,/중복/);assert.match(bad.matches[2].error,/맞지/);assert.match(bad.matches[3].error,/칸 수/);
 assert.throws(()=>prepareResourceImport([['1','내용']],roster,{columns:21}),/2~20/);
 assert.throws(()=>resourceItemLabels('가'.repeat(81)),/80자/);
 assert.throws(()=>prepareResourceImport(Array.from({length:501},()=>['1','내용']),roster),/500행/);
});
test('개인 자료는 항목별 값만 복사하고 일반 문장·주소·앞자리 0를 보존한다', () => {
 assert.deepEqual(resourceCopyLines('회장: 0889085\n부회장(남): 00383218\n\nhttps://example.org/lesson\n그대로 복사할 문장').map(line=>line.value),['0889085','00383218','https://example.org/lesson','그대로 복사할 문장']);
});
test('실제 압축 구조의 HWPX 표에서 다중 열·한글·앞자리 0를 읽는다', () => {
 const tables=readResourceHwpx(makeHwpx(ballotRows),DOMParser);
 assert.equal(tables.length,1);assert.deepEqual(tables[0].rows,ballotRows);
 const parsed=prepareResourceImport(tables[0].rows,roster);assert(parsed.matches.every(row=>!row.error));assert.match(parsed.matches[0].body,/0889085/);
});
test('HWPX 여러 구역과 여러 표를 문서 순서대로 읽고 병합 셀을 펼친다', () => {
 const files=zipSync({'Contents/section10.xml':strToU8(hwpxSection([hwpxTable([['3','마지막']])])),'Contents/section2.xml':strToU8(hwpxSection([hwpxTable([['2','중간']]),hwpxTable([['2','다른 표']])])),'Contents/section0.xml':strToU8(hwpxSection([hwpxTable([['1','처음']])]))});
 const tables=readResourceHwpx(files,DOMParser);assert.equal(tables.length,4);assert.deepEqual(tables.map(t=>t.rows[0][1]),['처음','중간','다른 표','마지막']);
 const grid=resourceTableRows([[{text:'번호',rowSpan:2},{text:'투표',colSpan:2}],[{text:'회장'},{text:'부회장'}],[{text:'1'},{text:'001'},{text:'002'}]]);
 assert.deepEqual(grid,[['번호','투표','투표'],['번호','회장','부회장'],['1','001','002']]);
});
test('HWPX는 DTD·과도한 압축/셀 좌표·표 없는 문서를 거부한다', () => {
 assert.throws(()=>readResourceHwpx(new Uint8Array(5*1024*1024+1),DOMParser),/5MB/);
 assert.throws(()=>readResourceHwpx(zipSync({'Contents/section0.xml':strToU8('<!DOCTYPE sec [<!ENTITY x SYSTEM "https://example.org/secret">]><sec/>')}),DOMParser),/문서 형식/);
 assert.throws(()=>readResourceHwpx(zipSync({'Contents/section0.xml':new Uint8Array(8*1024*1024+1)}),DOMParser),/너무 큽/);
 assert.throws(()=>readResourceHwpx(zipSync({'Contents/section0.xml':strToU8(hwpxSection([]))}),DOMParser),/표를 찾지/);
 const huge=hwpxSection([hwpxTable([['1','내용']]).replace('colAddr="1"','colAddr="9000000"')]);
 assert.throws(()=>readResourceHwpx(zipSync({'Contents/section0.xml':strToU8(huge)}),DOMParser),/20칸/);
 assert.throws(()=>resourceTableRows([[{text:'겹침',column:0},{text:'다시',column:0}]]),/겹쳐/);
});
test('XLSX도 같은 보안 경계에서 저장된 값과 표시 형식의 0를 보존한다', () => {
 const bytes=zipSync({'xl/styles.xml':strToU8('<styleSheet><numFmts><numFmt numFmtId="164" formatCode="000000"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>'),'xl/worksheets/sheet1.xml':strToU8('<worksheet><sheetData><row><c r="A1"><v>1</v></c><c r="B1" s="1"><v>123</v></c></row></sheetData></worksheet>')});
 assert.deepEqual(readResourceXlsx(bytes,DOMParser),[['1','000123']]);
});
