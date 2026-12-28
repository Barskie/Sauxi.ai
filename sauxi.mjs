#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const base='http://127.0.0.1:'+Number(process.env.AVATAR_STUDIO_PORT||4318);
async function main(){
 const {values:o,positionals:[command]}=parseArgs({allowPositionals:true,options:{
  ...Object.fromEntries(['avatar','model','prompt','url','seconds','out','id'].map(k=>[k,{type:'string'}])),confirm:{type:'boolean'}
 }});
 if(!command||command==='help')return console.log('sauxi start | jobs | gallery | avatars | download --id ID --out FILE | generate --avatar NAME --model seedream55 [--prompt TEXT] | recreate --avatar NAME --url HTTPS_URL [--model wan] [--seconds 5] [--prompt TEXT]  •  add --confirm to spend Siray credits');
 let html=await fetch(base+'/studio').then(r=>r.text()).catch(()=>null);
 if(command==='start'){
  if(!html){
   const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{detached:true,windowsHide:true,stdio:'ignore'});child.unref();
   for(let i=0;i<40&&!html;i++){await new Promise(r=>setTimeout(r,250));html=await fetch(base+'/studio').then(r=>r.text()).catch(()=>null)}
  }
  if(!html?.includes('const studioToken='))throw Error('Could not start workspace. Check port '+base);
  console.log(base+'/studio');return
 }
 const token=html?.match(/const studioToken='([a-f0-9]+)'/)?.[1];
 if(!token)throw Error('Run sauxi start first.');
 async function api(path,body,bytes=false){
  const r=await fetch(base+'/api/'+path,{headers:{'X-Studio-Token':token,'Content-Type':'application/json'},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
  if(!r.ok)throw Error((await r.json()).error);
  return bytes?Buffer.from(await r.arrayBuffer()):r.json()
 }
 const print=x=>console.log(JSON.stringify(x,null,2));
 if(command==='jobs')return print({images:await api('jobs'),videos:await api('video-jobs')});
 if(command==='gallery'||command==='avatars')return print(await api('library/'+(command==='gallery'?'result':'avatar')));
 if(command==='download'&&o.id&&o.out)return writeFile(o.out,await api('library/media/'+o.id,null,true),{flag:'wx'});
 if(!['generate','recreate'].includes(command)||command==='recreate'&&!o.url)throw Error('See sauxi help for commands.');
 const text=o.model==='t2i';
 let a={images:[]};
 if(!text){
  const matches=(await api('library/avatar')).filter(x=>x.id===o.avatar||x.name.toLowerCase()===o.avatar?.toLowerCase());
  if(matches.length!==1)throw Error('Choose a unique saved profile name or ID from sauxi avatars. For Classic profiles, use Edit profile and Save profile in the workspace first.');
  a=await api('library/avatar/'+matches[0].id)
 }else if(!o.prompt||o.url)throw Error('Use generate --model t2i --prompt TEXT without a URL.');
 const ref=o.url?await api('import-media',{url:o.url}):null;
 const video=ref?.data.startsWith('data:video');
 const provider=video?o.model||a.videoModel||'wan':({seedream55:'siray55edit',seedream50:'siray',t2i:'siray55'})[o.model||'seedream55'];
 if(!provider)throw Error('Choose seedream55, seedream50 or t2i.');
 const common={provider,action:'render',requestId:crypto.randomUUID()};
 const traits=[a.traits,a.hair,a.locks?.length?'Maintain '+a.locks.join(', '):''].filter(Boolean).join('. ');
 const prompt=text?o.prompt:[video?'Follow the motion and camera timing of the reference video with the avatar.':ref?'Recreate Image 2 with the identity from Image 1.':'Create a natural editorial portrait of this avatar.',traits,o.prompt].filter(Boolean).join(' ');
 let body;
 if(video){
  const m=(await api('status')).videoOptions[provider];
  if(!m?.sizes)throw Error('Unsupported video model.');
  body={...common,avatar:a.images[0],videoData:ref.data,prompt,identityReferences:provider.startsWith('wan')?a.images.slice(1):[],duration:Number(o.seconds||5),resolution:m.sizes.includes('720p')?'720p':m.sizes[0],aspectRatio:'9:16'}
 }else body={...common,size:'1024x1536',prompt,name:a.name||'',mode:'recreate',checks:[],traits,notes:'',...text?{}:{identity:{data:a.images[0]},reference:ref||{data:a.images[0]},identityExtras:a.images.slice(1).map(data=>({data}))}};
 if(!o.confirm)return print({preview:true,provider,prompt,seconds:body.duration,reference:ref?.name,notice:'Use --confirm to submit one paid job.'});
 print(await api(video?'video-jobs':'jobs',body))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
