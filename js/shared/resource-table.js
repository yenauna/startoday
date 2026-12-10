// 표의 병합 셀을 실제 행·열 좌표로 펼친다. 값은 실행 가능한 문서가 아닌 문자열만 받는다.
export function resourceTableRows(source) {
  if (source.length > 510) throw Error('표는 500행 이내로 나누어 주세요.');
  const grid = [];
  let cells = 0;
  for (let rowIndex = 0; rowIndex < source.length; rowIndex++) {
    grid[rowIndex] ||= [];
    for (const cell of source[rowIndex]) {
      if (++cells > 10200) throw Error('표에 셀이 너무 많습니다.');
      const row = cell.row ?? rowIndex;
      let column = cell.column;
      if (column === undefined) { column = 0; while (grid[row]?.[column] !== undefined) column++; }
      const rowSpan = cell.rowSpan ?? 1, colSpan = cell.colSpan ?? 1;
      if (![row, column, rowSpan, colSpan].every(Number.isInteger) || row < 0 || column < 0 || rowSpan < 1 || colSpan < 1 || row + rowSpan > 510 || column + colSpan > 20) throw Error('표는 가로 20칸, 세로 500행 이내로 나누어 주세요.');
      const value = String(cell.text ?? '').replace(/\r\n?/g, '\n').trim();
      if (value.length > 20000) throw Error('셀 내용은 20000자 이내로 나누어 주세요.');
      for (let y = row; y < row + rowSpan; y++) {
        grid[y] ||= [];
        for (let x = column; x < column + colSpan; x++) {
          if (grid[y][x] !== undefined) throw Error('겹쳐 있는 표의 셀을 확인해 주세요.');
          grid[y][x] = value;
        }
      }
    }
  }
  const width = Math.max(0, ...grid.map(row => row?.length || 0));
  return grid.map(row => Array.from({length: width}, (_, i) => row?.[i] ?? '')).filter(row => row.some(Boolean));
}
