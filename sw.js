const C='lf-v11';
const F=['./','index.html','style.css','jsQR.js','qrcode.js','core.js','app.js','manifest.json','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','favicon-32.png','favicon-16.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>k!==C).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  let url;
  try{ url=new URL(req.url); }catch(err){ return; }
  if(url.origin!==location.origin) return; // no external caching

  const isDocument = req.mode==='navigate' || (req.headers.get('accept')||'').includes('text/html');
  if(isDocument){
    // Network first so a new deployment is picked up immediately; cache as offline fallback.
    e.respondWith(
      fetch(req).then(resp=>{
        if(resp && resp.ok){
          const copy=resp.clone();
          caches.open(C).then(c=>c.put('./index.html',copy)).catch(()=>{});
        }
        return resp;
      }).catch(()=>caches.match('./index.html').then(r=>r||caches.match('./')))
    );
    return;
  }

  // Assets: serve from cache immediately, refresh in the background.
  e.respondWith(
    caches.match(req).then(cached=>{
      const network=fetch(req).then(resp=>{
        if(resp && resp.ok){
          const copy=resp.clone();
          caches.open(C).then(c=>c.put(req,copy)).catch(()=>{});
        }
        return resp;
      }).catch(()=>cached);
      return cached || network;
    })
  );
});

self.addEventListener('message',e=>{
  if(e.data==='SKIP_WAITING') self.skipWaiting();
});
