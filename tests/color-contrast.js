export function rgba(value){
 if(value.startsWith('#'))return [1,3,5].map(i=>parseInt(value.slice(i,i+2),16)).concat(1);
 const numbers=value.match(/[\d.]+/g)?.map(Number);if(!numbers||numbers.length<3)throw Error('Unsupported color: '+value);
 return [...numbers.slice(0,3),numbers[3]??1];
}
export function composite(foreground,background=[255,255,255,1]){
 const alpha=foreground[3]??1;return foreground.slice(0,3).map((value,i)=>value*alpha+background[i]*(1-alpha)).concat(1);
}
export function luminance(color){
 return color.slice(0,3).map(value=>{value/=255;return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;}).reduce((sum,value,i)=>sum+value*[.2126,.7152,.0722][i],0);
}
export function contrast(first,second){const values=[luminance(first),luminance(second)].sort((a,b)=>a-b);return (values[1]+.05)/(values[0]+.05);}
