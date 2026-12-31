const C='d7-wiki-v36';
const ASSETS=['./','./index.html','./app.css','./app.js','./favicon.png','./manifest.webmanifest','./d/e.json','./d/i.json','./d/p.json','./d/u.json','./d/s.json',...Array.from({length:16},(_,i)=>`./icons/ev_${i}.webp`),...Array.from({length:16},(_,i)=>`./icons/it_${i}.webp`)];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(C).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(
    caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request).then(res=>{
      if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp));}
      return res;
    }))
  );
});
