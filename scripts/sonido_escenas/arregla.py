# Arreglista: encaja un tema compuesto en los tiempos de la escena, cortando solo en tiempos fuertes.
import numpy as np,subprocess,os,glob,sys
from oye import *
DUR=dict(fenix=14.5,leon=14.5,dragon=14.5,mariposa=14,hielo=14.5,ronin=12.5,oceano=14.5,libro=13,moneda=14,estrellas=15)
def estira(x,r):
    if abs(r-1)<.0015: return x
    y=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ac','2','-ar',str(SR),'-i','-','-af',f'rubberband=tempo={r}:transients=crisp:detector=compound:phase=laminar:window=standard:pitchq=quality:channels=together','-f','f32le','-'],input=x.astype(np.float32).tobytes(),capture_output=True,check=True).stdout
    return np.frombuffer(y,np.float32).reshape(-1,2).astype(np.float64)
def ancla(x,t,w=.07):
    # Ajusta un tiempo al ataque real más cercano (energía que sube de golpe)
    a=int((t-w)*SR); a=max(0,a); s=np.abs(x[a:a+int(2*w*SR)]).max(1); 
    if len(s)<500: return t
    e=uniform_filter1d(s,220); d=e[220:]-e[:-220]; i=int(np.argmax(d)); return (a+i+60)/SR if d[i]>.25*e.max() else t
def planea(f):
    id=os.path.basename(f).split('_')[0]; t=T[id]; A,F,dur=t['A'],t['F'],DUR[id]; x=carga(f); r=rasgos(x); b0,pul,fase,_=tempo(r['on'],t['bpm'])
    R=b0/t['bpm']; x=estira(x,1/R) if abs(R-1)>=.0015 else x; 
    if abs(R-1)>=.0015: r=rasgos(x)
    be=60/t['bpm']; ba=be*int(t['sig']); db=r['db']; n=len(db); on=np.maximum(r['on']/np.percentile(r['on'],99),r['lo']/(np.percentile(r['lo'],99)+1e-9)); m=maximum_filter1d(on,9); ref=np.percentile(db,93); ok=lambda s:0<=int(s*FR)<n
    c=np.concatenate([[0],np.cumsum(np.maximum(db,ref-36))]); me=lambda a,b:(c[int(np.clip(b*FR,1,n))]-c[int(np.clip(a*FR,0,n-1))])/max(1,int(np.clip(b*FR,1,n))-int(np.clip(a*FR,0,n-1)))
    # golpe final: último ataque fuerte tras el que todo se apaga
    E=[k for k in range(n) if on[k]>.55 and db[k]>ref-9 and on[k]==m[k]]; tE=None
    for k in reversed(E):
        s=k/FR
        if s<n/FR-1.2: tE=s; break
    # Candidatos a gran golpe: ataques reales con salto de volumen inmediato y sostenido
    P=[]
    for k in range(3,n-3):
        if on[k]<m[k] or on[k]<.3: continue
        a=k/FR
        if a<A*.45 or a>n/FR-(F-A)-2: continue
        pre=me(max(0,a-A),a-.15); sub=me(a+.03,a+(F-A)*.8)-pre; salto=me(a+.02,a+.5)-me(a-.6,a-.04); at=m[k]; falta=max(0,A-a)
        P.append((np.clip(sub,-2,14)*.55+np.clip(salto,-3,12)*.45+2.5*min(1.3,at)-2.2*falta+.25*(me(a+.03,a+(F-A)*.8)-ref),a,sub,at))
    P.sort(reverse=True); pa,a,sub,at=P[0]
    def cerca(q):
        i=int(q*FR); w=range(max(0,i-4),min(n,i+5)); k=max(w,key=lambda z:on[z]-.03*abs(z-i),default=i); return k/FR if on[k]>.3 else q
    B=[a+k*be for k in range(-int(a/be),int((n/FR-a)/be))]; B=[b if abs(b-a)<.01 else cerca(b) for b in B if b>0]
    # tramo principal y remate
    M_=[(me(q+.03,q+F-A-.05)-ref+2.*min(1.2,m[int(q*FR)])+(2. if abs(q-a)<.02 else 0)+(1. if abs(((q-a)/ba)%1)<.05 or abs(((q-a)/ba)%1)>.95 else -1.5),q) for q in B if q>=a-.02 and q+F-A<n/FR]; pm,mm=max(M_)
    Z=[]
    for k2 in range(2,16):
        te=F+k2*be
        if not dur-4.6<=te<=dur-2.4 or tE is None: continue
        q=tE-k2*be
        if q<a: continue
        q2=min(B,key=lambda z:abs(z-q)); Z.append((me(q2+.03,tE)-ref+2.5*min(1.2,m[int(q2*FR)])+(1.5 if k2%int(t['sig'])==0 else 0)+.6*(te-dur+4.6),q2,te,k2))
    pf,ff,te,k2=max(Z) if Z else (-20,mm+F-A,None,0)
    K=ton(r['C']); return dict(id=id,f=f,x=x,a=a,m=mm,ff=ff,tE=tE,te=te,k2=k2,sub=sub,at=at,pul=pul,R=R,nota=pa+pm+pf+2*pul,partes=(pa,pm,pf),key=K[0][1])
