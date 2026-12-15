// Flight Maps relay (Cloudflare Worker): live traffic (OpenSky) + on-demand live weather (NOAA aviationweather.gov).
// Secrets: OS_ID, OS_SECRET (OpenSky API client). Only answers the Flight Maps site.
const ORIGINS=['https://flightmapsapp.github.io','https://smoothtoad89.github.io'];
let TOK=null,EXP=0;
async function token(env){
 if(TOK&&Date.now()<EXP)return TOK;
 const r=await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:env.OS_ID,client_secret:env.OS_SECRET})});
 if(!r.ok)throw new Error('auth HTTP '+r.status);
 const j=await r.json();TOK=j.access_token;EXP=Date.now()+((j.expires_in||1800)-60)*1000;return TOK}
const J=(o,cors,st)=>new Response(JSON.stringify(o),{status:st||200,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
export default{async fetch(req,env){
 const cors={'Access-Control-Allow-Origin':ORIGINS.includes(req.headers.get('Origin'))?req.headers.get('Origin'):ORIGINS[0],'Access-Control-Allow-Methods':'GET, OPTIONS','Vary':'Origin'};
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='GET')return new Response('not found',{status:404,headers:cors});
 const u=new URL(req.url);
 if(u.pathname==='/wx'){
  const ids=(u.searchParams.get('ids')||'').toUpperCase().split(',').filter(x=>/^[A-Z0-9]{4}$/.test(x)).slice(0,150).join(',');
  const out={updated:new Date().toISOString().slice(0,16)+'Z',metar:{},taf:{},sigmet:[],errors:[],source:'aviationweather.gov (via relay)'};
  const A='https://aviationweather.gov/api/data/',H={headers:{'User-Agent':'FlightMaps personal app (github.com/flightmapsapp)'}};
  const jobs=[];
  if(ids){jobs.push(fetch(A+'metar?format=json&ids='+ids,H).then(r=>r.json()).then(a=>a.forEach(m=>{if(m.icaoId&&m.rawOb)out.metar[m.icaoId]={raw:m.rawOb}})).catch(e=>out.errors.push('metar '+e.message)));
   jobs.push(fetch(A+'taf?format=json&ids='+ids,H).then(r=>r.json()).then(a=>a.forEach(t=>{if(t.icaoId&&t.rawTAF)out.taf[t.icaoId]={raw:t.rawTAF.replace(/\s+/g,' ')}})).catch(e=>out.errors.push('taf '+e.message)))}
  if(u.searchParams.get('sigmet')==='1')jobs.push(fetch(A+'isigmet?format=json',H).then(r=>r.json()).then(a=>{out.sigmet=a}).catch(e=>out.errors.push('sigmet '+e.message)));
  await Promise.all(jobs);return J(out,cors)}
 const m=u.pathname.match(/^\/v2\/lat\/(-?\d{1,2}(?:\.\d+)?)\/lon\/(-?\d{1,3}(?:\.\d+)?)\/dist\/(\d{1,3})$/);
 if(!m)return new Response('not found',{status:404,headers:cors});
 const la=+m[1],lo=+m[2],d=Math.min(250,+m[3]),dla=d/60,dlo=d/(60*Math.max(.2,Math.cos(la*Math.PI/180)));
 try{
  const q=`lamin=${(la-dla).toFixed(2)}&lamax=${(la+dla).toFixed(2)}&lomin=${(lo-dlo).toFixed(2)}&lomax=${(lo+dlo).toFixed(2)}`;
  const r=await fetch('https://opensky-network.org/api/states/all?'+q,{headers:{Authorization:'Bearer '+await token(env)}});
  if(!r.ok)throw new Error('OpenSky HTTP '+r.status);
  const j=await r.json(),now=j.time||Date.now()/1000;
  const ac=(j.states||[]).filter(s=>s[5]!=null&&s[6]!=null).map(s=>({hex:s[0],flight:(s[1]||'').trim(),lat:s[6],lon:s[5],
   alt_baro:s[8]?'ground':(s[7]!=null?Math.round(s[7]*3.28084):null),gs:s[9]!=null?s[9]*1.94384:null,track:s[10],
   baro_rate:s[11]!=null?Math.round(s[11]*196.85):null,squawk:s[14],seen_pos:s[3]?now-s[3]:null,r:'',t:''}));
  return new Response(JSON.stringify({ac}),{headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store','X-Source':'opensky-network.org'}});
 }catch(e){return J({ac:[],msg:String(e.message||e)},cors,502)}
}};
