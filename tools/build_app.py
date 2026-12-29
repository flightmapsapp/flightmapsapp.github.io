"""Flight Maps (encrypted home-screen app) builder.
  python3 build_app.py add <offline_map.html> <fid> <title> <YYYY-MM-DD> <route> <times>
  python3 build_app.py device <FMKEY1.id.n code from the app>
Plaintext is kept only in /home/claude/flightmaps_plain (never in the repo). Every run re-encrypts
only what changed (content or device list) for all devices in devices.json; other entries in flights.json are left as they are."""
import shutil,sys,os,json,re,base64,secrets,datetime,hashlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.asymmetric import rsa,padding
from cryptography.hazmat.primitives import hashes
T=os.path.dirname(os.path.abspath(__file__));R=os.path.dirname(T);P=os.environ.get('FM_PLAIN','/home/claude/flightmaps_plain')
# Never build from stale copies (15 Dec 2026): pull this repo and run the private guard, which brings the
# plaintext flights and scripts up to the newest saved version or stops on a conflict.
import subprocess as _sp
if not os.environ.get('FM_NO_GUARD'):
    _sp.run(['git','-C',R,'pull','-q','--rebase','--autostash','origin','main'],stdout=_sp.DEVNULL,stderr=_sp.DEVNULL)
    _g=os.environ.get('FM_GUARD','/home/claude/flightmaps-private/guard.sh')
    if os.path.exists(_g) and _sp.run(['bash',_g]).returncode!=0: sys.exit('build stopped by guard.sh: newer work was saved elsewhere (see above)')
os.makedirs(P,exist_ok=True);os.makedirs(R+'/f',exist_ok=True)
b64=lambda b:base64.urlsafe_b64encode(b).rstrip(b'=').decode()
ub64=lambda s:base64.urlsafe_b64decode(s+'='*(-len(s)%4))
def jload(p,d):return json.load(open(p)) if os.path.exists(p) else d
devs=jload(R+'/devices.json',{"devices":{}})
DM=jload(P+'/devices_meta.json',{})  # private: device names and opt-in lists (never in the repo)
def allowed(i,scope):
    m=DM.get(i,{})
    return scope is None or not m.get('optin') or scope in m.get('share',[]) or (m.get('refs')=='all' and scope.startswith('ref:'))
def seal(data,scope=None):
    # scope: None = every device (app config); a flight id or 'ref:<name>' = every device except opt-in devices not given it
    k=AESGCM.generate_key(256);iv=secrets.token_bytes(12);ct=AESGCM(k).encrypt(iv,data,None);keys={}
    for i,n in devs['devices'].items():
        if not allowed(i,scope):continue
        pub=rsa.RSAPublicNumbers(65537,int.from_bytes(ub64(n),'big')).public_key()
        keys[i]=b64(pub.encrypt(k,padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None)))
    return {"iv":b64(iv),"ct":b64(ct),"keys":keys}
# Unchanged files keep their ciphertext, so devices only download what changed. seal_state.json (private) holds, per
# output file, a hash of what went in (content + devices) and of the file written. --fresh re-encrypts everything
# (or only the files named after it), e.g. when GitHub push protection trips on random ciphertext.
ST=jload(P+'/seal_state.json',{});FRESH=None
if '--fresh' in sys.argv:
    _i=sys.argv.index('--fresh');FRESH=sys.argv[_i+1:];del sys.argv[_i:]
SEED='--seed' in sys.argv  # one-off: record the files on disk as current without re-encrypting
if SEED:sys.argv.remove('--seed')
H={}
def put(out,parts,scope,make):
    ids=[(i,n) for i,n in sorted(devs['devices'].items()) if allowed(i,scope)]
    h=hashlib.sha256(json.dumps(ids).encode())
    for x in parts:h.update(hashlib.sha256(x).digest())
    sig=h.hexdigest();fp=R+'/'+out;cur=hashlib.sha256(open(fp,'rb').read()).hexdigest() if os.path.exists(fp) else None
    fresh=FRESH is not None and (not FRESH or out in FRESH)
    st=ST.get(out,{})
    if not(cur and not fresh and (SEED or (st.get('sig')==sig and st.get('out')==cur))):
        json.dump(make(),open(fp,'w'));cur=hashlib.sha256(open(fp,'rb').read()).hexdigest();print('encrypted',out)
    ST[out]={'sig':sig,'out':cur};H[out]=cur[:16]
