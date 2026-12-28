import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from '../scripts/build-web.mjs';
import {createWorker} from '../worker.mjs';
const origin='https://studio.example.org';
test('worker requires a private token, allows preflight and never serves local UI',async t=>{
 const storage=await mkdtemp(join(tmpdir(),'sauxi-prod-'));
 const secret=randomBytes(32).toString('base64url');
 assert.throws(()=>createWorker({origin,storage,secret:'short'}));
 const worker=createWorker({origin,storage,secret,initialKey:'',initialSirayKey:''});
 t.after(async()=>{worker.close();await rm(storage,{recursive:true,force:true})});
 await new Promise(r=>worker.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+worker.address().port;
 const headers={origin,authorization:'Bearer '+secret};
 const status=url+'/api/status';
 assert.equal((await fetch(status,{headers:{origin}})).status,403);
 assert.equal((await fetch(status,{headers:{...headers,origin:'https://other.example.org'}})).status,403);
 const pre=await fetch(status,{method:'OPTIONS',headers:{origin}});
 assert.equal(pre.status,204);
 assert.equal(pre.headers.get('Access-Control-Allow-Origin'),origin);
 assert.equal((await fetch(url+'/studio',{headers})).status,404);
 const response=await fetch(status,{headers});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 const info=await response.json();
 assert.ok(Object.keys(info.videoOptions).length>=62);
 assert.ok(!JSON.stringify(info).includes(secret));
});
test('production bundle has only public assets and routes the three clients to the worker',async t=>{
 const out=await mkdtemp(join(tmpdir(),'sauxi-web-'));
 t.after(()=>rm(out,{recursive:true,force:true}));
 await assert.rejects(build(out,'https://user:secret@host'));
 await build(out,'https://worker.example.org');
 const read=file=>readFile(join(out,file),'utf8');
 const manifest=JSON.parse(await read('manifest.webmanifest'));
 for(const icon of manifest.icons){
  const png=await readFile(join(out,icon.src.slice(1)));
  assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes)
 }
 for(const name of ['index','classic','video']){
  assert.match(await read(name+'.html'),/viewport-fit=cover/);
  assert.match(await read(name+'.js'),/studioRequest/);
  assert.match(await read('unlock-'+name+'.js'),/https:\/\/worker.example.org/);
 }
 for(const f of await readdir(out)){
  assert.match(f,/\.(js|html|png|css|webmanifest)$/);
  if(!f.endsWith('.png'))assert.doesNotMatch(await read(f),/OPENAI_API_KEY|SIRAY_API_KEY|SAUXI_ACCESS_TOKEN|__STUDIO_TOKEN__|sk-proj-[\w-]{24}/);
 }
});
