import {mkdirSync,writeFileSync,renameSync,readFileSync,readdirSync,rmSync,existsSync,statfsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

// One writer per Railway volume. Only queued requests are eligible for a new POST.
// A started job can recover from a saved task ID using GET only.
export function hostedQueue(root){
 const dir=join(root,'queue'),handlers={},waiting=[];
 mkdirSync(dir,{recursive:true,mode:0o700});
 const file=(id,ext)=>join(dir,id+'.'+ext);
 let running=false,sequence=0;
 function write(target,data){
  const tmp=target+'.tmp';
  try{writeFileSync(tmp,data,{mode:0o600,flush:true});renameSync(tmp,target)}
  catch(e){rmSync(tmp,{force:true});throw e}
 }
 function save(item,phase){
  const {job,kind,order}=item;
  const {id,createdAt,action,name,model,requestedModel,requestId,sirayTaskId,providerTaskId,prompt}=job;
  write(file(id,'json'),JSON.stringify({kind,order,phase,job:{id,createdAt,action,name,model,requestedModel,requestId,sirayTaskId,providerTaskId,prompt}}))
 }
 function retain(jobs){
  const old=[...jobs.values()].filter(j=>['done','error'].includes(j.status));
  while(old.length>12)jobs.delete(old.shift().id)
 }
 function position(){
  waiting.forEach(({job},i)=>{job.status='queued';job.stage='Queued · position '+(i+1);job.position=i+1})
 }
 function drain(){
  if(running||!waiting.length)return;
  const item=waiting.shift(),{job,kind}=item;
  running=true;delete job.position;job.status='running';job.stage='Starting…';position();
  setImmediate(async()=>{
   try{
    const body=JSON.parse(await readFile(file(job.id,'input'),'utf8'));
    save(item,'started');
    job.checkpoint=()=>save(item,'started');
    await handlers[kind].run(job,body);
    if(job.status==='done'&&!job.archiveError&&job.bytes){
     job.archived=true;job.bytes=null
    }
   }catch(e){job.status='error';job.stage='Stopped';job.error='Could not process the saved job. Check Gallery and provider history before retrying.'}
   finally{
    delete job.checkpoint;
    try{rmSync(file(job.id,'json'),{force:true});rmSync(file(job.id,'input'),{force:true})}catch{console.warn('Could not remove finished queue file',job.id)}
    retain(handlers[kind].jobs);running=false;drain()
   }
  })
 }
 return {
  register(kind,jobs,run){handlers[kind]={jobs,run}},
  add(kind,job,body){
   if(waiting.length>=16)throw Object.assign(Error('Queue full. Wait for one of the 16 waiting jobs to start.'),{code:409});
   const item={kind,job,order:++sequence};
   const raw=JSON.stringify(body,(k,v)=>/^(apiKey|key|token|authorization|openai_api_key|siray_api_key)$/i.test(k)?undefined:v);
   const {bavail,bsize}=statfsSync(dir);
   if(bavail*bsize<Buffer.byteLength(raw)+64*1024*1024)throw Object.assign(Error('Library storage is nearly full. Free space before adding another job.'),{code:507});
   try{write(file(job.id,'input'),raw);save(item,'queued')}
   catch{rmSync(file(job.id,'input'),{force:true});throw Object.assign(Error('Could not save this job to disk. No generation started.'),{code:507})}
   handlers[kind].jobs.set(job.id,job);
   waiting.push(item);position();drain();
   return {id:job.id,status:job.status,position:job.position}
  },
  restore(){
   const files=readdirSync(dir);
   for(const f of files)if(f.endsWith('.tmp')||f.endsWith('.input')&&!existsSync(file(f.split('.')[0],'json')))rmSync(join(dir,f),{force:true});
   const items=files.filter(f=>f.endsWith('.json')).map(f=>JSON.parse(readFileSync(join(dir,f),'utf8'))).sort((a,b)=>a.order-b.order);
   for(const item of items){
    const {job,kind,phase,order}=item;
    sequence=Math.max(sequence,order);
    handlers[kind].jobs.set(job.id,job);
    if(existsSync(join(root,'result-'+job.id+'.json'))){
     job.status='done';job.stage='Saved in Gallery';job.archived=true
    }else if(phase==='queued'||job.providerTaskId||job.sirayTaskId){waiting.push(item);continue}
    else{job.status='error';job.stage='Interrupted';job.error='Worker restarted before a task ID was saved. Check provider history. No automatic resubmission.'}
    rmSync(file(job.id,'json'));rmSync(file(job.id,'input'),{force:true})
   }
   position();drain()
  }
 }
}
