"""Fetch worldwide METAR/TAF (NOAA Aviation Weather Center bulk cache files) and US D-ATIS, write <out>/latest.json.
Public data only; nothing here identifies a flight."""
import sys,os,io,gzip,csv,json,time,urllib.request,xml.etree.ElementTree as ET,datetime
out=sys.argv[1];os.makedirs(out,exist_ok=True)
UA={'User-Agent':'FlightMaps/1.0 (personal flight briefing app; github.com/flightmapsapp)'}
def get(u,tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60) as r:return r.read()
        except Exception as e:
            err=e;time.sleep(5*(i+1))
    raise err
res={"updated":datetime.datetime.now(datetime.UTC).strftime('%Y-%m-%dT%H:%MZ'),"metar":{},"taf":{},"datis":{},"sigmet":[],"errors":[]}
try:
    raw=gzip.decompress(get('https://aviationweather.gov/data/cache/metars.cache.csv.gz')).decode('utf-8','replace')
    lines=[l for l in raw.splitlines() if l.startswith('raw_text') or (l and not l.startswith(('No errors','No warnings','ms','data source','results','errors','warnings')) and ',' in l)]
    i=next(n for n,l in enumerate(lines) if l.startswith('raw_text'))
    for row in csv.DictReader(io.StringIO('\n'.join(lines[i:]))):
        s=(row.get('station_id') or '').strip();t=(row.get('raw_text') or '').strip()
        if len(s)==4 and t:res["metar"][s]={"raw":t}
except Exception as e:res['errors'].append('metar: %s'%e)
try:
    root=ET.fromstring(gzip.decompress(get('https://aviationweather.gov/data/cache/tafs.cache.xml.gz')))
    for t in root.iter('TAF'):
        s=(t.findtext('station_id') or '').strip();r=' '.join((t.findtext('raw_text') or '').split())
        if len(s)==4 and r:res["taf"][s]={"raw":r}
except Exception as e:res['errors'].append('taf: %s'%e)
try:
    for d in json.loads(get('https://datis.clowd.io/api/all')):
        a=(d.get('airport') or '').strip();x=(d.get('datis') or '').strip()
        if a and x:res['datis'].setdefault(a,[]).append({"type":d.get('type',''),"text":x})
except Exception as e:res['errors'].append('datis: %s'%e)
try:
    sg=json.loads(get('https://aviationweather.gov/api/data/isigmet?format=json'))
    res['sigmet']=[x for x in sg if isinstance(x,dict)]
except Exception as e:res['errors'].append('isigmet: %s'%e)
# ---- Satellite IR (cloud-top coldness) from EUMETSAT EUMETView WMS ----
def wms(layer,bbox,w,h,transparent=False):
    u=('https://view.eumetsat.int/geoserver/ows?service=WMS&version=1.3.0&request=GetMap&layers=%s&styles=&crs=CRS:84&bbox=%s&width=%d&height=%d&format=image/png%s'
       %(layer,','.join(str(v) for v in bbox),w,h,'&transparent=true' if transparent else ''))
    return get(u)
def ltime(layer):
    try:
        ws,name=layer.split(':');x=get('https://view.eumetsat.int/geoserver/%s/%s/ows?service=WMS&version=1.3.0&request=GetCapabilities'%(ws,name)).decode('utf-8','replace')
        import re as _re;m=_re.search(r'<Dimension[^>]*name="time"[^>]*default="([^"]+)"',x)
        return m.group(1) if m else None
    except Exception:return None
