// 목록을 거르거나 처리한 뒤에도 보이는 대기 항목을 우선 선택한다.
export const isReviewPending = row => row.status === 'pending' || row.status === 'received';

export function selectedReviewId(rows, selectedId) {
  return rows.find(row => row.id === selectedId)?.id
    ?? rows.find(isReviewPending)?.id ?? rows[0]?.id ?? null;
}

export function nextReviewId(rows, handledId) {
  const index = rows.findIndex(row => row.id === handledId);
  const following = [...rows.slice(index + 1), ...rows.slice(0, Math.max(0, index))];
  return following.find(isReviewPending)?.id ?? null;
}

export function matchesReviewSearch(text, query) {
  const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
  const haystack = normalize(text);
  return normalize(query).split(' ').every(word => haystack.includes(word));
}
