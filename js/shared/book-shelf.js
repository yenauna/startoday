const SPINE_PALETTE=['#d5e7f4','#d9e9dc','#f0dddc','#e3ddf0','#f1e7ce','#d7eae9'];
export function bookShelfHash(book={}) {
  let hash=2166136261;
  for(const char of String(book.isbn||`${book.title||'책'}|${book.authors||''}`))hash=Math.imul(hash^char.codePointAt(0),16777619)>>>0;
  return hash;
}
export function bookSpineAppearance(book) {
  const hash=bookShelfHash(book);
  return {height:128+hash%21,width:34+(hash>>>8)%13,color:SPINE_PALETTE[hash%SPINE_PALETTE.length]};
}
export const bookSpineColor=book=>bookSpineAppearance(book).color;
export const bookShelfMode=value=>value==='cover'?'cover':'spine';