OMC=os.environ.get('FM_OMC','/home/claude/work/omc_fir.json')  # private OM-C FIR rules (never written to the repo unencrypted)
def omc_js(h):
    # company FIR rules for the FIRs this flight crosses, plus their outlines; goes inside the encrypted page only
    m=re.search(r'var FIRS=(\[.*?\]);',h)
    if not m or not os.path.exists(OMC):return 'var OMCR=[],OMCP={};\n'
    ids={f for f,_ in json.loads(m.group(1))};d=json.load(open(OMC))
    rules=[r for r in d['rules'] if ids&set(r['firs'])]
    polys=json.load(open(os.path.join(T,'fir_poly.json'))) if os.path.exists(os.path.join(T,'fir_poly.json')) else {}
    P_={f:polys[f] for r in rules if not r.get('info') for f in r['firs'] if f in polys and f in ids}
    return 'var OMCR='+json.dumps(rules,ensure_ascii=False,separators=(',',':'))+',OMCP='+json.dumps(P_,separators=(',',':'))+',OMCS='+json.dumps(d.get('source',''))+';\n'
def page(src,date=''):
    h=open(src,encoding='utf-8').read()
    h=h.replace("Check: Settings \\u203a Privacy &amp; Security \\u203a Location Services is on, and the app you opened this in (e.g. Documents) is set to <i>While Using</i>. If the app is not in that list, it cannot give this page a position \\u2014 press <b>CLK</b> instead.",
     "Check: Settings \\u203a Privacy &amp; Security \\u203a Location Services is on, and <i>Safari Websites</i> is set to <i>While Using</i> (and Precise Location on). If you tapped Don\\u2019t Allow earlier: Settings \\u203a Apps \\u203a Safari \\u203a Location \\u203a Allow, then reopen the app. Or press <b>CLK</b> to use the clock.")
    h=h.replace("Open the file in Safari or Chrome.","Open it from the Flight Maps app on the Home Screen.")
    h=h.replace('Time slider and GPS need an app that runs JavaScript, e.g. Documents by Readdle.','Open from the Flight Maps app for the time slider and GPS.')
    head='<script src="crypto.js"></script><link rel="manifest" href="manifest.webmanifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Flight Maps"><link rel="apple-touch-icon" href="icon-180.png">'
    h=h.replace('<meta charset="utf-8">','<meta charset="utf-8">'+head,1)
    h=h.replace('viewport" content="width=device-width,initial-scale=1"','viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover"',1)
    back='<a href="index.html" style="display:inline-block;margin:max(6px,env(safe-area-inset-top)) 0 2px;font:600 16px -apple-system,system-ui,sans-serif;color:#0a6cd6;text-decoration:none">‹ Flights</a>'
    tob='<a id="tobrief" style="display:none;margin:max(6px,env(safe-area-inset-top)) 0 2px 18px;font:600 16px -apple-system,system-ui,sans-serif;color:#0a6cd6;text-decoration:none">Briefing \u203a</a>'
    h=re.sub(r'<h1>',back+tob+'<h1>',h,count=1)
    h=h.replace('</body>','<script>(function(){if(document.documentElement.dataset.brief){var a=document.getElementById("tobrief");a.href="ofp.html"+location.search.replace(/&v=\\w+/,"")+"&d=brief";a.style.display="inline-block"}})();</script></body>',1)
    mk="update();setTab('near');\n}"
    assert h.count(mk)==1
    fir=''
    if os.path.exists(os.path.join(T,'fir_path.txt')):
        fir='var FIRP="'+open(os.path.join(T,'fir_path.txt')).read()+'";var FIRL='+open(os.path.join(T,'fir_labels.json')).read()+';\n'
        if os.path.exists(os.path.join(T,'fir_poly.json')):  # every FIR outline + name, for "hold the map: which airspace is this?"
            fir+='var FIRA='+open(os.path.join(T,'fir_poly.json')).read()+';var FIRN='+open(os.path.join(T,'fir_names.json'),encoding='utf-8').read()+';\n'
    if os.path.exists(os.path.join(T,'runways.json')):
        RW=json.load(open(os.path.join(T,'runways.json')));ids=set(re.findall(r'"c":\s*"([A-Z0-9]{4})"',h))
        fir+='var RWYS='+json.dumps({k:v for k,v in RW.items() if k in ids},separators=(',',':'))+';\n'
    fir+=omc_js(h)
    h=h.replace(mk,"update();setTab('near');\n"+fir+open(os.path.join(T,'live_wx.js')).read()+"\n}",1)
    W=open(os.path.join(T,'world_path.txt')).read()
    h,n1=re.subn(r'var LAND="[^"]*";',lambda m:'var LAND="'+W+'";',h,count=1)
    h=re.sub(r'(<path class="land" d=")[^"]*"',lambda m:m.group(1)+W+'"',h,count=1)
    h=h.replace("for(let lo=-20;lo<=70;lo+=10){const[a]=P(0,lo);grat+=`M${a} ${-600}V${-100}`}for(let la=10;la<=60;la+=10){const[,b]=P(la,0);grat+=`M${P(0,-20)[0]} ${b}H${P(0,70)[0]}`}",
      "for(let lo=-180;lo<=180;lo+=10){const[a]=P(0,lo);grat+=`M${a} ${-800}V${600}`}for(let la=-60;la<=80;la+=10){const[,b]=P(la,0);grat+=`M${P(0,-180)[0]} ${b}H${P(0,180)[0]}`}")
    h=h.replace('Math.max(.6,','Math.max(.2,')
    assert n1==1
    if date:h=h.replace('<html','<html data-fdate="%s"'%date,1)
    return h.replace('</body>','<script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});</script></body>')
