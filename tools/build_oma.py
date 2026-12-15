"""OM-A Trainer (oma/, its own home-screen app) builder. Same per-device encryption as Flight Maps,
with its own device list (oma/devices.json) because an iOS home-screen app keeps its own key store.
  python3 build_oma.py device <OMKEY1.id.n code from the trainer>   add a device and re-seal the cards
  python3 build_oma.py device-remove <id>                           remove a device and re-seal
  python3 build_oma.py devices                                      list device ids
  python3 build_oma.py build                                        re-seal the cards for every device
  python3 build_oma.py limit <id> iv[,mel,oma,fcom]                 give a device only some books (limit <id> all = everything)
Plaintext cards: $FM_PLAIN/oma_trainer.json (private store plain/, never in this repo).
Format: {"rev": "...", "chapters": {...}, "cards": [[chapter, question, answer, ref], ...], "heads": [[chapter, section, title], ...]}"""
import sys,os,json,base64,secrets
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.asymmetric import rsa,padding
from cryptography.hazmat.primitives import hashes
T=os.path.dirname(os.path.abspath(__file__));R=os.path.dirname(T);O=R+'/oma'
P=os.environ.get('FM_PLAIN','/home/claude/flightmaps_plain');SRC=P+'/oma_trainer.json'
import subprocess as _sp   # never build from stale copies: pull and run the private guard first (15 Dec 2026)
if not os.environ.get('FM_NO_GUARD'):
    _sp.run(['git','-C',R,'pull','-q','--rebase','--autostash','origin','main'],stdout=_sp.DEVNULL,stderr=_sp.DEVNULL)
    _g=os.environ.get('FM_GUARD','/home/claude/flightmaps-private/guard.sh')
    if os.path.exists(_g) and _sp.run(['bash',_g]).returncode!=0: sys.exit('build stopped by guard.sh: newer work was saved elsewhere (see above)')
b64=lambda b:base64.urlsafe_b64encode(b).rstrip(b'=').decode()
ub64=lambda s:base64.urlsafe_b64decode(s+'='*(-len(s)%4))
DV=O+'/devices.json'
devs=json.load(open(DV)) if os.path.exists(DV) else {"devices":{}}
def seal(data,only=None):
    k=AESGCM.generate_key(256);iv=secrets.token_bytes(12);ct=AESGCM(k).encrypt(iv,data,None);keys={}
    for i,n in devs['devices'].items():
        if only is not None and i not in only: continue
        pub=rsa.RSAPublicNumbers(65537,int.from_bytes(ub64(n),'big')).public_key()
        keys[i]=b64(pub.encrypt(k,padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None)))
    return {"iv":b64(iv),"ct":b64(ct),"keys":keys}
def build():
    if not os.path.exists(SRC):sys.exit('missing '+SRC)
    raw=open(SRC,'rb').read();full=json.loads(raw)
    lim=devs.get('limited',{})   # device id -> list of books it may see: oma, fcom, mel, iv
    allf=[i for i in devs['devices'] if i not in lim]
    json.dump(seal(raw,allf),open(O+'/data.json','w'),separators=(',',':'))
    print('sealed %d KB for %d device(s): %s'%(len(raw)//1024,len(allf),' '.join(allf)))
    os.makedirs(O+'/d',exist_ok=True)
    for f in os.listdir(O+'/d'):
        if f.endswith('.json') and f[:-5] not in lim: os.remove(O+'/d/'+f)
    for i,books in lim.items():
        if i not in devs['devices']: continue
        sub=dict(full);sub['books']=books
        if 'oma' not in books and 'fcom' not in books:
            sub.update({'cards':[],'heads':[],'guide':'','guidepdf':'','systems':[],'hooks':{}})
        else:
            keep=lambda ch:('fcom' in books)==(ch in ('LIM','SYS','PRO','PER')) or (('oma' in books) and ('fcom' in books))
            sub['cards']=[c for c in full.get('cards',[]) if keep(c[0])]
            if 'oma' not in books: sub.update({'heads':[],'guide':'','guidepdf':'','hooks':{}})
            if 'fcom' not in books: sub['systems']=[]
        if 'mel' not in books: sub['mel']={'items':[],'ch':{},'rev':''}
        if 'iv' not in books: sub['interview']={'reps':[],'qs':[],'cats':[]}
        b=json.dumps(sub,ensure_ascii=False,separators=(',',':')).encode()
        json.dump(seal(b,[i]),open(O+'/d/%s.json'%i,'w'),separators=(',',':'))
        print('  limited %s: %s (%d KB)'%(i,'+'.join(books),len(b)//1024))
def save():json.dump(devs,open(DV,'w'),indent=1)
cmd=sys.argv[1] if len(sys.argv)>1 else ''
if cmd=='device':
    code=sys.argv[2].strip()
    if not code.startswith('OMKEY1.'):sys.exit('not a trainer device code (OMKEY1.<id>.<key>); Flight Maps codes start FMKEY1 and are separate')
    _,i,n=code.split('.',2);devs['devices'][i]=n;save();print('added',i);build()
elif cmd=='device-remove':
    devs['devices'].pop(sys.argv[2],None);devs.get('limited',{}).pop(sys.argv[2],None);save();print('removed',sys.argv[2]);build()
elif cmd=='limit':
    i=sys.argv[2];books=sys.argv[3].split(',') if len(sys.argv)>3 else []
    if books==['all']: devs.get('limited',{}).pop(i,None)
    else: devs.setdefault('limited',{})[i]=books
    save();print('limit',i,books);build()
elif cmd=='devices':print('\n'.join(i+('  (limited: '+'+'.join(devs.get('limited',{})[i])+')' if i in devs.get('limited',{}) else '') for i in devs['devices']) or '(none)')
elif cmd=='build':build()
else:print(__doc__)
