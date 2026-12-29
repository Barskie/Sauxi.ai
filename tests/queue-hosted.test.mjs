import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createWorker} from '../worker.mjs';
import {pinPhoto} from '../image-import.mjs';
const origin='https://studio.example.org';
const clip='https://cdn.example.org/dance.mp4';
const avatar='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=';
const video={provider:'wan',action:'render',videoUrl:clip,prompt:'turn',duration:5,aspectRatio:'9:16',resolution:'720p',avatar};
const image={provider:'siray55',action:'render',prompt:'day',size:'auto'};
async function fixture(t,fetcher,prepare){
 const storage=await mkdtemp(join(tmpdir(),'sauxi-queue-'));
 const secret=randomBytes(32).toString('base64url');
 if(prepare)await prepare(join(storage,'queue'));
 const worker=createWorker({origin,secret,storage,fetcher,videoPollDelay:1,initialSirayKey:'provider-fixture',initialKey:''});
 t.after(async()=>{worker.close();await rm(storage,{recursive:true,force:true})});
 await new Promise(resolve=>worker.listen(0,'127.0.0.1',resolve));
 async function api(path,body){
  const response=await fetch('http://127.0.0.1:'+worker.address().port+'/api/'+path,{method:body?'POST':'GET',headers:{origin,authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(response.ok,true,path+' '+response.status);
  return path.startsWith('video-file/')?response.arrayBuffer():response.json()
 }
 return {api,storage}
}
async function until(fn){
 for(let i=0;i<150;i++){if(await fn())return;await new Promise(r=>setTimeout(r,20))}
 assert.fail('Timed out waiting for queue')
}
test('one hosted FIFO across media, shared tasks survive transient errors without repeated billing',async t=>{
 let release,reads=0;const gate=new Promise(r=>release=r),posts=[];
 const {api,storage}=await fixture(t,async(url,opt)=>{
  if(opt.method==='POST'){
   posts.push(JSON.parse(opt.body).prompt);
   if(posts.length===1)await gate;
   if(posts.length===2)return Response.json({message:'bad image'},{status:400});
   return Response.json({code:200,data:{task_id:'task'+posts.length}})
  }
  if(url===clip)return new Response(Buffer.from('0000ftypmp42'));
  if(!reads++)return new Response('unavailable',{status:502});
  return Response.json({code:200,data:{status:'SUCCESS',outputs:[clip]}})
 });
 const first=await api('video-jobs',video);
 const second=await api('jobs',image);
 const request={...video,requestId:randomUUID(),prompt:'step'};
 const third=await api('video-jobs',request);
 assert.equal((await api('video-jobs',request)).id,third.id);
 assert.equal(second.position,1);assert.equal(third.position,2);
 assert.deepEqual(posts,['turn']);
 const dir=join(storage,'queue');
 for(const name of await readdir(dir))assert.ok(!(await readFile(join(dir,name),'utf8')).includes('provider-fixture'));
 release();
 await until(async()=>!(await readdir(dir)).length);
 assert.deepEqual(posts,['turn','day','step']);
 assert.equal((await api('jobs/'+second.id)).status,'error');
 assert.equal((await api('video-file/'+first.id)).byteLength,12);
 assert.equal((await api('library/result')).length,2)
});
test('restart polls the original Siray task and never submits an ambiguous job again',async t=>{
 let posted=0,polled=0;
 const ids=[randomUUID(),randomUUID(),randomUUID()];
 const {api}=await fixture(t,async(url,opt)=>{
  if(opt.method==='POST'){posted++;return Response.json({code:200,data:{task_id:'new'}})}
  if(url===clip)return new Response(Buffer.from('0000ftypmp42'));
  polled++;return Response.json({code:200,data:{status:'SUCCESS',outputs:[clip]}})
 },async dir=>{
  await mkdir(dir);
  for(const [order,id] of ids.entries()){
   await writeFile(join(dir,id+'.input'),JSON.stringify(video));
   await writeFile(join(dir,id+'.json'),JSON.stringify({kind:'video',order,phase:order===2?'queued':'started',job:{id,action:'render',providerTaskId:order===0?'existing':undefined,createdAt:new Date().toISOString()}}))
  }
 });
 await until(async()=> (await api('library/result')).length===2);
 assert.equal(posted,1);assert.equal(polled,2);
 assert.match((await api('video-jobs/'+ids[1])).error,/No automatic resubmission/)
});
test('Pinterest short photo links use the actual photo and video pins never become thumbnails',async()=>{
 const resolver=async()=>[{address:'93.184.216.34'}];
 let video=false;
 const fetcher=async url=>url.includes('pin.it/')?Response.redirect('https://www.pinterest.com/pin/123/sent/'):url.includes('i.pinimg.com')?new Response(Buffer.from([255,216,255])):new Response('<meta content="https://i.pinimg.com/a.jpg" property="og:image">"is_video":'+video);
 assert.equal((await pinPhoto('https://pin.it/code',{fetcher,resolver})).pinPhoto,true);
 video=true;
 assert.equal(await pinPhoto('https://pin.it/code',{fetcher,resolver}),null)
});