def brief_page(src,chart=None):
    h=open(src,encoding='utf-8').read()
    if chart and os.path.exists(chart):
        svg=open(chart,encoding='utf-8').read()
        h=re.sub(r'<p class="sm"><b>See the landscape chart page that follows</b>[^<]*</p>','<div style="overflow-x:auto;border:1px solid #ddd;border-radius:6px;padding:4px;margin:4px 0 8px"><div style="min-width:900px">'+svg+'</div></div>',h,count=1)
    css='''<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><link rel="manifest" href="manifest.webmanifest"><style>
@media screen{body{font-size:14px!important;max-width:1000px;margin:0 auto!important;padding:0 max(14px,env(safe-area-inset-left)) 30px!important;background:#fff}
table{display:block;overflow-x:auto;max-width:100%}div[style*="page-break"]{height:0}
.fmbar{position:sticky;top:0;z-index:9;display:flex;gap:16px;align-items:center;flex-wrap:wrap;background:#f3f4ef;border-bottom:1px solid #dde0d8;margin:0 -14px 10px;padding:max(8px,env(safe-area-inset-top)) 14px 8px;font:600 16px -apple-system,system-ui,sans-serif}
.fmbar a{color:#0a6cd6;text-decoration:none}.fmbar button{margin-left:auto;font:600 15px -apple-system,system-ui,sans-serif;padding:8px 12px;border-radius:8px;border:1px solid #dde0d8;background:#fff;color:#0a6cd6}}
@media print{.fmbar{display:none}}</style>'''
    h=h.replace('<head>','<head>'+css,1) if '<head>' in h else css+h
    bar='<div class="fmbar"><a href="index.html">\u2039 Flights</a><a id="tomap" href="index.html">Map</a><button id="pdfb">Share / save PDF</button></div>'
    h=re.sub(r'(<body[^>]*>)',lambda m:m.group(1)+bar,h,count=1)
    js='''<script src="crypto.js"></script><script>(function(){var d=document.documentElement.dataset;if(d.map)document.getElementById('tomap').href='flight.html?f='+d.map;
var b=document.getElementById('pdfb');if(!d.pdf){b.hidden=true;return}
b.onclick=async function(){b.textContent='Preparing\u2026';try{var k=await FM.key();var buf=await FM.raw(k,(await FM.getJ(d.pdf)).body);var f=new File([buf],d.pdfname||'Briefing.pdf',{type:'application/pdf'});
if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]})}else{location.href=URL.createObjectURL(f)}}catch(e){if(e&&e.name!=='AbortError')alert('Could not open the PDF: '+(e.message||e))}b.textContent='Share / save PDF'}})();</script>'''
    return h.replace('</body>',js+'</body>',1)
args=sys.argv[1:];opt={}
while any(o in args for o in ('--brief','--chart','--pdf','--ofp','--spec')):
    for o in ('--brief','--chart','--pdf','--ofp','--spec'):
        if o in args:i=args.index(o);opt[o]=args[i+1];del args[i:i+2]
