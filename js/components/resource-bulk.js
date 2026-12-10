import * as C from '../core.js';
import {btn, esc, opts, toast, $} from '../shared/ui.js';
import {parseResourceText, prepareResourceImport} from '../shared/resource-import.js';
import {readResourceHtml} from '../shared/resource-html.js';
import '../shared/elastic-control.js';

function options(m) { return m.importOptions ||= {}; }
function source(m) { return m.tables?.[m.tableIndex || 0]?.rows || parseResourceText(m.paste); }
function tsv(rows) { return rows.map(row => row.map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join('\t')).join('\n'); }
function calculate(m, roster) {
  const analysis = prepareResourceImport(source(m), roster, options(m));
  m.analysis = analysis; m.rows = analysis.matches; m.error = '';
}
function previewMarkup(m) {
  if (!m.rows.length) return '<p class="muted">내용을 붙여 넣거나 파일을 고른 뒤 명단을 확인해 주세요.</p>';
  const note = m.analysis?.uncertain ? '줄바꿈만 있는 표입니다. 한 줄당 칸 수를 직접 확인해 주세요.' : m.analysis?.restored ? `줄바꿈을 모아 한 학생당 ${m.analysis.columns}칸으로 복원했습니다. 배부할 내용을 확인해 주세요.` : '';
  return `${note ? `<p class="resource-import-note" role="status">${esc(note)}</p>` : ''}<p role="status">맞춘 학생 ${m.rows.filter(row => !row.error).length}명 · 확인할 행 ${m.rows.filter(row => row.error).length}개</p><div class="table-wrap"><table class="resource-preview"><thead><tr><th>입력한 학생</th><th>명단 확인</th><th>배부할 내용</th></tr></thead><tbody>${m.rows.map(row => `<tr class="${row.error ? 'is-unmatched' : ''}"><td>${esc(row.target || '(비어 있음)')}</td><td>${esc(row.error || row.studentName)}</td><td>${esc(row.body)}</td></tr>`).join('')}</tbody></table></div>`;
}
function controls(m) {
  const o = options(m), a = m.analysis;
  const count = o.columns || a?.columns || 2;
  return `<div class="resource-import-controls">${m.tables?.length > 1 ? `<label>가져올 표<select id="resource-table-choice">${opts(m.tables.map((table, index) => [String(index), `${table.name} · ${table.rows.length}줄`]), String(m.tableIndex || 0))}</select></label>` : ''}<label for="resource-columns">한 줄당 칸 수<span class="elastic-stepper" data-elastic-stepper><button type="button" data-step="-1" class="icon-button" aria-label="한 줄당 칸 수 줄이기">−</button><input id="resource-columns" type="number" min="2" max="20" step="1" value="${count}" inputmode="numeric"><button type="button" data-step="1" class="icon-button" aria-label="한 줄당 칸 수 늘리기">+</button></span></label><label>두 번째 칸이 이름인가요?<select id="resource-name-column">${opts([['auto','자동 확인'],['yes','이름 · 배부 내용에서 제외'],['no','배부할 내용']], o.nameColumn || 'auto')}</select></label><label>맨 위 머리글<select id="resource-header-rows">${opts([['auto','자동 확인'], ...Array.from({length: 11}, (_, i) => [String(i), i ? `${i}줄 제외` : '없음'])], String(o.headerRows ?? 'auto'))}</select></label><label class="resource-item-labels" for="resource-item-labels">항목 이름 <span class="muted">쉼표로 구분 · 비워 두면 표의 머리글 사용</span><input id="resource-item-labels" maxlength="1539" value="${esc(o.labels || '')}" placeholder="${esc(a?.labels?.filter(Boolean).join(', ') || '예: 회장, 부회장(남), 부회장(여)')}"></label></div><p class="muted resource-import-summary">첫 칸은 번호 또는 이름입니다.${a?.nameColumn ? ' 두 번째 이름 칸은 명단 확인에만 쓰며 배부하지 않습니다.' : ''} 이름과 인증번호가 맞는지 미리보기에서 꼭 확인해 주세요.</p>`;
}
function refresh(m, roster) {
  m.batchId = C.uid();
  try { calculate(m, roster); } catch (error) { m.rows = []; m.analysis = null; m.error = error.message; }
  const preview = $('#resource-import-preview'), error = $('#resource-import-error');
  if (preview) preview.innerHTML = previewMarkup(m);
  if (error) error.textContent = m.error;
  const columns = $('#resource-columns');
  if (columns && !options(m).columns && m.analysis) columns.value = String(m.analysis.columns);
  const names = $('#resource-item-labels');
  if (names) names.placeholder = m.analysis?.labels?.filter(Boolean).join(', ') || '예: 회장, 부회장(남), 부회장(여)';
  const summary = $('.resource-import-summary');
  if (summary) summary.textContent = `첫 칸은 번호 또는 이름입니다.${m.analysis?.nameColumn ? ' 두 번째 이름 칸은 명단 확인에만 쓰며 배부하지 않습니다.' : ''} 이름과 인증번호가 맞는지 미리보기에서 꼭 확인해 주세요.`;
}
function acceptTables(m, tables, roster) {
  m.tables = tables; m.tableIndex = 0; m.importOptions = {};
  m.paste = tsv(tables[0].rows); m.batchId = C.uid(); calculate(m, roster);
}

