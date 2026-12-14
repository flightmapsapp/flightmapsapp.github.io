function isPh(){try{return matchMedia('(max-width:600px)').matches}catch(e){return false}}   // iPhone-width layout
// Diversion time rule (pilot, 14 Dec 2026): cruise ground speed until 130 NM out, then 27 min to touchdown (descent + approach); inside 130 NM pro rata.
const DIVR={nm:130,min:27};function divMin(d,gs){return d<=DIVR.nm?d/DIVR.nm*DIVR.min:(d-DIVR.nm)/Math.max(100,gs)*60+DIVR.min}
// ---- Live weather (Flight Maps app): wx/latest.json is rebuilt every 15 min by the site's GitHub workflow ----
var LW=null,LWC='flightmaps-v5';
function lwIss(s){const m=String(s||'').match(/\b(\d{6})Z?\b/);return m?m[1]:''}
function lwHl(s){return esc(s).replace(/\b(VRB|\d{3})(\d{2,3})G(\d{2,3})KT\b/g,(w,d,v,g)=>+g>=25?'<mark>'+w+'</mark>':w)
 .replace(/(^|\s)([+-]?(?:VC)?(?:TS\w*|FZ\w+|\w*SN|\+\w+|FG|BCFG|SQ|FC|SS|DS)|CB|TCU|(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)|(?:BKN|OVC|VV)00[0-4]\w*)(?=\s|$)/g,'$1<mark>$2</mark>')}
function lwT(s){const m=String(s||'').match(/\b(\d{2})(\d{2})(\d{2})Z\b/);if(!m)return null;const n=new Date();let d=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),+m[1],+m[2],+m[3]));if(d-n>2*864e5)d=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth()-1,+m[1],+m[2],+m[3]));return {hm:m[2]+m[3]+'Z',d}}
function lwOld(t){if(!t)return'';const m=Math.max(0,Math.round((Date.now()-t.d)/60000));return m<60?m+' min old':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min old'}
function lwStamp(lab,raw,lim){const t=lwT(raw);if(!t)return lab;const late=(Date.now()-t.d)>lim*60000;return `${lab} ${t.hm} <span style="color:${late?'var(--warn)':'var(--mute)'}">· ${lwOld(t)}</span>`}
function lwAgo(){if(!LW)return'';const m=Math.round((Date.now()-Date.parse(LW.updated.replace('Z',':00Z')))/60000);return m<1?'just now':m<120?m+' min ago':Math.round(m/60)+' h ago'}
const LWRE=/(^|\s)([+-]?(?:VC)?(?:TS\w*|FZ\w+|\w*SN|\+\w+|FG|BCFG|SQ|FC|SS|DS)|CB|TCU|(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)|(?:BKN|OVC|VV)00[0-4]\w*)(?=\s|$)/g;
function lwHaz(s){const o=new Set();String(s||'').replace(/\b(?:VRB|\d{3})\d{2,3}G(\d{2,3})KT\b/g,(w,g)=>{if(+g>=25)o.add('G'+g);return w});String(s||'').replace(LWRE,(w,a,b)=>{const v=b.replace(/^(?:FEW|SCT|BKN|OVC)\d{3}(?=CB|TCU)/,'');if(v)o.add(v);return w});return o}
function lwNew(a){const t=LW&&LW.taf[a.c];if(!t)return null;const b=lwIss(a.lt||a.pt);if(!b||lwIss(t.raw)===b)return null;
 const old=lwHaz(a.lt||a.pt),add=[...lwHaz(t.raw)].filter(x=>!old.has(x));
 return {add,amd:/\b(AMD|COR)\b/.test(t.raw),iss:lwIss(t.raw),was:b}}
function lwBar(st){let b=$('#lwbar');if(!b){const ft=document.querySelector('footer'),H='<div id="lwbar" class="gpsbar" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px"></div>';if(ft)ft.insertAdjacentHTML('beforebegin',H);else document.body.insertAdjacentHTML('beforeend',H);b=$('#lwbar')}
 const old=LW&&(Date.now()-Date.parse(LW.updated.replace('Z',':00Z')))>3*3600e3;
 b.innerHTML=`<span><b>Live weather</b> · ${LW?'issued data '+LW.updated.slice(11,16)+'Z, '+lwAgo()+(LW.via==='relay'?' (direct from NOAA)':''):'none saved yet'}${window.lwChecked?' · last checked '+window.lwChecked:''}${old?' <span style="color:var(--warn)">(old — no connection)</span>':''}${st?' · '+st:''}<br><span style="color:var(--mute);font-size:13px">Latest METAR/TAF (and US D-ATIS) in each field’s view. Verdicts and colours stay as briefed.</span></span><button id="lwr" style="min-height:40px">↻</button>`;
 $('#lwr').onclick=()=>lwLoad(true)}
async function lwLoad(manual){lwBar('updating…');let got=null;
 let net=false;for(const u of ['https://raw.githubusercontent.com/smoothtoad89/smoothtoad89.github.io/wx/latest.json','wx/latest.json']){try{const r=await fetch(u+'?t='+Date.now(),{cache:'no-store'});net=true;if(r.ok){const j=await r.json();if(j&&j.updated&&(!got||j.updated>got.updated))got=j}}catch(e){}}
 if(got){try{(await caches.open(LWC)).put('wx/latest.json',new Response(JSON.stringify(got),{headers:{'Content-Type':'application/json'}}))}catch(e){}}
 try{got=await lwRelay(got)}catch(e){}
 window.lwChecked=new Date().toISOString().slice(11,19)+'Z';
 const fresh=!!got;if(!got){try{const m=await (await caches.open(LWC)).match('wx/latest.json');if(m)got=await m.json()}catch(e){}}
 if(got&&got.updated)LW=got;lwBar(fresh?'':(net?'weather file unavailable, showing last saved':'no connection, showing last saved'));update();if(tab==='field')renderField()}
var _lwRF=renderField;renderField=function(){_lwRF();const a=A[sel];if(!a||!LW)return;const m=LW.metar[a.c],t=LW.taf[a.c],da=LW.datis[a.c];
 let h=`<div class="k" style="margin-top:10px;font-weight:700">Live (fetched ${LW.updated.slice(11,16)}Z, ${lwAgo()})</div>`;
 if(m)h+=`<div class="k">${lwStamp('METAR',m.raw,90)}</div><pre>${lwHl(m.raw)}</pre>`;
 if(t){const n=lwNew(a);if(n)h+=n.add.length?`<div class="k" style="color:var(--warn);font-weight:700">Newer TAF (${n.iss}Z${n.amd?', amended':''}) adds: ${esc(n.add.join(', '))}</div>`:`<div class="k">Newer TAF ${n.iss}Z${n.amd?' (amended)':''} \u2014 no new hazards vs briefed ${n.was}Z</div>`;h+=`<div class="k">${lwStamp('TAF issued',t.raw,9*60)}</div><pre>${lwHl(t.raw)}</pre>`}
 if(da)da.forEach(x=>{h+=`<div class="k">D-ATIS${x.type?' ('+esc(x.type)+')':''}</div><pre>${esc(x.text)}</pre>`});
 if(!m&&!t)h+='<p class="k">No live report for this field.</p>';
 $('#pane').insertAdjacentHTML('beforeend',h)};
var _lwRN=renderNear;renderNear=function(){_lwRN();if(!LW)return;document.querySelectorAll('#pane .row[data-c]').forEach(r=>{const a=A[r.dataset.c],n=a&&lwNew(a),sp=r.children[1];if(!a||!sp||r.querySelector('.lwt'))return;const mm=LW.metar[a.c],tt=LW.taf[a.c],mt=mm&&lwT(mm.raw),ts=tt&&lwT(tt.raw);
 if(mt||ts)sp.insertAdjacentHTML('beforeend',`<small class="lwt">Live: ${mt?'METAR '+mt.hm+' ('+lwOld(mt).replace(' old','')+')':'no METAR'} · ${ts?'TAF '+ts.hm:'no TAF'}</small>`);if(!n)return;
 const sm=sp.querySelector('small'),h=n.add.length?`<span class="lwn tag" style="color:var(--warn);border-color:var(--warn);white-space:nowrap">\u26a0 new TAF: ${esc(n.add.slice(0,3).join(' '))}</span>`:(n.amd?'<span class="lwn tag" style="white-space:nowrap">TAF AMD</span>':'');
 if(h)(sm?sm.insertAdjacentHTML('beforebegin',' '+h):sp.insertAdjacentHTML('beforeend',' '+h))})};
(function(){const s=document.createElement('style');s.textContent='mark{background:#ffd6d6;color:#8a0000;border-radius:3px;padding:0 2px}html,body{overflow-x:hidden}pre{overflow-wrap:anywhere}#lwbar>span{min-width:0}';document.head.appendChild(s)})();
setTimeout(()=>lwLoad(),0);setInterval(()=>lwLoad(),15*60e3);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&LW&&Date.now()-Date.parse(LW.updated.replace('Z',':00Z'))>15*60e3)lwLoad()});addEventListener('online',()=>lwLoad());
// ---- Tap a shaded NOTAM area: open the NOTAMs tab filtered to that NOTAM ----
function areaId(el){const t=(el.getAttribute('data-id')||(el.querySelector('title')||{}).textContent||'');const m=t.match(/\b([A-Z]\d{3,5}(?:\/\d{2})?)\b/);return m?m[1]:''}
svg.addEventListener('pointerup',e=>{if(moved)return;const t=document.elementFromPoint(e.clientX,e.clientY);if(!t||!t.classList||!t.classList.contains('area'))return;
 const id=areaId(t);svg.querySelectorAll('.area').forEach(a=>a.classList.toggle('asel',a===t));setTab('notam');const q=$('#q');if(q&&id){q.value=id;renderNot()}
 const p=$('#pane');p.insertAdjacentHTML('afterbegin',`<p class="k" style="color:var(--bad);font-weight:700;margin:0 0 6px">Shaded area tapped: NOTAM ${esc(id||'(no id)')}. Clear the search box to see all NOTAMs.</p>`);p.scrollTop=0;
 if(innerWidth<=900)p.scrollIntoView({behavior:'smooth',block:'start'})});
(function(){const s=document.createElement('style');s.textContent='.area{cursor:pointer}.area.asel{fill-opacity:.32;stroke-width:2.4}';document.head.appendChild(s)})();
// ---- SIGMETs on the map (from wx/latest.json, refreshed with the weather) ----
var SG=[],gsg=document.createElementNS(NS,'g');ga.parentNode.insertBefore(gsg,ga);
const SGC={TS:'#d6301f',TURB:'#d98200',ICE:'#2a7de1',VA:'#8e44ad',MTW:'#5b6b7a',TC:'#b0006b',DS:'#a0662b',SS:'#a0662b',RDOACT:'#333'};
const FDATE=Date.parse((document.documentElement.dataset.fdate||new Date().toISOString().slice(0,10))+'T00:00:00Z')/1000;
const sgT=m=>FDATE+(D.TO+m)*60;
const zs=s=>new Date(s*1000).toISOString().slice(11,16).replace(':','')+'Z';
function sgRings(x){const c=x.coords;if(!Array.isArray(c)||!c.length)return[];return Array.isArray(c[0])?c:[c]}
function pip(la,lo,r){let i,j,ins=false;for(i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if(((a.lat>la)!==(b.lat>la))&&(lo<(b.lon-a.lon)*(la-a.lat)/(b.lat-a.lat)+a.lon))ins=!ins}return ins}
function sgCross(s){let a=null,b=null;for(const p of D.prof){const t=sgT(p.t);if(t<s.validTimeFrom||t>s.validTimeTo)continue;if(s._r.some(r=>pip(p.la,p.lo,r))){if(a==null)a=p.t;b=p.t}}return a==null?null:[a,b]}
function sgFL(v){return v==null?'SFC':v===0?'SFC':'FL'+String(Math.round(v/100)).padStart(3,'0')}
function sgBuild(){gsg.innerHTML='';SG=[];if(!LW||!Array.isArray(LW.sigmet))return;
 LW.sigmet.forEach(s=>{const r=sgRings(s).filter(r=>r.length>2&&true);if(!r.length)return;
  s._r=r;s._x=sgCross(s);s._i=SG.length;SG.push(s);const col=SGC[s.hazard]||'#5b6b7a';
  r.forEach(rr=>{const el=document.createElementNS(NS,'polygon');el.setAttribute('points',rr.map(p=>P(p.lat,p.lon).join(',')).join(' '));el.setAttribute('class','sig');el.dataset.i=s._i;el.style.setProperty('--c',col);gsg.appendChild(el)})});
 sgStyle()}
function sgStyle(){const t=sgT(T);gsg.querySelectorAll('.sig').forEach(el=>{const s=SG[el.dataset.i];el.classList.toggle('off',!(t>=s.validTimeFrom&&t<=s.validTimeTo))})}
function sgShow(i){const s=SG[i];if(!s)return;tab='sig';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected','false'));
 const t=sgT(T),on=t>=s.validTimeFrom&&t<=s.validTimeTo,col=SGC[s.hazard]||'#5b6b7a';
 $('#pane').innerHTML=`<h3 style="color:${col}">SIGMET · ${esc((s.qualifier?s.qualifier+' ':'')+s.hazard)}</h3>
 <div>${esc(s.firName||s.firId||'')} · series ${esc(s.seriesId||'')}</div>
 <div class="k" style="margin-top:6px">Levels</div><div class="nm">${sgFL(s.base)} – ${sgFL(s.top)}</div>
 <div class="k">Valid</div><div class="nm">${zs(s.validTimeFrom)} – ${zs(s.validTimeTo)}</div><div style="color:${on?"var(--bad)":"var(--mute)"}">${on?"Valid":"Not valid"} at EET ${fmt(T)} (${zt(T)}) on the slider</div>
 ${s.dir&&s.dir!=='-'?`<div class="k">Movement</div><div>${esc(s.dir)} ${esc(s.spd)} kt · ${esc(s.chng||'')}</div>`:''}
 <p style="margin:8px 0;font-weight:700;color:${s._x?'var(--bad)':'var(--ok)'}">${s._x?`Planned route passes through it at EET ${fmt(s._x[0])}–${fmt(s._x[1])} (${zt(s._x[0])}–${zt(s._x[1])}) while valid`:'Planned route does not pass through it while it is valid'}</p>
 <pre>${esc(s.rawSigmet||'')}</pre><p class="k">Shown from the latest weather update (${LW.updated.slice(11,16)}Z). Levels not checked against your flight level.</p>`;
 gsg.querySelectorAll('.sig').forEach(e=>e.classList.toggle('ssel',e.dataset.i==i));const p=$('#pane');p.scrollTop=0;if(innerWidth<=900)p.scrollIntoView({behavior:'smooth',block:'start'})}
svg.addEventListener('pointerup',e=>{if(moved)return;const el=document.elementFromPoint(e.clientX,e.clientY);if(el&&el.classList&&el.classList.contains('sig'))sgShow(+el.dataset.i)});
var _sgU=update;update=function(){_sgU();sgStyle()};
var _sgL=lwLoad;lwLoad=async function(m){await _sgL(m);sgBuild();const n=SG.filter(s=>s._x).length;const b=$('#lwbar');if(b&&SG.length){const sp=b.querySelector('span');sp.querySelectorAll('.lwsg').forEach(e=>{const p=e.previousSibling;if(p&&p.nodeName==='BR')p.remove();e.remove()});sp.insertAdjacentHTML('beforeend',`<br><span class="lwsg" style="font-size:13px"><b>SIGMETs:</b> ${SG.length} on the map${n?`, <b style="color:var(--bad)">${n} on your route while valid</b>`:', none on your route while valid'} · tap one for details</span>`)}};
(function(){const s=document.createElement('style');s.textContent='.sig{fill:var(--c);fill-opacity:.13;stroke:var(--c);stroke-width:1.6;vector-effect:non-scaling-stroke;cursor:pointer}.sig.off{fill-opacity:.04;stroke-opacity:.45;stroke-dasharray:2 3}.sig.ssel{fill-opacity:.3;stroke-width:2.6}';document.head.appendChild(s)})();
sgBuild();
// ---- Satellite IR layer (cold cloud tops), from wx branch sat.png ----
var SAT={on:true,url:null},gsat=document.createElementNS(NS,'g');gsat.setAttribute('id','gsat');gg.parentNode.insertBefore(gsat,gg.nextSibling);
const SATURL='https://raw.githubusercontent.com/smoothtoad89/smoothtoad89.github.io/wx/sat.png';
async function satLoad(){if(!LW||!LW.sat)return;let blob=null;const c=await caches.open(LWC).catch(()=>null);
 try{const r=await fetch(SATURL+'?t='+encodeURIComponent(LW.sat.fetched),{cache:'no-store'});if(r.ok){blob=await r.blob();if(c)c.put('wx/sat.png',new Response(blob));try{localStorage.setItem('fm_sat_meta',JSON.stringify(LW.sat))}catch(e){}}}catch(e){}
 if(!blob&&c){const m=await c.match('wx/sat.png');if(m)blob=await m.blob()}
 if(!blob)return;if(SAT.url)URL.revokeObjectURL(SAT.url);SAT.url=URL.createObjectURL(blob);satDraw()}
var SATHD={url:null,bb:null,res:0,t:0,tm:null,err:''};
function satImg(url,bb,clip){const[x0,y0]=P(bb[3],bb[0]),[x1,y1]=P(bb[1],bb[2]);const im=document.createElementNS(NS,'image');im.setAttribute('href',url);im.setAttribute('x',x0);im.setAttribute('y',y0);im.setAttribute('width',x1-x0);im.setAttribute('height',y1-y0);im.setAttribute('preserveAspectRatio','none');im.setAttribute('opacity','.9');if(clip)im.setAttribute('clip-path','url(#satclip)');im.style.pointerEvents='none';return im}
function satDraw(){gsat.innerHTML='';if(!SAT.on)return;const hd=SATHD.url&&SATHD.bb;
 if(SAT.url&&LW&&LW.sat){const b=LW.sat.bbox;if(hd){const[a0,c0]=P(SATHD.bb[3],SATHD.bb[0]),[a1,c1]=P(SATHD.bb[1],SATHD.bb[2]),[f0,g0]=P(85,-180),[f1,g1]=P(-85,180);
   gsat.insertAdjacentHTML('beforeend',`<defs><clipPath id="satclip"><path clip-rule="evenodd" d="M${f0} ${g0}H${f1}V${g1}H${f0}Z M${a0} ${c0}H${a1}V${c1}H${a0}Z"/></clipPath></defs>`)}
  gsat.appendChild(satImg(SAT.url,[b[0],b[1],b[2],b[3]],hd))}
 if(hd)gsat.appendChild(satImg(SATHD.url,SATHD.bb,false))}
function satView(){const W=svg.clientWidth||800,H=svg.clientHeight||500,w=W/(2*view.s),h=H/(2*view.s);return{lo0:(view.x-w/2)/(K*10)+L0,lo1:(view.x+w/2)/(K*10)+L0,la0:-(view.y+h/2)/10,la1:-(view.y-h/2)/10,W,H}}
function satHdQueue(){clearTimeout(SATHD.tm);SATHD.tm=setTimeout(satHdLoad,700)}
async function satHdLoad(){if(!SAT.on||navigator.onLine===false||document.hidden)return;const base=await tfCfg();if(!base)return;const v=satView();
 const res=(v.lo1-v.lo0)/v.W,pw=(v.lo1-v.lo0)*.25,ph=(v.la1-v.la0)*.25,r2=x=>Math.round(x*2)/2;
 const b=[Math.max(-180,r2(v.lo0-pw)),Math.max(-80,r2(v.la0-ph)),Math.min(180,r2(v.lo1+pw)),Math.min(80,r2(v.la1+ph))];if(b[2]<=b[0]||b[3]<=b[1])return;
 const B=SATHD.bb;if(B&&v.lo0>=B[0]&&v.lo1<=B[2]&&v.la0>=B[1]&&v.la1<=B[3]&&res>=SATHD.res*0.7&&Date.now()-SATHD.t<600000)return;
 const dpr=Math.min(2,window.devicePixelRatio||1);let w=Math.round((b[2]-b[0])/res*dpr),h=Math.round(w*(b[3]-b[1])/((b[2]-b[0])*K));const sc=Math.min(1,1600/Math.max(w,h));w=Math.max(64,Math.round(w*sc));h=Math.max(64,Math.round(h*sc));
 try{const r=await fetch(`${base}/sat?bbox=${b.join(',')}&w=${w}&h=${h}`);if(!r.ok)throw new Error('HTTP '+r.status);const bl=await r.blob();
  if(SATHD.url)URL.revokeObjectURL(SATHD.url);SATHD.url=URL.createObjectURL(bl);SATHD.bb=b;SATHD.res=res*w/((b[2]-b[0])/res*dpr)*(1/dpr)||res;SATHD.res=res;SATHD.t=Date.now();SATHD.err='';
  try{const c=await caches.open(LWC);c.put('wx/sathd.png',new Response(bl));localStorage.setItem('fm_sathd',JSON.stringify({bb:b,t:SATHD.t}))}catch(e){}
 }catch(e){SATHD.err=String(e.message||e)}
 satDraw();satBarTxt()}
(async function(){try{const m=JSON.parse(localStorage.getItem('fm_sathd')||'null');if(!m)return;const c=await caches.open(LWC),r=await c.match('wx/sathd.png');if(!r)return;SATHD.url=URL.createObjectURL(await r.blob());SATHD.bb=m.bb;SATHD.t=m.t;SATHD.res=1e9;satDraw()}catch(e){}})();
function satBarTxt(){const e=document.querySelector('#lwbar .sathd');if(!e)return;e.innerHTML=SATHD.t?` · high-resolution view ${new Date(SATHD.t).toISOString().slice(11,16).replace(':','')}Z${Date.now()-SATHD.t>1800000?' (old)':''}`:'';if(SATHD.err)e.innerHTML+=` <span style="color:var(--warn)">(high-res unavailable: ${esc(SATHD.err)})</span>`}
var _sdA=apply;apply=function(){_sdA();satHdQueue()};
setInterval(()=>{if(SAT.on&&!document.hidden&&Date.now()-SATHD.t>600000){SATHD.bb=null;satHdQueue()}},60000);
function satTimes(){if(!LW||!LW.sat||!LW.sat.times)return'';const t=LW.sat.times,f=v=>v?v.slice(11,16).replace(':','')+'Z':'?';return `Meteosat ${f(t.meteosat_0||t.meteosat_iodc)}${t.global?' · rest of world '+f(t.global):''}`}
(function(){const zb=document.querySelector('.zb');if(!zb)return;const b=document.createElement('button');b.id='satb';b.textContent='SAT';b.title='Satellite: cold cloud tops';b.style.cssText='font-size:11px;font-weight:700';b.className='on';zb.insertBefore(b,$('#zf'));
 b.addEventListener('click',()=>{SAT.on=!SAT.on;b.classList.toggle('on',SAT.on);satDraw();if(SAT.on)satHdQueue()});
 const s=document.createElement('style');s.textContent='#satb.on{background:#0a84ff;color:#fff;border-color:#0a84ff}';document.head.appendChild(s)})();
