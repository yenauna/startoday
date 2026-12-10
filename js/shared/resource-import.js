import {parseCSV} from './csv.js';

const MAX_CELLS = 10020;
const studentHeader = /^(번호|이름|학생|성명|학번|출석번호)(?:\s|$)/u;
const nameHeader = /^(이름|성명|학생명)$/u;
const clean = value => String(value ?? '').replace(/\r\n?/g, '\n').trim();

export function parseResourceText(text) {
  if (String(text).length > 2000000) throw Error('붙여넣기는 200만 자 이내로 나누어 주세요.');
  const value = String(text);
  let quoted = false, tabs = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '"') { if (quoted && value[i + 1] === '"') i++; else quoted = !quoted; }
    else if (!quoted && /[\r\n]/u.test(value[i])) break;
    else if (!quoted && value[i] === '\t') tabs++;
  }
  return parseCSV(value, tabs ? '\t' : ',', true);
}

function checkedRows(rows) {
  if (!Array.isArray(rows) || rows.length > MAX_CELLS) throw Error('표가 너무 큽니다. 500행씩 나누어 주세요.');
  let cells = 0;
  return rows.map(row => {
    if (!Array.isArray(row) || row.length > 20 || (cells += row.length) > MAX_CELLS) throw Error('표는 20칸, 500행 이내로 나누어 주세요.');
    return row.map(value => {
      const text = clean(value);
      if (text.length > 20000) throw Error('셀 내용은 20000자 이내로 나누어 주세요.');
      return text;
    });
  }).filter(row => row.some(Boolean));
}

function candidatesFor(target, roster) {
  const both = target.match(/^(\d+)\s*[.·번]\s*(\S.*)$/u), number = target.match(/^(\d+)\s*번?$/u);
  if (both) return roster.filter(s => Number(s.no) === Number(both[1]) && s.name === both[2].trim());
  if (number) return roster.filter(s => Number(s.no) === Number(number[1]));
  return roster.filter(s => s.name === target);
}

function inferCellCount(tokens, roster) {
  const numbers = new Set(roster.map(s => Number(s.no)));
  const isNumber = value => /^\d+\s*번?$/u.test(value) && numbers.has(Number(value.replace(/번$/u, '').trim()));
  let best = null;
  for (let columns = 2; columns <= 20; columns++) {
    for (let offset = 0; offset < Math.min(columns * 2, tokens.length); offset++) {
      if (offset && (!tokens.slice(0, offset).some(value => studentHeader.test(value)) || tokens.slice(0, offset).some(value => /^\d+\s*번?$/u.test(value)))) continue;
      if (!isNumber(tokens[offset])) continue;
      let found = 0, sequential = 0, previous = null;
      for (let i = offset; i < tokens.length; i += columns) {
        if (!isNumber(tokens[i])) break;
        const current = Number(tokens[i].replace(/번$/u, '').trim());
        if (previous !== null && current === previous + 1) sequential++;
        previous = current; found++;
      }
      if (found < 2 || sequential < 1 || offset + found * columns !== tokens.length) continue;
      const score = found * 10 + sequential * 5 - offset;
      if (!best || score > best.score) best = {columns, offset, score};
    }
  }
  return best;
}

export function resourceItemLabels(text) {
  const labels = String(text ?? '').split(/[,，]/u).map(clean);
  if (labels.length > 19 || labels.some(label => label.length > 80)) throw Error('항목 이름은 19개까지, 각각 80자 이내로 적어 주세요.');
  return labels;
}

