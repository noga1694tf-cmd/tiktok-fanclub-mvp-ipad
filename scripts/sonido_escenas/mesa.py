# Mesa de mezcla: grabaciones de campo (g), notas de instrumentos reales (n_, ch, run), reverberación y volumen final.
import numpy as np,glob,os,re
from scipy.signal import butter,sosfilt,sosfiltfilt,fftconvolve,resample_poly
from functools import lru_cache
SR=44100
RUIDO={'86113':1.6,'86114':1.7,'708027':1.5,'593484':1.5,'223697':1.6,'381200':1.5,'561009':1.4,'69572':1.2,'172304':1.2,'362405':1.4,'485743':1.2,'119937':1.2,'836521':1.2,'470710':1.3,'488348':1.1}
def limpia(a,k):
    # Quita el siseo de la grabación: aprende el fondo de los momentos más callados
    from scipy.signal import stft,istft
    from scipy.ndimage import uniform_filter
    f,t,Z=stft(a.T,SR,nperseg=2048,noverlap=1536); A=np.abs(Z); q=np.quantile(A,.15,axis=2,keepdims=True)*1.6
    G=np.clip((A-q*k)/(A+1e-9),.0,1); G=np.maximum(uniform_filter(G,(0,3,5)),.03); _,y=istft(Z*G,SR,nperseg=2048,noverlap=1536); y=y.T[:len(a)]; return np.pad(y,((0,len(a)-len(y)),(0,0)))
@lru_cache(None)
def raw(n):
    if n not in RUIDO: return np.load(f'snd/npy/{n}.npy').astype(np.float64)
    c=f'snd/limpio/{n}.npy'
    if not os.path.exists(c): os.makedirs('snd/limpio',exist_ok=True); np.save(c,limpia(np.load(f'snd/npy/{n}.npy').astype(np.float64),RUIDO[n]).astype(np.float32))
    return np.load(c).astype(np.float64)
def filt(a,hp=None,lp=None):
    if hp: a=sosfilt(butter(2,hp,'high',fs=SR,output='sos'),a,axis=0)
    if lp: a=sosfilt(butter(2,min(lp,20000),'low',fs=SR,output='sos'),a,axis=0)
    return a
def pitch(a,r):
    if abs(r-1)<1e-4: return a
    n=int(len(a)/r); x=np.arange(n)*r; i=np.floor(x).astype(int); f=(x-i)[:,None]; P=np.pad(a,((1,3),(0,0))); i+=1
    c0,c1,c2,c3=P[i-1],P[i],P[i+1],P[i+2]
    return c1+.5*f*(c2-c0+f*(2*c0-5*c1+4*c2-c3+f*(3*(c1-c2)+c3-c0)))
def loud(a,w=3500):
    if len(a)<=w: return np.sqrt((a**2).mean())+1e-9
    c=np.cumsum((a**2).mean(1)); return np.sqrt((c[w:]-c[:-w]).max()/w)+1e-9
def ir(dur,hf,pre,seed):
    r=np.random.default_rng(seed); n=int(dur*SR); t=np.arange(n)/SR; out=np.zeros((n,2))
    for lo,hi,k in ((60,250,1.1),(250,1200,1.),(1200,4000,hf),(4000,12000,hf*.55)):
        b=sosfilt(butter(2,(lo,hi),'band',fs=SR,output='sos'),r.standard_normal((n,2)),axis=0); out+=b*np.exp(-6.9*t/(dur*k))[:,None]*(1. if lo<4000 else .6)
    out*=np.minimum(1,t/.012)[:,None]
    for _ in range(14):
        q=int(r.uniform(.006,.07)*SR); out[q]+=r.uniform(-1,1,2)*2.2
    out=np.pad(out,((int(pre*SR),0),(0,0))); return out/np.sqrt((out**2).sum(0)).mean()