try:
    from PIL import Image
    import io as _io
    R=0.1;B=[-70,-45,110,65];W=round((B[2]-B[0])/R);H=round((B[3]-B[1])/R)
    canvas=Image.new('RGBA',(W,H),(0,0,0,0));times={}
    # 1) Meteosat 0 deg (MTG-I FCI 10.5um), EUMETSAT colour-enhanced style: colours only for tops colder than about -33C, grey above.
    try:
        bb=[-70,-45,70,65];w=round((bb[2]-bb[0])/R);h=round((bb[3]-bb[1])/R)
        u=('https://view.eumetsat.int/geoserver/ows?service=WMS&version=1.3.0&request=GetMap&layers=mtg_fd:ir105_hrfi&styles=mtg_fd_ir105_hrfi_style_02'
           '&crs=CRS:84&bbox=%s&width=%d&height=%d&format=image/png&transparent=true'%(','.join(map(str,bb)),w,h))
        im=Image.open(_io.BytesIO(get(u))).convert('RGBA');r,g,b,a=im.split()
        mx=Image.merge('RGB',(r,g,b)).convert('HSV').split()[1]   # saturation: grey -> 0
        alpha=mx.point(lambda v:200 if v>60 else 0)
        from PIL import ImageChops
        im.putalpha(ImageChops.multiply(alpha,a.point(lambda v:255 if v>0 else 0)))
        canvas.alpha_composite(im,(round((bb[0]-B[0])/R),round((B[3]-bb[3])/R)));times['meteosat_0']=ltime('mtg_fd:ir105_hrfi')
    except Exception as e:res['errors'].append('sat mtg: %s'%e)
    # 2) Meteosat IODC (45.5E) east of 70E. Grey 10.8um; T(C) ~= 25-(grey-21)/2.96 (fitted to clear-sky METAR points), saturates near -54C.
    try:
        bb=[70,-45,110,60];w=round((bb[2]-bb[0])/R);h=round((bb[3]-bb[1])/R)
        im=Image.open(_io.BytesIO(wms('msg_iodc:ir108',bb,w,h,True))).convert('LA');gch,ach=im.split()
        stops=[(-33,(0,0,255)),(-40,(0,140,255)),(-45,(0,255,255)),(-50,(120,255,120)),(-55,(255,255,0)),(-60,(255,140,0)),(-65,(255,0,0)),(-73,(120,0,0))]
        def col(T):
            if T>-33:return (0,0,0,0)
            for (t0,c0),(t1,c1) in zip(stops,stops[1:]):
                if T>=t1:f=(t0-T)/(t0-t1);return tuple(round(c0[k]+(c1[k]-c0[k])*f) for k in range(3))+(200,)
            return stops[-1][1]+(200,)
        lut=[col(25-(v-21)/2.96) for v in range(256)]
        bands=[gch.point([c[k] for c in lut]) for k in range(4)]
        from PIL import ImageChops
        bands[3]=ImageChops.multiply(bands[3],ach.point(lambda v:255 if v>0 else 0))
        im2=Image.merge('RGBA',bands);canvas.alpha_composite(im2,(round((bb[0]-B[0])/R),round((B[3]-bb[3])/R)));times['meteosat_iodc']=ltime('msg_iodc:ir108')
    except Exception as e:res['errors'].append('sat iodc: %s'%e)
    # mask the satellite limbs (view angle > ~70 deg from the sub-satellite point): cold-looking artefacts there
    import math
    lm=Image.new('L',canvas.size,0);lp=lm.load()
    for y in range(canvas.size[1]):
        la=B[3]-(y+.5)*R;cl=math.cos(math.radians(la))
        for x in range(canvas.size[0]):
            lo=B[0]+(x+.5)*R;ssp=0 if lo<70 else 45.5
            if cl*math.cos(math.radians(lo-ssp))>math.cos(math.radians(70)):lp[x,y]=255
    a0=canvas.split()[3];from PIL import ImageChops as _IC;canvas.putalpha(_IC.multiply(a0,lm))
    if times:
        canvas.save(os.path.join(sys.argv[1],'sat.png'),optimize=True)
        res['sat']={'file':'sat.png','bbox':B,'times':times,'fetched':res['updated'],'source':'EUMETSAT EUMETView: Meteosat-12 FCI 10.5um (0 deg, colour-enhanced) and Meteosat-9 SEVIRI 10.8um (IODC)'}
except Exception as e:res['errors'].append('sat: %s'%e)
json.dump(res,open(os.path.join(out,'latest.json'),'w'),separators=(',',':'))
print('sigmet',len(res['sigmet']),'metar',len(res['metar']),'taf',len(res['taf']),'datis',len(res['datis']),'errors',res['errors'])
if not res['metar'] and not res['taf']:sys.exit(1)