var _satL=lwLoad;lwLoad=async function(m){await _satL(m);await satLoad();const b=$('#lwbar');if(b&&LW&&LW.sat){const sp=b.querySelector('span');sp.querySelectorAll('.satl').forEach(e=>{const p=e.previousSibling;if(p&&p.nodeName==='BR')p.remove();e.remove()});sp.insertAdjacentHTML('beforeend',`<br><span class="satl" style="font-size:13px"><b>Satellite (SAT):</b> ${satTimes()} · cloud tops colder than −33 °C: <span style="color:#0050ff">■</span> −35 <span style="color:#00ffff">■</span> −45 <span style="color:#ffff00">■</span> −55 <span style="color:#ff2000">■</span> −65 <span style="color:#780000">■</span> −73 °C. Red/dark red: very cold tops, deep convection (CB) likely. Worldwide: Meteosat, GOES and Himawari (NASA GIBS); sharp image of the area on screen fetched when online, refreshed every 10 min<span class="sathd"></span>. Offline: last saved images. Very cold winter ground (Siberia, Canada) can look like cold cloud.</span>`)}};
// ---- Traffic (ADS-B) via the Cloudflare relay in config.json ----
var TF={on:false,base:'',ac:[],t:0,src:'',err:'',timer:null},gtf=document.createElementNS(NS,'g');gtf.setAttribute('id','gtf');gac.parentNode.insertBefore(gtf,gac);
async function tfCfg(){if(TF.base)return TF.base;try{let j=null;try{const r=await fetch('flights.json?t='+Date.now(),{cache:'no-store'});if(r.ok)j=await r.json()}catch(e){}
 if(!j&&'caches' in window){const m=await (await caches.open(LWC)).match('flights.json');if(m)j=await m.json()}
 if(j&&j.cfg&&window.FM){const t=await FM.open(await FM.key(),j.cfg);if(t)TF.base=(JSON.parse(t).traffic||'').replace(/\/$/,'')}}catch(e){}return TF.base}
