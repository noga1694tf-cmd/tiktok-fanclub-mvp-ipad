# Arreglista de los Ascensos con espera viva: reordena un tema por compases para que el gran golpe caiga en A, el momento fuerte
# en `at` y la canción at…at+song se repita sin corte.  python arma13.py id[=toma] ...
import numpy as np,sys,os,glob
from oye import *
from arregla import estira,ancla
from mesa import filt
# fam: temas candidatos · A: golpe de aparición · mb: tiempos de A a `at` · K: compases entre momentos fuertes · V: cuántos momentos dura la canción · c: tiempos por compás · bpm
PA=11.   # cuánto pesa que el compás del momento fuerte empiece con un golpe
E={
'cuervos':dict(fam='hielo oceano',A=6.6,mb=8,K=2,V=2,c=4,bpm=69.8),
'otaku':dict(fam='manga',A=5.42,mb=24,K=6,V=2,c=4,at=14.36),
'bano':dict(fam='libro',A=6.75,mb=12,K=8,V=2,c=2,at=12.6),
'pirata':dict(fam='fenix',A=3.45,mb=20,K=4,V=2,c=4,bpm=119.),
'agujero':dict(fam='estrellas',A=5.45,mb=12,K=3,V=2,c=4,bpm=85.7),
'futbol':dict(fam='leon',A=5.8,mb=20,K=4,V=2,c=4,at=15.25),
'neon':dict(fam='vagon',A=5.7,mb=20,K=6,V=2,c=4,at=12.6),
'faraon':dict(fam='invocacion',A=2.8,mb=16,K=4,V=2,c=4,at=12.5),
'drift':dict(fam='drift',A=1.6,mb=24,K=4,V=2,c=4,at=12.5),
'garra':dict(vamp=1,fam='libro',A=6.35,mb=12,K=8,V=2,c=2,at=12.4)}
for v in E.values():
    if 'at' in v: v['bpm']=v['mb']*60/(v['at']-v['A'])
    else: v['at']=v['A']+v['mb']*60/v['bpm']
    v['ev']=v['K']*v['c']*60/v['bpm']; v['song']=v['ev']*v['V']
USADAS={'fenix_ace_106','leon_ace_107','hielo_ace_106','oceano_ace_205','libro_ace_102','estrellas_ace_104','vagon_ace_301','manga_ace_304','invocacion_ace_301','drift_ace_302'}
def afina(r,bpm):
    # tempo real: el que hace que los ataques se repitan a 1, 2, 4, 8 y 16 tiempos
    def ac(o): o=np.maximum(o-uniform_filter1d(o,43),0); o=o-o.mean(); n=len(o); F=np.fft.rfft(o,2*n); a=np.fft.irfft(abs(F)**2)[:n]; return a/a[0]*n/np.arange(n,0,-1)
    A=ac(r['on'])+ac(r['lo']); A=np.convolve(A,[.25,.5,.25],'same'); t=np.arange(len(A)); bs=np.arange(bpm*.97,bpm*1.03,.02); v=[sum(np.interp(k*60/b*FR,t,A)*w for k,w in ((1,.6),(2,.8),(4,1.),(8,1.2),(16,1.2))) for b in bs]; i=int(np.argmax(v)); return bs[i],v[i]
def mide(x,a,bar):
    L=len(x)/SR; nb=int((L-a)/bar); ini=[a+i*bar for i in range(nb)]; f,_,Z=stft(x.mean(1),SR,nperseg=2048,noverlap=1024); S=np.log1p(400*np.abs(Z)); bd=np.unique(np.geomspace(2,700,40).astype(int)); B=np.array([S[u:v].mean(0) for u,v in zip(bd[:-1],bd[1:])]); fr=SR/1024
    d=[np.array([B[:,int((s+bar*k/8)*fr):max(int((s+bar*k/8)*fr)+1,int((s+bar*(k+1)/8)*fr))].mean(1) for k in range(8)]).ravel() for s in ini]; N=[v/np.linalg.norm(v) for v in d]; amp=np.array([v.mean() for v in d]); ref=np.percentile(amp,80); flojo=np.maximum(0,(ref*.86-amp)/ref)*6
    J=np.array([[0. if j==i+1 else (1-float(N[min(i+1,nb-1)]@N[j]))*9+.25+(.6 if i+1>=nb else 0) for j in range(nb)] for i in range(nb)])
    e=20*np.log10(np.sqrt(uniform_filter1d((filt(x,None,3500)**2).mean(1),2205))+1e-5); lv=lambda u,v:e[max(0,int(u*SR)):max(1,int(v*SR))]; ac=np.array([lv(s+.02,s+.30).max()*.7+(lv(s+.02,s+.30).max()-lv(s-.20,s-.04).mean())*.5 for s in ini]); hi=np.percentile(ac,95); return ini,J,flojo,np.clip(1-(hi-ac)/14,0,1.15)   # acento: cuánto sube y qué fuerte suena el primer tiempo de cada compás
def fase(x,a,bar,c):
    # pliega el tema por tiempos y compases y mide a cuántos ms del compás caen de verdad los ataques
    h=0; bins=np.arange(-.1,.1001,.004)
    for lo,hi in ((None,160),(1500,None)):
        v=np.sqrt(np.maximum(0,uniform_filter1d((filt(x,lo,hi)**2).mean(1),220)))[::44]; L=np.log(v+v.max()*.02+1e-9); d=np.r_[np.zeros(2),np.maximum(0,L[5:]-L[:-5])]; t=np.arange(len(d))*44/SR
        for per in (bar/c,bar): q=t>a-.12; f=((t[q]-a+per/2)%per)-per/2; k,_=np.histogram(f,bins=bins,weights=d[q]); h=h+uniform_filter1d(k,4)/(k.mean()+1e-9)
    i=int(np.argmax(h)); return (bins[i]+.002 if h[i]>7 else 0.),float(h[i])
