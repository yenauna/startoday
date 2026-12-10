import {zipSync, strToU8} from 'fflate';
const xmlText = text => String(text).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
export function hwpxTable(rows) {
  return `<hp:tbl>${rows.map((row, y) => `<hp:tr>${row.map((text, x) => `<hp:tc><hp:subList><hp:p><hp:run><hp:t>${xmlText(text)}</hp:t></hp:run></hp:p></hp:subList><hp:cellAddr colAddr="${x}" rowAddr="${y}"/><hp:cellSpan colSpan="1" rowSpan="1"/></hp:tc>`).join('')}</hp:tr>`).join('')}</hp:tbl>`;
}
export const hwpxSection = tables => `<hs:sec xmlns:hs="urn:section" xmlns:hp="urn:paragraph">${tables.join('')}</hs:sec>`;
export const makeHwpx = rows => zipSync({'Contents/section0.xml':strToU8(hwpxSection([hwpxTable(rows)]))});
export const ballotRows = [
 ['번호','이름','회장','부회장(남)','부회장(여)'],
 ['1','가온','0889085','383218','933410'],
 ['2','나래','348836','004567','567890'],
 ['3','다온','774411','553322','886644']
];
