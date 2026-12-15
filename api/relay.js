// Flight Maps relay on Vercel: live traffic (adsb.fi, then OpenSky if OS_ID/OS_SECRET are set)
// and on-demand live weather (NOAA aviationweather.gov). Only answers the Flight Maps site.
const ORIGINS = ['https://flightmapsapp.github.io', 'https://smoothtoad89.github.io'];
const UA = { 'User-Agent': 'FlightMaps personal non-commercial app (github.com/flightmapsapp)' };
let TOK = null, EXP = 0;

async function osToken() {
  if (TOK && Date.now() < EXP) return TOK;
  const r = await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.OS_ID, client_secret: process.env.OS_SECRET }),
    signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('OpenSky auth HTTP ' + r.status);
  const j = await r.json(); TOK = j.access_token; EXP = Date.now() + ((j.expires_in || 1800) - 60) * 1000; return TOK;
}

async function adsbfi(la, lo, d) {
  const r = await fetch(`https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${d}`, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('adsb.fi HTTP ' + r.status);
  const j = await r.json();
  return (j.ac || j.aircraft || []);
}

async function opensky(la, lo, d) {
  if (!process.env.OS_ID) throw new Error('OpenSky not set up');
  const dla = d / 60, dlo = d / (60 * Math.max(.2, Math.cos(la * Math.PI / 180)));
  const q = `lamin=${(la - dla).toFixed(2)}&lamax=${(la + dla).toFixed(2)}&lomin=${(lo - dlo).toFixed(2)}&lomax=${(lo + dlo).toFixed(2)}`;
  const r = await fetch('https://opensky-network.org/api/states/all?' + q, { headers: { Authorization: 'Bearer ' + await osToken() }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('OpenSky HTTP ' + r.status);
  const j = await r.json(), now = j.time || Date.now() / 1000;
  return (j.states || []).filter(s => s[5] != null && s[6] != null).map(s => ({ hex: s[0], flight: (s[1] || '').trim(), lat: s[6], lon: s[5],
    alt_baro: s[8] ? 'ground' : (s[7] != null ? Math.round(s[7] * 3.28084) : null), gs: s[9] != null ? s[9] * 1.94384 : null, track: s[10],
    baro_rate: s[11] != null ? Math.round(s[11] * 196.85) : null, squawk: s[14], seen_pos: s[3] ? now - s[3] : null, r: '', t: '' }));
}

async function wx(q) {
  const ids = String(q.ids || '').toUpperCase().split(',').filter(x => /^[A-Z0-9]{4}$/.test(x)).slice(0, 150).join(',');
  const out = { updated: new Date().toISOString().slice(0, 16) + 'Z', metar: {}, taf: {}, sigmet: [], errors: [], source: 'aviationweather.gov (via relay)' };
  const A = 'https://aviationweather.gov/api/data/', H = { headers: UA, signal: AbortSignal.timeout(9000) };
  const jobs = [];
  if (ids) {
    jobs.push(fetch(A + 'metar?format=json&ids=' + ids, H).then(r => r.json()).then(a => a.forEach(m => { if (m.icaoId && m.rawOb) out.metar[m.icaoId] = { raw: m.rawOb } })).catch(e => out.errors.push('metar ' + e.message)));
    jobs.push(fetch(A + 'taf?format=json&ids=' + ids, H).then(r => r.json()).then(a => a.forEach(t => { if (t.icaoId && t.rawTAF) out.taf[t.icaoId] = { raw: t.rawTAF.replace(/\s+/g, ' ') } })).catch(e => out.errors.push('taf ' + e.message)));
  }
  if (q.sigmet === '1') jobs.push(fetch(A + 'isigmet?format=json', H).then(r => r.json()).then(a => { out.sigmet = a }).catch(e => out.errors.push('sigmet ' + e.message)));
  await Promise.all(jobs);
  return out;
}

const ROUTES = new Map(); // callsign -> {r:'OMDB-EGLL'|'' , t:time}
async function addRoutes(ac, la, lo) {
  const now = Date.now(), want = [];
  for (const a of ac) {
    const cs = (a.flight || '').trim().toUpperCase();
    if (!/^[A-Z]{3}[0-9][0-9A-Z]{0,4}$/.test(cs)) continue;
    const c = ROUTES.get(cs);
    if (c && now - c.t < 3 * 3600e3) { if (c.r) a.route = c.r; if (c.al) a.airline = c.al; if (c.n) a.rnames = c.n; continue; }
    want.push(a);
  }
  // adsbdb.com callsign database: up to 30 new look-ups per refresh, 6 at a time; results cached for 3 h
  const todo = want.slice(0, 30);
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async a => {
      const cs = a.flight.trim().toUpperCase();
      try {
        const r = await fetch('https://api.adsbdb.com/v0/callsign/' + cs, { headers: UA, signal: AbortSignal.timeout(4000) });
        if (r.status === 404) { ROUTES.set(cs, { r: '', t: now }); return; }
        if (!r.ok) return;
        const f = ((await r.json()).response || {}).flightroute;
        const o = f && f.origin && f.origin.icao_code, d = f && f.destination && f.destination.icao_code;
        ROUTES.set(cs, { r: o && d ? o + '-' + d : '', al: f && f.airline && f.airline.name || '', n: o && d ? [f.origin.name || '', f.destination.name || ''] : null, t: now });
      } catch (e) {}
    }));
  }
  for (const a of want) { const c = ROUTES.get(a.flight.trim().toUpperCase()); if (c && c.r) a.route = c.r; if (c && c.al) a.airline = c.al; if (c && c.n) a.rnames = c.n; }
  if (ROUTES.size > 5000) ROUTES.clear();
}