// 원본 표와 조정 값을 분리해 두어 칸 수를 바꿔도 원래 셀 값을 잃지 않는다.
export function prepareResourceImport(source, roster, options = {}) {
  let rows = checkedRows(source);
  if (!rows.length) return {matches: [], columns: 2, nameColumn: false, labels: [], headerRows: 0, restored: false, uncertain: false};
  const flattened = rows.length > 1 && rows.every(row => row.length === 1);
  const inferred = flattened ? inferCellCount(rows.map(row => row[0]), roster) : null;
  const requested = options.columns === undefined ? 0 : Number(options.columns);
  if (options.columns !== undefined && (!Number.isInteger(requested) || requested < 2 || requested > 20)) throw Error('한 줄당 칸 수는 2~20으로 골라 주세요.');
  const columns = requested || inferred?.columns || Math.max(2, ...rows.map(row => row.length));
  let restored = false, uncertain = false;
  if (flattened) {
    const tokens = rows.map(row => row[0]);
    // 머리글도 한 셀씩 줄바꿈된 경우, 찾은 첫 학생 앞부분을 한 머리글 행으로 보존한다.
    const offset = inferred?.offset || 0;
    const prefix = offset ? [tokens.slice(0, offset)] : [];
    rows = [...prefix];
    for (let i = offset; i < tokens.length; i += columns) rows.push(tokens.slice(i, i + columns));
    restored = true; uncertain = !requested && !inferred;
  }
  let headerRows = 0;
  if (options.headerRows !== undefined && options.headerRows !== 'auto') {
    headerRows = Number(options.headerRows);
    if (!Number.isInteger(headerRows) || headerRows < 0 || headerRows > 10) throw Error('머리글은 0~10줄로 골라 주세요.');
  } else {
    const firstData = rows.findIndex(row => candidatesFor(row[0], roster).length);
    if (firstData > 0 && firstData <= 10 && rows.slice(0, firstData).some(row => row.some(cell => studentHeader.test(cell)))) headerRows = firstData;
    else if (rows[0]?.some(cell => studentHeader.test(cell))) headerRows = 1;
  }
  const headers = rows.slice(0, headerRows), data = rows.slice(headerRows);
  if (data.length > 500) throw Error('한 번에 500행까지 배부할 수 있습니다.');
  const automaticName = headers.some(row => nameHeader.test(row[1] || '')) ||
    data.some(row => candidatesFor(row[0], roster).some(s => s.name === row[1]));
  const nameColumn = options.nameColumn === 'yes' || (options.nameColumn !== 'no' && automaticName);
  const start = nameColumn ? 2 : 1;
  const detectedLabels = Array.from({length: Math.max(0, columns - start)}, (_, i) => {
    const column = i + start;
    return headers.map(row => row[column]).filter(Boolean).at(-1) || '';
  });
  const labels = options.labels === undefined ? detectedLabels : resourceItemLabels(options.labels);
  const seen = new Set();
  const matches = data.map((row, index) => {
    const target = row[0] || '', candidates = candidatesFor(target, roster);
    const values = row.slice(start), multiple = Math.max(values.length, columns - start) > 1;
    const body = values.map((value, i) => {
      if (!value) return '';
      const label = labels[i] || (multiple ? `항목 ${i + 1}` : '');
      // 단일 내용 열은 예전 붙여넣기 계약을 유지한다. 여러 열만 항목 이름을 붙인다.
      return multiple || (options.labels !== undefined && label) ? `${label}: ${value}` : value;
    }).filter(Boolean).join('\n');
    const error = !target ? '학생 표시 없음' : candidates.length > 1 ? '동명이인 · 번호로 구분' : !candidates.length ? '명단과 맞지 않음' :
      nameColumn && row[1] !== candidates[0].name ? '번호와 이름이 맞지 않음' :
      seen.has(candidates[0].id) ? '같은 학생 중복' : row.length < columns ? '칸 수 부족 · 원본 확인' : row.length > columns ? '칸 수 초과 · 원본 확인' :
      !body.trim() ? '내용 없음' : body.length > 20000 ? '내용 20000자 초과' : '';
    const student = error ? null : candidates[0];
    if (student) seen.add(student.id);
    return {line: index + 1, target, body, studentId: student?.id || null, studentName: student ? `${student.no}. ${student.name}` : '', error};
  });
  return {matches, columns, nameColumn, labels: detectedLabels, headerRows, restored, uncertain};
}

export function matchResourceRows(rows, roster, options) {
  return prepareResourceImport(rows, roster, options).matches;
}

export function resourceCopyLines(body) {
  return String(body ?? '').replace(/\r\n?/g, '\n').split('\n').map(clean).filter(Boolean).map((text, index) => {
    const split = /^[a-z][a-z\d+.-]*:\/\//iu.test(text) ? null : text.match(/^([^:：\n]{1,80})[:：]\s*(.+)$/u);
    return {text, label: split?.[1].trim() || `${index + 1}번째 줄`, value: split?.[2].trim() || text};
  });
}