sys.argv=[sys.argv[0]]+args
cmd=sys.argv[1]
def spec_pts(path):
    # route waypoints [lat, lon, EET minutes] for the home-screen route map
    wp=json.load(open(path))['data']['wp']
    return [[round(w['la'],2),round(w['lo'],2),w['t']] for w in wp if 'la' in w and 'lo' in w and 't' in w]
plain=jload(P+'/index.json',{})
if cmd=='add':
    src,fid,title,date,route,times=sys.argv[2:8]
    f=plain.get(fid,{}).get('file') or 'f/%s.json'%secrets.token_hex(8)
    shutil.copyfile(src,P+'/'+fid+'.src.html')
    open(P+'/'+fid+'.html','w',encoding='utf-8').write(page(src,date))
    old=plain.get(fid,{})
    plain[fid]={"file":f,"meta":{"title":title,"date":date,"route":route,"times":times}}
    for k in ('brief','pdf','pdfname','ofp','ofpname'):
        if k in old:plain[fid][k]=old[k]
    for k in ('brief','ofp','pts'):
        if old.get('meta',{}).get(k):plain[fid]['meta'][k]=old['meta'][k]
    if '--spec' in opt:plain[fid]['meta']['pts']=spec_pts(opt['--spec'])
    if '--brief' in opt:
        open(P+'/'+fid+'.brief.html','w',encoding='utf-8').write(brief_page(opt['--brief'],opt.get('--chart')))
        plain[fid]['brief']=f.replace('.json','b.json');plain[fid]['meta']['brief']=True
    if '--pdf' in opt:
        open(P+'/'+fid+'.pdf','wb').write(open(opt['--pdf'],'rb').read())
        plain[fid]['pdf']=f.replace('.json','p.json');plain[fid]['pdfname']=os.path.basename(opt['--pdf'])
    if '--ofp' in opt:
        shutil.copyfile(opt['--ofp'],P+'/'+fid+'.ofp.pdf')
        plain[fid]['ofp']=f.replace('.json','o.json');plain[fid]['ofpname']=re.sub(r'^[0-9a-f]{8}-','',os.path.basename(opt['--ofp']));plain[fid]['meta']['ofp']=True
    json.dump(plain,open(P+'/index.json','w'),indent=1,ensure_ascii=False)
elif cmd=='ofp':
    # attach the original OFP package to a flight already in the app: ofp <fid> <path.pdf>
    fid,src=sys.argv[2],sys.argv[3]
    if fid not in plain:sys.exit('no such flight: '+fid)
    shutil.copyfile(src,P+'/'+fid+'.ofp.pdf');v=plain[fid]
    v['ofp']=v['file'].replace('.json','o.json');v['ofpname']=re.sub(r'^[0-9a-f]{8}-','',os.path.basename(src));v['meta']['ofp']=True
    json.dump(plain,open(P+'/index.json','w'),indent=1,ensure_ascii=False);print('ofp attached to',fid)
elif cmd=='spec':
    # add the route map points to a flight already in the app: spec <fid> <spec.json>
    fid=sys.argv[2]
    if fid not in plain:sys.exit('no such flight: '+fid)
    plain[fid]['meta']['pts']=spec_pts(sys.argv[3]);json.dump(plain,open(P+'/index.json','w'),indent=1,ensure_ascii=False);print('route points:',len(plain[fid]['meta']['pts']))
elif cmd=='rebuild':
    # re-run page() so changes to live_wx.js / the page wrapper reach every flight held in plaintext
    for fid,v in plain.items():
        s=P+'/'+fid+'.src.html'
        if os.path.exists(s):open(P+'/'+fid+'.html','w',encoding='utf-8').write(page(s,v['meta'].get('date','')))
        else:print('no source map kept for',fid,'- re-run add to update its map code')
elif cmd=='remove':
    # permanently remove a flight from the site: remove <fid | f/xxxx.json>
    key=sys.argv[2];fid=next((k for k,v in plain.items() if k==key or v['file']==key),None)
    if not fid:sys.exit('no such flight: '+key+' (have: '+', '.join(plain)+')')
    v=plain.pop(fid)
    for f in (v['file'],v.get('brief'),v.get('pdf'),v.get('ofp')):
        if f and os.path.exists(R+'/'+f):os.remove(R+'/'+f)
    for ext in ('.html','.src.html','.brief.html','.pdf','.ofp.pdf'):
        if os.path.exists(P+'/'+fid+ext):os.remove(P+'/'+fid+ext)
    json.dump(plain,open(P+'/index.json','w'),indent=1,ensure_ascii=False);print('removed',fid)
