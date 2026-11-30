import {build} from 'esbuild';
import {mkdir,rm,cp,readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const root=process.cwd(),out=path.join(root,'dist');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const name of ['assets','vendor','config.js','manifest.json'])await cp(path.join(root,name),path.join(out,name),{recursive:true});
const result=await build({entryPoints:{app:'js/site-entry.js'},outdir:'dist/static',bundle:true,splitting:true,format:'esm',minify:true,target:'es2022',entryNames:'[name]-[hash]',chunkNames:'chunks/[name]-[hash]',assetNames:'media/[name]-[hash]',loader:{'.png':'file','.jpg':'file','.webp':'file','.svg':'file','.woff2':'file','.woff':'file'},metafile:true,logLevel:'warning'});
const entry=Object.entries(result.metafile.outputs).find(([,v])=>v.entryPoint==='js/site-entry.js'&&v.cssBundle);
if(!entry)throw Error('배포 진입 파일을 찾지 못했습니다.');
let html=await readFile('index.html','utf8');html=html.replace(/<link rel="stylesheet" href="[^"]+">/g,'');html=html.replace('</head>',`<link rel="stylesheet" href="${entry[1].cssBundle.replace('dist/','')}"></head>`).replace('src="js/app.js"',`src="${entry[0].replace('dist/','')}"`);await writeFile(path.join(out,'index.html'),html);
async function files(dir){const result=[];for(const ent of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,ent.name);result.push(...ent.isDirectory()?await files(p):[p]);}return result;}
const assets=(await files(out)).map(p=>path.relative(out,p).split(path.sep).join('/')).filter(p=>p!=='config.js'&&/^(?:static|vendor|assets)\//.test(p)&&/\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico)$/.test(p)).sort();
const hash=createHash('sha256');for(const p of assets){hash.update(p);hash.update(await readFile(path.join(out,p)));}hash.update(await readFile('sw.js'));hash.update(html);const version=hash.digest('hex').slice(0,16);
let worker=await readFile('sw.js','utf8');worker=worker.replace(/const CACHE_VERSION=.*?;/,`const CACHE_VERSION='startoday-static-${version}';`).replace(/const STATIC_PATHS=new Set\(.*?\);/,`const STATIC_PATHS=new Set(${JSON.stringify(assets)});`);await writeFile(path.join(out,'sw.js'),worker);
await writeFile(path.join(out,'build-meta.json'),JSON.stringify({version,outputs:result.metafile.outputs},null,2));
console.log(`Static site built: ${version}; ${Object.keys(result.metafile.outputs).length} bundled outputs`);
