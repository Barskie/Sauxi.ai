import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {finalVideoPrompt} from '../video.mjs';

test('approved still, profile, reviewed motion and audio stay with the right video',async()=>{
 const html=await readFile(new URL('../studio.html',import.meta.url),'utf8');
 const controls=new Map();
 function element(){
  return {children:[],value:'',append(...items){this.children.push(...items)},
   prepend(item){this.children.unshift(item)},replaceChildren(...items){this.children=items},
   querySelectorAll(){return []},scrollIntoView(){},classList:{toggle(){}}}
 }
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))controls.set(id,element());
 const get=id=>controls.get(id);
 const jobs=[],mixes=[];
 let allow=true;
 const ctx=vm.createContext({URL:{createObjectURL:()=>''},localStorage:{getItem:()=>null},
  document:{getElementById:get,createElement:element,querySelector:element},
  confirm:()=>allow,record:body=>jobs.push(body),mix:body=>mixes.push(body)});
 const script=html.split('<script>')[1].split('</script>')[0];
 const run=s=>vm.runInContext(s,ctx);
 run(script.slice(0,script.lastIndexOf('init().catch')));
 run(`
  submit=async(path,body)=>{record(body);return {id:'fixture'}};
  api=async(path,body)=>{if(path==='library/audio')mix(body);return {type:'video/mp4'}};
  download=()=>{};
  models={wan:{label:'Wan'}};
  images=['main','angle'];clipData='dance';$('traits').value='green eyes';
  $('vm').value='wan';$('duration').value='5';$('review').value='Turn left on beat three';$('keepScene').checked=true;
  approve('gallery')
 `);
 get('directPrompt').value='Hold the opening pose.';
 await get('render').onclick();
 assert.equal(jobs[0].videoData,'dance');
 assert.ok(jobs[0].prompt.startsWith('Hold the opening pose.'));
 assert.equal(jobs[0].avatar,'gallery');
 assert.equal(jobs[0].identityReferences.length,0);
 assert.doesNotMatch(jobs[0].prompt,/green eyes/);
 assert.match(finalVideoPrompt(jobs[0]),/Turn left on beat three/);
 assert.match(jobs[0].prompt,/exact outfit from the reference video/);
 assert.match(jobs[0].prompt,/background, lighting, furniture and props unchanged/);
 get('wardrobe').value='color';
 get('garments').value='full-length leggings';
 assert.throws(()=>run('motionPrompt(false)'),/clothing colors/);
 get('palette').value='deep red and forest green';
 run("clipData='other';approve('matched',true)");
 const download=get('outputs').children[0].children.find(n=>n.textContent==='Download with source audio');
 await download.onclick();
 assert.equal(mixes[0].videoData,'dance');
 await get('render').onclick();
 assert.deepEqual([...jobs[1].identityReferences],['main','angle']);
 assert.equal(jobs[1].avatar,'matched');
 assert.match(jobs[1].prompt,/green eyes/);
 assert.match(jobs[1].prompt,/full-length leggings/);
 assert.match(jobs[1].prompt,/only fabric colors to deep red and forest green/);
 assert.match(jobs[1].prompt,/Add no objects/);
 assert.match(finalVideoPrompt(jobs[1]),/Turn left on beat three/);
 allow=false;
 await get('render').onclick();
 assert.equal(jobs.length,2);
 allow=true;
 get('manualPrompt').checked=true;
 get('directPrompt').value='Turn once.';
 await get('render').onclick();
 assert.equal(jobs[2].prompt,'Turn once.');
 assert.equal(jobs[2].reviewNotes,'Turn left on beat three');
 for(const style of ['anime','cartoon','toon3']){
  get('art').value=style;
  await get('render').onclick();
  assert.match(jobs.at(-1).prompt,/anime|cartoon/);
 }
 run("refs=[{image:'first'},{image:'second'}];stillDraft='auto';$('direction').value=stillDraft;pick(1)");
 assert.equal(get('direction').value,'');
 run("$('direction').value='manual';pick(0)");
 assert.equal(get('direction').value,'manual')
});

