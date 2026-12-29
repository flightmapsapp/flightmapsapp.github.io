// Flight Maps service worker: network first (new flights and fixes arrive when online), cache fallback (offline in flight).
const C='flightmaps-v7'; // v5.2 pages always fetched fresh (cache-busted past the CDN)
const CORE=['./','index.html','flight.html','crypto.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','flights.json','ofp.html','lib/pdfjs/pdf.min.js','lib/pdfjs/pdf.worker.min.js','lib/pdfjs/rs-poly.js','lib/pdfjs/worker-boot.js','lib/world_path.txt'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
const timeout=ms=>new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms));
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 if(u.searchParams.has('_dl'))return; // offline saving: the home screen downloads, checks and stores these itself
 e.respondWith((async()=>{const c=await caches.open(C);
  try{const res=await Promise.race([(r.mode==='navigate'?fetch(r.url+(u.search?'&':'?')+'_fm='+Date.now(),{cache:'no-store',credentials:'same-origin'}):fetch(r,{cache:'no-cache'})),timeout(6000)]);if(res&&res.ok)c.put((r.mode==='navigate'||!u.search)?r:u.origin+u.pathname,res.clone());return res}
  catch(err){const m=await c.match(r,{ignoreSearch:!u.pathname.endsWith('flight.html')})||await c.match(r,{ignoreSearch:true});if(m)return m;if(r.mode==='navigate'){const i=await c.match('index.html');if(i)return i}throw err}})())});
