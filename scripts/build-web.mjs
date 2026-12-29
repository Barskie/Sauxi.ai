import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFile(join(root,name),'utf8');
export async function build(out,origin){
 if(!origin||!/^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/.test(origin)||new URL(origin).origin!==origin)throw Error('Set SAUXI_API_ORIGIN to the public HTTPS worker origin without path, credentials or trailing slash.');
 await mkdir(out,{recursive:true});
 const hash=createHash('sha256');
 async function put(name,data){
  if(name.endsWith('.js'))new Script(data,{filename:name});
  hash.update(data);
  await writeFile(join(out,name),data)
 }
 for(const name of ['icon-180.png','icon-192.png','icon-512.png','manifest.webmanifest','mobile.css','offline.html','draft.js'])await put(name,await readFile(join(root,'pwa',name),name.endsWith('.png')?undefined:'utf8'));
 const head='<meta name="theme-color" content="#14131b"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><link rel="icon" href="/icon-192.png"><link rel="stylesheet" href="/mobile.css">';
 for(const [name,file] of [['index','studio.html'],['classic','Avatar Studio.html'],['video','Video Studio.html']]){
  const source=(await read(file)).replace('initial-scale=1','initial-scale=1,viewport-fit=cover').replace('</style>','</style>'+head)
   .replaceAll('href="/"','href="/classic"').replaceAll('http://127.0.0.1:4318/video','/video')
   .replaceAll("location.href='/'","location.href='/classic'").replaceAll('Local workspace','Private workspace')
   .replaceAll('LOCAL WORKSPACE','PRIVATE WORKSPACE').replaceAll('local library','private library').replaceAll('local server','studio server');
  const script=source.match(/<script>([\s\S]*?)<\/script>/);
  if(!script)throw Error('No app script in '+file);
  const code=script[1].replaceAll("fetch('/api/","studioRequest('/api/").replaceAll("fetch('/health'","studioRequest('/health'").replaceAll('__STUDIO_TOKEN__','');
  if(!code.includes('studioRequest('))throw Error('Missing worker interface');
  await put(name+'.js',code);
  await put('unlock-'+name+'.js',(await read('pwa/unlock.js')).replace('__API_ORIGIN__',origin).replace('__APP_SCRIPT__','/'+name+'.js'));
  await put(name+'.html',source.replace(script[0],'<script defer src="/unlock-'+name+'.js"></script>'))
 }
 const version=hash.digest('hex').slice(0,16);
 await writeFile(join(out,'sw.js'),(await read('pwa/sw.js')).replace('BUILD_ID',version));
 console.log('Sauxi PWA built · '+version);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const origin=process.env.SAUXI_API_ORIGIN||(process.env.VERCEL_ENV==='preview'?'https://preview.invalid':undefined);
 if(!origin&&!process.env.VERCEL)console.warn('Local build only. Set SAUXI_API_ORIGIN before deployment.');
 await build(join(root,'web-dist'),origin||(process.env.VERCEL?undefined:'https://worker.example.invalid'))
}