test('Generate unlocks on acceptance, keeps separate inputs and waits on older servers',async()=>{
 const html=await readFile(new URL('../studio.html',import.meta.url),'utf8');
 const controls=new Map();
 const node=()=>({value:'',children:[],append(...children){this.children.push(...children)},prepend(n){this.children=[n,...this.children.filter(x=>x!==n)]},style:{},querySelectorAll:()=>[]});
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))controls.set(id,node());
 const get=id=>controls.get(id),posts=[],ticks=[];
 let done=false,allowPost;
 const ctx=vm.createContext({URL:{createObjectURL:()=>''},localStorage:{getItem:()=>null},crypto,
  document:{getElementById:get,createElement:node,querySelector:node},confirm:()=>true,
  setTimeout:fn=>ticks.push(fn),mock:async(path,body)=>{
   if(body){
    posts.push(body);
    if(posts.length===1)await new Promise(resolve=>allowPost=resolve);
    if(posts.length===3)throw Object.assign(Error('Two video jobs are already running. Wait for one to finish.'),{status:409});
    return {id:body.requestId}
   }
   if(path==='video-jobs')return posts.map(p=>({id:p.requestId,status:done?'done':'running'}));
   if(path.startsWith('video-file/'))return {type:'video/mp4'};
   return {id:path.split('/')[1]}
  }});
 const run=s=>vm.runInContext(s,ctx);
 run(html.split('<script>')[1].split('init().catch')[0]);
 run("api=mock;models={wan:{label:'Wan'}};images=['main'];clipData='dance';$('vm').value='wan';$('duration').value='5'");
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const button=get('render');
 get('review').value='first';
 const one=button.onclick();await button.onclick();
 assert.equal(posts.length,1);assert.equal(button.disabled,true);
 allowPost();await flush();assert.equal(button.disabled,false);
 get('review').value='second';
 const two=button.onclick();await flush();
 assert.equal(posts[0].reviewNotes,'first');assert.equal(posts[1].reviewNotes,'second');
 assert.notEqual(posts[0].requestId,posts[1].requestId);
 const three=button.onclick();await flush();
 assert.equal(button.disabled,false);assert.match(get('queueLink').textContent,/3 active/);
 ticks.shift()();await flush();assert.equal(posts.length,3);
 done=true;ticks.shift()();await flush();
 assert.equal(posts.length,4);assert.equal(posts[2].requestId,posts[3].requestId);
 ticks.shift()();await Promise.all([one,two,three]);
 assert.equal(get('outputs').children.length,3);assert.equal(get('queueLink').hidden,true)
});

test('rerun confirms, snapshots both media types and assigns new request IDs',async()=>{
 const html=await readFile(new URL('../studio.html',import.meta.url),'utf8');
 const controls=new Map();
 const node=()=>({value:'',children:[],append(...nodes){this.children.push(...nodes)},prepend(){},style:{},querySelectorAll:()=>[]});
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))controls.set(id,node());
 const posted=[],store=new Map();
 let allow=false;
 const ctx=vm.createContext({Blob,atob,crypto,indexedDB:{},localStorage:{getItem:()=>null},
  document:{getElementById:id=>controls.get(id),createElement:node,querySelector:node},
  URL:{createObjectURL:()=>''},confirm:()=>allow,setTimeout:fn=>queueMicrotask(fn),
  storage:async(op,arg,id)=>op==='put'?store.set(id,structuredClone(arg)):op==='get'?store.get(arg):store.delete(arg),
  mock:async(path,body)=>{
   if(body){posted.push({path,body});return {id:body.requestId}}
   if(path==='video-jobs'||path==='jobs')return posted.map(x=>({id:x.body.requestId,status:'done'}));
   if(path.startsWith('video-file/'))return {type:'video/mp4'};
   return {id:path.split('/')[1],image:'data:image/png;base64,aGVsbG8='}
  }});
 const run=s=>vm.runInContext(s,ctx);
 run(html.split('<script>')[1].split('init().catch')[0]);
 run("runStore=storage;api=mock;models={wan:{label:'Wan'}};clipData='new clip';images=['new identity']");
 await run("rememberRun('orig','video-jobs',{requestId:'old',action:'render',provider:'wan',avatar:'original',videoData:'dance',duration:7,resolution:'720p',aspectRatio:'9:16',prompt:'pose',reviewNotes:'turn'})");
 await run("rerun('orig')");
 assert.equal(posted.length,0);
 allow=true;
 await run("Promise.all([rerun('orig'),rerun('orig')])");
 assert.equal(posted.length,1);
 const first=posted[0].body;
 assert.equal(first.videoData,'dance');assert.equal(first.avatar,'original');assert.equal(first.reviewNotes,'turn');
 assert.notEqual(first.requestId,'old');assert.ok(store.has(first.requestId));
 await run("rememberRun('photo','jobs',{action:'render',provider:'siray55edit',identity:{data:'face'},identityExtras:[{data:'side'}],reference:{data:'pose'},size:'1024x1536',prompt:'red'})");
 await run("rerun('photo')");
 assert.equal(posted[1].path,'jobs');assert.equal(posted[1].body.identityExtras[0].data,'side');
 assert.equal(posted[1].body.reference.data,'pose');assert.equal(posted[1].body.prompt,'red');
 assert.notEqual(posted[1].body.requestId,first.requestId);
 await run("forgetRun('photo')");assert.equal(store.has('photo'),false);
 await assert.rejects(run("rerun('missing')"),/no saved references/);
 assert.equal(posted.length,2)
});