function tfCentre(){if(gOn&&G)return{la:G.la,lo:G.lo};const c=cur();return{la:c.la,lo:c.lo}}
async function tfLoad(){if(!TF.on)return;const b=await tfCfg();if(!b){TF.err='traffic relay not set up yet';tfBar();return}
 const c=tfCentre();try{const r=await fetch(`${b}/v2/lat/${c.la.toFixed(3)}/lon/${c.lo.toFixed(3)}/dist/250`,{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
  TF.ac=(j.ac||j.aircraft||[]).filter(a=>a.lat!=null&&a.lon!=null&&a.alt_baro!=='ground'&&(a.seen_pos==null||a.seen_pos<60));TF.t=Date.now();TF.src=r.headers.get('X-Source')||'';TF.err=''}
 catch(e){TF.err=navigator.onLine===false?'no connection':'traffic unavailable ('+(e.message||e)+')';if(Date.now()-TF.t>120e3)TF.ac=[]}
 tfDraw();tfBar();tfPop()}
function tfCol(a){const f=typeof a.alt_baro==='number'?a.alt_baro:0;return f>=29000?'#0b3d91':f>=10000?'#1f7ae0':'#7aa7d9'}
const TFPL=[[0,-1],[.07,-.97],[.1,-.86],[.1,-.22],[1,.24],[1,.38],[.1,.16],[.08,.62],[.38,.83],[.38,.93],[0,.85],[-.38,.93],[-.38,.83],[-.08,.62],[-.1,.16],[-1,.38],[-1,.24],[-.1,-.22],[-.1,-.86],[-.07,-.97]];
function tfPlane(s){return 'M'+TFPL.map(q=>(q[0]*s).toFixed(2)+','+(q[1]*s).toFixed(2)).join('L')+'Z'}
function tfDraw(){gtf.innerHTML='';if(!TF.on||!TF.ac.length)return;const k=1/(2*view.s),s=11*k,pd=tfPlane(s);
 gtf.innerHTML=TF.ac.map((a,i)=>{if(!tfVis(a))return'';const[x,y]=P(a.lat,a.lon),tr=a.track||a.true_heading||0,f=typeof a.alt_baro==='number'?a.alt_baro:null,vr=a.baro_rate||a.geom_rate||0;
  const fl=f==null?'':'F'+String(Math.round(f/100)).padStart(3,'0')+(vr>500?'↑':vr<-500?'↓':'');const cs=(a.flight||a.r||'').trim();
  return `<g class="tfc" data-i="${i}" data-hex="${esc(a.hex)}" transform="translate(${x} ${y})"><circle class="tfh" r="${16*k}" fill="transparent" style="pointer-events:all"/><path d="${pd}" transform="rotate(${tr})" fill="${tfColR(a)}" stroke="#fff" stroke-width="${.9*k}" stroke-linejoin="round"/><text x="${s*1.15}" y="${s*.35}" font-size="${10*k}" class="tft">${esc(cs||a.hex)}</text></g>`}).join('')}
function tfBar(){const b=$('#lwbar');if(!b)return;const sp=b.querySelector('span');if(!sp)return;let e=sp.querySelector('.tfl');if(!e){sp.insertAdjacentHTML('beforeend','<br><span class="tfl" style="font-size:13px"></span>');e=sp.querySelector('.tfl')}
 e.innerHTML=TF.on?`<b>Traffic (TFC):</b> ${TF.err?`<span style="color:var(--warn)">${esc(TF.err)}</span>`:`${TF.ac.length} aircraft within 250 NM of ${gOn&&G?'your GPS position':'the planned position'} · ${new Date(TF.t).toISOString().slice(11,19)}Z`} · data: ${TF.src&&TF.src.includes('opensky')?'The OpenSky Network (opensky-network.org)':TF.src==='adsb.fi'?'adsb.fi community feed (personal, non-commercial use)':esc(TF.src||'ADS-B network')}, awareness only`:'<b>Traffic (TFC):</b> off'}
function tfShow(i){const a=TF.ac[i];if(!a)return;TF.sel=a.hex;tfPop()}
function tfPop(){let p=$('#tfpop');if(!TF.sel||!TF.on){if(p)p.remove();return}
 const a=TF.ac.find(x=>x.hex===TF.sel),g=gtf.querySelector(`.tfc[data-hex="${CSS.escape(TF.sel)}"]`),w=$('#mapw');
 if(!p){p=document.createElement('div');p.id='tfpop';p.style.cssText='position:absolute;z-index:5;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.25);padding:8px 10px;font-size:13px;line-height:1.35;max-width:240px;pointer-events:auto';
  p.addEventListener('pointerdown',e=>e.stopPropagation());p.addEventListener('pointerup',e=>e.stopPropagation());w.appendChild(p)}
 if(!a||!g){p.innerHTML=`<b>${esc(TF.sel)}</b> — no longer received <a href="#" id="tfx" style="float:right;text-decoration:none">✕</a>`}
 else{const f=typeof a.alt_baro==='number'?a.alt_baro:null,vr=a.baro_rate??a.geom_rate,age=Math.round((Date.now()-TF.t)/1000+(a.seen_pos||0));
  p.innerHTML=`<a href="#" id="tfx" style="float:right;text-decoration:none;font-size:15px;margin-left:8px">✕</a><b style="font-size:15px">${esc((a.flight||'').trim()||a.hex)}</b>${a.t?' · '+esc(a.t):''}
  ${a.airline||a.ownOp?`<div>${esc(a.airline||a.ownOp)}</div>`:''}${a.route?(()=>{const[o,d]=a.route.split('-'),n=a.rnames||[];return `<div style="margin:3px 0"><b>${esc(o)}</b> ${esc(n[0]||'')}<br>→ <b>${esc(d)}</b> ${esc(n[1]||'')}</div>`})():''}<div class="k">${esc(a.r||'')}${a.desc?' · '+esc(a.desc):''}</div>
  <div>${f==null?'Level ?':'FL'+String(Math.round(f/100)).padStart(3,'0')}${vr&&Math.abs(vr)>100?` · ${vr>0?'+':''}${vr} fpm`:''}</div>
  ${tfRelTxt(a)}
  <div>GS ${a.gs!=null?Math.round(a.gs)+' kt':'?'} · track ${a.track!=null?Math.round(a.track)+'°':'?'}</div>
  <div>Squawk ${esc(a.squawk||'?')}${a.emergency?` <b style="color:var(--bad)">${esc(a.emergency)}</b>`:''}</div>
  <div class="k" style="font-size:11px;margin-top:3px">Position ${age} s old${a.route?' · route from adsbdb.com, may be wrong':''} · awareness only</div>`;
  const r=g.getBoundingClientRect(),W=w.getBoundingClientRect();let x=r.left-W.left+r.width/2+12,y=r.top-W.top+r.height/2+12;
  if(x+p.offsetWidth>W.width-4)x=Math.max(4,r.left-W.left-p.offsetWidth-8);if(y+p.offsetHeight>W.height-4)y=Math.max(4,r.top-W.top-p.offsetHeight-8);p.style.left=x+'px';p.style.top=y+'px'}
 p.querySelector('#tfx').onclick=e=>{e.preventDefault();TF.sel=null;tfPop()}}
function tfNear(cx,cy){let best=null,bd=24;gtf.querySelectorAll('.tfc').forEach(g=>{const r=g.querySelector('path').getBoundingClientRect(),d=Math.hypot(r.left+r.width/2-cx,r.top+r.height/2-cy);if(d<bd){bd=d;best=g}});return best}
svg.addEventListener('pointerup',e=>{if(moved)return;const el=document.elementFromPoint(e.clientX,e.clientY);const g0=el&&el.closest&&el.closest('.tfc'),g=g0?(tfNear(e.clientX,e.clientY)||g0):null;if(g)tfShow(+g.dataset.i);else if(TF.sel){TF.sel=null;tfPop()}});
var _tfA=apply;apply=function(){_tfA();tfDraw();tfPop()};
(function(){const zb=document.querySelector('.zb');if(!zb)return;const b=document.createElement('button');b.id='tfcb';b.textContent='TFC';b.title='Live traffic (ADS-B, needs a connection)';b.style.cssText='font-size:11px;font-weight:700';zb.insertBefore(b,$('#zf'));
 b.addEventListener('click',()=>{TF.on=!TF.on;b.classList.toggle('on',TF.on);clearInterval(TF.timer);if(TF.on){tfLoad();TF.timer=setInterval(()=>{if(!document.hidden)tfLoad()},10000)}else{tfDraw();tfBar();tfPop()}});
 const s=document.createElement('style');s.textContent='#tfcb.on{background:#0a84ff;color:#fff;border-color:#0a84ff}.tfc{cursor:pointer}.tft{font-family:ui-monospace,Menlo,monospace;fill:light-dark(#0b3d91,#9fd0ff);paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke}';document.head.appendChild(s)})();
var _tfL=lwLoad;lwLoad=async function(m){await _tfL(m);tfBar()};

// ---- Fresh METAR/TAF/SIGMET on demand through the relay (falls back to the GitHub file) ----
async function lwRelay(got){const b=await tfCfg();if(!b||navigator.onLine===false)return got;
 const ids=[...new Set(D.apts.map(a=>a.c))].join(',');
 const r=await fetch(`${b}/wx?ids=${ids}&sigmet=1`,{cache:'no-store'});if(!r.ok)return got;const j=await r.json();
 if(!j||(!Object.keys(j.metar||{}).length&&!Object.keys(j.taf||{}).length))return got;
 const base=got?JSON.parse(JSON.stringify(got)):{metar:{},taf:{},datis:{},sigmet:[]};
 Object.assign(base.metar,j.metar||{});Object.assign(base.taf,j.taf||{});if(Array.isArray(j.sigmet)&&j.sigmet.length)base.sigmet=j.sigmet;
 base.updated=j.updated;base.via='relay';try{(await caches.open(LWC)).put('wx/latest.json',new Response(JSON.stringify(base),{headers:{'Content-Type':'application/json'}}))}catch(e){}
 return base}

// ================= Extras: night mode, plan vs actual, divert, traffic by level, pilot reports, VA/TC =================
function zbBtn(id,txt,title,fn){const zb=document.querySelector('.zb');if(!zb)return null;const b=document.createElement('button');b.id=id;b.textContent=txt;b.title=title;b.setAttribute('aria-label',title);b.style.cssText='font-size:11px;font-weight:700';zb.insertBefore(b,$('#zf'));b.addEventListener('click',fn);return b}
function lsGet(k,d){try{const v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
(function(){const s=document.createElement('style');s.textContent=`
#dvb.on,#repb.on,#dardb.on{background:#0a84ff;color:#fff;border-color:#0a84ff}
:root[data-theme=dark] body{filter:brightness(.82)}
:root[data-theme=dark] mark{background:#5a1a1a;color:#ffb3b3}
:root[data-theme=dark] .zb button{background:#0e1c28;color:#cfe3f2}
#plbar b.ah{color:var(--ok)}#plbar b.bh{color:var(--warn)}
.pir{cursor:pointer;stroke:var(--card);vector-effect:non-scaling-stroke;stroke-width:1}
.dvr{padding:7px 4px;border-bottom:1px solid var(--line);cursor:pointer}.dvr .nm{font-size:15px}
.sgl{font-weight:700;font-family:ui-monospace,Menlo,monospace;paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke;stroke-linejoin:round;pointer-events:none}
#tfctl{font-size:13px;margin:0 0 8px}#tfctl input[type=text]{font:inherit;font-size:16px;width:3.6em;padding:2px 5px;border:1px solid var(--line);border-radius:5px;background:var(--bg);color:var(--ink)}`;document.head.appendChild(s)})();

// ---- 1. Night mode (remembered on this device) ----
function ntSet(v){if(v)document.documentElement.dataset.theme=v;else delete document.documentElement.dataset.theme;lsSet('fm_theme',v||'');const b=$('#ntb');if(b){b.classList.toggle('on',v==='dark');if(b.tagName==='A')b.textContent=v==='dark'?'☀ Light':'☾ Night'}}
(function(){const b=document.createElement('a');b.id='ntb';b.href='#';b.setAttribute('role','button');b.title='Night mode';
 b.style.cssText='display:inline-block;margin:max(6px,env(safe-area-inset-top)) 0 2px 18px;font:600 16px -apple-system,system-ui,sans-serif;color:#0a6cd6;text-decoration:none;cursor:pointer';
 const lbl=()=>{b.textContent=document.documentElement.dataset.theme==='dark'?'☀ Light':'☾ Night'};lbl();
 b.addEventListener('click',e=>{e.preventDefault();ntSet(document.documentElement.dataset.theme==='dark'?'light':'dark');lbl()});
 const ref=document.getElementById('tobrief')||document.querySelector('h1');if(ref&&ref.id==='tobrief')ref.after(b);else if(ref)ref.before(b);else document.body.prepend(b)})();
ntSet(lsGet('fm_theme',''));

// ---- 2. Ahead / behind plan from GPS ----
const PLK='fm_ato_'+(document.documentElement.dataset.fdate||'')+'_'+D.TO;
function plATO(){const v=+lsGet(PLK,NaN);return isNaN(v)?D.TO:v}
function plTko(){let a=plATO();if(a<D.TO-720)a+=1440;return FDATE*1000+a*60000}
function plBar(){let b=$('#plbar');if(!(gOn&&G)){if(b)b.remove();return}
 if(!b){$('#gpsbar').insertAdjacentHTML('afterend','<div id="plbar" class="gpsbar"></div>');b=$('#plbar')}
 const al=alongTrack(G.la,G.lo),now=Date.now(),el=(now-plTko())/60000,hm=t=>new Date(t).toISOString().slice(11,16).replace(':','')+'Z';
 const atoIn=`Actual takeoff <input id="ato" inputmode="numeric" maxlength="4" value="${hhmm(plATO())}">Z`;
 let h;
 if(el<0)h=`<b>Plan vs actual</b> · not airborne yet (takeoff set to ${hhmm(plATO())}Z). ${atoIn}`;
 else{const d=Math.round(el-al.t),w=D.wp.filter(x=>x.t>al.t).slice(0,3),eta=now+(EMAX-al.t)*60000,plEta=plTko()+EMAX*60000;
  h=`<b>Plan vs actual:</b> <b class="${d>0?'bh':'ah'}">${d===0?'on time':Math.abs(d)+' min '+(d>0?'behind':'ahead of')+' plan'}</b> · you are where the plan has you at EET ${fmt(al.t)}, actual elapsed ${fmt(el)}<br>
  ETA ${esc(D.wp[D.wp.length-1].n)} <b>${hm(eta)}</b> (plan ${hm(plEta)})${w.length?' · next: '+w.map(x=>`${esc(x.n)} ${hm(now+(x.t-al.t)*60000)}`).join(', '):''}
  ${al.d>50?`<br><span style="color:var(--warn)">${Math.round(al.d)} NM off the planned track: times are approximate.</span>`:''}
  <br><span style="color:var(--mute)">${atoIn} · revised times assume the planned speeds from here.</span>`}
 const had=document.activeElement&&document.activeElement.id==='ato';if(had)return;b.innerHTML=h;
 $('#ato').addEventListener('change',e=>{const v=e.target.value.replace(/\D/g,'');if(v.length===4&&+v.slice(0,2)<24&&+v.slice(2)<60){lsSet(PLK,+v.slice(0,2)*60+ +v.slice(2));cTO=plATO();plBar()}})}
if(!isNaN(+lsGet(PLK,NaN)))cTO=plATO();

// ---- 4. Divert: nearest usable fields from where you are now ----
function brg(a,b,c,d){const y=Math.sin(rad(d-b))*Math.cos(rad(c)),x=Math.cos(rad(a))*Math.sin(rad(c))-Math.sin(rad(a))*Math.cos(rad(c))*Math.cos(rad(d-b));return (Math.atan2(y,x)*180/Math.PI+360)%360}
function planGS(t){const a=at(Math.max(0,t-3)),b=at(Math.min(EMAX,t+3)),dt=Math.min(EMAX,t+3)-Math.max(0,t-3);return dt>0?gc(a.la,a.lo,b.la,b.lo)/dt*60:0}
function dvShow(){tab='div';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected','false'));const c=cur();
 const gsG=gOn&&G&&G.spd>25?G.spd*1.94384:null,gs=gsG||planGS(T)||450;
 const rows=NR.slice(0,10).map(o=>{const a=o.a,b=Math.round(brg(c.la,c.lo,a.la,a.lo)),m=divMin(o.d,gs),lm=LW&&LW.metar[a.c],met=lm?lm.raw:(a.lm||a.pm||'');
  return `<div class="dvr" data-c="${a.c}"><div style="display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:8px"><span><span class="dot" style="display:inline-block;background:${col[a.wx]}"></span> <b>${esc(a.c)}</b><span class="tag">${esc(a.k)}</span> ${esc(a.n)}</span>
  <span class="nm" style="margin-left:auto"><b>${String(b).padStart(3,'0')}°T</b> ${Math.round(o.d)} NM · ${fmt(m)}</span></div>${met?`<div style="font:12px/1.35 ui-monospace,Menlo,monospace;margin-top:3px">${lwHl(met)}${lm?'':' <span class="k">(briefing copy)</span>'}</div>`:'<div class="k">no METAR</div>'}</div>`}).join('');
 $('#pane').innerHTML=`<h3>Divert from ${c.gps?'GPS position':'planned position at EET '+fmt(T)}</h3><p class="k" style="margin-top:0">${Math.abs(c.la).toFixed(2)}${c.la>=0?'N':'S'} ${Math.abs(c.lo).toFixed(2)}${c.lo>=0?'E':'W'} · times: ${Math.round(gs)} kt ${gsG?'GPS ground speed':'planned ground speed'} to 130 NM out, then 27 min to land · direct great circle, true bearings. Exclusions applied. Tap a field for full weather and NOTAMs.</p>${rows}`;
 const b=$('#dvb');if(b)b.classList.add('on')}
$('#pane').addEventListener('click',e=>{const r=e.target.closest('.dvr');if(r)choose(r.dataset.c)});
zbBtn('dvb','DIV','Divert: nearest fields from your position',()=>{dvShow();const p=$('#pane');p.scrollTop=0;if(innerWidth<=900)p.scrollIntoView({behavior:'smooth',block:'start'})});
document.querySelectorAll('.tabs button').forEach(b=>b.addEventListener('click',()=>{const d=$('#dvb');if(d)d.classList.remove('on')}));

// ---- 5. Traffic coloured by height relative to you ----
TF.own=+lsGet('fm_ownfl',0)||0;TF.near=lsGet('fm_tfnear','')==='1';
function tfOwn(){if(TF.own)return{ft:TF.own*100,geo:false};if(gOn&&G&&G.alt!=null&&G.alt>300)return{ft:G.alt*3.28084,geo:true};return null}
function tfRel(a){const o=tfOwn();if(!o)return null;const h=o.geo?(a.alt_geom??a.alt_baro):a.alt_baro;return typeof h==='number'?h-o.ft:null}
function tfVis(a){if(!TF.near)return true;const r=tfRel(a);return r==null||Math.abs(r)<=5000}
function tfColR(a){const r=tfRel(a);if(r==null)return tfCol(a);return Math.abs(r)<=2000?'#ff9500':r>0?'#2fb6ff':'#8e8e93'}
function tfRelTxt(a){const r=tfRel(a),o=tfOwn();if(r==null)return'';const v=Math.round(r/100)*100;return `<div style="color:${tfColR(a)};font-weight:700">${v===0?'Same level as you':Math.abs(v).toLocaleString()+' ft '+(v>0?'above':'below')+' you'}${o.geo?' (from GPS altitude, approx.)':''}</div>`}
function tfCtl(){let c=$('#tfctl');if(!TF.on){if(c)c.remove();return}if(c)return;
 $('#gpsbar').insertAdjacentHTML('beforebegin',`<div id="tfctl" class="gpsbar">Traffic colours: <b style="color:#ff9500">■ within 2,000 ft</b> <b style="color:#2fb6ff">■ above</b> <b style="color:#8e8e93">■ below</b> · your level FL<input type="text" id="ownfl" inputmode="numeric" maxlength="3" placeholder="GPS" value="${TF.own||''}"> <label style="white-space:nowrap"><input type="checkbox" id="tfnear" ${TF.near?'checked':''}> only ±5,000 ft</label><br><span style="color:var(--mute)">Leave FL blank to use GPS altitude (approx.). Without either, traffic is coloured by altitude band.</span></div>`);
 $('#ownfl').addEventListener('change',e=>{TF.own=+e.target.value.replace(/\D/g,'')||0;lsSet('fm_ownfl',TF.own||'');tfDraw();tfPop()});
 $('#tfnear').addEventListener('change',e=>{TF.near=e.target.checked;lsSet('fm_tfnear',TF.near?'1':'');tfDraw();tfPop()})}
$('#tfcb')&&$('#tfcb').addEventListener('click',()=>setTimeout(tfCtl,0));

// ---- 6. Pilot reports (turbulence / icing / thunderstorms), via the relay ----
var REP={on:lsGet('fm_rep','1')==='1',list:[],t:0},grep=document.createElementNS(NS,'g');grep.setAttribute('id','grep');gtf.parentNode.insertBefore(grep,gtf);
try{const c=JSON.parse(lsGet('fm_rep_cache','null'));if(c&&c.list){REP.list=c.list;REP.t=c.t}}catch(e){}
function repBox(){let la0=90,la1=-90,lo0=180,lo1=-180;D.prof.forEach(r=>{la0=Math.min(la0,r.la);la1=Math.max(la1,r.la);lo0=Math.min(lo0,r.lo);lo1=Math.max(lo1,r.lo)});return [Math.max(-90,la0-5),Math.max(-180,lo0-6),Math.min(90,la1+5),Math.min(180,lo1+6)].map(v=>v.toFixed(1)).join(',')}
async function repLoad(){if(!REP.on)return;const b=await tfCfg();if(!b||navigator.onLine===false)return;
 try{const r=await fetch(`${b}/pirep?bbox=${repBox()}`,{cache:'no-store'});if(!r.ok)return;const j=await r.json();if(!Array.isArray(j.rep))return;REP.list=j.rep;REP.t=Date.now();lsSet('fm_rep_cache',JSON.stringify({list:REP.list,t:REP.t}))}catch(e){}repDraw();repBarTxt()}
function repSev(x){const s=(x.tb+' '+x.ic).toUpperCase();return /SEV|EXTRM/.test(s)?'sev':/MOD/.test(s)?'mod':'lgt'}
function repDraw(){grep.innerHTML='';if(!REP.on)return;const k=1/(2*view.s);
 grep.innerHTML=REP.list.map((x,i)=>{const[px,py]=P(x.lat,x.lon),sv=repSev(x),s=(sv==='sev'?9:sv==='mod'?7:5.5)*k,c=sv==='sev'?'#d6001c':x.ts?'#d6301f':x.ic&&!x.tb?'#2a7de1':'#e08a00';
  return x.ic&&!x.tb?`<rect class="pir" data-i="${i}" x="${px-s*.7}" y="${py-s*.7}" width="${s*1.4}" height="${s*1.4}" transform="rotate(45 ${px} ${py})" fill="${c}"/>`:`<path class="pir" data-i="${i}" d="M${px},${py-s} L${px+s*.9},${py+s*.6} L${px-s*.9},${py+s*.6}Z" fill="${c}"/>`}).join('')}
function repShow(i){const x=REP.list[i];if(!x)return;tab='rep';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected','false'));const age=Math.round((Date.now()/1000-x.t)/60);
 $('#pane').innerHTML=`<h3>Pilot report · ${esc(x.type||'')}</h3><div class="nm">FL${String(x.fl||0).padStart(3,'0')} · ${new Date(x.t*1000).toISOString().slice(11,16).replace(':','')}Z (${age} min ago)</div>
 ${x.tb?`<div style="margin-top:6px;color:var(--warn);font-weight:700">Turbulence: ${esc(x.tb)}</div>`:''}${x.ic?`<div style="margin-top:4px;color:#2a7de1;font-weight:700">Icing: ${esc(x.ic)}</div>`:''}${x.ts?'<div style="margin-top:4px;color:var(--bad);font-weight:700">Thunderstorm reported</div>':''}
 <pre>${esc(x.raw)}</pre><p class="k">From aviationweather.gov (NOAA), last 3 hours. Coverage is best over North America, the North Atlantic and Europe; few reports elsewhere.</p>`;const p=$('#pane');p.scrollTop=0;if(innerWidth<=900)p.scrollIntoView({behavior:'smooth',block:'start'})}
svg.addEventListener('pointerup',e=>{if(moved)return;const el=document.elementFromPoint(e.clientX,e.clientY);if(el&&el.classList&&el.classList.contains('pir'))repShow(+el.dataset.i)});
function repBarTxt(){const b=$('#lwbar');if(!b)return;const sp=b.querySelector('span');if(!sp)return;let e=sp.querySelector('.repl');if(!e){sp.insertAdjacentHTML('beforeend','<br><span class="repl" style="font-size:13px"></span>');e=sp.querySelector('.repl')}
 e.innerHTML=REP.on?`<b>Pilot reports (PIREP):</b> ${REP.list.length} turbulence/icing/TS reports near the route, last 3 h${REP.t?' · checked '+new Date(REP.t).toISOString().slice(11,16)+'Z':''} · <span style="color:#e08a00">▲</span> turbulence <span style="color:#2a7de1">◆</span> icing, red = severe`:'<b>Pilot reports (REP):</b> off'}
const repB=zbBtn('repb','PIREP','Pilot reports (PIREPs): turbulence, icing and thunderstorms',()=>{REP.on=!REP.on;lsSet('fm_rep',REP.on?'1':'0');repB.classList.toggle('on',REP.on);repDraw();repBarTxt();if(REP.on)repLoad()});if(repB){repB.classList.toggle('on',REP.on);repB.style.fontSize='9.5px';repB.style.letterSpacing='-.2px'}

// ---- 7. Volcanic ash and tropical cyclone SIGMETs: labelled, with a warning when near the route ----
function vaNear(s){let best=1e9;for(const r of s._r)for(const p of r)for(let i=0;i<D.prof.length;i+=3){const q=D.prof[i];best=Math.min(best,gc(p.lat,p.lon,q.la,q.lo))}return s._x?0:best}
function vaMark(){gsg.querySelectorAll('.sgl').forEach(e=>e.remove());const warn=[];
 SG.forEach(s=>{if(s.hazard!=='VA'&&s.hazard!=='TC')return;const r=s._r[0];let la=0,lo=0;r.forEach(p=>{la+=p.lat;lo+=p.lon});la/=r.length;lo/=r.length;const[x,y]=P(la,lo);
  const t=document.createElementNS(NS,'text');t.setAttribute('class','sgl');t.setAttribute('x',x);t.setAttribute('y',y);t.setAttribute('text-anchor','middle');t.setAttribute('fill',SGC[s.hazard]);t.textContent=s.hazard==='VA'?'VA':'TC';gsg.appendChild(t);
  const d=vaNear(s);if(d<400)warn.push({s,d})});
 const b=$('#lwbar');if(!b||!warn.length)return;const sp=b.querySelector('span');sp.querySelectorAll('.lwva').forEach(e=>{const p=e.previousSibling;if(p&&p.nodeName==='BR')p.remove();e.remove()});
 sp.insertAdjacentHTML('beforeend','<br><span class="lwva" style="font-size:13px;color:var(--bad);font-weight:700">⚠ '+warn.map(w=>`${w.s.hazard==='VA'?'Volcanic ash':'Tropical cyclone'} SIGMET (${esc(w.s.firName||w.s.firId||'')}) ${w.d===0?'on your route':Math.round(w.d)+' NM from the route'}`).join(' · ')+' — tap it on the map</span>')}
function sglScale(){const k=1/(2*view.s);gsg.querySelectorAll('.sgl').forEach(t=>t.setAttribute('font-size',16*k))}

// hooks
var _xU=update;update=function(){_xU();plBar();if(tab==='div')dvShow()};
var _xA=apply;apply=function(){_xA();repDraw();sglScale()};
var _xL=lwLoad;lwLoad=async function(m){await _xL(m);vaMark();sglScale();await repLoad();repBarTxt();if(TF.on)tfCtl()};
repDraw();

// ================= Extras 2: decision-point countdown, MORA strip, fuel log, day/night =================
(function(){const s=document.createElement('style');s.textContent=`
#dpb{position:absolute;left:10px;top:10px;max-width:calc(100% - 130px);background:var(--card);border:1px solid var(--line);border-left:5px solid var(--route);border-radius:6px;padding:5px 9px;font-size:13px;line-height:1.35;z-index:4;pointer-events:none}
#dpb b{color:var(--route)}
#morab{margin:0 0 8px;padding:6px 8px 4px;border:1px solid var(--line);border-radius:6px;background:var(--card);font-size:13px}
#morab svg{display:block;width:100%;height:64px}
.fl input{font:inherit;font-size:16px;width:5em;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink)}
.fl button{min-height:40px;padding:0 12px;border-radius:6px;border:1px solid var(--line);background:#0a84ff;color:#fff;font-weight:700}
.fl table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}.fl td,.fl th{border-bottom:1px solid var(--line);padding:4px 3px;text-align:right}.fl td:first-child,.fl th:first-child{text-align:left}
.night{fill:#00142b;fill-opacity:.13;pointer-events:none}:root[data-theme=dark] .night{fill:#000;fill-opacity:.35}
.dpm{fill:var(--route);stroke:var(--card);vector-effect:non-scaling-stroke;stroke-width:1.2}`;document.head.appendChild(s)})();
const DPS=(CFG.dps&&CFG.dps.length?CFG.dps:(CFG.dp?[{la:CFG.dp[0],lo:CFG.dp[1],n:CFG.dp[2],b:'',a:'',t:alongTrack(CFG.dp[0],CFG.dp[1]).t}]:[])).slice().sort((a,b)=>a.t-b.t);
function nowMs(){return (gOn&&G)||cOn?Date.now():FDATE*1000+(D.TO+T)*60000}

// ---- 1. Next decision point ----
var gdp=document.createElementNS(NS,'g');gtf.parentNode.insertBefore(gdp,gtf);
function dpDraw(){const k=1/(2*view.s),s=6*k;gdp.innerHTML=DPS.map((d,i)=>{const[x,y]=P(d.la,d.lo);return `<rect class="dpm" x="${x-s}" y="${y-s}" width="${2*s}" height="${2*s}" transform="rotate(45 ${x} ${y})"><title>DP ${i+1}: ${esc(d.n)}</title></rect>`}).join('')}
function dpBar(){let b=$('#dpb');if(!DPS.length){if(b)b.remove();return}
 if(!b){$('#mapw').insertAdjacentHTML('beforeend','<div id="dpb"></div>');b=$('#dpb')}
 const i=DPS.findIndex(d=>d.t>=T-0.5);if(i<0){b.style.display='none';return}b.style.display='';const d=DPS[i],m=Math.round(d.t-T);
 b.innerHTML=`<b>DP ${i+1}${DPS.length>1?'/'+DPS.length:''} ${m<=0?'now':'in '+fmt(m)}</b> · ${esc(d.n)} · EET ${fmt(d.t)} (${zt(d.t)})${d.b&&!d.esc?`<br>Before: ${esc(d.b)}<br>After: ${esc(d.a)}`:''}`}

// ---- 2. MORA strip (from the OFP navlog) ----
const MW=D.wp.filter(w=>w.m!=null);
function moraAt(t){let m=null;for(let i=0;i<MW.length;i++){if(MW[i].t>=t){m=MW[i].m;break}}return m==null&&MW.length?MW[MW.length-1].m:m}
function moraBar(){if(MW.length<3)return;let b=$('#morab');if(!b){$('.ctl').insertAdjacentHTML('afterend','<div id="morab"></div>');b=$('#morab')}
 const W=600,H=64,mx=Math.max(160,...MW.map(w=>w.m))*1.08,X=t=>t/EMAX*W,Y=m=>H-4-m/mx*(H-14);
 let p=`M0 ${H-4}`,prev=0;MW.forEach(w=>{p+=`L${X(prev).toFixed(1)} ${Y(w.m).toFixed(1)}L${X(w.t).toFixed(1)} ${Y(w.m).toFixed(1)}`;prev=w.t});p+=`L${W} ${H-4}Z`;
 const ahead=MW.filter(w=>w.t>T&&w.t<=T+60),top=ahead.reduce((a,w)=>!a||w.m>a.m?w:a,null),now=moraAt(T);
 b.innerHTML=`<b>MORA</b> (OFP navlog, per leg): now <b>${now!=null?(now*100).toLocaleString()+' ft':'?'}</b>${top?` · next 60 min max <b style="color:${top.m>=100?'var(--bad)':'inherit'}">${(top.m*100).toLocaleString()} ft</b> (to ${esc(top.n)}, EET ${fmt(top.t)})`:''}
 <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${Y(100)}" y2="${Y(100)}" stroke="var(--bad)" stroke-dasharray="4 3" stroke-width="1" vector-effect="non-scaling-stroke"/>
 <path d="${p}" fill="color-mix(in srgb,var(--route) 22%,transparent)" stroke="var(--route)" stroke-width="1.2" vector-effect="non-scaling-stroke"/>
 <line x1="${X(T)}" x2="${X(T)}" y1="0" y2="${H}" stroke="var(--ink)" stroke-width="2" vector-effect="non-scaling-stroke"/>
 <text x="4" y="${Y(100)-3}" font-size="10" fill="var(--bad)">10,000 ft</text></svg>`}

// ---- 3. Fuel log ----
const FLK='fm_fuel_'+(document.documentElement.dataset.fdate||'')+'_'+D.TO;
function flGet(){try{return JSON.parse(lsGet(FLK,'[]'))||[]}catch(e){return[]}}
const XF=CFG.xf!=null?CFG.xf:0,RF=D.prof[D.prof.length-1].r,FRF=CFG.frf!=null?CFG.frf:null;
function flExp(t){return at(Math.max(0,Math.min(EMAX,t))).r+XF}
function flShow(){tab='fuel';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t==='fuel'));
 const L=flGet().sort((a,b)=>a.t-b.t);let proj='';
 if(L.length){const l=L[L.length-1],dl=l.f-flExp(l.t);let rate=0;if(L.length>1){const f=L[0],df=f.f-flExp(f.t);if(l.t-f.t>=10)rate=(dl-df)/(l.t-f.t)}
  const land=RF+XF+dl+rate*(EMAX-l.t);
  proj=`<p style="margin:8px 0"><b>Projected landing fuel: ${land.toFixed(1)} t</b> (plan ${(RF+XF).toFixed(1)} t with contingency and extra unused). Now ${dl>=0?'+':''}${dl.toFixed(1)} t vs plan${L.length>1&&rate?`, trend ${rate>0?'+':''}${(rate*60).toFixed(2)} t/h`:''}.<br><span class="k">Alternate + final reserve (OFP REMF at destination): ${RF.toFixed(1)} t${FRF!=null?` · final reserve ${FRF.toFixed(1)} t`:''}.${land<RF+1&&land>=RF?' <b style="color:var(--bad)">Projected within 1 t of it.</b>':''}</span></p>`+
  (land<RF?`<p style="margin:6px 0;padding:6px 8px;border-left:4px solid ${FRF!=null&&land<FRF+1?'var(--bad)':'var(--warn)'};background:var(--card)"><b>Projected landing fuel below alternate + final reserve.</b> Continue to the destination only if a safe landing can be made at two different aerodromes with at least final reserve fuel (OM-A 8.3.7.2.1); otherwise consider speed/CI, directs, a better FL or a closer alternate (8.3.7.1).`+
   (FRF!=null&&land<FRF+1?`<br><b style="color:var(--bad)">Near final reserve (${FRF.toFixed(1)} t).</b> When committed to land and any change could mean landing below FRF: declare <b>MINIMUM FUEL</b> (8.3.7.4). If the fuel at the nearest aerodrome where a safe landing can be made would be below FRF: <b>MAYDAY MAYDAY MAYDAY FUEL</b> (8.3.7.5).`:'')+`</p>`:'')}
 $('#pane').innerHTML=`<div class="fl"><h3>Fuel log</h3><p class="k" style="margin-top:0">Enter fuel on board. It is logged at the current EET ${fmt(T)} (${zt(T)}) — GPS, clock or slider — and compared with OFP REMF + ${XF.toFixed(1)} t (contingency and extra fuel).</p>
 <input id="flin" inputmode="decimal" placeholder="FOB t"> <button id="flgo">Log at ${fmt(T)}</button>${proj}
 <table><tr><th>Time</th><th>EET</th><th>FOB</th><th>Plan</th><th>Diff</th><th></th></tr>${L.map((e,i)=>{const x=flExp(e.t),df=e.f-x;return `<tr><td>${esc(e.z)}</td><td>${fmt(e.t)}</td><td>${e.f.toFixed(1)}</td><td>${x.toFixed(1)}</td><td style="color:${df<-0.5?'var(--bad)':df>0.5?'var(--ok)':'inherit'}">${df>=0?'+':''}${df.toFixed(1)}</td><td><a href="#" data-del="${i}">✕</a></td></tr>`}).join('')}</table>
 <p class="k">Saved on this device only, for this flight.</p></div>`;
 $('#flgo').onclick=()=>{const v=parseFloat(($('#flin').value||'').replace(',','.'));if(!(v>0&&v<400))return;const L2=flGet();L2.push({t:T,f:v,z:(gOn&&G)||cOn?new Date().toISOString().slice(11,16).replace(':','')+'Z':zt(T)});lsSet(FLK,JSON.stringify(L2));flShow()};
 $('#pane').querySelectorAll('[data-del]').forEach(a=>a.onclick=ev=>{ev.preventDefault();const L2=flGet().sort((a,b)=>a.t-b.t);L2.splice(+a.dataset.del,1);lsSet(FLK,JSON.stringify(L2));flShow()})}
(function(){const tb=document.querySelector('.tabs');if(!tb)return;const b=document.createElement('button');b.setAttribute('role','tab');b.dataset.t='fuel';b.textContent='Fuel';b.setAttribute('aria-selected','false');tb.appendChild(b);
 b.addEventListener('click',()=>{flShow();const d=$('#dvb');if(d)d.classList.remove('on')})})();

// ---- 4. Day / night ----
function sunSub(ms){const d=ms/864e5-10957.5,g=rad((357.529+0.98560028*d)%360),q=(280.459+0.98564736*d)%360,L=rad(q+1.915*Math.sin(g)+0.020*Math.sin(2*g)),e=rad(23.439-0.00000036*d);
 const dec=Math.asin(Math.sin(e)*Math.sin(L)),ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),gmst=(18.697374558+24.06570982441908*d)%24;
 let lon=(ra*180/Math.PI-gmst*15)%360;if(lon>180)lon-=360;if(lon<-180)lon+=360;return{dec,lon}}
function sunAlt(la,lo,ms){const s=sunSub(ms),h=rad(lo-s.lon);return Math.asin(Math.sin(rad(la))*Math.sin(s.dec)+Math.cos(rad(la))*Math.cos(s.dec)*Math.cos(h))*180/Math.PI}
var gnt=document.createElementNS(NS,'g');gg.parentNode.insertBefore(gnt,gg.nextSibling);
function ntDraw(){const s=sunSub(nowMs()),pts=[];for(let lo=-180;lo<=180;lo+=3){const la=Math.atan(-Math.cos(rad(lo-s.lon))/Math.tan(s.dec))*180/Math.PI;pts.push(P(la,lo))}
 const pole=s.dec<0?85:-85;pts.push(P(pole,180),P(pole,-180));gnt.innerHTML=`<polygon class="night" points="${pts.map(p=>p.join(',')).join(' ')}"/>`}
function sunTimes(la,lo,dayMs){const out={};let prev=sunAlt(la,lo,dayMs)>-0.833;for(let m=5;m<=1440;m+=5){const ms=dayMs+m*60000,up=sunAlt(la,lo,ms)>-0.833;if(up!==prev){out[up?'rise':'set']=new Date(ms).toISOString().slice(11,16).replace(':','')+'Z'}prev=up}return out}
function sunLine(a,t){const ms=FDATE*1000+(D.TO+t)*60000,day=Math.floor(ms/864e5)*864e5,st=sunTimes(a.la,a.lo,day),alt=sunAlt(a.la,a.lo,ms);
 return `${alt>0?'☀ day':alt>-6?'◐ twilight':'☾ night'} at your time there (${zt(t)}) · ${new Date(day).toISOString().slice(5,10)}: sunrise ${st.rise||'—'}, sunset ${st.set||'—'}`}
var _sRF=renderField;renderField=function(){_sRF();const a=A[sel];if(!a)return;const t=a.c===D.wp[D.wp.length-1].n?EMAX:a.ct;$('#pane').insertAdjacentHTML('beforeend',`<div class="k" style="margin-top:10px">${sunLine(a,t)}</div>`)};

// hooks
var _x2U=update;update=function(){_x2U();dpBar();moraBar();ntDraw();
 const c=cur(),alt=sunAlt(c.la,c.lo,nowMs()),r=$('#read');if(r&&r.children[2]){let e=r.children[2].querySelector('.dn');if(!e){r.children[2].insertAdjacentHTML('beforeend','<span class="dn" style="display:block;font-size:12px"></span>');e=r.children[2].querySelector('.dn')}e.textContent=alt>0?'☀ day at the aircraft':alt>-6?'◐ twilight at the aircraft':'☾ night at the aircraft'}
 if(tab==='fuel'&&!(document.activeElement&&document.activeElement.id==='flin'))flShow()};
var _x2A=apply;apply=function(){_x2A();dpDraw()};
dpDraw();update();

// ================= FIR boundaries (VATSpy data, approximate) and next-FIR readout =================
(function(){if(typeof FIRP==='undefined')return;const s=document.createElement('style');s.textContent='.firb{fill:none;stroke:#7a5ea8;stroke-opacity:.55;stroke-dasharray:5 3;vector-effect:non-scaling-stroke;stroke-width:.9;pointer-events:none}.firl{font-weight:700;font-family:ui-monospace,Menlo,monospace;fill:#6a4fa0;paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke;stroke-linejoin:round;pointer-events:none;text-anchor:middle}:root[data-theme=dark] .firb{stroke:#b39ddb}:root[data-theme=dark] .firl{fill:#c9b6ff}';document.head.appendChild(s)})();
var gfir=document.createElementNS(NS,'g');gg.parentNode.insertBefore(gfir,gg.nextSibling);
const RF2=FIRS.filter((f,i)=>FIRS.findIndex(x=>x[0]===f[0])===i);
function firDraw(){if(typeof FIRP==='undefined')return;const k=1/(2*view.s);
 let h=`<path class="firb" d="${FIRP}"/>`;
 const ci=FIRS.reduce((a,f,i)=>f[1]<=T?i:a,0),show=new Set([FIRS[ci][0],(FIRS[ci+1]||[])[0]]);
 RF2.forEach(([f,t])=>{if(view.s<2.2&&!show.has(f))return;const L=FIRL[f];const pos=L?P(L[0],L[1]):(()=>{const a=at(t+5);return P(a.la,a.lo)})();
  h+=`<text class="firl" x="${pos[0]}" y="${pos[1]}" font-size="${11*k}">${esc(f)} ${fmt(t)}</text>`});
 gfir.innerHTML=h}
function firNext(){const r=$('#read');if(!r||!r.children[2])return;const nx=FIRS.find(f=>f[1]>T);let e=r.children[2].querySelector('.nf');
 if(!e){r.children[2].insertAdjacentHTML('beforeend','<span class="nf" style="display:block;font-size:12px"></span>');e=r.children[2].querySelector('.nf')}
 e.textContent=nx?`Next FIR ${nx[0]} at ${fmt(nx[1])} (${zt(nx[1])}), in ${fmt(nx[1]-T)}`:''}
var _fA=apply;apply=function(){_fA();firDraw()};var _fU=update;update=function(){_fU();firNext();firDraw()};
firDraw();firNext();

// ================= Equal-time points (estimate) and in-app alerts =================
(function(){const s=document.createElement('style');s.textContent=`
.etp{font-weight:700;font-family:ui-monospace,Menlo,monospace;fill:#0a6c74;paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke;stroke-linejoin:round;pointer-events:none}:root[data-theme=dark] .etp{fill:#6fe0e8}
.etpm{fill:#0a6c74;stroke:var(--card);vector-effect:non-scaling-stroke;stroke-width:1.2}
#alrt{position:sticky;top:0;z-index:20;margin:0 max(3vw,14px) 8px;border:2px solid var(--bad);background:color-mix(in srgb,var(--bad) 10%,var(--card));border-radius:8px;padding:8px 10px;font-size:14px}
#alrt ul{margin:4px 0 6px 18px;padding:0}#alrt button{min-height:36px;padding:0 12px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:700;margin-right:6px}`;document.head.appendChild(s)})();
// ---- Equal-time points between consecutive nearest D/A1/A2 fields (planned TAS, OFP winds) ----
const TAS=CFG.tas||480,DAF=D.apts.filter(a=>DA.has(a.k));
function wAt(t){const w=D.wp.find(x=>x.t>=t&&x.wd!=null)||[...D.wp].reverse().find(x=>x.wd!=null);return w?{d:w.wd,s:w.ws}:{d:0,s:0}}
function tTo(p,a,t){const d=gc(p.la,p.lo,a.la,a.lo),b=rad(brg(p.la,p.lo,a.la,a.lo)),w=wAt(t),wd=rad(w.d),hw=w.s*Math.cos(wd-b),xw=w.s*Math.sin(wd-b);return divMin(d,Math.sqrt(Math.max(1,TAS*TAS-xw*xw))-hw)}
const ETPS=(function(){const S=D.prof,near=S.map(r=>{let best=null,bd=1e9;DAF.forEach(a=>{if(excl(a,r.t)||gc(r.la,r.lo,a.la,a.lo)>900)return;const d=tTo(r,a,r.t);if(d<bd){bd=d;best=a}});return best});
 let bands=[];near.forEach((a,i)=>{if(!a)return;const l=bands[bands.length-1];if(l&&l.a===a)l.j1=i;else bands.push({a,j0:i,j1:i})});
 bands=bands.filter(x=>S[x.j1].t-S[x.j0].t>=6).reduce((o,x)=>{const l=o[o.length-1];if(l&&l.a===x.a)l.j1=x.j1;else o.push(x);return o},[]);
 const out=[];for(let k=1;k<bands.length;k++){const A_=bands[k-1].a,B_=bands[k].a,f=j=>tTo(S[j],A_,S[j].t)-tTo(S[j],B_,S[j].t);let bj=-1;
  for(let j=bands[k-1].j0;j<bands[k].j1;j++){if(Math.sign(f(j))!==Math.sign(f(j+1))){bj=Math.abs(f(j))<Math.abs(f(j+1))?j:j+1;break}}
  if(bj<0)bj=bands[k].j0;const p=S[bj];out.push({t:p.t,la:p.la,lo:p.lo,a:A_.c,b:B_.c,m:Math.round(tTo(p,A_,p.t))})}
 return out.filter(e=>e.m>=20&&e.t>15&&e.t<EMAX-15)})();
var getp=document.createElementNS(NS,'g');gtf.parentNode.insertBefore(getp,gtf);
function etpDraw(){const k=1/(2*view.s);getp.innerHTML=ETPS.map(e=>{const[x,y]=P(e.la,e.lo);return `<circle class="etpm" cx="${x}" cy="${y}" r="${5*k}"><title>ETP ${e.a}/${e.b} at EET ${fmt(e.t)}</title></circle>${view.s>=1?`<text class="etp" x="${x+6*k}" y="${y+12*k}" font-size="${10*k}">ETP ${e.a}/${e.b}</text>`:''}`}).join('')}
function etpLine(){const b=$('#dpb'),c=cur(),n=ETPS.find(e=>e.t>=T-0.5);
 let q=null,qt=1e9;DAF.forEach(a=>{if(excl(a,T)||gc(c.la,c.lo,a.la,a.lo)>900)return;const m=tTo(c,a,T);if(m<qt){qt=m;q=a}});
 const h=`<span class="etpl" style="display:block;color:#0a6c74">${q?`Quickest D/A1/A2: <b style="color:#0a6c74">${esc(q.c)}</b> ~${fmt(qt)}`:'<b>No D/A1/A2 field within 900 NM</b>'}${n?` · <b style="color:#0a6c74">ETP ${esc(n.a)}/${esc(n.b)}</b> in ${fmt(Math.max(0,n.t-T))} (EET ${fmt(n.t)}, ${zt(n.t)}, ~${fmt(n.m)} to either)`:' · no further ETPs (a D/A1/A2 field stays within ~20 min)'}</span>`;
 if(b&&b.style.display!=='none'){const o=b.querySelector('.etpl');if(o)o.remove();b.insertAdjacentHTML('beforeend',h)}
 else{let d=$('#dpb');if(!d){$('#mapw').insertAdjacentHTML('beforeend','<div id="dpb"></div>');d=$('#dpb')}d.style.display='';d.innerHTML=h}}
var _eA=apply;apply=function(){_eA();etpDraw()};var _eU=update;update=function(){_eU();etpLine()};

// ---- Alerts: new SIGMET on the route, VA/TC near it, destination/alternate TAF adds hazards, nearest field turns bad ----
const ALK='fm_alerts_'+(document.documentElement.dataset.fdate||'')+'_'+D.TO;
function alSeen(){try{return new Set(JSON.parse(lsGet(ALK,'[]')))}catch(e){return new Set()}}
function alItems(){const it=[];if(!LW)return it;const dest=D.wp[D.wp.length-1].n;
 SG.forEach(s=>{const id=(s.firId||'')+(s.seriesId||'')+s.validTimeFrom;if(s._x)it.push({k:'sg:'+id,t:`SIGMET ${s.hazard} (${s.firName||s.firId||''}, ${sgFL(s.base)}–${sgFL(s.top)}) on your route at EET ${fmt(s._x[0])}–${fmt(s._x[1])}`});
  else if((s.hazard==='VA'||s.hazard==='TC')){const d=vaNear(s);if(d<400)it.push({k:'va:'+id,t:`${s.hazard==='VA'?'Volcanic ash':'Tropical cyclone'} SIGMET ${Math.round(d)} NM from the route`})}});
 [dest,...(CFG.alts||[])].forEach(c=>{const a=A[c];if(!a)return;const n=lwNew(a);if(n&&(n.add.length||n.amd))it.push({k:'taf:'+c+n.iss,t:`${c} ${c===dest?'(destination)':'(alternate)'}: new TAF ${n.iss}Z${n.amd?' AMD':''}${n.add.length?' adds '+n.add.join(', '):''}`})});
 [dest,...(CFG.alts||[])].forEach(c=>{const m=LW.metar[c];if(!m)return;const h=[...lwHaz(m.raw)];if(h.length)it.push({k:'mt:'+c+lwIss(m.raw),t:`${c} METAR ${lwIss(m.raw).slice(2)}Z: ${h.join(', ')}`})});
 NR.slice(0,2).forEach(o=>{const m=LW.metar[o.a.c];if(!m)return;const h=[...lwHaz(m.raw)];if(h.length)it.push({k:'nr:'+o.a.c+lwIss(m.raw),t:`Nearest field ${o.a.c} METAR ${lwIss(m.raw).slice(2)}Z: ${h.join(', ')}`})});
 const seen=alSeen();return it.filter(x=>!seen.has(x.k))}
var alLast='';
function alShow(){const it=alItems();let b=$('#alrt');if(!it.length){if(b)b.remove();return}
 if(!b){document.querySelector('header').insertAdjacentHTML('afterend','<div id="alrt"></div>');b=$('#alrt')}
 const canN='Notification' in window&&Notification.permission!=='granted'&&Notification.permission!=='denied';
 b.innerHTML=`<b style="color:var(--bad)">⚠ ${it.length} new alert${it.length>1?'s':''}</b><ul>${it.map(x=>`<li>${esc(x.t)}</li>`).join('')}</ul><button id="alok">Seen</button>${canN?'<button id="alnt">🔔 Notify me</button>':''}`;
 $('#alok').onclick=()=>{const s=alSeen();it.forEach(x=>s.add(x.k));lsSet(ALK,JSON.stringify([...s]));alShow()};
 if(canN)$('#alnt').onclick=()=>Notification.requestPermission().then(()=>alShow());
 const sig=it.map(x=>x.k).join('|');if(sig!==alLast){const fresh=it.filter(x=>!alLast.includes(x.k));alLast=sig;
  if(fresh.length&&'Notification' in window&&Notification.permission==='granted'){const body=fresh.map(x=>x.t).join('\n'),title=document.title.replace(/ —.*/,'')+': '+fresh.length+' new alert'+(fresh.length>1?'s':'');
   (navigator.serviceWorker&&navigator.serviceWorker.ready?navigator.serviceWorker.ready.then(r=>r.showNotification(title,{body,tag:'fm-alert'})):Promise.reject()).catch(()=>{try{new Notification(title,{body})}catch(e){}})}}}
var _alL=lwLoad;lwLoad=async function(m){await _alL(m);alShow()};
setInterval(()=>{if(!document.hidden)alShow()},60000);
etpDraw();etpLine();
var _shL=lwLoad;lwLoad=async function(m){await _shL(m);satBarTxt();satHdQueue()};
satHdQueue();

// ================= Runways: wind components, runway in use from live traffic, METAR/NOTAM clues =================
(function(){const s=document.createElement('style');s.textContent=`.rwt{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0}.rwt td,.rwt th{border-bottom:1px solid var(--line);padding:3px 4px;text-align:right}.rwt td:first-child,.rwt th:first-child{text-align:left}.rwt tr.fav td{font-weight:700;background:color-mix(in srgb,var(--ok) 12%,transparent)}.rwt tr.cl td{color:var(--mute);text-decoration:line-through}`;document.head.appendChild(s)})();
const RW=typeof RWYS!=='undefined'?RWYS:{},RWOBS={};
function rwWind(m){const x=/\b(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)\b/.exec(m||'');if(!x)return null;const f=x[4]==='MPS'?1.944:1;return{d:x[1]==='VRB'?null:+x[1],s:Math.round(+x[2]*f),g:x[3]?Math.round(+x[3]*f):null}}
function rwEnds(c){const r=RW[c];if(!r)return[];const out=[];r.r.forEach(q=>{out.push({id:q[0],h:q[1],la:q[2],lo:q[3],L:q[8],cl:q[9]});out.push({id:q[4],h:q[5],la:q[6],lo:q[7],L:q[8],cl:q[9]})});return out}
function rwNotamClosed(c){const s=new Map();(typeof NOT!=='undefined'?NOT:[]).filter(n=>n.p===c).forEach(n=>{const re=/RWY\s*(\d\d[LCR]?)\s*\/\s*(\d\d[LCR]?)[^.;]{0,40}?(CLSD|CLOSED)/gi;let m;while((m=re.exec(n.x))){s.set(m[1],n.w||'');s.set(m[2],n.w||'')}});return s}
function rwLocal(a,b,la,lo){const k=Math.cos(rad(a));return{x:(lo-b)*60*k,y:(la-a)*60}}
async function rwPoll(c){const a=A[c];if(!a||!RW[c]||navigator.onLine===false)return;const base=await tfCfg();if(!base)return;
 try{const r=await fetch(`${base}/v2/lat/${a.la.toFixed(3)}/lon/${a.lo.toFixed(3)}/dist/25`);if(!r.ok)return;const j=await r.json(),el=RW[c].e||0,now=Date.now(),o=RWOBS[c]||(RWOBS[c]={seen:new Map(),scans:0,t0:now,last:0,n:0});
  o.scans++;o.last=now;o.n=(j.ac||[]).length;const ends=rwEnds(c);
  (j.ac||[]).forEach(ac=>{if(typeof ac.alt_baro!=='number'||ac.track==null)return;const agl=ac.alt_baro-el;if(agl>4000)return;
   ends.forEach(e=>{if(e.la==null)return;let dh=Math.abs(((ac.track-e.h)%360+540)%360-180);if(dh>20)return;const v=rwLocal(e.la,e.lo,ac.lat,ac.lon),hr=rad(e.h),s=v.x*Math.sin(hr)+v.y*Math.cos(hr),xt=v.x*Math.cos(hr)-v.y*Math.sin(hr);
    if(Math.abs(xt)>1.5)return;const vr=ac.baro_rate??ac.geom_rate??0;let kind=null;
    if(s<0.5&&s>-12&&(vr<-200||agl<2000))kind='arr';else if(s>e.L/6076*0.5&&s<12&&(vr>300||agl<2500))kind='dep';
    if(kind)o.seen.set(ac.hex+kind,{e:e.id,k:kind,t:now,cs:(ac.flight||ac.hex).trim()})})});
  for(const[k,v]of o.seen)if(now-v.t>20*60000)o.seen.delete(k)}catch(e){}
 if(tab==='field'&&sel===c){const bx=$('#rwbox');if(bx)bx.outerHTML=rwHtml(a)}}
var RWTIMER=null;
function rwHtml(a){const c=a.c;if(!RW[c])return'';const lm=LW&&LW.metar[c],met=lm?lm.raw:(a.lm||a.pm||''),w=rwWind(met),ends=rwEnds(c),nc=rwNotamClosed(c);let h='<div id="rwbox"><h4 style="margin:12px 0 4px">Runways</h4>';
 const o=RWOBS[c],by={};if(o&&o.scans){[...o.seen.values()].forEach(v=>{(by[v.e]=by[v.e]||{arr:0,dep:0})[v.k]++});const keys=Object.keys(by).sort((x,y)=>(by[y].arr+by[y].dep)-(by[x].arr+by[x].dep)),mins=Math.max(1,Math.round((Date.now()-o.t0)/60000));
  h+=keys.length?`<div><b>In use (live traffic, last ${Math.min(20,mins)} min):</b> ${keys.map(k=>`<b>${esc(k)}</b> ${by[k].arr?by[k].arr+' arr':''}${by[k].arr&&by[k].dep?', ':''}${by[k].dep?by[k].dep+' dep':''}`).join(' · ')}</div>`:`<div class="k">No arrivals or departures seen yet (${o.n} aircraft within 25 NM; watching for ${mins} min).</div>`}
 else h+=`<div class="k">${navigator.onLine===false?'Offline: runway in use from traffic needs a connection.':'Checking live traffic for arrivals and departures…'}</div>`;
 if(w){const rows=ends.map(e=>{if(w.d==null)return{e,hw:null,xw:null};const d=rad(w.d-e.h);return{e,hw:Math.round(w.s*Math.cos(d)),xw:Math.round(w.s*Math.sin(d)),gx:w.g?Math.round(w.g*Math.abs(Math.sin(d))):null}});
  const open=rows.filter(r=>!r.e.cl&&r.hw!=null),inuse=Object.keys(by).length>0,fav=!inuse&&w.s>=5&&open.length?open.reduce((a,b)=>b.hw>a.hw?b:a):null;
  h+=`<div class="k" style="margin-top:4px">Wind ${w.d==null?'VRB':String(w.d).padStart(3,'0')}/${w.s}${w.g?'G'+w.g:''} kt (${lm?'live METAR '+lwIss(met).slice(2)+'Z':'briefing METAR'})${w.s<5?' · light wind: no runway favoured by wind':''}. Runway true headings from OurAirports.</div>
  <table class="rwt"><tr><th>RWY</th><th>Length</th><th>Head(+)/tail(−)</th><th>Cross</th></tr>${rows.map(r=>`<tr class="${r===fav||by[r.e.id]?'fav':''}${r.e.cl?' cl':''}"><td>${esc(r.e.id)}${by[r.e.id]?` ★ in use <span style="font-weight:400">(${[by[r.e.id].arr?by[r.e.id].arr+' arr':'',by[r.e.id].dep?by[r.e.id].dep+' dep':''].filter(Boolean).join(', ')})</span>`:r===fav?' ★':''}</td><td>${Math.round(r.e.L*0.3048).toLocaleString()} m</td><td>${r.hw==null?'—':(r.hw>0?'+':'')+r.hw+' kt'}</td><td>${r.xw==null?'—':Math.abs(r.xw)+(r.gx?' (G'+r.gx+')':'')+' kt '+(r.xw>0?'from R':r.xw<0?'from L':'')}</td></tr>`).join('')}</table>
  ${inuse?`<div class="k">★ in use: seen from live traffic in the last 20 min.</div>`:fav?`<div class="k">★ favoured by wind only (no traffic seen yet). Noise rules and preferred runways can differ.</div>`:''}`}
 else h+=`<div class="k">No wind in the latest METAR.</div><div class="k">Runways: ${ends.map(e=>esc(e.id)).join(', ')}</div>`;
 const rv=[...new Set([...met.matchAll(/\bR(\d\d[LCR]?)\/[PM]?\d{4}/g)].map(m=>m[1]))],rk=[...new Set([...met.matchAll(/\bRWY\s?(\d\d[LCR]?)\s+\d{3}\d{2}/g)].map(m=>m[1]))];
 if(rv.length||rk.length)h+=`<div class="k">METAR mentions ${rv.length?'RVR for '+rv.join(', '):''}${rv.length&&rk.length?'; ':''}${rk.length?'wind for '+rk.join(', '):''} (often the runways in use).</div>`;
 const rn=(typeof NOT!=='undefined'?NOT:[]).filter(n=>n.p===c&&/\bRWY|\bRUNWAY|\bILS\b|\bLOC\b|\bGP\b|\bPAPI\b|\bALS\b|\bTHR\b|\bTORA\b|\bLDA\b|\bLVP\b|\bCAT I/i.test(n.x+' '+n.id));
 h+=`<h4 style="margin:10px 0 4px">Runway NOTAMs (from the briefing)</h4>`+(rn.length?rn.map(n=>`<div style="font-size:13px;margin:0 0 6px;padding-left:8px;border-left:3px solid var(--warn)"><b>${esc(n.id)}</b>${n.w?` <span class="k">· ${esc(n.w)}</span>`:''}<br>${esc(n.x)}</div>`).join(''):'<div class="k">None in the filtered briefing NOTAMs for this field. The full list is in the package.</div>');
 return h+'</div>'}
var _rwRF=renderField;renderField=function(){_rwRF();const a=A[sel];if(!a)return;$('#pane').insertAdjacentHTML('beforeend',rwHtml(a));
 clearInterval(RWTIMER);if(RW[a.c]&&navigator.onLine!==false){const c=a.c;if(!RWOBS[c]||Date.now()-RWOBS[c].last>25000)setTimeout(()=>rwPoll(c),50);RWTIMER=setInterval(()=>{if(tab==='field'&&sel===c&&!document.hidden)rwPoll(c);else clearInterval(RWTIMER)},30000)}};

// ---- Airports above traffic: traffic layer sits under the airport labels and pins ----
(function(){try{gt.parentNode.insertBefore(gtf,gt);const s=document.createElement('style');s.textContent='.lbl{font-weight:700}.tft{opacity:.85}';document.head.appendChild(s)}catch(e){}})();

// ================= OM-C company FIR rules (data injected per flight inside the encrypted page) =================
(function(){if(typeof OMCR==='undefined'||!OMCR.length)return;
const s=document.createElement('style');s.textContent=`
.omcf{fill:#e8a317;fill-opacity:.07;stroke:#d48a00;stroke-opacity:.85;stroke-width:1.6;vector-effect:non-scaling-stroke;cursor:pointer}.omcf.on{fill-opacity:.16}
.omct{font-weight:800;font-family:ui-monospace,Menlo,monospace;fill:#a86a00;paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke;stroke-linejoin:round;cursor:pointer}:root[data-theme=dark] .omct{fill:#ffc04d}
.omcn{display:block;font-size:12px;color:#a86a00;font-weight:700;cursor:pointer}:root[data-theme=dark] .omcn{color:#ffc04d}
.rl{border:1px solid var(--line);border-left:4px solid #d48a00;border-radius:8px;padding:8px 10px;margin:0 0 8px;font-size:13.5px}.rl.past{opacity:.55;border-left-color:var(--line)}.rl.now{border-color:#d48a00;background:color-mix(in srgb,#e8a317 9%,var(--card))}.rl.info{border-left-color:var(--line)}
.rl h4{margin:0 0 2px;font-size:14.5px}.rl ul{margin:4px 0 4px 16px;padding:0}.rl li{margin:2px 0}.rl .lim{font-weight:700;margin:3px 0}.rl details{margin-top:4px}.rl summary{color:var(--blue);font-weight:700;cursor:pointer}
.rl pre{white-space:pre-wrap;font:12.5px/1.4 -apple-system,system-ui,sans-serif;margin:6px 0 0;max-height:50vh;overflow:auto}.rl .st{float:right;font:700 12px ui-monospace,Menlo,monospace}.rl.flash{outline:3px solid #d48a00}
.dvx{text-decoration:line-through;opacity:.6}.omtag{display:inline-block;font-size:11px;font-weight:700;color:#a86a00;border:1px solid #d48a00;border-radius:5px;padding:0 4px;margin-left:4px}:root[data-theme=dark] .omtag{color:#ffc04d}`;document.head.appendChild(s);
const RBY={};OMCR.forEach(r=>r.firs.forEach(f=>{(RBY[f]=RBY[f]||[]).push(r)}));
const OCC=[];FIRS.forEach((x,i)=>{(RBY[x[0]]||[]).forEach(r=>OCC.push({r,f:x[0],t0:x[1],t1:(FIRS[i+1]||[0,EMAX])[1]}))});OCC.sort((a,b)=>a.t0-b.t0);
const RINGS={};Object.entries(OMCP).forEach(([f,d])=>{RINGS[f]=d.split('Z').filter(Boolean).map(r=>r.replace('M','').split('L').map(p=>p.trim().split(/\s+/).map(Number)))});
function pipXY(x,y,r){let ins=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if(((a[1]>y)!==(b[1]>y))&&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]))ins=!ins}return ins}
function inPoly(f,la,lo){const R=RINGS[f];if(!R)return null;const[x,y]=P(la,lo);return R.some(r=>pipXY(x,y,r))}
function inside(o){if(gOn&&G){const v=inPoly(o.f,G.la,G.lo);if(v!==null)return v}return T>=o.t0&&T<o.t1}
function nameOf(o){return o.r.title}
function lim(r){const a=[];if(r.minFL)a.push('min FL'+r.minFL);if(r.mel&&r.mel.length)a.push('dispatch: '+r.mel.join(', '));return a.join(' · ')}
// ---- 1. outlines and tags on the map; tap opens the Rules tab at that rule ----
const gom=document.createElementNS(NS,'g');gfir.parentNode.insertBefore(gom,gfir.nextSibling);
function omDraw(){const k=1/(2*view.s),now=new Set(OCC.filter(o=>!o.r.info&&inside(o)).map(o=>o.f));let h='';
 Object.keys(OMCP).forEach(f=>{const r=RBY[f].find(x=>!x.info);if(!r)return;h+=`<path class="omcf${now.has(f)?' on':''}" data-r="${r.id}" d="${OMCP[f]}"><title>${esc(r.title)} — company rules (tap)</title></path>`;
  const L=FIRL[f];if(L){const[x,y]=P(L[0],L[1]);h+=`<text class="omct" data-r="${r.id}" x="${x}" y="${y+14*k}" font-size="${12*k}">⚠ ${esc(f)}</text>`}});gom.innerHTML=h}
