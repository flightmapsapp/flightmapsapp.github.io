// Flight Maps traffic relay (Cloudflare Worker). Lets the app read ADS-B traffic from adsb.lol (fallback adsb.fi),
// which do not allow direct browser access. Only answers the one query the app needs, only for the app's own site.
const ORIGINS=['https://flightmapsapp.github.io','https://smoothtoad89.github.io'];
const UPSTREAM=['https://api.adsb.lol','https://opendata.adsb.fi/api'];
export default{async fetch(req){
  const cors={'Access-Control-Allow-Origin':ORIGINS.includes(req.headers.get('Origin'))?req.headers.get('Origin'):ORIGINS[0],'Access-Control-Allow-Methods':'GET, OPTIONS','Vary':'Origin'};
  if(req.method==='OPTIONS')return new Response(null,{headers:cors});
  const u=new URL(req.url);
  const m=u.pathname.match(/^\/v2\/lat\/-?\d{1,2}(\.\d+)?\/lon\/-?\d{1,3}(\.\d+)?\/dist\/\d{1,3}$/);
  if(req.method!=='GET'||!m)return new Response('not found',{status:404,headers:cors});
  for(const up of UPSTREAM){
    try{const r=await fetch(up+u.pathname,{headers:{'User-Agent':'FlightMaps personal app (github.com/flightmapsapp)'}});
      if(r.ok)return new Response(r.body,{status:200,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store','X-Source':up}})}catch(e){}
  }
  return new Response('{"ac":[],"msg":"upstream unavailable"}',{status:502,headers:{...cors,'Content-Type':'application/json'}});
}};