IR={'sala':(1.3,.8,.008,1),'templo':(3.2,.6,.03,2),'cueva':(2.6,.45,.02,3),'abierto':(1.8,.5,.045,4),'cristal':(3.4,.95,.02,5),'agua':(2.2,.3,.01,6),'cuarto':(.45,.8,.003,7)}
NN={'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
def M(s): m=re.match(r'([A-G][#b]?)(-?\d)',s); q=m[1]; pc=NN[q] if 'b' not in q else NN[q[0]]-1; return pc+12*(int(m[2])+1)
INS={'horn':('MOHorn_sus_',12),'tbn':('tenortbn_sus_',12),'tuba':('Tuba3_sus_',12),'tpt':('Sum_SHTrumpet_sus_',12),'harp':('KSHarp_',0),'vln':('VlnEns_susVib_',12),'trem':('VlnEns_Trem_',12),'vc':('susvib_',12),'glock':('glock_medium_',12),'bell':('chimes_',12),'vibe':('Vibes_bowed_',12),'glass':('glass*',12)}
@lru_cache(None)
def bank(i):
    p,o=INS[i]; L=[]
    for f in glob.glob(f'snd/npy/{p}*.npy'):
        b=os.path.basename(f)[:-4]; m=re.findall(r'([A-G]#?)(\d)(?=_|$)',b)[0]; L.append((M(m[0]+m[1])+o,b))
    return sorted(L)
# Con música compuesta (MUSICA = pista estéreo ya encajada), los acordes de orquesta se apagan y las campanas y arpas se afinan solas a ella
MUSICA=None; MEL={'harp','glock','bell'}
def guia(y):
    from scipy.signal import stft
    f,t,Z=stft(y.mean(1),SR,nperseg=8192,noverlap=8192-4410,padded=False); A=np.abs(Z)**.7; q=(f>120)&(f<2100); pc=np.round(12*np.log2(f[q]/440)+69).astype(int)%12; C=np.zeros((12,A.shape[1])); np.add.at(C,pc,A[q]); n=np.bincount(pc,minlength=12)[:,None]; return C/n
class Mix:
    def __init__(s,dur=14,room='sala',wet=.25):
        s.guia=None if MUSICA is None else guia(MUSICA); s.ult=None
        s.n=int(dur*SR); s.dry=np.zeros((s.n+SR*4,2)); s.send=np.zeros_like(s.dry); s.room=room; s.wet=wet
    def add(s,a,at,db,pan=0,send=1.,off=0):
        a=a*10**(db/20); th=(pan+1)*np.pi/4; a=a*np.array([np.cos(th),np.sin(th)])*1.414
        i=int(round(at*SR))-off
        if i<0: a=a[-i:]; i=0
        a=a[:max(0,len(s.dry)-i)]; s.dry[i:i+len(a)]+=a; s.send[i:i+len(a)]+=a*send
    # grabación de campo: tramo a..b, `al` = 'on' (inicio), 'pk' (el golpe cae justo en `at`)
    def g(s,n,at,db,a=0,b=None,p=1,pan=0,hp=None,lp=None,fi=.004,fo=.05,al='pk',send=1.,rev=False,mono=False):
        x=raw(str(n)); x=x[int(a*SR):int(b*SR) if b else None].copy()
        if rev: x=x[::-1]
        if mono: x=np.repeat(x.mean(1,keepdims=True),2,1)
        x=filt(pitch(x,p),hp,lp); k=min(len(x)//2,int(fi*SR)); x[:k]*=(np.linspace(0,1,k)**1.5)[:,None] if k else 1; k=min(len(x)//2,int(fo*SR)); 
        if k: x[-k:]*=(np.linspace(1,0,k)**1.5)[:,None]
        x*=.126/loud(x); m=np.abs(x).max(1); off=0
        if al=='pk': c=np.cumsum(np.pad(m,(200,200))); off=int(np.argmax(c[400:]-c[:-400]))
        elif al=='on': off=int(np.argmax(m>m.max()*.12))
        s.add(x,at,db,pan,send,off)
    def afina(s,m,at):
        # La nota más cercana que esté sonando en la música en ese momento
        k=int(at/.1); c=s.guia[:,min(k,s.guia.shape[1]-1):k+6].sum(1)
        if c.max()<1e-6: c=s.guia.sum(1)
        c=c/c.max(); return max((m+d for d in (0,-1,1,-2,2,-3,3)),key=lambda q:c[q%12]-.09*abs(q-m))
    # nota de un instrumento real
    def n_(s,i,note,at,dur,db,pan=0,fi=.0,fo=.35,send=1.,swell=None,lp=None,dec=None):
        m=M(note) if isinstance(note,str) else note
        if s.guia is not None:
            if i not in MEL: return
            m=s.afina(m,at); db-=2.5
            if s.ult==(i,m) and i=='harp': return
            s.ult=(i,m)
        q=min(bank(i),key=lambda z:abs(z[0]-m)); x=raw(q[1]); e=np.abs(x).max(1); on=int(np.argmax(e>e.max()*.06)); x=x[max(0,on-60):]
        x=pitch(x,2**((m-q[0])/12)); L=int((dur+fo)*SR); x=x[:L].copy(); k=int(fo*SR)
        if len(x)>k: x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]
        if fi: k=min(len(x),int(fi*SR)); x[:k]*=(np.linspace(0,1,k)**1.6)[:,None]
        if swell: k=min(len(x),int(swell*SR)); x[:k]*=(.12+.88*np.linspace(0,1,k)**2)[:,None]
        if lp: x=filt(x,None,lp)
        x*=.126/loud(x)
        if dec: x*=np.exp(-np.maximum(0,np.arange(len(x))/SR-.45)/dec)[:,None]
        s.add(x,at,db,pan,send)
    def ch(s,at,dur,notes,db=0,fo=.8,**k):
        if s.guia is not None: return
        r=np.random.default_rng(int(at*100)); db-=5; k.setdefault('dec',1.5 if dur>=2.4 else None)
        for i,ns,d in notes:
            for j,q in enumerate(ns.split()): s.n_(i,q,at+r.uniform(0,.014),dur,db+d-3*(len(ns.split())>2),pan=((j%2)*2-1)*.18*(j+1)/2+{'horn':-.25,'tbn':.25,'tuba':.15,'tpt':.1,'vln':-.35,'vc':.35,'trem':-.3}.get(i,0),fo=fo,**k)
    def run(s,i,at,ns,step,db,dv=0,dur=2.2,**k):
        L=ns.split(); 
        for j,q in enumerate(L):
            if q!='-': s.n_(i,q,at+j*step+.004*((j*7)%3-1),dur,db+dv*j/len(L)+((j*5)%3-1)*.7,pan=-.4+.8*j/max(1,len(L)-1),fo=.9,**k)
    # Respiro antes del golpe: lo anterior se aparta para que el golpe se sienta
    def golpe(s,at,db=-13,a=.16,r=.5): s.duck(at-.01,db,a,.06,r)
    def duck(s,at,db,a=.05,h=.1,r=.3):
        t=np.arange(len(s.dry))/SR; e=np.ones(len(t)); g=10**(db/20); e=np.where((t>at-a)&(t<=at),1+(g-1)*(t-at+a)/a,e); e=np.where((t>at)&(t<at+h),g,e); e=np.where((t>=at+h)&(t<at+h+r),g+(1-g)*(t-at-h)/r,e); s.dry*=e[:,None]; s.send*=e[:,None]
    def out(s,fade=2.2,lufs=-15.):
        I=ir(*IR[s.room]); w=np.stack([fftconvolve(s.send[:,c],I[:,c])[:len(s.dry)] for c in (0,1)],1); w=filt(w,120,None); x=(s.dry+w*s.wet)[:s.n]
        x=filt(x,28,None); k=int(fade*SR); x[-k:]*=(np.cos(np.linspace(0,np.pi/2,k))**1.2)[:,None]
        return x
def junta(sfx,mus,mus_db=0.,baja=7.):
    # La música se aparta un momento cuando suena un rugido, un golpe o un efecto importante
    from scipy.ndimage import maximum_filter1d,uniform_filter1d
    e=np.sqrt(np.maximum(0,uniform_filter1d((sfx**2).mean(1),2205))); m=np.sqrt(np.maximum(0,uniform_filter1d((mus**2).mean(1),11025)))+1e-4
    q=np.clip((20*np.log10(e/m+1e-6)+3)/10,0,1); q=maximum_filter1d(q[::441],5); g=np.zeros(len(q)); v=0.
    for i,z in enumerate(q): v=z+(v-z)*(.35 if z>v else .955); g[i]=v
    g=10**(-baja*np.interp(np.arange(len(sfx)),np.arange(len(g))*441,g)/20); return sfx+mus*(g*10**(mus_db/20))[:,None]
def lufs(x):
    # BS.1770 simplificado: filtro K + puertas
    from scipy.signal import lfilter
    b1,a1=[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585]; b2,a2=[1,-2,1],[1,-1.99004745483398,.99007225036621]
    y=lfilter(b2,a2,lfilter(b1,a1,x,axis=0),axis=0); w,h=int(.4*SR),int(.1*SR); e=np.array([(y[i:i+w]**2).mean(0).sum() for i in range(0,len(y)-w,h)]); L=-.691+10*np.log10(e+1e-12); g=L>-70; r=-.691+10*np.log10(e[g].mean())-10; g=g&(L>r); return -.691+10*np.log10(e[g].mean()),L
def master(x,target=-15.5,ceil=.84):
    for _ in range(3):
        x=x*10**((target-lufs(x)[0])/20)
        # limitador con anticipación, sin aplastar los golpes
        p=np.abs(x).max(1); from scipy.ndimage import maximum_filter1d,uniform_filter1d
        need=np.minimum(1,ceil/(maximum_filter1d(p,441)+1e-9)); gr=uniform_filter1d(np.minimum(need,1),441); rel=np.copy(gr)
        x=x*np.minimum(gr,need)[:,None]
    return np.clip(x,-.97,.97)
