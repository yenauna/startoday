import {build} from 'esbuild';
import {writeFile,readFile} from 'node:fs/promises';
const result=await build({stdin:{contents:"export {unzipSync} from 'fflate';",resolveDir:process.cwd(),sourcefile:'resource-zip-entry.js'},bundle:true,format:'esm',target:'es2022',minify:true,write:false,legalComments:'inline'});
await writeFile('vendor/resource-zip-0.8.2.js',result.outputFiles[0].text);
await writeFile('vendor/resource-zip-LICENSE.txt',await readFile('node_modules/fflate/LICENSE','utf8'));
console.log('Spreadsheet reader bundled locally.');
