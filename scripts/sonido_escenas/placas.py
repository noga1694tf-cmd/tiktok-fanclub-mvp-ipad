# python placas.py salida_dir [id=toma.flac ...]   Banda sonora corta de cada Placa de Estudio: el gran golpe del tema cae justo en el golpe de la animación (A)
import sys,os,glob,subprocess,numpy as np
from concurrent.futures import ProcessPoolExecutor
import mesa
from mesa import SR,Mix,master,lufs,junta,filt
from temas import T
from oye import carga
from scipy.ndimage import uniform_filter1d,maximum_filter1d
# Duración de la placa y golpes menores: (segundo, sonido, dB, tono)
B1,B2,E1,E2='BDrumNew_hit_v5_rr1_Sum','BDrumNew_hit_v7_rr1_Sum','EthnicLargeMallet_hit_f_1','EthnicLargeMallet_hit_ff_1'
P={'manga':(8.8,[(.06,E1,-6,1.2),(.4,E1,-5,1.1),(.6,E1,-4,1.),(.8,E1,-3,.9),(1.96,B1,0,1.1),(2.5,E2,-2,1.2)]),
 'vagon':(8.6,[(1.52,B1,-1,1.2),(1.86,'Anvil_Hit3_v3_rr1_Mid',-14,.6),(2.62,E2,-2,1.1)]),
 'clavada':(8.8,[(.7,E1,-4,1.3),(2.02,B1,0,1.1),(2.5,E2,-2,1.2)]),
 'tigre':(8.4,[(.12,E1,-6,.9),(1.92,'gong_scrape_1',-12,1.4),(2.24,E2,0,.9),(2.86,B2,-1,1.)]),
 'ballena':(8.8,[(.92,'BellTree_Stroke_1_Mid',-14,1.),(1.98,'windchimes_asc1',-14,1.),(2.72,'glock_medium_C6',-14,1.)]),
 'fanzine':(8.4,[(.42,E1,-6,1.3),(.56,E1,-5,1.2),(.7,E1,-4,1.1),(1.5,B1,-1,1.2),(2.36,E2,-1,1.2)]),
 'drift':(8.8,[(1.95,B1,0,1.1),(2.3,E2,-3,1.1)]),
 'invocacion':(9.6,[(.52,'gong_hit_p_2',-8,1.2),(.98,E1,-3,.9),(1.72,E2,-3,.8),(3.02,'chimes_C3_f_rr1',-13,1.),(3.66,B2,0,1.)])}
def env(x,w=882): return np.sqrt(uniform_filter1d((x**2).mean(1),w))[::441]
def busca(f,A,L):
    # El mejor sitio para el golpe: un ataque seco que abre la parte más fuerte del tema
    x=carga(f); e=env(x); db=20*np.log10(e+1e-5); lo=20*np.log10(env(filt(x,None,150))+1e-5); ref=np.percentile(db,92); n=len(db); best=(-99,0)
    d=np.zeros(n); d[4:]=np.maximum(db[4:]-db[:-4],0)+.6*np.maximum(lo[4:]-lo[:-4],0); m=maximum_filter1d(d,15)
    for i in range(int(A*60),n-int((L-A)*100)):
        if d[i]<m[i] or d[i]<4: continue
        des=db[i:i+int((L-A)*95)].mean()-ref; ant=np.maximum(db[max(0,i-int(A*100)):max(1,i-6)],ref-30).mean()-ref
        q=min(d[i],26)*.45+des*1.1+min(12,des-ant)*.55-3*max(0,A-i/100)
        if q>best[0]: best=(q,i)
    q,i=best; a=max(0,i*441-1800); s=np.abs(x[a:a+3600]).max(1); g=uniform_filter1d(s,200); k=int(np.argmax(g[200:]-g[:-200])); return q,(a+k+40)/SR,x
def hace(id,toma=None):
    A=T[id]['A']; L,cues=P[id]; C=sorted(((*busca(f,A,L),f) for f in ([toma] if toma else glob.glob(f'mus/{id}_ace_*.flac'))),key=lambda z:-z[0]); q,a,x,f=C[0]
    n=int(L*SR); y=np.zeros((n,2)); i=int((a-A)*SR); u=max(0,-i); v=min(n,len(x)-i); y[u:v]=x[i+u:i+v]; t=np.arange(n)/SR
    y*=(np.clip((t-u/SR)/.25,0,1)**1.3)[:,None]; y=y*10**((-15.-lufs(y)[0])/20)
    y*=10**(np.where(t<A-.01,-2.5+np.where(t>A-.17,-11*np.clip((t-A+.17)/.06,0,1),0),1.)/20)[:,None]
    s=Mix(L,'templo' if id in ('invocacion','tigre') else 'abierto' if id=='ballena' else 'sala',.25)
    for at,nm,db,p in cues: s.g(nm,at,db,0,3,p=p,al='on',fo=.8,send=1.2)
    z=s.out(.9)[:n]
    for tipo,db in (('sub',.5),('gol',1.25)):
        for w in glob.glob(f'mus/elegidas/{id}_{tipo}.flac'):
            r=carga(w); r=r*.126/mesa.loud(r)*db; j=int(A*SR)-(len(r) if tipo=='sub' else 0); u=max(0,-j); r=r[u:]; j+=u; r=r[:n-j]; z[j:j+len(r)]+=r
    m=junta(z,y,0.,5.); k=int(.75*SR); m[-k:]*=(np.cos(np.linspace(0,np.pi/2,k))**1.2)[:,None]; return master(m,-15.),[(round(c[0],1),os.path.basename(c[3])[:-5],round(c[1],2)) for c in C]
def saca(p):
    d,id,toma=p; y,C=hace(id,toma)
    subprocess.run(['ffmpeg','-y','-v','error','-f','f64le','-ar','44100','-ac','2','-i','-','-c:a','libmp3lame','-b:a','160k',f'{d}/{id}.mp3'],input=y.tobytes(),check=True)
    e=20*np.log10(env(y)+1e-5); A=int(T[id]['A']*100); return f"{id:11s} {lufs(y)[0]:.1f} LUFS | antes {e[max(0,A-25):A-3].mean():.0f} dB, golpe {e[A:A+12].max():.0f} dB, después {e[A+30:A+400].mean():.0f} dB | {C}"
if __name__=='__main__':
    os.makedirs(sys.argv[1],exist_ok=True); el=dict(a.split('=') for a in sys.argv[2:] if '=' in a); ids=[a for a in sys.argv[2:] if '=' not in a] or (list(el) if el else list(P))
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(saca,[(sys.argv[1],i,el.get(i)) for i in ids]): print(r,flush=True)