elif cmd=='ref':
    # add or replace an offline reference PDF (e.g. OM-C quick-reference pages): ref <name> <title> <path.pdf>
    # optional 6th arg: section tabs "8.1.3.3:Planning minima,8.1.6.1:TAF table" (kept inside the sealed meta)
    name,title,src=sys.argv[2:5];refs=jload(P+'/refs.json',{});tabs=sys.argv[5] if len(sys.argv)>5 else refs.get(name,{}).get('tabs','')
    f=refs.get(name,{}).get('file') or 'f/%s.json'%secrets.token_hex(8)
    shutil.copyfile(src,P+'/ref_'+name+'.pdf');refs[name]={"file":f,"title":title,"tabs":tabs}
    json.dump(refs,open(P+'/refs.json','w'),indent=1,ensure_ascii=False);print('reference',name,'saved')
elif cmd=='ref-remove':
    name=sys.argv[2];refs=jload(P+'/refs.json',{});v=refs.pop(name,None)
    if not v:sys.exit('no such reference: '+name)
    for fl in (v['file'],v['file'].replace('.json','o.json')):
        if os.path.exists(R+'/'+fl):os.remove(R+'/'+fl)
    if os.path.exists(P+'/ref_'+name+'.pdf'):os.remove(P+'/ref_'+name+'.pdf')
    json.dump(refs,open(P+'/refs.json','w'),indent=1,ensure_ascii=False);print('reference',name,'removed')
elif cmd=='config':
    k,v=sys.argv[2],sys.argv[3];c=jload(P+'/config.json',{});c[k]=v;json.dump(c,open(P+'/config.json','w'));print('config',k,'set')
elif cmd=='devices':
    for i in devs['devices']:
        m=DM.get(i,{});print(i,m.get('name','(unnamed)'),('opt-in flights: '+(', '.join(m.get('share',[])) or 'none shared')+(' · all references' if m.get('refs')=='all' else '')) if m.get('optin') else 'gets everything')
elif cmd in('share','unshare'):
    # share <device name|id> <flight id | ref:<name> | all-refs>  (opt-in devices only)
    who,what=sys.argv[2],sys.argv[3];i=next((k for k,m in DM.items() if k==who or m.get('name','').lower()==who.lower()),who if who in devs['devices'] else None)
    if not i or i not in devs['devices']:sys.exit('no such device: '+who)
    m=DM.setdefault(i,{});
    if not m.get('optin'):sys.exit(m.get('name',i)+' already gets everything')
    W=['ref:'+n for n in jload(P+'/refs.json',{})] if what=='all-refs' else [what]
    for w in W:
        if w.startswith('ref:') and w[4:] not in jload(P+'/refs.json',{}):sys.exit('no such reference: '+w)
        if not w.startswith('ref:') and w not in plain:sys.exit('no such flight: '+w)
    sh=m.setdefault('share',[])
    for w in W:
        if cmd=='share' and w not in sh:sh.append(w)
        if cmd=='unshare' and w in sh:sh.remove(w)
    json.dump(DM,open(P+'/devices_meta.json','w'),indent=1);print(m.get('name',i),'now has:',', '.join(sh) or 'nothing')
elif cmd=='device-remove':
    who=sys.argv[2];i=next((k for k,m in DM.items() if k==who or m.get('name','').lower()==who.lower()),who)
    if i not in devs['devices']:sys.exit('no such device: '+who)
    devs['devices'].pop(i);DM.pop(i,None);json.dump(devs,open(R+'/devices.json','w'),indent=1);json.dump(DM,open(P+'/devices_meta.json','w'),indent=1);print('device',who,'removed')
elif cmd=='device-refs':
    # device-refs <NAME|id> all|shared: an opt-in device gets every Reference document, or only those shared
    who,mode=sys.argv[2],sys.argv[3];i=next((k for k,m in DM.items() if k==who or m.get('name','').lower()==who.lower()),who)
    if i not in devs['devices']:sys.exit('no such device: '+who)
    DM.setdefault(i,{})['refs']='all' if mode=='all' else 'shared';json.dump(DM,open(P+'/devices_meta.json','w'),indent=1);print(DM[i].get('name',i),'references:',DM[i]['refs'])
