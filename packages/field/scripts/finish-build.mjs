import { readFile,writeFile,readdir,stat } from 'node:fs/promises';
import { brotliCompressSync,gzipSync } from 'node:zlib';
import { resolve,relative,join,extname } from 'node:path';
const root=resolve(import.meta.dirname,'..');const dist=join(root,'dist');
async function files(dir){const entries=await readdir(dir,{withFileTypes:true});return (await Promise.all(entries.map(entry=>entry.isDirectory()?files(join(dir,entry.name)):join(dir,entry.name)))).flat();}
const paths=(await files(dist)).filter(file=>!file.includes('/.vite/')&&!/\.(br|gz)$/.test(file)).sort();
console.log(`Field web app: ${paths.length} files, ${Math.round((await Promise.all(paths.map(file=>stat(file)))).reduce((sum,file)=>sum+file.size,0)/1024)} KB`);

for(const file of paths){if(!['.js','.mjs','.css','.html','.json','.svg','.webmanifest'].includes(extname(file)))continue;const bytes=await readFile(file);if(bytes.length<1024)continue;await Promise.all([writeFile(file+'.br',brotliCompressSync(bytes)),writeFile(file+'.gz',gzipSync(bytes))]);}
