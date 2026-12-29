(()=>{
 const base='__API_ORIGIN__';
 const dialog=document.createElement('dialog');
 dialog.style.cssText='width:min(350px,84vw);background:#1b1a23;color:white;border:1px solid #403d48;border-radius:20px;padding:20px;font:16px system-ui';
 dialog.innerHTML='<form><img width="52" src="/icon-192.png" alt=""><h2>Unlock Sauxi.ai</h2><label>Workspace access token<input type="password" required autocomplete="current-password" style="display:block;width:100%;margin:12px 0"></label><button class="primary">Unlock studio</button><p role="alert"></p><a href="/offline.html">Offline prompt pad</a></form>';
 document.body.append(dialog);
 const field=dialog.querySelector('input'),message=dialog.querySelector('p'),button=dialog.querySelector('button');
 dialog.oncancel=e=>e.preventDefault();
 dialog.showModal();
 if(base==='https://preview.invalid'){
  dialog.querySelector('h2').textContent='Sauxi.ai · Preview';
  dialog.querySelector('label').remove();
  button.remove();
  message.textContent='This branch has no staging worker. Private media and generation are disabled. You can try the offline prompt pad.';
  return
 }
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  if(button.disabled)return;
  const token=field.value.trim();
  field.value='';button.disabled=true;
  const call=(path,options={})=>{
   if(!path.startsWith('/api/')&&path!=='/health')throw Error('Invalid endpoint');
   const headers=new Headers(options.headers);
   headers.delete('X-Studio-Token');headers.set('Authorization','Bearer '+token);
   return fetch(base+path,{...options,headers,credentials:'omit',cache:'no-store',redirect:'error'})
  };
  try{
   const result=await call('/api/status');
   if(!result.ok){message.textContent='Access denied. Check your workspace token.';return}
   window.studioRequest=call;
   const script=document.createElement('script');script.src='__APP_SCRIPT__';
   script.onload=()=>dialog.remove();
   script.onerror=()=>message.textContent='Could not load Studio. Reload this page.';
   document.body.append(script)
  }catch{message.textContent='Studio is unreachable. Check your connection and server settings.'}
  finally{button.disabled=false}
 };
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
})();
