import {resourceTableRows} from './resource-table.js';

function textOf(node) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE)$/u.test(node.tagName)) return '';
  if (node.tagName === 'BR') return '\n';
  const text = Array.from(node.childNodes, textOf).join('');
  return /^(P|DIV|LI)$/u.test(node.tagName) ? text + '\n' : text;
}

export function readResourceHtml(html, doc = document) {
  if (typeof html !== 'string' || html.length > 2000000) throw Error('붙여넣기는 200만 자 이내로 나누어 주세요.');
  // 템플릿은 비활성 문서 조각이다. 외부 이미지도 불러오지 않으며 원본 노드는 화면에 붙이지 않는다.
  const template = doc.createElement('template');
  template.innerHTML = html;
  const tables = Array.from(template.content.querySelectorAll('table')).filter(table => !table.parentElement?.closest('table'));
  if (tables.length > 30) throw Error('표는 한 번에 30개 이내로 붙여 넣어 주세요.');
  return tables.map((table, index) => {
    const rows = Array.from(table.querySelectorAll('tr')).filter(row => row.closest('table') === table).map(row =>
      Array.from(row.children).filter(cell => /^(TD|TH)$/u.test(cell.tagName)).map(cell => ({
        text: textOf(cell), rowSpan: Number(cell.getAttribute('rowspan') || 1), colSpan: Number(cell.getAttribute('colspan') || 1)
      })));
    return {name: `붙여넣은 표 ${index + 1}`, rows: resourceTableRows(rows)};
  }).filter(table => table.rows.length);
}