svg.addEventListener('pointerup',e=>{if(moved)return;const t=document.elementFromPoint(e.clientX,e.clientY);if(!t||!t.dataset||!t.dataset.r||!(t.classList.contains('omcf')||t.classList.contains('omct')))return;rlShow(t.dataset.r,true)});
// ---- 3. next / current rule FIR in the position box ----
function omNext(){const r=$('#read');if(!r||!r.children[2])return;let e=r.children[2].querySelector('.omcn');
 if(!e){r.children[2].insertAdjacentHTML('beforeend','<span class="omcn"></span>');e=r.children[2].querySelector('.omcn');e.onclick=()=>rlShow(e.dataset.r,true)}
 const big=OCC.filter(o=>!o.r.info),n=big.find(o=>inside(o)),x=n||big.find(o=>o.t0>T);
 if(!x){e.textContent='';return}e.dataset.r=x.r.id;const l=lim(x.r);
 e.textContent=n?`⚠ In ${x.f} — ${nameOf(x)}${l?' · '+l:''} · rules ›`:`⚠ Next rule FIR ${x.f} ${nameOf(x)} in ${fmt(x.t0-T)} (EET ${fmt(x.t0)}, ${zt(x.t0)})${l?' · '+l:''} ›`}
// ---- 3b. one brief line in the DP banner: rule FIR you are in, or the next within 30 min ----
function shortN(r){return r.title.replace(/ FIR.*| —.*| \(.*/,'').split('/').pop().trim()}
function brief(r){if(r.minFL)return 'min FL'+r.minFL;const k=(r.key&&r.key[0])||'';return k.length>48?k.slice(0,46).replace(/\s+\S*$/,'')+'…':k}
function omDp(){const b=$('#dpb');if(!b)return;b.querySelectorAll('.omdl').forEach(x=>x.remove());const big=OCC.filter(o=>!o.r.info);
 const L=[];big.filter(o=>inside(o)).forEach(o=>L.push([o,`⚠ In ${o.f} ${shortN(o.r)} · ${brief(o.r)}${o.t1>T&&o.t1<EMAX?' · exit '+fmt(o.t1-T):''}`]));
 big.filter(o=>o.t0>T&&o.t0-T<=30&&!inside(o)).slice(0,2).forEach(o=>L.push([o,`⚠ ${o.f} ${shortN(o.r)} in ${fmt(o.t0-T)} · ${brief(o.r)}`]));
 L.slice(0,2).forEach(([o,t])=>{const e=document.createElement('span');e.className='omdl omcn';e.style.cssText='display:block;font-size:inherit;margin-top:2px;pointer-events:auto';e.textContent=t+' ›';e.onclick=ev=>{ev.stopPropagation();rlShow(o.r.id,true)};b.appendChild(e)})}
// ---- 4. banner 10 min before each rule FIR and while inside it (live: GPS or clock only) ----
var _omAI=alItems;alItems=function(){const it=_omAI();const lv=gOn||cOn,seen=alSeen();
 OCC.forEach(o=>{if(o.r.info||T<o.t0-10||!(inside(o)||T<o.t0))return;const k='omc:'+o.r.id+':'+o.t0+(lv?'':':s');if(seen.has(k))return;const l=lim(o.r);
  it.push({k,t:`${lv?'':'[slider EET '+fmt(T)+'] '}${o.f} ${nameOf(o)} ${T<o.t0?'in '+fmt(o.t0-T)+' (EET '+fmt(o.t0)+', '+zt(o.t0)+')':'— you are in it'}: ${l?l+'. ':''}${o.r.key.slice(0,2).join(' ')} (OM-C ${o.r.section}; Rules tab for more)`})});return it};
var omSig='';function omAlert(){const sig=OCC.filter(o=>!o.r.info&&T>=o.t0-10&&(inside(o)||T<o.t0)).map(o=>o.r.id+o.t0).join();if(sig!==omSig){omSig=sig;alShow()}}
// ---- 7. DIV and Nearest lists follow the diversion rules of the FIR you are in ----
function omDiv(sel){const c=cur(),here=OCC.filter(o=>(o.r.divout||o.r.excl)&&inside(o));if(!here.length)return;const p=$('#pane');
 let note='';here.forEach(o=>{if(o.r.divout)note+=`<div>⚠ <b>${esc(o.f)}</b>: ${esc(o.r.divout)} (OM-C ${o.r.section}).</div>`;if(o.r.excl)Object.entries(o.r.excl).forEach(([a,w])=>note+=`<div>⚠ <b>${esc(a)}</b> ${esc(w)}.</div>`)});
 const h=p.querySelector('h3')||p.firstElementChild;if(h)h.insertAdjacentHTML('afterend',`<div class="k" style="color:#a86a00;margin:0 0 6px">${note}</div>`);
 p.querySelectorAll(sel).forEach(row=>{const a=A[row.dataset.c];if(!a)return;let tag='';
  here.forEach(o=>{if(o.r.excl&&o.r.excl[a.c]){row.classList.add('dvx');tag+=`<span class="omtag">not available (${esc(o.f)})</span>`}
   else if(o.r.divout&&inPoly(o.f,a.la,a.lo))tag+=`<span class="omtag">inside ${esc(o.f)} — outside preferred if not time-critical</span>`});
  if(tag){const b=row.querySelector('b');(b||row).insertAdjacentHTML('afterend',tag)}})}
var _omDv=dvShow;dvShow=function(){_omDv();omDiv('.dvr')};
var _omRN=renderNear;renderNear=function(){_omRN();omDiv('.row')};
// ---- 9. Rules tab ----
let rlSig='';
function rlSt(o){if(inside(o))return['now','IN FIR · exit '+(o.t1>T?'in '+fmt(o.t1-T):'')];if(T>=o.t1)return['past','✓ passed'];return['next','in '+fmt(o.t0-T)]}
function rlShow(focus,go){tab='rules';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t==='rules'));const d=$('#dvb');if(d)d.classList.remove('on');
 const p=$('#pane'),open=new Set([...p.querySelectorAll('.rl details[open]')].map(x=>x.dataset.k));
 p.innerHTML=`<h3>Company rules on this route</h3><p class="k" style="margin-top:0">OM-C rules for the FIRs in this flight plan, in order. Times from the OFP FIR entry EETs${gOn&&G?'; “in FIR” from your GPS position and the (approximate) FIR outline':''}. Summary only — the OM-C text governs.</p>`+
 OCC.map((o,i)=>{const[c,st]=rlSt(o),r=o.r,k=r.id+o.t0,l=lim(r);
  return `<div class="rl ${c}${r.info?' info':''}" data-k="${k}" data-r="${r.id}"><span class="st" data-i="${i}">${esc(st)}</span><h4>${esc(o.f)} · ${esc(r.title)}</h4>
  <div class="k">EET ${fmt(o.t0)}–${fmt(o.t1)} (${zt(o.t0)}–${zt(o.t1)}) · OM-C ${esc(r.section)}</div>${l?`<div class="lim">${esc(l)}</div>`:''}
  <ul>${r.key.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${r.divout?`<div class="k">⚠ Diversions: ${esc(r.divout)}</div>`:''}${r.excl?Object.entries(r.excl).map(([a,w])=>`<div class="k">⚠ ${esc(a)} ${esc(w)}</div>`).join(''):''}
  <details data-k="${k}"${open.has(k)?' open':''}><summary>Full OM-C text</summary><pre>${esc(r.text)}</pre></details></div>`}).join('')+`<p class="k">${esc(OMCS)}</p>`;
 rlSig=OCC.map(o=>rlSt(o)[0]).join();
 if(focus){const el=p.querySelector(`.rl[data-r="${focus}"]`);if(el){el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1600);if(go){p.scrollTop=el.offsetTop-p.offsetTop-6;if(innerWidth<=900)el.scrollIntoView({behavior:'smooth',block:'start'})}}}}