export function bulkView(m, act, roster, render) {
  return `<details class="resource-bulk" ${m.paste || m.rows.length ? 'open' : ''}><summary>학생별 자료 한꺼번에 배부</summary><p class="muted" id="resource-import-hint">표를 그대로 붙여 넣거나 HWPX·CSV·XLSX 파일을 고르세요. 첫 칸의 번호 또는 이름으로 명단을 맞춥니다. 줄바꿈으로 흩어진 표는 칸 수를 조절해 복원할 수 있습니다. 최대 500행·20칸입니다.</p><label for="resource-batch-title">배부 제목<input id="resource-batch-title" maxlength="100" value="${esc(m.title)}" placeholder="예: 전교 임원 투표 인증번호"></label><label for="resource-paste">학생별 내용<textarea id="resource-paste" rows="5" maxlength="2000000" aria-describedby="resource-import-hint" placeholder="번호&#9;회장&#9;부회장&#10;1&#9;889085&#9;383218">${esc(m.paste)}</textarea></label><div class="row">${btn('명단 맞춰 보기', () => { m.paste = $('#resource-paste').value; refresh(m, roster); render(); })}${btn('HWPX/CSV/XLSX 파일 고르기', () => $('#resource-file').click())}${btn('자동으로 다시 맞추기', () => { m.importOptions = {}; refresh(m, roster); render(); })}<input hidden type="file" id="resource-file" accept=".hwpx,.csv,.xlsx"><span class="muted">5MB 이내 · XLSX는 첫 시트</span></div>${controls(m)}<p id="resource-import-error" class="resource-error" role="status">${esc(m.error)}</p><div id="resource-import-preview">${previewMarkup(m)}</div>${btn('확인한 학생에게 모두 배부', async () => {
    m.title = $('#resource-batch-title').value;
    if (m.error || !m.rows.length) throw Error(m.error || '명단 맞춰 보기로 배부할 내용을 먼저 확인해 주세요.');
    // 보이는 미리보기와 저장 재료를 같은 원본·설정에서 다시 계산한다.
    calculate(m, roster);
    if (m.analysis.uncertain) throw Error('한 줄당 칸 수를 직접 정한 뒤 미리보기를 확인해 주세요.');
    if (!m.rows.length || m.rows.some(row => row.error)) throw Error('명단이 맞지 않거나 중복된 행을 먼저 고쳐 주세요.');
    C.resourceContent({title: m.title, body: m.rows[0].body, links: []});
    await act('distribute', {batchId: m.batchId, title: m.title, rows: m.rows.map(row => ({studentId: row.studentId, body: row.body}))});
    Object.assign(m, {rows: [], paste: '', title: '', tables: [], analysis: null, importOptions: {}, batchId: C.uid()});
    render(); toast('학생별 자료를 배부했습니다.');
  }, 'primary')}</details>`;
}

export function resourceImportInput(field, context) {
  const {m, roster} = context;
  if (field.id === 'resource-paste') {
    m.paste = field.value; m.tables = []; m.importOptions = {}; m.rows = []; m.analysis = null; m.error = '';
    m.importToken = (m.importToken || 0) + 1;
    $('#resource-import-preview').innerHTML = previewMarkup(m);
    $('#resource-import-error').textContent = '';
  }
  if (field.id === 'resource-item-labels') {
    if (field.value.trim()) options(m).labels = field.value; else delete options(m).labels;
    refresh(m, roster);
  }
}
export function resourceImportChange(field, context) {
  const {m, roster, render} = context;
  if (field.id === 'resource-columns') { options(m).columns = Number(field.value); refresh(m, roster); }
  if (field.id === 'resource-name-column') { options(m).nameColumn = field.value; refresh(m, roster); }
  if (field.id === 'resource-header-rows') { options(m).headerRows = field.value; refresh(m, roster); }
  if (field.id === 'resource-table-choice') {
    m.tableIndex = Number(field.value); m.importOptions = {}; m.paste = tsv(source(m)); refresh(m, roster); render();
  }
}
export function resourceImportPaste(event, context) {
  if (event.target.id !== 'resource-paste') return;
  const html = event.clipboardData?.getData('text/html');
  if (!html || !/<table\b/iu.test(html)) return;
  const {m, roster, render} = context;
  try {
    const tables = readResourceHtml(html);
    if (!tables.length) return;
    event.preventDefault(); m.importToken = (m.importToken || 0) + 1;
    acceptTables(m, tables, roster); render();
  } catch (error) {
    event.preventDefault(); m.importToken = (m.importToken || 0) + 1; m.error = error.message; m.rows = []; render();
  }
}
export async function loadResourceFile(field, context, isCurrent) {
  const chosen = field.files[0]; if (!chosen) return;
  const {m, roster, render} = context, token = m.importToken = (m.importToken || 0) + 1;
  const current = () => isCurrent() && m.importToken === token && m.section === 'personal';
  try {
    if (chosen.size > 5 * 1024 * 1024) throw Error('파일은 5MB 이내로 올려 주세요.');
    let tables;
    const bytes = new Uint8Array(await chosen.arrayBuffer());
    if (/\.xlsx$/iu.test(chosen.name)) {
      const {readResourceXlsx} = await import('../shared/resource-sheet.js');
      tables = [{name: '첫 시트', rows: readResourceXlsx(bytes)}];
    } else if (/\.hwpx$/iu.test(chosen.name)) {
      const {readResourceHwpx} = await import('../shared/resource-hwpx.js');
      tables = readResourceHwpx(bytes);
    } else if (/\.csv$/iu.test(chosen.name)) {
      let text; try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch { text = new TextDecoder('euc-kr').decode(bytes); }
      tables = [{name: 'CSV 표', rows: parseResourceText(text)}];
    } else throw Error('HWPX, CSV 또는 XLSX 파일을 골라 주세요.');
    if (!current()) return;
    acceptTables(m, tables, roster); render();
  } catch (error) { if (current()) { m.error = error.message; m.rows = []; render(); } }
}
