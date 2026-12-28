import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createStudio,validateInput,sirayPayload} from '../server.mjs';
import {library} from '../library.mjs';
import {randomUUID} from 'node:crypto';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=','base64');
const data='data:image/png;base64,'+png.toString('base64');
const input={provider:'siray55',prompt:'Studio portrait',action:'render',size:'auto'};
test('text only and 5.5 editing are distinct',()=>{
 validateInput(input);
 assert.equal(sirayPayload(input,input.prompt).prompt,input.prompt);
 assert.throws(()=>validateInput({...input,prompt:''}));
 const edit=sirayPayload({...input,provider:'siray55edit',identity:{data},reference:{data}},input.prompt);
 assert.match(edit.model,/5\.5-i2i/);
 assert.deepEqual(edit.images,[data,data]);
});
test('profiles, one mocked image submission and gallery after restart',async t=>{
 const storage=await mkdtemp(join(tmpdir(),'sauxi-test-'));
 let count=0,server;
 const fetcher=async(url,opts)=>{
  if(opts.method==='POST'){count++;return Response.json({code:200,data:{task_id:'mock'}})}
  if(url.endsWith('/mock'))return Response.json({code:200,data:{status:'SUCCESS',outputs:['https://example.org/image']}})
  return new Response(png,{headers:{'Content-Type':'image/png'}})
 };
 t.after(async()=>{server?.close();await rm(storage,{force:true,recursive:true})});
 async function start(){
  server=createStudio({storage,fetcher,initialSirayKey:'dummy'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  const html=await (await fetch(url+'/studio')).text();
  const token=html.match(/const studioToken='([a-f0-9]+)'/)[1];
  assert.equal((await fetch(url+'/api/library/avatar')).status,403);
  return async(path,body)=>{
   const r=await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Studio-Token':token},body:body?JSON.stringify(body):undefined});
   assert.ok(r.ok,path+' '+r.status);
   return path.includes('media/')?Buffer.from(await r.arrayBuffer()):r.json()
  }
 }
 let api=await start();
 const a=await api('library/avatar',{name:'Fixture',images:[data],art:'anime'});
 await api('library/preset',{name:'One',prompt:'portrait'});
 const payload={...input,requestId:randomUUID()};
 const {id}=await api('jobs',payload);
 assert.equal((await api('jobs',payload)).id,id);
 for(let i=0;i<80&&!(await api('library/result')).length;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(count,1);
 server.close();api=await start();
 assert.equal((await api('library/avatar/'+a.id)).images[0],data);
 assert.equal((await api('library/avatar/'+a.id)).art,'anime');
 assert.equal((await api('library/preset'))[0].prompt,'portrait');
 assert.deepEqual(await api('library/media/'+id),png);
 await api('library/remove',{kind:'result',id});assert.equal((await api('library/result')).length,0)
});
test('restore audio from synthetic source',async t=>{
 try{execFileSync('ffmpeg',['-version'])}catch{return t.skip('FFmpeg absent')}
 const dir=await mkdtemp(join(tmpdir(),'sauxi-mix-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const src=join(dir,'test.mp4'),id=randomUUID();
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=128x128:d=1','-f','lavfi','-i','sine=duration=1','-c:v','libx264','-c:a','aac',src]);
 const bytes=await readFile(src),lib=library(dir);
 await lib.archive({id,bytes});
 let result;
 await lib.handle('audio',{id,videoData:'data:video/mp4;base64,'+bytes.toString('base64')},null,{writeHead(){},end(b){result=b}});
 assert.ok(result.includes('soun'));assert.ok(result.includes('vide'))
})