function rlTick(){if(tab!=='rules')return;const sig=OCC.map(o=>rlSt(o)[0]).join();if(sig!==rlSig){rlShow();return}document.querySelectorAll('.rl .st').forEach(e=>{e.textContent=rlSt(OCC[+e.dataset.i])[1]})}
(function(){const tb=document.querySelector('.tabs');if(!tb)return;const b=document.createElement('button');b.setAttribute('role','tab');b.dataset.t='rules';b.textContent='Rules';b.setAttribute('aria-selected','false');tb.appendChild(b);b.addEventListener('click',()=>rlShow())})();
var _omA=apply;apply=function(){_omA();omDraw()};var _omU=update;update=function(){_omU();omNext();omDp();omDraw();omAlert();rlTick()};
omDraw();omNext();omDp();
window.rlShowFM=rlShow;
})();

// ---- OM-A 8.3.7.1: fuel checks at intervals not exceeding 60 min (reminder when GPS or clock is on) ----
(function(){var _fAI=alItems;alItems=function(){const it=_fAI();if(!(gOn||cOn)||T<60||T>EMAX-20)return it;
 const L=flGet(),last=L.length?Math.max(...L.map(e=>e.t)):0;if(T-last<60)return it;const k='fuel:'+Math.floor((T-last)/60)+':'+last;
 if(alSeen().has(k))return it;it.push({k,t:`No fuel check logged for ${fmt(T-last)} — OM-A 8.3.7.1 asks for one at least every 60 min. Log FOB in the Fuel tab.`});return it}})();

if(!window.refOpen)window.refOpen=function(file,title,tabs,pg){const me=new URLSearchParams(location.search).get('f')||'';location.href='ofp.html?f='+encodeURIComponent(file)+'&t='+encodeURIComponent(title)+(tabs?'&s='+encodeURIComponent(tabs):'')+(pg?'&p='+pg:'')+(me?'&back='+encodeURIComponent('flight.html?f='+me):'')};
// ================= Escape procedures (OFP depressurisation diversions, cfg.dps[].esc from tools/escape.py) =================
(function(){if(!DPS.some(d=>d.esc))return;
const s=document.createElement('style');s.textContent=`
.escp{fill:none;stroke:var(--route);vector-effect:non-scaling-stroke;stroke-width:1.6;stroke-dasharray:5 4;opacity:.35;pointer-events:none}
.escp.on{stroke-width:3.4;opacity:.95;stroke-dasharray:9 5}.escb{fill:none;stroke:var(--route);vector-effect:non-scaling-stroke;stroke-width:9;opacity:.18;stroke-linecap:round;pointer-events:none}
.esct{font-weight:700;font-family:ui-monospace,Menlo,monospace;fill:var(--route);paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke;stroke-linejoin:round;pointer-events:none}
.escl{display:block;margin-top:2px;font-weight:700;color:var(--route);pointer-events:auto;cursor:pointer}
.ec{border:1px solid var(--line);border-left:4px solid var(--route);border-radius:8px;padding:8px 10px;margin:0 0 8px;font-size:13.5px}.ec.on{background:color-mix(in srgb,var(--route) 7%,var(--card));border-color:var(--route)}
.ec h4{margin:0 0 3px;font-size:14.5px}.ec pre{white-space:pre-wrap;font:12.5px/1.4 ui-monospace,Menlo,monospace;margin:4px 0;padding:5px 7px;background:var(--bg);border-radius:5px}
.ec .big{font-size:15px;font-weight:700;margin:4px 0}.ec .wx{font:12px/1.35 ui-monospace,Menlo,monospace;margin:3px 0;white-space:pre-wrap}.tabs{overflow-x:auto;scrollbar-width:none}.tabs::-webkit-scrollbar{display:none}.tabs button{flex:1 0 auto;padding:0 8px;white-space:nowrap}@media (max-width:440px){.tabs button{font-size:13.5px;padding:0 6px}}
.ec button{min-height:36px;padding:0 12px;border-radius:6px;border:1px solid var(--line);background:var(--card);color:var(--blue);font-weight:700;margin-top:4px}`;document.head.appendChild(s);
const RW=D.wp.filter(w=>w.la!=null);
function rIdx(n,t){let b=-1,bd=1e9;RW.forEach((w,i)=>{if(w.n===n&&Math.abs(w.t-t)<bd){bd=Math.abs(w.t-t);b=i}});return b}
const ESCAPT=c=>A[c]||null;
// active procedure: before the next DP use its "before"; after the last DP its "after"
function active(){const i=DPS.findIndex(d=>d.t>=T);if(i>=0)return{d:DPS[i],i,k:'b'};const d=DPS[DPS.length-1];return{d,i:DPS.length-1,k:'a'}}
function len(pts){let s=0;for(let i=1;i<pts.length;i++)s+=gc(pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1]);return s}
// path from a position: back = along the route to the origin, fwd = along the route to destination, pts = join the listed fixes where it is shortest
function path(pr,c,t0,dp){if(!pr)return null;
 if(pr.kind==='back'){const S=D.prof.filter(p=>p.t<=t0).reverse();return [[c.la,c.lo,''],...S.map(p=>[p.la,p.lo,'']).slice(1),[D.prof[0].la,D.prof[0].lo,pr.apt]]}
 if(pr.kind==='fwd'){const S=D.prof.filter(p=>p.t>=t0);return [[c.la,c.lo,''],...S.map(p=>[p.la,p.lo,'']),[D.prof[D.prof.length-1].la,D.prof[D.prof.length-1].lo,pr.apt]]}
 // progress along the procedure: find the leg (DP→fix1→fix2…) nearest the position and fly on to that leg's end fix
 const P_=pr.pts.map(p=>[p[0],p[1],p[2],p[3]]);if(!P_.length)return null;const L_=[[dp.la,dp.lo,'DP'],...P_];let bj=0,bd=1e9;
 for(let j=1;j<L_.length;j++){const a=L_[j-1],b=L_[j];for(let f=0;f<=1.0001;f+=0.1){const d=gc(c.la,c.lo,a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f);if(d<bd-0.01){bd=d;bj=j-1+(f>0.999?1:0)}}}
 return [[c.la,c.lo,''],...P_.slice(Math.min(bj,P_.length-1))]}
function moraOf(pr,pth,t0){if(!pr)return{max:null,unk:[]};let mx=null,at='',unk=[];
 if(pr.kind!=='pts'){const W=pr.kind==='back'?RW.filter(w=>w.t<=t0+1):RW.filter(w=>w.t>=t0-1);W.forEach(w=>{if(w.m!=null&&(mx==null||w.m>mx)){mx=w.m;at=w.n}});return{max:mx,at,unk}}
 const T0=active().d.t;for(let j=2;j<pth.length;j++){const a=pth[j-1][2],b=pth[j][2],ia=rIdx(a,T0),ib=rIdx(b,T0);
  if(ia>=0&&ib>=0&&Math.abs(ia-ib)===1){const m=RW[Math.max(ia,ib)].m;if(m!=null&&(mx==null||m>mx)){mx=m;at=a+'–'+b}}else unk.push(a+'–'+b)}return{max:mx,at,unk}}
function leave(pr,t0){if(!pr||pr.kind!=='pts'||pr.pts.length<2)return null;const q=pr.pts,s0=rIdx(q[0][2],t0)>=0?0:1;if(rIdx((q[s0]||[])[2],t0)<0)return null;
 for(let j=s0+1;j<q.length;j++){const ia=rIdx(q[j-1][2],t0),ib=rIdx(q[j][2],t0);if(ia>=0&&ib>=0&&Math.abs(ia-ib)===1)continue;let a=q[j-2];if(j<s0+2){const ib=rIdx(q[j-1][2],t0);if(ib<1)return null;a=[RW[ib-1].la,RW[ib-1].lo,RW[ib-1].n]}
  const b=q[j-1],c=q[j],tin=brg(a[0],a[1],b[0],b[1]),tout=brg(b[0],b[1],c[0],c[1]),df=((tout-tin+540)%360)-180,back=j>s0+1&&rIdx(q[s0+1][2],t0)<rIdx(q[s0][2],t0),w=RW[rIdx(b[2],t0)];
  return{fix:b[2],j:j-1,la:b[0],lo:b[1],dir:df<0?'left':'right',deg:Math.round(Math.abs(df)),trk:Math.round(tout),to:c[2],back,t:w?w.t:null}}return null}
function routeTxt(pr,t0){const lv=leave(pr,t0==null?T:t0);if(lv&&lv.deg>=20){const rest=pr.pts.slice(lv.j+1).map(p=>p[2]);return `${lv.back?'back along':'on'} route to ${lv.fix}, then ${lv.dir==='left'?'L':'R'} → ${rest.length>2?rest[0]+' … '+rest[rest.length-1]:rest.join(' → ')}`}if(pr.kind==='back')return 'back along route → '+pr.apt;if(pr.kind==='fwd')return 'continue on route → '+pr.apt;
 const n=pr.pts.map(p=>p[2]);if(n.length===1)return 'direct '+n[0];return n.length>4?n[0]+' … '+n[n.length-2]+' → '+n[n.length-1]:n.join(' → ')}
function done(pr,d){const lv=leave(pr,d.t);return lv&&!lv.back&&lv.deg>=20&&lv.t!=null&&T>lv.t?lv:null}
function notyet(pr,d){const lv=leave(pr,d.t);return lv&&lv.back&&lv.t!=null&&T<lv.t?lv:null}  // a "return via the route" escape applies only once you are past where it joins the route
const ESCW=30; // minutes: an escape shows only from 30 min before its DP
function summ(){const a=active(),pr=a.d.esc&&a.d.esc[a.k];if(!pr||done(pr,a.d)||notyet(pr,a.d))return null;if(a.k==='b'&&a.d.t-T>ESCW)return null;const c=cur(),pth=path(pr,c,T,a.d);if(!pth)return null;
 const nm=len(pth);return{a,pr,pth,nm,min:divMin(nm,TAS),mo:moraOf(pr,pth,T)}}
// ---- map layer ----
const gesc=document.createElementNS(NS,'g');gdp.parentNode.insertBefore(gesc,gdp);
function escDraw(){const k=1/(2*view.s),S=summ();let h='';
 DPS.forEach(d=>{if(!d.esc)return;['b','a'].forEach(key=>{const pr=d.esc[key];if(!pr||pr.kind!=='pts'||!pr.pts.length)return;if(S&&S.a.d===d&&S.a.k===key)return;if(d.t<T||key!=='a'||d.t-T>ESCW)return;
  h+=`<polyline class="escp" points="${[[d.la,d.lo],...pr.pts].map(p=>P(p[0],p[1]).join(',')).join(' ')}"/>`})});
 if(S){const pts=S.pth.map(p=>P(p[0],p[1]).join(',')).join(' ');h+=(S.pr.kind==='pts'?'':`<polyline class="escb" points="${pts}"/>`)+`<polyline class="escp on" points="${pts}"/>`;
  const lv=leave(S.pr,S.a.d.t);if(lv&&lv.deg>=20&&S.pth.some(p=>p[2]===lv.fix)){const[x,y]=P(lv.la,lv.lo);h+=`<circle cx="${x}" cy="${y}" r="${6*k}" fill="none" stroke="var(--route)" stroke-width="2.5" vector-effect="non-scaling-stroke"/><text class="esct" text-anchor="end" x="${x-9*k}" y="${y-9*k}" font-size="${11*k}">${lv.dir==='left'?'↰ L':'↱ R'} ${lv.deg}° → ${esc(lv.to)} ${String(lv.trk).padStart(3,'0')}°</text>`}
  const known=new Set((CFG.wpl||[]));S.pth.slice(1).forEach((p,j,arr)=>{if(!p[2]||(known.has(p[2])&&j<arr.length-1))return;const last=j===arr.length-1;if(!last&&view.s<1.5)return;const[x,y]=P(p[0],p[1]);
   h+=`<text class="esct" x="${x+6*k}" y="${y-6*k}" font-size="${(last?12:10)*k}">${last?'ESC ':''}${esc(p[2])}</text>`})}
 gesc.innerHTML=h}
// ---- one line in the DP box ----
function escLine(){const b=$('#dpb');if(!b)return;b.querySelectorAll('.escl').forEach(x=>x.remove());const S=summ();if(!S)return;
 const e=document.createElement('span');e.className='escl';const nx=S.a.k==='b'&&S.a.d.esc.a?S.a.d.esc.a:null;e.textContent=`⛑ Escape now: ${routeTxt(S.pr,S.a.d.t)} · ${Math.round(S.nm)} NM ~${fmt(S.min)}${nx?` · after DP: ${routeTxt(nx,S.a.d.t)}`:''} ›`;
 e.onclick=ev=>{ev.stopPropagation();escShow()};const ref=b.querySelector('.etpl')||b.querySelector('.omdl');if(ref)b.insertBefore(e,ref);else b.appendChild(e)}
// ---- Escape tab ----
function wxBox(c){const a=ESCAPT(c);let h='';const lm=LW&&LW.metar[c],lt=LW&&LW.taf[c];
 if(lm||lt)h+=`<div class="k">Live${lm?' METAR '+esc(lwIss(lm.raw).slice(2))+'Z':''}</div>${lm?`<div class="wx">${esc(lm.raw)}</div>`:''}${lt?`<div class="wx">${esc(lt.raw)}</div>`:''}`;
 if(a&&(a.pm||a.pt))h+=`<div class="k">Briefed (package)</div>${a.pm?`<div class="wx">${esc(a.pm)}</div>`:''}${a.pt?`<div class="wx">${esc(a.pt)}</div>`:''}`;
 return h||'<div class="k">No weather held for this field.</div>'}
function moTxt(mo){return (mo.max!=null?`Highest OFP MORA on route legs: <b>${(mo.max*100).toLocaleString()} ft</b>${mo.at?' ('+esc(mo.at)+')':''}`:'No OFP MORA for these legs')+(mo.unk.length?` · not in the OFP (check the chart): ${esc(mo.unk.join(', '))}`:'')}
function raigNote(pr){const t=(pr.txt||'').toUpperCase(),O=D.wp[0]&&D.wp[0].n,ap=esc(pr.apt);
 if(pr.kind==='back')return `Fuel allows the return along the route to ${ap} for as long as fuel permits. Leaving the route for another field: you check terrain clearance.`;
 if(pr.kind==='fwd')return `Fuel allows continuing along the route to ${ap}. Leaving the route for another field: you check terrain clearance.`;
 if(/^(RETURN|CONTINUE) DIRECT/.test(t))return `${ap} is nominated because fuel won't reach the ${/^RETURN/.test(t)?'departure':'destination'} airport. Fuel allows diverting at once by this routing; if you don't divert at once, keep the planned track while you assess terrain and fuel for another field.`;
 return `Fuel is sufficient for this diversion, with terrain clearance and the oxygen profile met.`}
function levelOff(ap){return `Level-off: step down as soon as possible to the highest of MGA, MTCA and 10,000 ft; don't descend below the highest MGA/MTCA between your position and ${esc(ap)}.`}
window.refOpen=function(file,title,tabs,pg){const me=new URLSearchParams(location.search).get('f')||'';location.href='ofp.html?f='+encodeURIComponent(file)+'&t='+encodeURIComponent(title)+(tabs?'&s='+encodeURIComponent(tabs):'')+(pg?'&p='+pg:'')+(me?'&back='+encodeURIComponent('flight.html?f='+me):'')};
let escSig='';
function escShow(){tab='escape';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t==='escape'));const dv=$('#dvb');if(dv)dv.classList.remove('on');
 const p=$('#pane'),S=summ();let h=`<h3>Escape procedures</h3><p class="k" style="margin-top:0">OFP depressurisation diversions. The line on the map shows the one that applies at the ${gOn&&G?'GPS':'slider'} position. RAIG H2 and the OFP govern.</p>`;
 if(S){const a=ESCAPT(S.pr.apt);h+=`<div class="ec on"><h4>⛑ Now: ${S.a.k==='b'?'before':'after'} DP ${S.a.i+1} (${esc(S.a.d.n)}) → ${esc(S.pr.apt)}${a?' '+esc(a.n):''}</h4>
  <pre>${esc((S.a.k==='b'?'BEFORE':'AFTER')+' DP - '+S.pr.txt)}</pre><div class="k">${raigNote(S.pr)}</div><div class="k">${levelOff(S.pr.apt)}</div>
  ${(()=>{const lv=leave(S.pr,S.a.d.t);return lv&&lv.deg>=20?`<div class="k" style="color:var(--route);font-weight:700">${lv.back?'Back along':'Follows'} the filed route to ${esc(lv.fix)}${lv.t!=null?' (EET '+fmt(lv.t)+', '+zt(lv.t)+')':''}, then turn ${lv.dir} ~${lv.deg}° onto ~${String(lv.trk).padStart(3,'0')}° → ${esc(lv.to)}.</div>`:''})()}<div class="big">${Math.round(S.nm)} NM · ~${fmt(S.min)} (${TAS} kt TAS to 130 NM out, then 27 min to land, no wind)</div><div class="k">${S.pr.kind==='pts'?'Via '+esc(S.pth.slice(1).map(x=>x[2]).filter(Boolean).join(' ')):esc(routeTxt(S.pr))}</div>
  <div class="k">${moTxt(S.mo)}</div>${a&&a.note?`<div class="k">${esc(a.note)}</div>`:''}${wxBox(S.pr.apt)}${a?`<button data-c="${esc(S.pr.apt)}">Field view ${esc(S.pr.apt)} ›</button>`:''}</div>`}
 if(!S){const a=active(),pr=a.d.esc&&a.d.esc[a.k],lv=pr&&done(pr,a.d);const ny=pr&&notyet(pr,a.d);if(pr&&!lv&&!ny&&a.k==='b'&&a.d.t-T>ESCW)h+=`<div class="ec"><h4>No escape procedure in force yet</h4><div class="k">DP ${a.i+1} (${esc(a.d.n)}) is in ${fmt(a.d.t-T)}. Its escape appears on the map and in the DP box from 30 min before it (EET ${fmt(a.d.t-ESCW)}, ${zt(a.d.t-ESCW)}). Details below.</div></div>`;if(ny)h+=`<div class="ec"><h4>No escape procedure in force yet</h4><div class="k">The DP ${a.i+1} "before" escape returns along the route from ${esc(ny.fix)} (EET ${fmt(ny.t)}, ${zt(ny.t)}) to ${esc(pr.apt)}. Until you pass ${esc(ny.fix)}, turn back along the route or use Nearest / DIV.</div></div>`;
 if(lv)h+=`<div class="ec"><h4>No escape procedure in force</h4><div class="k">Past ${esc(lv.fix)} (EET ${fmt(lv.t)}, ${zt(lv.t)}), where the DP ${a.i+1} escape leaves the route. From here, use Nearest or DIV for a diversion.</div></div>`}
 DPS.forEach((d,i)=>{if(!d.esc)return;const past=T>d.t;
  h+=`<div class="ec"><h4>DP ${i+1} · ${esc(d.n)} · EET ${fmt(d.t)} (${zt(d.t)}) <span class="k" style="font-weight:400">${past?'passed':'in '+fmt(d.t-T)}</span></h4>`+
  ['b','a'].map(k=>{const pr=d.esc[k];if(!pr)return '';const pth=path(pr,{la:d.la,lo:d.lo},d.t,d),nm=pth?Math.round(len(pth)):null;
   return `<div class="k" style="margin-top:4px"><b>${k==='b'?'Before':'After'}</b> → ${esc(pr.apt)}${nm?` · ${nm} NM from the DP`:''}</div><pre>${esc(pr.txt)}</pre>${(()=>{const lv=leave(pr,d.t);return lv&&lv.deg>=20?`<div class="k">= ${lv.back?'back along':'on'} the filed route to ${esc(lv.fix)}${lv.t!=null?' (EET '+fmt(lv.t)+')':''}, then ${lv.dir} ~${lv.deg}° onto ~${String(lv.trk).padStart(3,'0')}° → ${esc(lv.to)}</div>`:''})()}${pr.miss&&pr.miss.length?`<div class="k">Not plotted (no position): ${esc(pr.miss.join(', '))}</div>`:''}`}).join('')+`</div>`});
 if(CFG.ddps&&CFG.ddps.length){const DD=CFG.ddps,ni=DD.findIndex(d=>d.t!=null&&d.t>=T),act=ni>=0?[ni,'b']:[DD.length-1,'a'];
  h+=`<div class="ec"><h4>⚙ Engine failure: drift-down DPs (OFP)</h4><div class="k">A separate set from the depressurisation DPs: use these after an engine failure. The net flight path clears terrain within 5 NM of the track by 2,000 ft; A380 drift-down at green dot.</div>`+
  DD.map((d,i)=>`<div style="margin-top:6px"><b>DD ${i+1} · ${esc(d.n)}${d.t!=null?' · EET '+fmt(d.t)+' ('+zt(d.t)+')':''}</b>`+['b','a'].map(k=>{const pr=d.esc&&d.esc[k];if(!pr)return '';const on=act[0]===i&&act[1]===k;return `<div class="k"${on?' style="font-weight:700;color:var(--route)"':''}>${on?'▶ applies now · ':''}${k==='b'?'Before':'After'} → ${esc(pr.apt)}</div><pre>${esc(pr.txt)}</pre>`}).join('')+`</div>`).join('')+`</div>`}
 {const v=CFG.ddv,R=CFG.raig;h+=`<div class="ec"><h4>RAIG App H1/H2 key points</h4>${v?`<div class="k">Drift-down and depressurisation strategies valid to TOW <b>${v[0].toFixed(1)} t</b> (ETOW ${v[1].toFixed(1)} t, margin ${(v[0]-v[1]).toFixed(1)} t). Actual TOW above that: request a new OFP.</div>`:''}
  <div class="k">Oxygen at dispatch: flight crew bottle ≥ 600 / 800 / 1000 / 1200 psi for 2 / 3 / 4 / 5 crew. Cabin ≥ 1300 psi with First (552 POB) or 1350 psi without (654 POB), less 1.5 psi per person below that, minimum 400 psi.</div>
  <div class="k">Northern Himalayan routes: no OFP DPs; use the NH DARD charts. Cabin O2 there: 1650 psi (First) / 1750 psi (no First). Routes LIDO could not compute: company NOTAM.</div>${R&&R.file?`<button data-raig="1">RAIG H1/H2 ›</button>`:''}</div>`}
 if(window.dardHtml)h+=window.dardHtml();
 h+=`<p class="k">Fix positions from the OFP; airports approximate. Great-circle distances (±5 NM), time at planned cruise TAS with no wind to 130 NM out, then 27 min to land. MORA only where the escape uses filed-route legs.</p>`;
 p.innerHTML=h;p.querySelectorAll('button[data-c]').forEach(b=>b.onclick=()=>choose(b.dataset.c));p.querySelectorAll('button[data-dp]').forEach(b=>b.onclick=()=>window.dardOpen(+b.dataset.dp));p.querySelectorAll('button[data-raig]').forEach(b=>b.onclick=()=>window.refOpen(CFG.raig.file,CFG.raig.title,CFG.raig.tabs,0));escSig=S?S.a.i+S.a.k:''}