const KEEP = ['hex','flight','r','t','desc','ownOp','alt_baro','alt_geom','baro_rate','geom_rate','squawk','emergency'];
const R1 = (v, n) => v == null ? undefined : Math.round(v * n) / n;
function slim(ac) {
  return ac.filter(a => a.lat != null && a.lon != null && a.alt_baro !== 'ground' && (a.seen_pos == null || a.seen_pos < 60)).map(a => {
    const o = {}; for (const k of KEEP) if (a[k] != null && a[k] !== '' && a[k] !== 'none') o[k] = typeof a[k] === 'string' ? a[k].trim() : a[k];
    o.lat = R1(a.lat, 1e4); o.lon = R1(a.lon, 1e4); o.gs = R1(a.gs, 1); o.track = R1(a.track ?? a.true_heading, 1);
    o.seen_pos = R1(a.seen_pos, 1); return o;
  });
}

async function pirep(q) {
  const bb = String(q.bbox || '').split(',').map(Number);
  if (bb.length !== 4 || bb.some(isNaN)) return { rep: [] };
  const r = await fetch('https://aviationweather.gov/api/data/pirep?format=json&age=3&bbox=' + bb.join(','), { headers: UA, signal: AbortSignal.timeout(9000) });
  if (!r.ok) return { rep: [], err: 'HTTP ' + r.status };
  const a = await r.json(), bad = v => !v || /^(NEG|NONE|SMTH|SMOOTH)/i.test(v);
  const rep = (Array.isArray(a) ? a : []).map(x => {
    const tb = bad(x.tbInt1) ? '' : [x.tbInt1, x.tbType1, x.tbFreq1, x.tbBas1 || x.tbTop1 ? `FL${x.tbBas1 ?? '?'}-${x.tbTop1 ?? '?'}` : ''].filter(Boolean).join(' ');
    const ic = bad(x.icgInt1) ? '' : [x.icgInt1, x.icgType1, x.icgBas1 || x.icgTop1 ? `FL${x.icgBas1 ?? '?'}-${x.icgTop1 ?? '?'}` : ''].filter(Boolean).join(' ');
    const ts = /\bTS|CB\b/.test(x.wxString || '');
    return (tb || ic || ts) && x.lat != null ? { lat: x.lat, lon: x.lon, fl: x.fltLvl, t: x.obsTime, type: x.acType, tb, ic, ts, raw: x.rawOb } : null;
  }).filter(Boolean).slice(0, 400);
  return { rep };
}

// ---- High-resolution satellite for the visible map: cold cloud tops only, one image per view ----
let PNGlib = null; try { PNGlib = require('pngjs').PNG; } catch (e) {}
const ZONES = [ // [lon from, lon to, sub-satellite lon, source]
  [-180, -106, -137.2, 'gibs:GOES-West_ABI_Band13_Clean_Infrared'],
  [-106, -37, -75.2, 'gibs:GOES-East_ABI_Band13_Clean_Infrared'],
  [-37, 60, 0, 'eum:mtg_fd:ir105_hrfi:mtg_fd_ir105_hrfi_style_02'],
  [60, 98, 45.5, 'eumgrey:msg_iodc:ir108'],
  [98, 180, 140.7, 'gibs:Himawari_AHI_Band13_Clean_Infrared']];
