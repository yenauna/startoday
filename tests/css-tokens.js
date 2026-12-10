// CSS 토큰을 참조하는 기존 시각 계약 테스트도 실제 기본 팔레트 값을 검사한다.
export function rootTokens(...sources) {
 const tokens=new Map();
 for(const source of sources)for(const block of source.matchAll(/:root(?:\s*,\s*\.startoday)?\s*\{([^{}]*)\}/g))for(const entry of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))tokens.set(entry[1],entry[2].trim());
 return tokens;
}
export function resolveTokens(value,tokens,stack=[]) {
 return value.replace(/var\((--[\w-]+)(?:\s*,\s*([^()]*))?\)/g,(original,key,fallback)=>{
  if(stack.includes(key))throw Error('Cyclic CSS token: '+[...stack,key].join(' → '));
  const found=tokens.get(key)??fallback;
  return found===undefined?original:resolveTokens(found,tokens,[...stack,key]);
 });
}
