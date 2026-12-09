const SPINE_PALETTES=[['#d5e7f4','#b8ccd9','#a4afb5'],['#d9e9dc','#b8cebf','#dbc7a2'],['#f0dddc','#d6bfc7','#bcaca5'],['#e3ddf0','#c4bfd7','#c5b79d'],['#f1e7ce','#d6c69f','#b1c7c0'],['#d7eae9','#aecbcd','#d8c3ad']];
export function bookShelfHash(book={}) {
  let hash=2166136261;
  for(const char of String(book.isbn||`${book.title||'책'}|${book.authors||''}`))hash=Math.imul(hash^char.codePointAt(0),16777619)>>>0;
  return hash;
}
export function normalizeBookPalette(value) {
  return Array.isArray(value)&&value.length>=2&&value.length<=3&&value.every(color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color))?[...value.map(color=>color.toLowerCase())]:null;
}
const channels=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
const mix=(color,other,amount)=>'#'+channels(color).map((v,i)=>Math.round(v*(1-amount)+channels(other)[i]*amount).toString(16).padStart(2,'0')).join('');
export function bookColorLuminance(color) {
  return channels(color).map(v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
}
export function bookColorContrast(a,b) {
  const x=bookColorLuminance(a),y=bookColorLuminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
export function bookSpineInk(color) {
  return bookColorContrast(color,'#1c252b')>=bookColorContrast(color,'#ffffff')?'#1c252b':'#ffffff';
}
const shortText=(value,max)=>{const chars=Array.from(String(value||'').normalize('NFC'));return chars.length>max?chars.slice(0,max-1).join('')+'…':chars.join('');};
export function bookSpineAppearance(book,palette=book.palette) {
  const hash=bookShelfHash(book),colors=normalizeBookPalette(palette)||SPINE_PALETTES[hash%SPINE_PALETTES.length];
  let color=mix(colors[0],'#fcfaf6',.12),ink=bookSpineInk(color);
  // 가장자리의 얇은 음영 위에서도 본문 대비가 4.5:1 아래로 떨어지지 않게 여유를 둔다.
  for(let i=0;i<4&&bookColorContrast(color,ink)<5.3;i++){color=mix(color,'#fcfaf6',.14);ink=bookSpineInk(color);}
  const height=128+hash%21,capacity=Math.floor((height-32)/13),columns=Array.from(book.title||'').length>capacity?2:1;
  return {height,width:columns===2?48:34+(hash>>>8)%13,color,secondary:mix(colors[1],'#fcfaf6',.12),accent:colors[2]||colors[1],ink,columns,title:shortText(book.title,capacity*columns),author:shortText(book.authors,Math.floor((height-32)/11))};
}
export const bookSpineColor=book=>bookSpineAppearance(book).color;
export const bookShelfMode=value=>value==='cover'?'cover':'spine';