function escTick(){if(tab!=='escape')return;const S=summ(),sig=S?S.a.i+S.a.k:'';if(sig!==escSig||!(document.activeElement&&document.activeElement.tagName==='BUTTON'))escShow()}
(function(){const tb=document.querySelector('.tabs');if(!tb)return;const b=document.createElement('button');b.setAttribute('role','tab');b.dataset.t='escape';b.textContent='Escape';b.setAttribute('aria-selected','false');tb.appendChild(b);b.addEventListener('click',()=>escShow())})();
svg.addEventListener('pointerup',e=>{if(moved)return;const t=document.elementFromPoint(e.clientX,e.clientY);if(t&&t.classList&&t.classList.contains('dpm'))escShow()});
var _esA=apply;apply=function(){_esA();escDraw()};var _esU=update;update=function(){_esU();escLine();escDraw();escTick()};
escDraw();escLine();window.escShow=escShow;
})();

// ================= NH DARD charts on this route (cfg.dard from scripts/dard_match.py) =================
(function(){const DD=CFG.dard;if(!DD||!DD.file||!DD.charts||!DD.charts.length)return;
const cs=DD.charts;
window.dardOpen=function(pg){const tabs=['@3:Preamble','@7:Legend',...cs.map(c=>'@'+c.p+':'+c.c.replace(/,/g,' '))].filter((x,i,a)=>a.findIndex(y=>y.split(':')[0]===x.split(':')[0])===i).join(',');
 const me=new URLSearchParams(location.search).get('f')||'';location.href='ofp.html?f='+encodeURIComponent(DD.file)+'&t='+encodeURIComponent(DD.title||'NH DARD')+'&s='+encodeURIComponent(tabs)+'&p='+pg+(me?'&back='+encodeURIComponent('flight.html?f='+me):'')};
window.dardHtml=function(){const V=DD.v,N=V&&window.dardNow?window.dardNow():null;let h=(window.dardDoHtml?window.dardDoHtml():'')+`<div class="ec"><h4>⛰ NH DARD on this route (Rev ${esc(DD.rev||'')})</h4><div class="k">Escape routes are in the FMS as company STARs (ESCRT…) for each en-route alternate. A380: turn in HDG near green dot, stay within 10 NM of the airway; never level above the FMS max altitude.</div>`;
 const curPg=N?N.p.p:null;
 if(V&&V.pos)V.pos.forEach(p=>{const here=N&&N.p===p,past=!here&&p.t<T&&!(N&&N.p.t<p.t);
  h+=`<div class="dvpos"${here?' id="dvhere"':''} style="margin-top:8px;padding:${here?'6px':'0'};border-radius:6px${here?';background:rgba(27,138,58,.08);outline:2px solid #1b8a3a':''}${past||(!here&&N)?';opacity:.5':''}"><div style="font-weight:700;color:#d0021b">△ ${esc(p.n)} · EET ${fmt(p.t)} (${zt(p.t)}) · ${esc(p.c)}${here?` <span style="color:#1b8a3a">· YOU ARE ${N.after?'PAST':'APPROACHING'} IT</span>`:p.t<T?' · passed':' · in '+fmt(p.t-T)} <button data-dp="${p.p}">Chart p.${p.p} ›</button></div>`;
  p.g.slice().sort((a,b)=>a.side-b.side).forEach(g=>{const now=N&&N.g===g;h+=`<div style="margin:4px 0 0 8px;${now?'border-left:4px solid #1b8a3a;padding:4px 6px;background:rgba(27,138,58,.14);border-radius:4px':'opacity:.7'}"><div class="k"${now?' style="font-weight:700;color:#1b8a3a"':''}>${now?'▶ IN FORCE NOW · ':''}${g.side<0?'Before '+esc(p.n)+' (back towards '+esc(g.tw)+')':'After '+esc(p.n)+' (on towards '+esc(g.tw)+')'}</div>`+
   g.r.map(r=>`<div style="margin-top:2px"><b>${esc(r.to)} ${esc(r.n)}</b>${g.d&&g.d[r.to]?' · '+g.d[r.to]+' NM':''}: ${r.fx.map(f=>esc(f[0])+' '+esc(f[1])+(f[2]==null?'*':'')).join(' → ')} → ${esc(r.to)}</div>`).join('')+`</div>`});
  if(V.notes&&V.notes[p.p])h+=V.notes[p.p].map(n=>`<div class="k" style="margin-top:5px;${here?'background:#fff3cd;color:#7a4b00;font-weight:700;padding:4px 6px;border-radius:4px':''}">${here?'⚠ ':''}p.${p.p}: ${esc(n)}</div>`).join('');
  h+=`</div>`});
 if(V)h+=`<div class="k" style="margin-top:6px">Fix positions: OFP fixes exact; others measured from the chart (±5 NM). * no position known: listed in text only, the map line goes straight on to the airport. Awareness only: fly the FMS ESCRT.</div>`;
 h+=cs.map(c=>{const now=curPg?c.p===curPg:T>=c.t0-15&&T<=c.t1;return `<div style="margin-top:6px${now?';font-weight:700;color:#1b8a3a':''}">${now?'▶ ':''}${esc(c.c)} · EET ${fmt(c.t0)}–${fmt(c.t1)} (${zt(c.t0)}–${zt(c.t1)}) <button data-dp="${c.p}">Chart p.${c.p} ›</button></div>`}).join('');
 return h+`</div>`};
function line(){const b=$('#dpb');if(!b)return;b.querySelectorAll('.dardl').forEach(x=>x.remove());const c=cs.find(c=>T>=c.t0-15&&T<=c.t1);if(!c)return;
 const N=DD.v&&window.dardNow?window.dardNow():null;
 const e=document.createElement('span');e.className='dardl';e.style.cssText='display:block;margin-top:2px;font-weight:700;color:#7a4b00;pointer-events:auto;cursor:pointer';
 if(N){const r0=N.g.r[0],f=r0&&r0.fx[0];e.textContent=`⛰ DARD ${N.after?'after':'before'} ${N.p.n}${N.after?'':' (in '+fmt(Math.max(0,N.p.t-T))+')'}: `+N.g.r.map(r=>`${r.to} ${r.n}${N.g.d&&N.g.d[r.to]?' '+N.g.d[r.to]+' NM':''}`).join(' / ')+(f?` · first ${f[0]} ${f[1]}`:'')+` ›`;e.onclick=ev=>{ev.stopPropagation();if(window.escShow)window.escShow();else window.dardOpen(N.p.p)};const D=window.dardDo&&window.dardDo(N);if(D){e.appendChild(document.createElement('br'));const q=document.createElement('span');q.style.cssText='color:#1b8a3a';q.textContent=D.short+' ›';e.appendChild(q)}}
 else{e.textContent=`⛰ NH DARD${T<c.t0?' in '+fmt(c.t0-T):''}: ${c.c} · chart p.${c.p} ›`;e.onclick=ev=>{ev.stopPropagation();window.dardOpen(c.p)};}
 const ref=b.querySelector('.etpl')||b.querySelector('.omdl');if(ref)b.insertBefore(e,ref);else b.appendChild(e)}
var _ddU=update;update=function(){_ddU();line()};line();
// Escape routes drawn from the chart data (cfg.dard.v, built by scripts/dard_routes.py): decision positions,
// FMS ESCRT routes with fix levels, on-airway levels, no-fly zones. The group in force follows the slider/GPS time.
const V=DD.v;if(!V||!V.pos||!V.pos.length)return;
const gdv=document.createElementNS(NS,'g');gdv.setAttribute('id','gdard');gdv.style.pointerEvents='none';gr.parentNode.insertBefore(gdv,gr);const gdva=document.createElementNS(NS,'g');gdva.style.pointerEvents='none';gr.parentNode.insertBefore(gdva,gr.nextSibling);
(function(){const st=document.createElement('style');st.textContent=`.dvr{fill:none;stroke:#1b8a3a;vector-effect:non-scaling-stroke;stroke-width:1.3;opacity:.35;stroke-dasharray:4 4}
.dvr.on{stroke-width:3.2;opacity:.95;stroke-dasharray:none}.dvr.lead{stroke-dasharray:6 5}.dvl{fill:none;vector-effect:non-scaling-stroke;stroke-width:7;opacity:.28;stroke-linecap:round}
.dvt{font-weight:700;font-family:ui-monospace,Menlo,monospace;paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.dvnfz{fill:#d0021b;fill-opacity:.14;stroke:#d0021b;stroke-width:1.6;vector-effect:non-scaling-stroke}
#dardb.on{background:#1b8a3a;color:#fff;border-color:#1b8a3a}`;document.head.appendChild(st)})();
const t0=Math.min(...cs.map(c=>c.t0))-15,t1=Math.max(...cs.map(c=>c.t1))+5,COL={r:'#d0021b',o:'#e67e00',g:'#1b8a3a'};
let on=lsGet('fm_dard','1')==='1',sig='';
// group in force: the nearer of (last position passed → its 'ahead' group) and (next position → its 'behind' group)
window.dardNow=function(){if(T<t0||T>t1)return null;let last=null,next=null;V.pos.forEach(p=>{if(p.t<=T)last=p;else if(!next)next=p});
 const ga=last&&last.g.find(g=>g.side>0),gb=next&&next.g.find(g=>g.side<0);
 if(ga&&gb)return(T-last.t)<=(next.t-T)?{p:last,g:ga,after:true}:{p:next,g:gb,after:false};
 return ga?{p:last,g:ga,after:true}:gb?{p:next,g:gb,after:false}:null};
// ---- plain-language "what to do" for the group in force ----
function lvTxt(fx){const out=[];fx.forEach(f=>{const l=f[1];const last=out[out.length-1];if(last&&last.l===l)last.n.push(f[0]);else out.push({l,n:[f[0]]})});
 return out.map((o,i)=>i===out.length-1&&o.n.length>1?`${o.l} from ${o.n[0]} on`:`${o.l} at ${o.n.join(' and ')}`).join(' · ')}
function aName(c){const a=A&&A[c];return a&&a.n?a.n:''}
function wxTag(c){const a=A&&A[c];if(!a||!a.wx)return'';return{ok:' ✓ wx OK',warn:' ⚠ wx caution',bad:' ✗ wx adverse',nil:' ? no TAF'}[a.wx]||''}
window.dardDo=function(N){if(!N)return null;const g=N.g,bad=c=>A&&A[c]&&A[c].wx==='bad'?1e5:0,rs=g.r.slice().sort((a,b)=>((g.d||{})[a.to]||9e9)+bad(a.to)-((g.d||{})[b.to]||9e9)-bad(b.to)),r=rs[0],f0=r&&r.fx[0],skip=rs.length>1&&g.r.some(x=>((g.d||{})[x.to]||9e9)<((g.d||{})[r.to]||9e9));if(!r)return null;
 const c=cur();let side='';if(g.turn){const h=(c.hdg||0),w=g.turn==='W'?270:g.turn==='E'?90:g.turn==='N'?0:180;const rel=((w-h)%360+360)%360;side=rel<180?'RIGHT':'LEFT'}
 const back=g.side<0,d=(g.d||{})[r.to];
 const dir=back?`Turn back 180°${g.turn?` to the ${{W:'west',E:'east',N:'north',S:'south'}[g.turn]} of track (your ${side})${g.why?' '+g.why:''}`:''} and route to ${f0[0]}.`:`Carry on along the airway to ${f0[0]}${f0[0]===g.tw?'':' (towards '+g.tw+')'}.`;
 const steps=[dir,`FMS: ${r.n} (company STAR) to ${r.to}${aName(r.to)?' '+aName(r.to):''}${d?', '+d+' NM':''}${rs.length>1?(skip?' (nearest without adverse weather)':' (nearest)'):''}${wxTag(r.to)}.`,
  `Minimum levels, cross at or above: ${lvTxt(r.fx)}. Descend only as each fix allows; never level off above the FMS max altitude.`,
  'A380: turn in HDG near green dot and stay within 10 NM of the airway.'];
 if(rs.length>1)steps.push('Other options: '+rs.slice(1).map(x=>`${x.to}${aName(x.to)?' '+aName(x.to):''} ${x.n}${(g.d||{})[x.to]?' '+(g.d||{})[x.to]+' NM':''}${wxTag(x.to)}`).join(' · ')+'. Choose on weather.');
 const nx=V.pos.find(p=>p.t>T);if(nx&&nx!==N.p&&nx.t-T<=20){const ga=nx.g.find(x=>x.side>0);if(ga){const q=ga.r.slice().sort((a,b)=>((ga.d||{})[a.to]||9e9)-((ga.d||{})[b.to]||9e9))[0];steps.push(`Changes at ${nx.n} in ${fmt(nx.t-T)}: then carry on to ${q.fx[0][0]} → ${q.to} ${q.n}${(ga.d||{})[q.to]?' '+(ga.d||{})[q.to]+' NM':''}.`)}}
 else if(!N.after&&N.p.t-T<=20){const ga=N.p.g.find(x=>x.side>0);if(ga){const q=ga.r.slice().sort((a,b)=>((ga.d||{})[a.to]||9e9)-((ga.d||{})[b.to]||9e9))[0];steps.push(`Changes at ${N.p.n} in ${fmt(Math.max(0,N.p.t-T))}: then carry on to ${q.fx[0][0]} → ${q.to} ${q.n}${(ga.d||{})[q.to]?' '+(ga.d||{})[q.to]+' NM':''}.`)}}
 const short=back?`Do: turn back${side?' '+side:''} → ${f0[0]} · ${r.n} ${r.to}${d?' '+d+' NM':''} · not below ${f0[1]}`:`Do: carry on → ${f0[0]} · ${r.n} ${r.to}${d?' '+d+' NM':''} · not below ${f0[1]}`;
 return{short,steps,r}};
window.dardDoHtml=function(){const N=window.dardNow&&window.dardNow(),D=window.dardDo(N);if(!D)return'';
 return `<div class="ec on" style="border-left:4px solid #1b8a3a"><h4>⛰ What to do now (${N.after?'after':'before'} ${esc(N.p.n)}) if you lose pressurisation or an engine</h4><ol style="margin:4px 0 0 18px;padding:0">${D.steps.map(s=>`<li style="margin:3px 0">${esc(s)}</li>`).join('')}</ol><div class="k" style="margin-top:4px">From NH DARD chart p.${N.p.p} (${esc(N.p.c)}). Awareness only: the FMS ESCRT and the chart govern.</div></div>`};
function rpts(r){return r.fx.filter(f=>f[2]!=null)}
function draw(){const N=window.dardNow(),key=on?(N?N.p.n+N.after:'-')+'|'+Math.round(view.s*4)+'|'+(N?Math.round(T/2):0):'off';if(key===sig)return;sig=key;if(!on){gdv.innerHTML='';gdva.innerHTML='';return}
 const k=1/(2*view.s);let h='',ha='';const wl=new Set(CFG.wpl||[]);
 V.nfz.forEach(z=>{const pts=z.pts.map(q=>P(q[0],q[1]));h+=`<polygon class="dvnfz" points="${pts.map(p=>p.join(',')).join(' ')}"/>`;const cx=pts.reduce((a,p)=>a+p[0],0)/pts.length,cy=pts.reduce((a,p)=>a+p[1],0)/pts.length;h+=`<text class="dvt" text-anchor="middle" x="${cx}" y="${cy}" font-size="${10*k}" fill="#d0021b">NO-FLY</text>`});
 V.lv.forEach(l=>{const[a,b]=[P(l[0],l[1]),P(l[2],l[3])];h+=`<line class="dvl" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${COL[l[5]]||'#888'}"/>`;
  if(view.s>=1.2)h+=`<text class="dvt" text-anchor="middle" x="${(a[0]+b[0])/2}" y="${(a[1]+b[1])/2-7*k}" font-size="${10*k}" fill="${COL[l[5]]||'#555'}">${esc(l[4])}</text>`});
 const act=N?N.g:null;
 V.pos.forEach(p=>p.g.forEach(g=>{if(g===act)return;g.r.forEach(r=>{const q=rpts(r).map(f=>P(f[2],f[3]));if(r.ala!=null)q.push(P(r.ala,r.alo));if(q.length>1)h+=`<polyline class="dvr" points="${q.map(x=>x.join(',')).join(' ')}"/>`})}));
 V.pos.forEach(p=>{const[x,y]=P(p.la,p.lo),s=7*k;h+=`<polygon points="${x},${y-s} ${x+s},${y+s*.75} ${x-s},${y+s*.75}" fill="none" stroke="#d0021b" stroke-width="2.4" vector-effect="non-scaling-stroke"/>`;
  if(!wl.has(p.n))h+=`<text class="dvt" x="${x+9*k}" y="${y+12*k}" font-size="${10*k}" fill="#d0021b">${esc(p.n)}</text>`});
 if(act){const c=cur(),here=[c.la,c.lo];const seen=new Set();
  act.r.forEach(r=>{const f=rpts(r);if(!f.length)return;const a0=P(here[0],here[1]),q=f.map(x=>P(x[2],x[3]));
   ha+=`<polyline class="dvr on lead" points="${a0.join(',')} ${q[0].join(',')}"/><polyline class="dvr on" points="${q.map(x=>x.join(',')).join(' ')}"/>`;
   if(r.ala!=null){const al=P(r.ala,r.alo);const unk=r.fx.some(x=>x[2]==null);ha+=`<polyline class="dvr on${unk?' lead':''}" points="${q[q.length-1].join(',')} ${al.join(',')}"/>`;
    const d=act.d&&act.d[r.to];ha+=`<text class="dvt" x="${al[0]+8*k}" y="${al[1]-8*k}" font-size="${12*k}" fill="#1b8a3a">${esc(r.to)} ${esc(r.n)}${d?' · '+d+' NM':''}</text>`}
   f.forEach((x,j)=>{if(seen.has(x[0]))return;seen.add(x[0]);const[px,py]=P(x[2],x[3]);ha+=`<circle cx="${px}" cy="${py}" r="${3*k}" fill="#1b8a3a"/>`;
    if(view.s>=0.9)ha+=wl.has(x[0])?`<text class="dvt" x="${px+6*k}" y="${py+14*k}" font-size="${10*k}" fill="#1b8a3a">${esc(x[1])}</text>`:`<text class="dvt" x="${px+6*k}" y="${py+(j%2?14:-5)*k}" font-size="${10*k}" fill="#1b8a3a">${esc(x[0])} ${esc(x[1])}</text>`})})}
 gdv.innerHTML=h;gdva.innerHTML=ha}
const b=zbBtn('dardb','DARD','NH DARD escape routes on the map',()=>{on=!on;try{localStorage.setItem('fm_dard',on?'1':'0')}catch(e){}b&&b.classList.toggle('on',on);sig='';draw()});if(b)b.classList.toggle('on',on);
var _ddA=apply;apply=function(){_ddA();sig='';draw()};var _ddU2=update;update=function(){_ddU2();draw()};draw();
// own DARD tab when the flight has no Escape tab (no OFP decision points)
{let esig='';var _ddU4=update;update=function(){_ddU4();if(tab==='escape'&&window.escShow&&window.dardNow){const N=window.dardNow(),k=N?N.p.n+N.after:'';if(k!==esig){esig=k;window.escShow()}}}}
if(!window.escShow){let tsig='';
 function show(){tab='dard';document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t==='dard'));const dv=$('#dvb');if(dv)dv.classList.remove('on');
  const p=$('#pane');if(!p)return;const N=window.dardNow();tsig=N?N.p.n+N.after:'';p.innerHTML=`<h3>NH DARD escape routes</h3><p class="k" style="margin-top:0">From the NH DARD charts. The green line on the map is the group in force at the ${gOn&&G?'GPS':'slider'} position.</p>`+window.dardHtml();
  p.querySelectorAll('button[data-dp]').forEach(b=>b.onclick=()=>window.dardOpen(+b.dataset.dp))}
 window.escShow=show;
 const tb=document.querySelector('.tabs');if(tb){const bt=document.createElement('button');bt.setAttribute('role','tab');bt.dataset.t='dard';bt.textContent='DARD';bt.setAttribute('aria-selected','false');tb.appendChild(bt);bt.addEventListener('click',show)}
 var _ddU3=update;update=function(){_ddU3();if(tab==='dard'){const N=window.dardNow(),k=N?N.p.n+N.after:'';if(k!==tsig)show()}}}
})();

