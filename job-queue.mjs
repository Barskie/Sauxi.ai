// One FIFO per media type. Only finished jobs may leave the session history.
export function createQueue(jobs,limit,history){
  const waiting=[];
  let active=0;
  function drain(){
    while(active<limit&&waiting.length){
      const {job,run}=waiting.shift();
      active++;
      job.status='running';
      job.stage='Starting…';
      void Promise.resolve().then(run).catch(error=>{
        job.status='error';job.stage='Stopped';job.error=error.message;
      }).finally(()=>{active--;drain()});
    }
    waiting.forEach(({job},index)=>{job.stage='Queued · position '+(index+1)});
  }
  return (job,run)=>{
    if(waiting.length>=history)throw Object.assign(new Error('Waiting list full. Let a job start before adding another.'),{code:409});
    const completed=[...jobs.values()].filter(item=>['done','error'].includes(item.status));
    while(completed.length>=history)jobs.delete(completed.shift().id);
    jobs.set(job.id,job);
    job.status='queued';
    waiting.push({job,run});
    drain();
    return {id:job.id,status:job.status};
  };
}
