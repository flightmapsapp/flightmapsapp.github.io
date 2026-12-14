// OM-A Trainer device encryption (same scheme as Flight Maps, own key store). Each device makes its own key pair; the private key never leaves this device
// (stored non-extractable in IndexedDB). Flights are AES-GCM encrypted; the AES key is wrapped for each device's public key.
var FM=window.FM||{};
FM.b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
FM.db=()=>new Promise((ok,no)=>{const r=indexedDB.open('omatrainer',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
FM.get=async k=>{const d=await FM.db();return new Promise(ok=>{const t=d.transaction('k').objectStore('k').get(k);t.onsuccess=()=>ok(t.result);t.onerror=()=>ok(null)})};
FM.put=async(k,v)=>{const d=await FM.db();return new Promise((ok,no)=>{const t=d.transaction('k','readwrite');t.objectStore('k').put(v,k);t.oncomplete=ok;t.onerror=()=>no(t.error)})};
FM.key=async()=>{let k=await FM.get('dev');if(k&&k.priv)return k;
 const p=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:3072,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['encrypt','decrypt']);
 const j=await crypto.subtle.exportKey('jwk',p.publicKey);const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(j.n)));
 const id=[...h.slice(0,4)].map(x=>x.toString(16).padStart(2,'0')).join('');k={priv:p.privateKey,n:j.n,id};await FM.put('dev',k);return k};
FM.code=k=>'OMKEY1.'+k.id+'.'+k.n;
FM.raw=async(k,box)=>{const w=box.keys&&box.keys[k.id];if(!w)return null;
 const raw=await crypto.subtle.decrypt({name:'RSA-OAEP'},k.priv,FM.b64(w));const a=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 return crypto.subtle.decrypt({name:'AES-GCM',iv:FM.b64(box.iv)},a,FM.b64(box.ct))};
FM.open=async(k,box)=>{const b=await FM.raw(k,box);return b==null?null:new TextDecoder().decode(b)};
FM.getJ=async p=>{let r=null;try{r=await fetch(p+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)r=null}catch(e){}if(!r&&'caches' in window)r=await caches.match(p,{ignoreSearch:true});if(!r)throw new Error('Not saved on this device yet. Open the app with a connection first.');return r.json()};