// ================= A380 wind limits in the Field view (FCOM LIM, 1 Dec 2026) =================
(function(){const F=CFG.fcom;
function fcw(){try{const c=sel;if(tab!=='field'||!c)return;const p=$('#pane');if(!p||p.querySelector('.fcw'))return;
 const m=LW&&LW.metar&&LW.metar[c];const raw=(m&&m.raw)||(A[c]&&A[c].pm)||'';const w=/\b(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)\b/.exec(raw);if(!w)return;
 const k=w[4]==='MPS'?1.944:1,ws=Math.round(+w[2]*k),wg=w[3]?Math.round(+w[3]*k):0,mx=Math.max(ws,wg);
 const d=document.createElement('div');d.className='fcw k';d.style.cssText='margin:8px 0;padding:6px 8px;border-radius:6px;border:1px solid var(--line)'+(mx>=30?';border-left:4px solid #b9770e':'');
 d.innerHTML=`<b>A380 wind limits</b> (FCOM) · ${m?'live':'briefed'} wind ${w[1]}/${ws}${wg?'G'+wg:''} kt${mx>=30?' — <b>check the crosswind on the runway in use</b>':''}<br>Crosswind (gust incl.): landing 40 kt, take-off 35 kt (20 kt with a 15 kt tailwind); autoland: crosswind 30, headwind 38, tailwind 15 kt (10 kt above 8,000 ft). Contaminated: RWYCC 4 27 kt, 3–2 20 kt, 1 15 kt.${F&&F.file?' <button class="fcb" style="min-height:32px;margin-left:4px">FCOM ›</button>':''}`;
 p.appendChild(d);const b=d.querySelector('.fcb');if(b)b.onclick=()=>window.refOpen(F.file,F.title,F.tabs,2)}catch(e){}}
var _fcA=apply;apply=function(){_fcA();fcw()};var _fcU=update;update=function(){_fcU();fcw()};})();
// ---- GPS altitude (shown while GPS is in use): geometric height from the device, not pressure altitude ----
var GALTA=null;var _gfx=gpsFix;gpsFix=function(p){GALTA=(p&&p.coords&&p.coords.altitudeAccuracy!=null&&!isNaN(p.coords.altitudeAccuracy))?p.coords.altitudeAccuracy:null;_gfx(p);galtShow()};
function galtTxt(){if(!gOn||!G||G.alt==null||isNaN(G.alt))return'';const ft=Math.round(G.alt*3.28084/10)*10;return `GPS altitude ~${ft.toLocaleString()} ft${GALTA!=null?' ±'+Math.round(GALTA*3.28084).toLocaleString()+' ft':''} (geometric, not a flight level)`}
function galtShow(){const t=galtTxt(),r=$('#read'),bx=r&&(r.children[3]||r.children[2]);if(r)r.querySelectorAll('.galt').forEach(x=>{if(x.parentNode!==bx)x.remove()});if(bx){let e=bx.querySelector('.galt');if(!t){if(e)e.remove()}else{if(!e){bx.insertAdjacentHTML('beforeend','<span class="galt" style="display:block;margin-top:10px;padding-top:8px;border-top:1px solid var(--line)"><span style="display:block;font-size:12px;color:var(--mute)">GPS altitude</span><span class="ga1" style="display:block;font-size:20px;font-weight:700"></span><span class="ga2" style="display:block;font-size:12px;color:var(--mute)"></span></span>');e=bx.querySelector('.galt')}const ft=Math.round(G.alt*3.28084/10)*10;e.querySelector('.ga1').textContent='~'+ft.toLocaleString()+' ft';e.querySelector('.ga2').textContent=(GALTA!=null?'±'+Math.round(GALTA*3.28084).toLocaleString()+' ft · ':'')+'geometric (GPS), not a flight level'}}
 const b=$('#gpsbar');if(b&&t&&/GPS position in use/.test(b.innerHTML)){let s=b.querySelector('.galt2');if(!s){const br=b.querySelector('br');const h='<span class="galt2"></span>';br?br.insertAdjacentHTML('beforebegin',h):b.insertAdjacentHTML('beforeend',h);s=b.querySelector('.galt2')}s.textContent=' · '+t}}
var _galU=update;update=function(){_galU();galtShow()};
// ---- Latest METAR in the Nearest usable and Nearest D/A1/A2 boxes (live if fetched, else the briefing copy) ----
function rdMetar(a){if(!a)return'';const lm=LW&&LW.metar&&LW.metar[a.c];let raw='',src='';
 if(lm&&lm.raw){raw=lm.raw;src='live'}else if(a.lm){raw=a.lm;src='briefing (live at build)'}else if(a.pm){raw=a.pm;src='package'}
 if(!raw)return'<span class="rdm" style="display:block;margin-top:6px;font-size:12px">No METAR for this field</span>';
 raw=String(raw).replace(/^(METAR|SPECI)\s+/,'');
 return `<span class="rdm" style="display:block;margin-top:6px;padding-top:6px;border-top:1px solid var(--line);font-size:12px">${lwStamp('METAR',raw,90)}${src!=='live'?' · '+src:''}</span><span class="rdm mono" style="display:block;color:var(--ink,inherit);font-size:12px;line-height:1.35;overflow-wrap:anywhere">${lwHl(raw)}</span>`}
function rdMetarShow(){const r=$('#read');if(!r||!NR||!NR.length)return;const n=NR[0],dd=NR.find(o=>DA.has(o.a.k));
 [[0,n],[1,dd]].forEach(([i,o])=>{const bx=r.children[i];if(!bx||!o)return;bx.querySelectorAll('.rdm').forEach(e=>e.remove());bx.insertAdjacentHTML('beforeend',rdMetar(o.a))})}
var _rdU=update;update=function(){_rdU();rdMetarShow()};
// ---- Own aircraft in the traffic (matched by registration in the header) and "sync to my ADS-B position" ----
const OWNREG=(((document.querySelector('header .sub')||{}).textContent||'').match(/\bA6-[A-Z]{3}\b/)||[])[0]||'';
function ownAc(){if(!OWNREG||!TF.on)return null;return TF.ac.find(a=>String(a.r||'').toUpperCase()===OWNREG)||null}
function ownAge(o){return Math.round((Date.now()-TF.t)/1000+(o.seen_pos||0))}
var _ownTD=tfDraw;tfDraw=function(){_ownTD();const o=ownAc();ownLine(o);if(!o)return;const g=gtf.querySelector(`.tfc[data-hex="${CSS.escape(o.hex)}"]`);if(!g)return;
 const k=1/(2*view.s),pa=g.querySelector('path'),tx=g.querySelector('text');if(pa){pa.setAttribute('d',tfPlane(14*k));pa.setAttribute('fill','#ff2d92');pa.setAttribute('stroke','#000');pa.setAttribute('stroke-width',1.2*k)}
 if(tx){tx.setAttribute('x',16*k);tx.textContent='YOU ('+OWNREG+')';tx.setAttribute('fill','#c2006b');tx.setAttribute('font-weight','700')}
 g.insertAdjacentHTML('afterbegin',`<circle r="${18*k}" fill="none" stroke="#ff2d92" stroke-width="${1.5*k}" stroke-dasharray="${3*k} ${2*k}"/>`);gtf.appendChild(g)};
function ownLine(o){const c=$('#tfctl');if(!c)return;let e=c.querySelector('#ownln');
 if(!e){c.insertAdjacentHTML('beforeend','<div id="ownln" style="margin-top:6px"><span id="owntxt"></span> <button id="ownsync" style="min-height:36px;margin-left:6px" hidden>⇄ Sync to my ADS-B position</button><span id="ownmsg" style="display:block;color:var(--mute)"></span></div>');e=c.querySelector('#ownln');e.querySelector('#ownsync').addEventListener('click',ownSync)}
 const t=e.querySelector('#owntxt'),bt=e.querySelector('#ownsync');
 if(!OWNREG){t.innerHTML='';bt.hidden=true;return}
 if(!o){t.innerHTML=`<span style="color:var(--mute)">Your aircraft (${esc(OWNREG)}) is not in the traffic feed right now (no ground receiver in range, or not airborne).</span>`;bt.hidden=true;return}
 const al=alongTrack(o.lat,o.lon),f=typeof o.alt_baro==='number'?'FL'+String(Math.round(o.alt_baro/100)).padStart(3,'0'):'';
 t.innerHTML=`<b style="color:#c2006b">■ You (${esc(OWNREG)})</b> in the feed: ${f?f+' · ':''}where the plan has you at EET ${fmt(al.t)} · ${Math.round(al.d)} NM from the planned track · ${ownAge(o)} s old`;bt.hidden=!!gOn}
function ownSync(){const o=ownAc(),m=$('#ownmsg');if(!o){if(m)m.textContent='Your aircraft is not in the feed right now.';return}
 const al=alongTrack(o.lat,o.lon),age=ownAge(o);
 if(age>120){m.textContent=`Not synced: your ADS-B position is ${age} s old. Try again when it updates.`;return}
 if(al.d>100){m.textContent=`Not synced: you are ${Math.round(al.d)} NM from the planned track, so the plan time would be wrong.`;return}
 if(al.t<3){m.textContent='Not synced: you are still at the start of the route. Sync once established in the climb.';return}
 const n=new Date(Date.now()-age*1000),now=n.getUTCHours()*60+n.getUTCMinutes()+n.getUTCSeconds()/60;const ato=Math.round(((now-al.t)%1440+1440)%1440);
 lsSet(PLK,ato);cTO=ato;if(typeof plBar==='function')plBar();
 if(!cOn){$('#clkb').click()}else{const i=$('#cto');if(i)i.value=hhmm(cTO);clkTick()}
 const mm=$('#ownmsg');if(mm)mm.innerHTML=`<b>Synced:</b> takeoff set to ${hhmm(ato)}Z, so the clock position now follows your real position (EET ${fmt(al.t)}). Edit it in the clock bar if needed.`}
// ---- OM-C 12.2.2 aerodrome categories: the "nearest" box uses adequate fields (D/A1/A2/CA, note 1); EA = aircraft dire emergency only ----
const CATN={D:'Destination',A1:'Fully capable alternate',A2:'Fuel and Go alternate',CA:'Critical aerodrome · ETOPS / drift-down / depress',EA:'Emergency aerodrome · dire emergency only'};
const CATC={D:'var(--ok)',A1:'var(--ok)',A2:'var(--ok)',CA:'var(--warn)',EA:'var(--bad)'};
function catTxt(k){return (k||'?')+' · '+(CATN[k]||'not in OM-C 12.2.2')}
var NEA=[];
var _catN=nearest;nearest=function(t,la,lo){const all=_catN(t,la,lo);NEA=all.filter(o=>o.a.k==='EA');const ad=all.filter(o=>o.a.k!=='EA');return ad.length?ad:all};
function catSpan(cls,txt,colr){const s=document.createElement('span');s.className=cls;s.style.cssText=`display:block;margin-top:3px;font-size:12px;font-weight:600;color:${colr}`;s.textContent=txt;return s}
function catShow(){const r=$('#read');if(!r||!NR||!NR.length)return;const dd=NR.find(o=>DA.has(o.a.k));
 [[0,NR[0]],[1,dd]].forEach(([i,o])=>{const bx=r.children[i];if(!bx||!o)return;bx.querySelectorAll('.cat,.eacl').forEach(e=>e.remove());
  const lb=bx.querySelector('span');if(lb&&i===0)lb.textContent='Nearest adequate (D/A1/A2/CA)';
  const b=bx.querySelector('b');if(!b)return;let at=b.nextSibling&&b.nextSibling.nodeType===3?b.nextSibling:b;
  const s=catSpan('cat',catTxt(o.a.k),CATC[o.a.k]||'var(--mute)');at.parentNode.insertBefore(s,at.nextSibling);
  if(i===0){const e=NEA[0];if(e&&e.d<NR[0].d)s.after(catSpan('eacl',`EA closer: ${e.a.c} ${Math.round(e.d)} NM · ${e.a.n} · dire emergency only`,'var(--bad)'))}})}
var _catU=update;update=function(){_catU();catShow()};
const CATKEY='<p class="k" style="margin-top:4px">OM-C 12.2.2: <b>D</b> destination · <b>A1</b> fully capable alternate · <b>A2</b> fuel and go (refuel and redispatch, pax on board) · <b>CA</b> critical aerodrome (ETOPS / drift-down / depress; medical not recommended) · <b>EA</b> dire emergency only. D/A1/A2/CA are adequate.</p>';
function eaRows(n){return NEA.slice(0,n).map(o=>`<div class="row" data-c="${o.a.c}"><span class="dot" style="background:${col[o.a.wx]}"></span><span><b>${esc(o.a.c)}</b><span class="tag">EA</span> ${esc(o.a.n)}<small>Emergency aerodrome · aircraft dire emergency only · ${wtxt[o.a.wx]}</small></span><span class="nm">${Math.round(o.d)} NM</span></div>`).join('')}
function nrAll(){return NR.concat(NEA).sort((x,y)=>x.d-y.d)}   // adequate + EA in distance order (lists only; the boxes stay adequate-only)
function eaMark(p,sel){p.querySelectorAll(sel).forEach(r=>{const t=r.querySelector('.tag');if(!t||t.textContent.trim()!=='EA')return;r.classList.add('earow');t.style.cssText+=';background:var(--bad);color:#fff;border-color:var(--bad)';
 if(!r.querySelector('.eanote'))(r.querySelector('small')||r).insertAdjacentHTML(r.querySelector('small')?'afterbegin':'beforeend','<span class="eanote" style="display:block;color:var(--bad);font-weight:600;font-size:12px">EA · dire emergency only (not adequate)</span>')})}
var _catR=renderNear;renderNear=function(){const sv=NR;NR=nrAll();try{_catR()}finally{NR=sv}const p=$('#pane');if(!p)return;const k=p.querySelector('p.k');if(k){k.innerHTML=k.innerHTML.replace(/^Usable fields/,'All fields incl. EA');k.insertAdjacentHTML('afterend',CATKEY)}
 p.querySelectorAll('.row .tag').forEach(t=>{t.title=catTxt(t.textContent.trim())});eaMark(p,'.row')};
var _catD=dvShow;dvShow=function(){const sv=NR;NR=nrAll();try{_catD()}finally{NR=sv}const p=$('#pane');if(p)eaMark(p,'.dvr')};
(function(){const st=document.createElement('style');st.textContent='.earow{border-left:3px solid var(--bad);padding-left:6px}';document.head.appendChild(st)})();
update();