elif cmd=='device-name':
    i,name=sys.argv[2],sys.argv[3]
    if i not in devs['devices']:sys.exit('no such device id: '+i)
    DM.setdefault(i,{})['name']=name;json.dump(DM,open(P+'/devices_meta.json','w'),indent=1);print(i,'named',name)
elif cmd=='device':
    # device <code> [name] [--optin]: --optin = gets no flights or references until shared with 'share'
    optin='--optin' in sys.argv;sys.argv=[a for a in sys.argv if a!='--optin']
    m=re.fullmatch(r'FMKEY1\.([0-9a-f]{8})\.([A-Za-z0-9_-]{300,})',sys.argv[2].strip())
    if not m:sys.exit('bad device code')
    n=m.group(2)
    if b64(hashlib.sha256(n.encode()).digest())[:0]=='' and hashlib.sha256(n.encode()).hexdigest()[:8]!=m.group(1):sys.exit('device code checksum mismatch')
    devs['devices'][m.group(1)]=n;json.dump(devs,open(R+'/devices.json','w'),indent=1)
    if len(sys.argv)>3 or optin:
        d=DM.setdefault(m.group(1),{})
        if len(sys.argv)>3:d['name']=sys.argv[3]
        if optin:d['optin']=True;d.setdefault('share',[])
        json.dump(DM,open(P+'/devices_meta.json','w'),indent=1)
    print('device',m.group(1),'added'+(' as '+DM.get(m.group(1),{}).get('name','') if DM.get(m.group(1),{}).get('name') else '')+(' (opt-in: nothing shared yet)' if optin else ''))
fl=jload(R+'/flights.json',{})
items=[]  # rebuilt from the plaintext index, so removed flights drop out
for fid,v in plain.items():
    html=open(P+'/'+fid+'.html','rb').read();mx={};extra=[]
    for k,ext,nk,dn in (('brief','.brief.html',None,''),('pdf','.pdf','pdfname','Briefing.pdf'),('ofp','.ofp.pdf','ofpname','OFP.pdf')):
        if v.get(k) and os.path.exists(P+'/'+fid+ext):
            b=open(P+'/'+fid+ext,'rb').read();put(v[k],[b],fid,lambda b=b:{"body":seal(b,fid)});mx[k]=v[k];extra.append(v[k])
            if nk:mx[nk]=v.get(nk,dn)
    put(v['file'],[html,json.dumps(mx,sort_keys=True).encode()],fid,lambda:{"body":seal(html,fid),**mx})
    items.append({"file":v['file'],"extra":extra,"h":{f:H[f] for f in [v['file']]+extra},"meta":seal(json.dumps(v['meta'],ensure_ascii=False).encode(),fid)})
refl=[]  # offline references: same file shape as a flight's main JSON, so ofp.html opens them (ref:1 marks them)
for name,v in jload(P+'/refs.json',{}).items():
    if not os.path.exists(P+'/ref_'+name+'.pdf'):continue
    o=v['file'].replace('.json','o.json')
    b=open(P+'/ref_'+name+'.pdf','rb').read();put(o,[b],'ref:'+name,lambda:{"body":seal(b,'ref:'+name)})
    put(v['file'],[b'ref',o.encode()],'ref:'+name,lambda:{"ref":1,"ofp":o,"ofpname":"Reference.pdf"})
    refl.append({"file":v['file'],"extra":[o],"h":{f:H[f] for f in (v['file'],o)},"meta":seal(json.dumps({"title":v['title'],"name":name,"tabs":v.get('tabs','')},ensure_ascii=False).encode(),'ref:'+name)})
out={"updated":datetime.datetime.now(datetime.UTC).strftime('%Y-%m-%dT%H:%MZ'),"items":items,"refs":refl}
cfgp=P+'/config.json'
if os.path.exists(cfgp):out['cfg']=seal(open(cfgp,'rb').read())
elif fl.get('cfg'):out['cfg']=fl['cfg']
json.dump(out,open(R+'/flights.json','w'),indent=1)
json.dump({k:v for k,v in ST.items() if k in H},open(P+'/seal_state.json','w'),indent=1)
print('flights:',len(items),'refs:',len(refl),'devices:',str(len(devs['devices']))+(' (opt-in: '+', '.join(DM[i].get('name',i) for i in devs['devices'] if DM.get(i,{}).get('optin'))+')' if any(DM.get(i,{}).get('optin') for i in devs['devices']) else ''))
