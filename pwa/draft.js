const pad=document.querySelector('textarea');
const info=document.getElementById('status');
try{pad.value=localStorage.getItem('sauxi-offline')||''}catch{}
pad.oninput=()=>{try{localStorage.setItem('sauxi-offline',pad.value);info.textContent='Saved on this device.'}catch{info.textContent='Could not save. Copy your text before leaving.'}}