// ================= Hold the map: which airspace is this? (FIR from the VATSpy outlines, SIGMETs, company rules, NOTAMs) =================
(function(){if(typeof FIRA==='undefined')return;
const HOLD=550,gas=document.createElementNS(NS,'g');gas.setAttribute('id','gas');gtf.parentNode.appendChild(gas);
let FP=null,hold=null,AS=null;
function firParse(){if(FP)return FP;FP=[];for(const id in FIRA){const rings=String(FIRA[id]).split('M').filter(Boolean).map(r=>r.replace(/Z/g,'').split('L').map(q=>q.trim().split(/\s+/).map(Number)));
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;rings.forEach(r=>r.forEach(([x,y])=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}));FP.push({id,rings,b:[x0,y0,x1,y1]})}return FP}
function pip(x,y,rings){let c=false;for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const[xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c}
function firsAt(x,y){return firParse().filter(f=>x>=f.b[0]&&x<=f.b[2]&&y>=f.b[1]&&y<=f.b[3]&&pip(x,y,f.rings)).map(f=>f.id)}
function sigsAt(x,y){if(typeof SG==='undefined')return[];const t=sgT(T);return SG.filter(s=>pip(x,y,s._r.map(r=>r.map(p=>P(p.lat,p.lon))))).map(s=>({s,on:t>=s.validTimeFrom&&t<=s.validTimeTo})).sort((a,b)=>b.on-a.on)}
function firName(id){return (FIRN[id]||id)+' FIR'}
function firRoute(id){const i=FIRS.findIndex(f=>f[0]===id);if(i<0)return null;const t0=FIRS[i][1],t1=(FIRS[i+1]||[0,D.prof[D.prof.length-1].t])[1];
 return{t0,t1,st:T>=t1?'passed':T>=t0?'in it now':'in '+fmt(t0-T)}}
function firRules(id){return typeof OMCR==='undefined'?[]:OMCR.filter(r=>(r.firs||[]).includes(id))}
function firNots(id){return typeof NOT==='undefined'?[]:NOT.filter(n=>String(n.p||'').split(/[^A-Z0-9]+/).includes(id))}
function dms(v,h){const a=Math.abs(v),d=Math.floor(a),m=Math.round((a-d)*60);return (h==='EW'?String(d+(m===60)).padStart(3,'0'):String(d+(m===60)).padStart(2,'0'))+'°'+String(m%60).padStart(2,'0')+'′'+(v>=0?h[0]:h[1])}
function sgLine(o){const s=o.s;return `SIGMET ${esc((s.qualifier?s.qualifier+' ':'')+s.hazard)} · ${sgFL(s.base)}–${sgFL(s.top)} · <span style="color:${o.on?'var(--bad)':'var(--mute)'}">${o.on?'valid':'not valid'} at EET ${fmt(T)}</span>`}
function firCard(id){const r=firRoute(id),ru=firRules(id),nn=firNots(id);
 return `<div style="margin:2px 0 6px"><b style="font-size:15px">${esc(firName(id))}</b> <span class="k">${esc(id)}</span>
  <div>${r?`On your route: EET ${fmt(r.t0)}–${fmt(r.t1)} (${zt(r.t0)}–${zt(r.t1)}) · <b>${r.st}</b>`:'<span style="color:var(--mute)">Not on your filed route</span>'}</div>
  ${ru.map(x=>`<div style="color:#b36b00;font-weight:600">⚠ Company rule: ${esc(x.title)}${x.minFL?' · min FL'+esc(x.minFL):''}${x.mel&&x.mel.length?' · MEL: '+esc(x.mel.join(', ')):''}</div>`).join('')}
  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${ru.filter(x=>!x.info).map(x=>`<button class="asb" data-a="rule" data-v="${esc(x.id)}">Company rules ›</button>`).join('')}${nn.length?`<button class="asb" data-a="not" data-v="${esc(id)}">NOTAMs (${nn.length}) ›</button>`:''}</div></div>`}
function asRender(view){const p=$('#aspop');if(!p||!AS)return;const{firs,sigs,la,lo}=AS;
 let h=`<a href="#" class="asx" style="float:right;text-decoration:none;font-size:16px;margin-left:8px">✕</a><div class="k" style="font-size:11px">${dms(la,'NS')} ${dms(lo,'EW')} · FIR outlines approximate</div>`;
 if(sigs.length&&view!=='fir'){
  h+=`<div style="margin:4px 0 2px"><b style="font-size:15px">${firs.length?esc(firs.map(firName).join(' / ')):'Airspace'}</b></div><div style="margin-bottom:6px">${sigs.length===1?'A SIGMET covers this spot too.':sigs.length+' SIGMETs cover this spot too.'} What would you like to see?</div>
  <div style="display:flex;flex-direction:column;gap:6px">${firs.length?`<button class="asb" data-a="fir">🗺 Airspace details${firs.length===1?' · '+esc(firs[0]):''}</button>`:''}
  ${sigs.map(o=>`<button class="asb" data-a="sig" data-v="${o.s._i}" style="text-align:left">⚡ ${sgLine(o)}</button>`).join('')}</div>`}
 else{h+=firs.length?firs.map(firCard).join('<hr style="border:0;border-top:1px solid var(--line,#ddd);margin:6px 0">'):'<div style="margin:4px 0">No FIR outline here (gap in the outline data).</div>';
  if(sigs.length)h+=`<a href="#" class="asb" data-a="back" style="display:inline-block;margin-top:4px">‹ Back to the choices</a>`}
 p.innerHTML=h;asPlace()}
function asPlace(){const p=$('#aspop'),w=$('#mapw');if(!p||!AS)return;const pt=svg.createSVGPoint();[pt.x,pt.y]=P(AS.la,AS.lo);const s=pt.matrixTransform(gtf.getScreenCTM()),W=w.getBoundingClientRect();
 let x=s.x-W.left+14,y=s.y-W.top+14;if(x+p.offsetWidth>W.width-4)x=Math.max(4,s.x-W.left-p.offsetWidth-14);if(y+p.offsetHeight>W.height-4)y=Math.max(4,s.y-W.top-p.offsetHeight-14);p.style.left=x+'px';p.style.top=y+'px'}
function asMark(){gas.innerHTML='';if(!AS)return;const k=1/(2*view.s),[x,y]=P(AS.la,AS.lo);
 gas.innerHTML=AS.firs.map(f=>`<path d="${FIRA[f]}" fill="#0a84ff" fill-opacity=".06" stroke="#0a84ff" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke" style="pointer-events:none"/>`).join('')+`<circle cx="${x}" cy="${y}" r="${7*k}" fill="#0a84ff" stroke="#fff" stroke-width="${2*k}" style="pointer-events:none"/>`}
function asClose(){AS=null;const p=$('#aspop');if(p)p.remove();gas.innerHTML=''}
function asOpen(cx,cy){const pt=svg.createSVGPoint();pt.x=cx;pt.y=cy;const m=pt.matrixTransform(gtf.getScreenCTM().inverse()),la=-m.y/10,lo=m.x/(K*10)+L0;
 if(typeof TF!=='undefined'&&TF.sel){TF.sel=null;tfPop()}
 AS={la,lo,firs:firsAt(m.x,m.y),sigs:sigsAt(m.x,m.y)};let p=$('#aspop');
 if(!p){p=document.createElement('div');p.id='aspop';p.style.cssText='position:absolute;z-index:6;background:var(--card,#fff);border:1px solid var(--line,#ccc);border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.28);padding:9px 11px;font-size:13px;line-height:1.4;max-width:290px;pointer-events:auto';
  ['pointerdown','pointerup'].forEach(ev=>p.addEventListener(ev,e=>e.stopPropagation()));
  p.addEventListener('click',e=>{const b=e.target.closest('.asx,.asb');if(!b)return;e.preventDefault();const a=b.dataset.a,v=b.dataset.v;
   if(b.classList.contains('asx'))asClose();else if(a==='fir')asRender('fir');else if(a==='back')asRender();
   else if(a==='sig'){sgShow(+v);asClose()}else if(a==='rule'){if(window.rlShowFM)window.rlShowFM(v,true);asClose()}
   else if(a==='not'){setTab('notam');const q=$('#q');if(q){q.value=v;renderNot()}const pn=$('#pane');if(innerWidth<=900&&pn)pn.scrollIntoView({behavior:'smooth',block:'start'});asClose()}});
  $('#mapw').appendChild(p)}
 asRender();asMark()}
svg.addEventListener('pointerdown',e=>{clearTimeout(hold&&hold.t);if(e.isPrimary===false){hold=null;return}const x=e.clientX,y=e.clientY;
 hold={x,y,t:setTimeout(()=>{if(!hold||moved)return;hold=null;moved=true;asOpen(x,y)},HOLD)}});
svg.addEventListener('pointermove',e=>{if(hold&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>8){clearTimeout(hold.t);hold=null}});
['pointerup','pointercancel'].forEach(ev=>svg.addEventListener(ev,e=>{if(hold){clearTimeout(hold.t);hold=null;if(ev==='pointerup'&&AS&&!moved)asClose()}}));
svg.addEventListener('pointerdown',e=>{if(e.isPrimary===false&&hold){clearTimeout(hold.t);hold=null}},true);
svg.addEventListener('contextmenu',e=>{e.preventDefault();if(e.pointerType!=='touch'&&!('ontouchstart' in window)){moved=true;asOpen(e.clientX,e.clientY)}});
var _asA=apply;apply=function(){_asA();if(AS){asMark();asPlace()}};
const st=document.createElement('style');st.textContent='#map{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}#aspop .asb{min-height:36px;padding:6px 10px;border-radius:8px;border:1px solid var(--line,#ccc);background:var(--bg,#f4f6f8);color:inherit;font:inherit;cursor:pointer;text-decoration:none}#aspop .asb:active{background:#0a84ff;color:#fff}';document.head.appendChild(st);
})();

// ================= Sunrise / sunset along the route (seen from the aircraft, horizon dip for the altitude) =================
(function(){
const SUN={on:lsGet('fm_sun','1')==='1',ev:[],key:''},gsun=document.createElementNS(NS,'g');gsun.setAttribute('id','gsun');gtf.parentNode.insertBefore(gsun,gtf);
function cruiseFt(){return typeof TF!=='undefined'&&TF.own?TF.own*100:37000}
function gpsFt(){return gOn&&G&&G.alt!=null&&G.alt>300?Math.round(G.alt*3.28084/500)*500:null}   // GPS altitude (ft, to 500 ft) when GPS is on
function altFt(t){const g=gpsFt(),c=cruiseFt(),dsc=Math.max(0,(EMAX-t)/27);  // simple profile: climb ~25 min, last ~27 min descending
 if(g!=null&&t>=T)return Math.min(g,Math.max(g,c)*dsc);                         // with GPS: hold the GPS altitude from now on, then descend
 return c*Math.max(0,Math.min(1,t/25,dsc))}
function dip(ft){return 0.0293*Math.sqrt(Math.max(0,ft*0.3048))}               // horizon dip in degrees
function msAt(t){return nowMs()+(t-T)*60000}                                    // planned takeoff, or the clock/GPS time base
function hz(t){return -0.833-dip(altFt(t))}                                     // sun altitude at sunrise/sunset seen from the aircraft
const TL=D.prof[D.prof.length-1].t;function atS(t){return at(Math.max(0,Math.min(t,TL)))}
function sAlt(t){const p=atS(t);return sunAlt(p.la,p.lo,msAt(t))}
function events(){const key=Math.round((nowMs()-T*60000)/60000)+'|'+cruiseFt()+'|'+(gpsFt()!=null?gpsFt()+'|'+Math.round(T/5):'');if(key===SUN.key)return SUN.ev;SUN.key=key;const ev=[];
 const LV=[['sun',t=>hz(t)],['civil',()=>-6],['naut',()=>-12]];
 LV.forEach(([k,h])=>{let pv=sAlt(0)-h(0);for(let t=1;t<=TL;t++){const v=sAlt(t)-h(t);if(Math.sign(v)!==Math.sign(pv)&&pv!==0){let a=t-1,b=t;for(let i=0;i<12;i++){const m=(a+b)/2,vm=sAlt(m)-h(m);if(Math.sign(vm)===Math.sign(pv))a=m;else b=m}
   const tt=(a+b)/2,p=atS(tt);ev.push({k,up:v>0,t:tt,la:p.la,lo:p.lo})}pv=v}});
 ev.sort((a,b)=>a.t-b.t);SUN.ev=ev;sunBar();return ev}
function zT(t){return new Date(msAt(t)).toISOString().slice(11,16).replace(':','')+'Z'}
function phase(t){const a=sAlt(t);return a>hz(t)?'day':a>-6?'civil':a>-12?'naut':a>-18?'astro':'night'}
const PC={day:'#8fd3ff',civil:'#f2b15a',naut:'#7b6fb8',astro:'#3b3f7a',night:'#151a3a'},PN={day:'Day',civil:'Civil twilight',naut:'Nautical twilight',astro:'Astronomical twilight',night:'Night'};
function sunBar(){let b=$('#sunbar');const ctl=document.querySelector('.ctl');if(!SUN.on){if(b)b.remove();return}if(!ctl)return;
 if(!b){ctl.insertAdjacentHTML('afterend','<div id="sunbar" title="Daylight at the aircraft along the flight" style="position:relative;height:9px;border-radius:5px;margin:4px 0 2px;overflow:hidden"></div><div id="sunleg" class="k" style="font-size:11px;margin-bottom:4px"></div>');b=$('#sunbar')}
 const n=160,st=[];let last=null;for(let i=0;i<=n;i++){const t=EMAX*i/n,ph=phase(t);if(ph!==last){if(last)st.push(`${PC[last]} ${(i/n*100).toFixed(1)}%`);st.push(`${PC[ph]} ${(i/n*100).toFixed(1)}%`);last=ph}}st.push(`${PC[last]} 100%`);
 b.style.background=`linear-gradient(90deg,${st.join(',')})`;
 const s=SUN.ev.filter(e=>e.k==='sun');if(isPh()){$('#sunleg').innerHTML=s.length?s.map(e=>`${e.up?'☀↑':'☀↓'} ${zT(e.t)}`).join(' · '):(phase(0)==='day'?'Daylight throughout':'Dark throughout');return}$('#sunleg').innerHTML=(s.length?s.map(e=>`${e.up?'☀↑ Sunrise':'☀↓ Sunset'} EET ${fmt(e.t)} (${zT(e.t)})`).join(' · '):`No sunrise or sunset on this flight (${phase(0)==='day'?'daylight throughout':'dark throughout'})`)+` · <span style="color:${PC.day}">■</span> day <span style="color:${PC.civil}">■</span> civil <span style="color:${PC.naut}">■</span> nautical <span style="color:${PC.astro}">■</span> astro twilight <span style="color:${PC.night}">■</span> night`}
function sunDraw(){gsun.innerHTML='';if(!SUN.on)return;const k=1/(2*view.s);
 gsun.innerHTML=events().map(e=>{const[x,y]=P(e.la,e.lo);if(e.k==='sun')return `<g transform="translate(${x} ${y})" style="pointer-events:none"><circle r="${6*k}" fill="#ffb300" stroke="#fff" stroke-width="${1.5*k}"/><text x="${9*k}" y="${4*k}" font-size="${11*k}" class="sunl">${isPh()?(e.up?'☀↑ ':'☀↓ ')+zT(e.t):(e.up?'☀↑ Sunrise ':'☀↓ Sunset ')+zT(e.t)+' · EET '+fmt(e.t)}</text></g>`;
  return `<circle cx="${x}" cy="${y}" r="${3*k}" fill="${e.k==='civil'?PC.civil:PC.naut}" stroke="#fff" stroke-width="${k}" style="pointer-events:none"><title>${e.k==='civil'?'Civil':'Nautical'} twilight ${e.up?'begins':'ends'} ${zT(e.t)}</title></circle>`}).join('')}
function sunRead(){const r=$('#read');if(!r||!r.children[2])return;const e=r.children[2].querySelector('.dn');if(!e)return;
 const c=cur(),h=hz(T),a=sunAlt(c.la,c.lo,nowMs());
 const ph=a>h?'☀ Day':a>-6?'◐ Civil twilight':a>-12?'◐ Nautical twilight':a>-18?'☾ Astro twilight':'☾ Night',nx=events().find(x=>x.k==='sun'&&x.t>T);
 if(isPh()){e.textContent=`${ph.replace(' twilight','')} · sun ${a>=0?'+':''}${a.toFixed(0)}°${nx?` · ${nx.up?'☀↑':'☀↓'} ${zT(nx.t)}`:''}`;return}e.textContent=`${ph} at the aircraft${gpsFt()!=null?' (GPS alt '+Math.round(gpsFt()/100)+'00 ft)':''} · sun ${a>=0?'+':''}${a.toFixed(0)}°${nx?` · ${nx.up?'sunrise':'sunset'} in ${fmt(nx.t-T)} (${zT(nx.t)})`:''}`}
const bt=zbBtn('sunb','SUN','Sunrise and sunset along the route',()=>{SUN.on=!SUN.on;lsSet('fm_sun',SUN.on?'1':'0');bt.classList.toggle('on',SUN.on);SUN.key='';sunBar();sunDraw()});if(bt)bt.classList.toggle('on',SUN.on);
const s=document.createElement('style');s.textContent='#sunb.on{background:#ffb300;color:#000;border-color:#ffb300}.sunl{font-weight:700;fill:light-dark(#8a5a00,#ffd27a);paint-order:stroke;stroke:var(--sea);stroke-width:3px;vector-effect:non-scaling-stroke}';document.head.appendChild(s);
var _snA=apply;apply=function(){_snA();sunDraw()};var _snU=update;update=function(){_snU();sunRead();const k=SUN.key;events();if(SUN.key!==k)sunDraw()};
events();sunBar();sunDraw();sunRead();
})();

// ================= iPhone layout: Layers panel, compact DP and position boxes, fewer labels when zoomed out, fainter satellite =================
(function(){
const KEEP=new Set(['zi','zo','gps','clkb','dvb','zf','lyrb']),mw=$('#mapw'),zb=document.querySelector('.zb');if(!mw||!zb)return;
const st=document.createElement('style');st.textContent=`
body.phone .zb button{width:38px;height:38px;font-size:17px}
body.phone .zb{gap:5px}
.zb .ph{display:none}
body.phone .legend{display:none}
body.phone #gsat{opacity:.5}
#lyrp{position:absolute;right:52px;top:10px;z-index:7;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.28);padding:8px 10px;font-size:13px;max-width:calc(100% - 70px);max-height:calc(100% - 20px);overflow:auto;display:none}
#lyrp.open{display:block}
#lyrp .lr{display:flex;align-items:center;gap:8px;margin:4px 0}
#lyrp .lr button{width:52px;height:34px;border-radius:7px;border:1px solid var(--line);font-size:11px;font-weight:700;flex:none}
#lyrp .lr button:not(.on){background:var(--card);color:var(--ink,inherit)}
#lyrp .legend{position:static;display:flex;border:0;padding:4px 0 0;max-width:none;background:none}
#lyrp h5{margin:8px 0 2px;font-size:12px;color:var(--mute);font-weight:600}
body.phone #dpb{font-size:13px;max-width:calc(100% - 64px)}
body.phone #dpb:not(.exp){font-size:0;padding-top:4px;padding-bottom:4px}
body.phone #dpb:not(.exp)>*:not(.dpsum){display:none}
.dpsum{display:none;font-size:13px;cursor:pointer}
body.phone #dpb .dpsum{display:block;pointer-events:auto;padding:4px 0;margin:-4px 0}
body.phone #dpb.exp .dpsum{margin-bottom:3px}
body.phone .read div{font-size:12px;padding:6px 7px}
body.phone .read b{font-size:15px}
body.phone #read:not(.exp) .nf,body.phone #read:not(.exp) .omcn{display:none}
body.phone #read:not(.exp)>div:nth-child(3)::after{content:'▾ more';display:block;color:var(--mute);font-size:11px}
body.phone #sunleg{font-size:12px}`;document.head.appendChild(st);
// Layers button and panel
const lb=document.createElement('button');lb.id='lyrb';lb.textContent='☰';lb.title='Layers';lb.setAttribute('aria-label','Layers');zb.insertBefore(lb,zb.firstChild&&zb.children[2]||null);
const pn=document.createElement('div');pn.id='lyrp';pn.innerHTML='<b>Layers</b><div class="lrs"></div><h5>Field colours</h5><div class="lgs"></div><h5>Daylight bar</h5><div class="sks"></div>';mw.appendChild(pn);
['pointerdown','pointerup'].forEach(ev=>pn.addEventListener(ev,e=>e.stopPropagation()));
lb.addEventListener('click',e=>{e.stopPropagation();pn.classList.toggle('open');lb.classList.toggle('on',pn.classList.contains('open'))});
svg.addEventListener('pointerdown',()=>{if(pn.classList.contains('open')){pn.classList.remove('open');lb.classList.remove('on')}});
let moved_=[];
function toPhone(){document.body.classList.add('phone');const lrs=pn.querySelector('.lrs');
 [...zb.querySelectorAll('button')].filter(b=>!KEEP.has(b.id)).forEach(b=>{const r=document.createElement('div');r.className='lr';const ph=document.createElement('span');ph.className='ph';b.replaceWith(ph);moved_.push([b,ph]);r.appendChild(b);r.insertAdjacentHTML('beforeend',`<span>${esc(b.title||b.textContent)}</span>`);lrs.appendChild(r)});
 const lg=document.querySelector('#mapw>.legend');if(lg){const c=lg.cloneNode(true);pn.querySelector('.lgs').innerHTML='';pn.querySelector('.lgs').appendChild(c)}
 pn.querySelector('.sks').innerHTML='<span style="color:#8fd3ff">■</span> day <span style="color:#f2b15a">■</span> civil <span style="color:#7b6fb8">■</span> nautical <span style="color:#3b3f7a">■</span> astro twilight <span style="color:#151a3a">■</span> night';
 lb.style.display=''}
function toWide(){document.body.classList.remove('phone');moved_.forEach(([b,ph])=>{const r=b.parentNode;ph.replaceWith(b);if(r&&r.classList.contains('lr'))r.remove()});moved_=[];pn.classList.remove('open');lb.classList.remove('on');lb.style.display='none'}
function mode(){isPh()?(moved_.length||toPhone()):toWide();if(typeof apply==='function')apply();update()}
// buttons added later by other sections (e.g. per flight) go to the panel too
new MutationObserver(()=>{if(!isPh())return;const extra=[...zb.querySelectorAll('button')].filter(b=>!KEEP.has(b.id));if(extra.length){const lrs=pn.querySelector('.lrs');extra.forEach(b=>{const r=document.createElement('div');r.className='lr';const ph=document.createElement('span');ph.className='ph';b.replaceWith(ph);moved_.push([b,ph]);r.appendChild(b);r.insertAdjacentHTML('beforeend',`<span>${esc(b.title||b.textContent)}</span>`);lrs.appendChild(r)})}}).observe(zb,{childList:true});
// compact DP box: one summary line, tap for the rest
function dpSum(){const b=$('#dpb');if(!b||!isPh()||b.style.display==='none')return;let s=b.querySelector('.dpsum');if(s)s.remove();
 const first=b.querySelector('b'),dp=first&&/^DP/.test(first.textContent)?first.textContent.replace(/^DP (\d+)\/\d+/,'DP$1'):'';const et=b.querySelector('.etpl'),q=et&&et.textContent.match(/Quickest D\/A1\/A2:\s*(\S+)\s*~(\S+)/);
 const esc_=b.textContent.includes('Escape now')?' · ⛑':'',rule=b.querySelector('[class*="om"],.omb')?' · ⚠':'';
 const txt=[dp,q?`Quickest ${q[1]} ${q[2]}`:''].filter(Boolean).join(' · ')||'Details';
 b.insertAdjacentHTML('afterbegin',`<span class="dpsum"><b>${esc(txt)}</b>${esc_}${rule} <span style="color:var(--mute)">${b.classList.contains('exp')?'▴':'▾'}</span></span>`);
 }
// The DP box is redrawn every update, so a listener on its line can be lost between touch-down and touch-up: handle taps on the page instead.
document.addEventListener('pointerup',e=>{if(!isPh())return;const b=e.target.closest&&e.target.closest('#dpb');if(!b)return;
 if(!b.classList.contains('exp')||e.target.closest('.dpsum')){e.stopPropagation();b.classList.toggle('exp');dpSum()}},true);
document.addEventListener('click',e=>{if(isPh()&&e.target.closest&&e.target.closest('#dpb .dpsum'))e.stopPropagation()},true);
// compact position box: tap to show next FIR / rule lines
const rd=$('#read');if(rd)rd.addEventListener('click',e=>{if(!isPh()||e.target.closest('.omcn,a,button'))return;rd.classList.toggle('exp')});
// fewer labels when zoomed out on the phone: next 3 waypoints + destination; no FIR entry labels
var _lbP=labels;labels=function(k){if(!(isPh()&&view.s<2.2))return _lbP(k);const keep=WPL.slice(),nx=D.wp.filter(w=>w.t>T&&keep.includes(w.n)).slice(0,3).map(w=>w.n),last=D.wp[D.wp.length-1].n;
 WPL.splice(0,WPL.length,...keep.filter(n=>nx.includes(n)||n===last));try{_lbP(k)}finally{WPL.splice(0,WPL.length,...keep)}};
function firTidy(){if(isPh()&&view.s<2.2)svg.querySelectorAll('.firl').forEach(e=>e.remove())}
var _phA=apply;apply=function(){_phA();firTidy();const b=$('#dpb');if(b&&isPh()&&!b.querySelector('.dpsum'))dpSum()};var _phU=update;update=function(){_phU();dpSum();firTidy()};
try{matchMedia('(max-width:600px)').addEventListener('change',mode)}catch(e){}
if(isPh())toPhone();else lb.style.display='none';apply();update();
})();

// ================= Zoom safety: no page zoom (only the map zooms), and no stuck fingers in the pinch tracker =================
(function(){
 ['gesturestart','gesturechange'].forEach(ev=>document.addEventListener(ev,e=>e.preventDefault(),{passive:false}));   // iOS page pinch-zoom
 document.documentElement.style.touchAction='manipulation';   // no double-tap page zoom (iOS 13+)
 if(window.visualViewport&&visualViewport.scale>1.01)try{document.querySelector('meta[name=viewport]').setAttribute('content','width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover')}catch(e){}
 svg.addEventListener('pointerdown',e=>{if(e.isPrimary&&ptrs.size){ptrs.clear()}},true);   // a lost touch-up must not leave a phantom finger that blocks pinch-out
 svg.addEventListener('lostpointercapture',e=>{ptrs.delete(e.pointerId)});
})();