def monta(p):
    t=T[p['id']]; A,F,dur=t['A'],t['F'],DUR[p['id']]; x=p['x']; N=int(dur*SR); y=np.zeros((N+SR,2)); a,m,f=(ancla(x,q) for q in (p['a'],p['m'],p['ff'])); X=int(.03*SR); pre=int(.012*SR)
    def pon(src,at,hasta,entra):
        # el fundido termina justo antes del ataque para no comérselo
        i=int(src*SR)-pre-X; j=int(at*SR)-pre-X; L=int((hasta-at)*SR)+X if hasta else len(x)-i; s=np.zeros((L,2)); u=max(0,-i,-j); v=min(L,len(x)-i,len(y)-j); s[u:v]=x[i+u:i+v]; 
        w=np.ones(L); 
        if entra: w[:X]=np.sin(np.linspace(0,np.pi/2,X))
        if hasta: w[-X:]=np.cos(np.linspace(0,np.pi/2,X))
        s*=w[:,None]; v=min(L,len(y)-j); u=max(0,-j); y[j+u:j+v]+=s[u:v]
    junto=abs(m-a)<.03; junto2=abs(f-(m+F-A))<.03
    pon(a-A+(pre+X)/SR,(pre+X)/SR,A if not junto else None,False) if not junto else None
    if junto and junto2: pon(a-A+(pre+X)/SR,(pre+X)/SR,None,False)
    elif junto: pon(a-A+(pre+X)/SR,(pre+X)/SR,F,False); pon(f,F,None,True)
    elif junto2: pon(m,A,None,True)
    else: pon(m,A,F,True); pon(f,F,None,True)
    y=y[:N]; k=int(.8*SR); y[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]; return y
if __name__=='__main__':
    fs=sorted(sum((glob.glob(a) for a in sys.argv[1:]),[])); L=[]
    for f in fs:
        try: L.append(planea(f))
        except Exception as e: print(f,'ERROR',repr(e))
    for p in sorted(L,key=lambda p:(p['id'],-p['nota'])):
        z=lambda v:'  -  ' if v is None else f'{v:5.2f}'
        print(f"{os.path.basename(p['f'])[:-5]:22s} nota {p['nota']:5.1f} ({' '.join(f'{q:5.1f}' for q in p['partes'])}) golpe {z(p['a'])} sube {p['sub']:4.1f} ataque {p['at']:.2f} | tramo {z(p['m'])} | remate {z(p['ff'])}→final {z(p['tE'])} en escena {z(p['te'])} (+{p['k2']}) | pulso {p['pul']:.2f} tempo×{p['R']:.3f} {p['key']}")
