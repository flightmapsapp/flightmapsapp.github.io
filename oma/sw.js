// OM-A Trainer service worker: network first (new cards and fixes arrive when online), cache fallback (offline).
const C='omatrainer-v14';
const CORE=['./','index.html','crypto.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','data.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(CORE.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('omatrainer')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
const timeout=ms=>new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms));
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith((async()=>{const c=await caches.open(C);
  try{const res=await Promise.race([fetch(r.mode==='navigate'?r.url:r,{cache:'no-cache'}),timeout(6000)]);if(res&&res.ok)c.put(u.origin+u.pathname,res.clone());return res}
  catch(err){const m=await c.match(u.origin+u.pathname)||await c.match(r,{ignoreSearch:true});if(m)return m;if(r.mode==='navigate'){const i=await c.match('index.html');if(i)return i}throw err}})())});
