const version='sauxi-static-BUILD_ID';
const assets=['/offline.html','/draft.js','/mobile.css','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(assets))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('sauxi-static-')&&key!==version)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(assets.includes(url.pathname))event.respondWith(caches.match(url.pathname).then(hit=>hit||fetch(request)));
 else if(request.mode==='navigate'&&!url.pathname.startsWith('/api/'))event.respondWith(fetch(request).catch(()=>caches.match('/offline.html')))
});
