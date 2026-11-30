import {build} from 'esbuild';
const result=await build({entryPoints:['js/app.js'],bundle:true,format:'iife',target:'es2022',write:false,logLevel:'warning'});
process.stdout.write(result.outputFiles[0].text);