const STOPS = [[-33,[0,0,255]],[-40,[0,140,255]],[-45,[0,255,255]],[-50,[120,255,120]],[-55,[255,255,0]],[-60,[255,140,0]],[-65,[255,0,0]],[-73,[120,0,0]]];
function tcol(T) { if (T > -33) return null; for (let i = 0; i < STOPS.length - 1; i++) { const [t0, c0] = STOPS[i], [t1, c1] = STOPS[i+1]; if (T >= t1) { const f = (t0 - T) / (t0 - t1); return c0.map((v, k) => Math.round(v + (c1[k] - v) * f)); } } return STOPS[STOPS.length-1][1]; }
async function satPart(src, b, w, h) {
  let u;
  if (src.startsWith('gibs:')) u = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${src.slice(5)}&CRS=EPSG:4326&BBOX=${b[1]},${b[0]},${b[3]},${b[2]}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/png&TRANSPARENT=true`;
  else { const [, ws, lay, sty] = src.split(':'); u = `https://view.eumetsat.int/geoserver/ows?service=WMS&version=1.3.0&request=GetMap&layers=${ws}:${lay}&styles=${sty || ''}&crs=CRS:84&bbox=${b.join(',')}&width=${w}&height=${h}&format=image/png&transparent=true`; }
  const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(src.split(':')[1] + ' HTTP ' + r.status);
  const ct = r.headers.get('content-type') || ''; if (!ct.includes('png')) throw new Error(src.split(':')[1] + ' not an image');
  return PNGlib.sync.read(Buffer.from(await r.arrayBuffer()));
}
async function sat(q, res) {
  if (!PNGlib) return res.status(500).json({ err: 'pngjs missing' });
  const b = String(q.bbox || '').split(',').map(Number); let w = Math.round(+q.w || 800), h = Math.round(+q.h || 500);
  if (b.length !== 4 || b.some(isNaN) || b[2] <= b[0] || b[3] <= b[1]) return res.status(400).end();
  b[0] = Math.max(-180, b[0]); b[2] = Math.min(180, b[2]); b[1] = Math.max(-85, b[1]); b[3] = Math.min(85, b[3]);
  w = Math.max(64, Math.min(1600, w)); h = Math.max(64, Math.min(1600, h));
  const out = new PNGlib({ width: w, height: h }), dx = (b[2] - b[0]) / w, dy = (b[3] - b[1]) / h, used = [], errs = [], sizes = [];
  await Promise.all(ZONES.map(async ([z0, z1, ssp, src]) => {
    const l0 = Math.max(b[0], z0), l1 = Math.min(b[2], z1); if (l1 <= l0) return;
    const c0 = Math.round((l0 - b[0]) / dx), c1 = Math.round((l1 - b[0]) / dx), pw = c1 - c0; if (pw < 2) return;
    let im; try { im = await satPart(src, [b[0] + c0 * dx, b[1], b[0] + c1 * dx, b[3]], pw, h); } catch (e) { errs.push(String(e.message || e)); return; }
    used.push(src.split(':').slice(-2).join(':')); sizes.push([src.split(':')[1], pw, h, im.width, im.height]);
    const grey = src.startsWith('eumgrey:'), cosM = Math.cos(72 * Math.PI / 180);
    for (let y = 0; y < h; y++) {
      const la = b[3] - (y + .5) * dy, cl = Math.cos(la * Math.PI / 180);
      for (let x = 0; x < pw; x++) {
        const lo = b[0] + (c0 + x + .5) * dx; if (cl * Math.cos((lo - ssp) * Math.PI / 180) <= cosM) continue;
        const ix = Math.min(im.width - 1, Math.floor(x * im.width / pw)), iy = Math.min(im.height - 1, Math.floor(y * im.height / h)), i = (iy * im.width + ix) * 4; if (im.data[i+3] === 0) continue;
        const R = im.data[i], G = im.data[i+1], B = im.data[i+2]; let c = null;
        if (grey) c = tcol(25 - (R - 21) / 2.96);
        else { const mx = Math.max(R, G, B), mn = Math.min(R, G, B); if (mx > 0 && (mx - mn) / mx * 255 > 60) c = [R, G, B]; }
        if (!c) continue; const o = (y * w + c0 + x) * 4; out.data[o] = c[0]; out.data[o+1] = c[1]; out.data[o+2] = c[2]; out.data[o+3] = 210;
      }
    }
  }));
  if (q.debug) return res.status(200).json({ used, errs, w, h, b, sizes });
  res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
  res.setHeader('X-Sources', used.join(',')); if (errs.length) res.setHeader('X-Errors', errs.join('; ').slice(0, 300));
  res.setHeader('Access-Control-Expose-Headers', 'X-Source, X-Sources, X-Errors');
  return res.status(200).send(PNGlib.sync.write(out));
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGINS.includes(req.headers.origin) ? req.headers.origin : ORIGINS[0]); res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'X-Source');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(404).end();
  const q = req.query || {};
  if (q.mode === 'wx') return res.status(200).json(await wx(q));
  if (q.mode === 'sat') { res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300'); return sat(q, res); }
  if (q.mode === 'pirep') { try { return res.status(200).json(await pirep(q)); } catch (e) { return res.status(200).json({ rep: [], err: String(e.message || e) }); } }
  const la = +q.la, lo = +q.lo, d = Math.min(250, Math.max(1, Math.round(+q.d || 250)));
  if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return res.status(404).end();
  const errs = [];
  for (const [name, fn] of [['adsb.fi', adsbfi], ['opensky-network.org', opensky]]) {
    try { const ac = await fn(+la.toFixed(3), +lo.toFixed(3), d); const sl = slim(ac); await addRoutes(sl, la, lo); res.setHeader('X-Source', name); return res.status(200).json({ ac: sl }); }
    catch (e) { errs.push(String(e.message || e)); }
  }
  return res.status(502).json({ ac: [], msg: errs.join('; ') });
};
