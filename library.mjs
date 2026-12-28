import {mkdir,readFile,readdir,writeFile,rename,rm,mkdtemp} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {videoData} from './video.mjs';

const invalid=message=>Object.assign(new Error(message),{code:400});
const check=id=>{
  if(!/^[a-f0-9-]{36}$/.test(id))throw invalid('Invalid library ID.');
  return id;
};
export function library(root,decode){
  const file=(kind,id)=>join(root,kind+'-'+check(id)+'.json');
  async function put(kind,item){
    await mkdir(root,{recursive:true});
    const target=file(kind,item.id),temp=target+'.'+randomUUID();
    await writeFile(temp,JSON.stringify(item),{mode:0o600});
    await rename(temp,target);
    return item;
  }
  async function list(kind){
    await mkdir(root,{recursive:true});
    const items=[];
    for(const name of await readdir(root)){
      if(name.startsWith(kind+'-')&&name.endsWith('.json')){
        const item=JSON.parse(await readFile(join(root,name),'utf8'));
        if(kind==='avatar'){items.push({id:item.id,name:item.name});continue}
        items.push(item);
      }
    }
    return items.sort((a,b)=>b.createdAt?.localeCompare(a.createdAt)||a.name.localeCompare(b.name));
  }
  const media=id=>join(root,check(id)+'.bin');
  async function archive(job){
    if(!job.bytes&&!job.image)return;
    try{
      await mkdir(root,{recursive:true});
      const bytes=job.bytes||Buffer.from(job.image.split(',')[1],'base64');
      const type=job.bytes?'video/mp4':job.image.slice(5,job.image.indexOf(';'));
      await writeFile(media(job.id),bytes,{mode:0o600});
      await put('result',{id:job.id,type,model:job.model,name:job.name||'Video',prompt:job.prompt,createdAt:job.createdAt});
    }catch{job.archiveError='Could not save to Gallery. Download the live result before restarting.';job.stage=job.archiveError}
  }
  async function restore({id,videoData:source}){
    const original=videoData(source);
    const result=JSON.parse(await readFile(file('result',id),'utf8'));
    if(result.type!=='video/mp4')throw invalid('Choose a generated video.');
    const dir=await mkdtemp(join(root,'mix-'));
    try{
      const input=join(dir,'original.mp4'),output=join(dir,'mixed.mp4');
      await writeFile(input,original);
      await promisify(execFile)('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file','-f','mov','-i',media(id),'-protocol_whitelist','file','-f','mov','-i',input,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-af','apad','-shortest',output],{timeout:90000,windowsHide:true});
      return await readFile(output);
    }catch{throw invalid('Could not mix audio. Check that FFmpeg is installed and the original clip has sound.')}
    finally{await rm(dir,{recursive:true,force:true})}
  }
  return {archive,async handle(route,body,send,res){
    const binary=(bytes,type)=>{res.writeHead(200,{'Content-Type':type});res.end(bytes)};
    const [kind,id]=route.split('/');
    if(!body){
      if(kind==='media'){
        const item=JSON.parse(await readFile(file('result',id),'utf8'));
        return binary(await readFile(media(id)),item.type);
      }
      if(['avatar','preset','result'].includes(kind))return send(200,id?JSON.parse(await readFile(file(kind,id),'utf8')):await list(kind));
    }else{
      if(kind==='audio')return binary(await restore(body),'video/mp4');
      if(kind==='remove'&&['avatar','preset','result'].includes(body.kind)){
        await rm(file(body.kind,body.id));
        if(body.kind==='result')await rm(media(body.id),{force:true});
        return send(200,{ok:true});
      }
      if(['avatar','preset'].includes(kind)){
        const name=String(body.name||'').trim().slice(0,100);
        if(!name)throw invalid('Enter a name first.');
        const item={name,id:body.id?check(body.id):randomUUID(),createdAt:new Date().toISOString()};
        if(kind==='avatar'){
          const {images,traits,hair,imageModel,videoModel,locks}=body;
          if(!Array.isArray(images)||!images.length||images.length>9)throw invalid('Choose one primary and up to eight extra views.');
          images.forEach(data=>decode({data}));
          const art=['anime','cartoon','toon3'].includes(body.art)?body.art:'';
          Object.assign(item,{images,traits,hair,imageModel,videoModel,locks,art});
        }else{
          if(!body.prompt?.trim())throw invalid('Enter a prompt.');
          item.prompt=body.prompt;
        }
        return send(200,await put(kind,item));
      }
    }
    throw invalid('Unknown library request.');
  }};
}
