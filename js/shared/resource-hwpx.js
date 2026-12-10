import {resourceArchive, resourceXml, xmlElements} from './resource-archive.js';
import {resourceTableRows} from './resource-table.js';

function parentTable(node) {
  for (let parent = node.parentNode; parent; parent = parent.parentNode) if (parent.localName === 'tbl') return parent;
  return null;
}
function cellText(cell, table) {
  const paragraphs = xmlElements(cell, 'p').filter(p => parentTable(p) === table);
  return paragraphs.map(p => xmlElements(p, 't').filter(t => parentTable(t) === table).map(t => t.textContent).join('')).join('\n').trim();
}

// 문서의 표만 읽고 외부 참조·스크립트·내장 객체는 읽거나 실행하지 않는다.
export function readResourceHwpx(bytes, Parser) {
  try {
    const files = resourceArchive(bytes, name => /^Contents\/section\d+\.xml$/u.test(name));
    const tables = [];
    for (const name of Object.keys(files).sort((a, b) => a.localeCompare(b, 'en', {numeric: true}))) {
      const doc = resourceXml(files[name], Parser);
      for (const table of xmlElements(doc, 'tbl').filter(node => !parentTable(node))) {
        if (tables.length >= 30) throw Error('표는 한 번에 30개 이내로 나누어 주세요.');
        const rows = xmlElements(table, 'tr').filter(row => parentTable(row) === table).map(row =>
          xmlElements(row, 'tc').filter(cell => parentTable(cell) === table).map(cell => {
            const address = xmlElements(cell, 'cellAddr').find(node => parentTable(node) === table), span = xmlElements(cell, 'cellSpan').find(node => parentTable(node) === table);
            return {
              text: cellText(cell, table),
              ...(address ? {row: Number(address.getAttribute('rowAddr')), column: Number(address.getAttribute('colAddr'))} : {}),
              rowSpan: Number(span?.getAttribute('rowSpan') || 1), colSpan: Number(span?.getAttribute('colSpan') || 1)
            };
          }));
        const values = resourceTableRows(rows);
        if (values.length) tables.push({name: `문서의 표 ${tables.length + 1}`, rows: values});
      }
    }
    if (!tables.length) throw Error('문서에서 표를 찾지 못했습니다. 표를 복사해 붙여 넣어 주세요.');
    return tables;
  } catch (error) {
    if (/[가-힣]/u.test(error.message)) throw error;
    throw Error('문서를 읽지 못했습니다. HWPX 파일인지 확인하거나 표를 붙여 넣어 주세요.');
  }
}