def camino(J,fl,ac,pre,n,K=0,ancho=60):
    # pre: compás anterior (o None con primero fijo 0) → n compases; devuelve los mejores
    nb=len(fl); C={((0,) if pre is None else (pre,)):0.}
    for i in range(n-1 if pre is None else n):
        q={}; fuerte=pre is not None and i%K==0; cas=PA*np.maximum(0,.9-ac) if fuerte else 1.6*np.maximum(0,ac-.8)
        for z,w in C.items():
            for j in range(nb): q[z+(j,)]=w+J[z[-1],j]+fl[j]+cas[j]+.28*z.count(j)+(.35 if len(z)%2 and j!=z[-1]+1 else 0)
        C=dict(sorted(q.items(),key=lambda z:z[1])[:ancho])
    return C
def evalua(id,f,k=0):
    e=E[id]; A,at,c=e['A'],e['at'],e['c']; x=carga(f"mus/{f}.flac"); r=rasgos(x); b1,pul=afina(r,T[f.split('_')[0]]['bpm']); G=sorted(golpe(r,dict(A=max(1.5,A*.7),F=max(1.5,A*.7)+3)),reverse=True); H2=[]
    for q in G:
        if all(abs(q[1]-w[1])>1.2 for w in H2): H2.append(q)
        if len(H2)>k: break
    if k>=len(H2): return None
    g=H2[k]; a=ancla(x,g[1]); a*=b1/e['bpm']; bar=c*60/e['bpm']; est=abs(e['bpm']/b1-1); y=estira(x,e['bpm']/b1); a=ancla(y,a); de,_=fase(y,a,bar,c); a+=de
    ini,J,fl,ac=mide(y,a,bar); nb=len(ini)
    if nb<4: return None
    m=int(round((at-A)/bar)); best=None; KV=e['K']*e['V']
    P=camino(J,fl,ac,None,m)
    for z,w in list(P.items())[:10]:
        for lz,v in list(camino(J,fl,ac,z[-1],KV,e['K']).items())[:30]:
            t=w+v+J[lz[-1],lz[1]]
            if best is None or t<best[0]: best=(t,z,lz[1:]); acc=[round(float(ac[lz[1+u*e['K']]]),2) for u in range(e['V'])]
    nota=best[0]/(m+KV)*10+est*25-min(12,g[2])*.22-pul*1.5+(0 if nb>=8 else (8-nb)*.35)
    return nota,f,k,b1,a,acc,nb,best,y,ini,bar,g
def monta(id,R):
    e=E[id]; A,at,song=e['A'],e['at'],e['song']; nota,f,k,b1,a,pul,nb,(_,main,lz),x,ini,bar,g=R; X=int(.022*SR); pre=int(.010*SR); n=int((at+song+1.2)*SR); y=np.zeros((n,2))
    def pon(src,t0,t1):
        i=int(round(src*SR))-pre-X; j=int(round(t0*SR))-pre-X; l=int(round(t1*SR))-int(round(t0*SR))+X; u=max(0,-i,-j); s=np.zeros((l,2)); v=min(l,len(x)-i); s[u:v]=x[i+u:i+v]; w=np.ones(l); w[:X]=np.sin(np.linspace(0,np.pi/2,X)); w[-X:]=np.cos(np.linspace(0,np.pi/2,X)); s*=w[:,None]; j2=max(0,j); s=s[j2-j:][:n-j2]; y[j2:j2+len(s)]+=s
    def tramos(cam,t0,tf):
        q=0
        while q<len(cam):
            z=q
            while z+1<len(cam) and cam[z+1]==cam[z]+1: z+=1
            pon(ini[cam[q]],t0+q*bar,min(tf,t0+(z+1)*bar)); q=z+1
    if a>=A: pon(a-A,.0,A)
    else:
        pon(.05,A-a+.05,A); v=bar*int((a-.05)/bar); t0=A-a+.05
        while e.get('vamp') and v>0 and t0>.05: d=min(v,t0-.02); pon(.05+v-d,t0-d,t0); t0-=d   # la entrada se repite por compases hasta el segundo 0
    tramos(main,A,at); tramos(lz,at,at+song); tramos(lz[:1],at+song,at+song+min(bar,1.15)); return y
def corre(p):
    id,f,k=p; R=evalua(id,f,k); return None if R is None else (id,)+R[:8]
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor; os.makedirs('mus/armado',exist_ok=True); L=[]
    for z in sys.argv[1:]:
        id,_,f=z.partition('=')
        if f: f,_,k=f.partition(':'); L.append((id,f,int(k or 0)))
        else: L+=[(id,os.path.basename(p)[:-5],k) for fa in E[id]['fam'].split() for p in glob.glob(f'mus/{fa}_ace_*.flac') if os.path.basename(p)[:-5] not in USADAS for k in (0,1)]
    with ProcessPoolExecutor(4) as ex: Q=[q for q in ex.map(corre,L) if q]
    for id in dict.fromkeys(q[0] for q in Q):
        e=E[id]; W=sorted([q for q in Q if q[0]==id],key=lambda q:q[1]); print(f"\n{id}: at {e['at']:.3f} every {e['ev']:.4f} song {e['song']:.4f} bpm {e['bpm']:.2f}")
        for q in W[:5]: print(f"  {q[1]:5.2f} {q[2]}:{q[3]} {q[4]:.2f} golpe {q[5]:.2f} acento {q[6]} {q[7]} compases {q[8][1]} | {q[8][2]}")
