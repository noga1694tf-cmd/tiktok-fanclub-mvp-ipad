# python une13.py salida id ...   Tema + efectos + firma, con la canción cerrada en bucle sin salto; exporta mp3
import sys,os,subprocess,numpy as np
import mesa,efectos13
from mesa import lufs,master,SR,filt
from tiempos import S
from arma13 import evalua,monta
from oye import carga
TOMA=dict(cuervos='oceano_ace_204:0',otaku='manga_ace_302:0',bano='libro_ace_103:0',pirata='fenix_ace_107:0',agujero='estrellas_ace_103:0',futbol='leon_ace_104:0',neon='vagon_ace_302:0',faraon='invocacion_ace_304:0',drift='drift_ace_304:1',garra='libro_ace_101:1')
TONO=dict(cuervos=-3)                      # semitonos: más oscuro que el tema de origen
FIRMA=dict(cuervos=('oceano',2,2),otaku=('manga',1,3),bano=('libro',3,4),pirata=('fenix',2,2),agujero=('estrellas',3,2),futbol=('leon',3,2),neon=('vagon',3,3),faraon=('invocacion',4,3),drift=('vagon',4,4),garra=('moneda',2,2))
MUS=dict(); SFX=dict()                     # ajustes finos en dB
def musica(id):
    p=f'mus/armado/{id}.npy'
    if os.path.exists(p): return np.load(p).astype(float)
    f,_,k=TOMA[id].partition(':'); y=monta(id,evalua(id,f,int(k)))
    if id in TONO: y=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-f','f32le','-ac','2','-ar','44100','-i','-','-af',f'rubberband=pitch={2**(TONO[id]/12)}:pitchq=quality:channels=together:transients=smooth','-f','f32le','-'],input=y.astype(np.float32).tobytes(),capture_output=True,check=True).stdout,np.float32).reshape(-1,2).astype(float)
    np.save(p,y.astype(np.float32)); return y
def firma(id,n):
    y=np.zeros((n,2))
    if id not in FIRMA: return y
    e=S[id]; fam,a,b=FIRMA[id]; r=carga(f'mus/{fam}_sub_{a}.flac'); m=np.abs(r).max(1); pk=int(np.argmax(np.convolve(m,np.ones(4000)/4000,'same'))); r=r[max(0,pk-int(2.1*SR)):pk].copy(); r[:9000]*=np.linspace(0,1,min(9000,len(r)))[:len(r[:9000]),None]; r[-300:]*=np.linspace(1,0,300)[:,None]; r*=.126/mesa.loud(r)
    g=carga(f'mus/{fam}_gol_{b}.flac'); m=np.abs(g).max(1); on=int(np.argmax(m>m.max()*.3)); g=g[max(0,on-200):]; g*=.126/mesa.loud(g)
    def pon(x,i,db): x=x*10**(db/20); u=max(0,-i); x=x[u:]; i=max(0,i); x=x[:max(0,n-i)]; y[i:i+len(x)]+=x
    pon(r,int(e['A']*SR)-len(r),-5); pon(g,int(e['A']*SR),1.5)
    for k in range(int(round(e['song']/e['ev']))+1): t=int((e['at']+k*e['ev'])*SR); pon(r,t-len(r),-10); pon(g,t,-5 if k%2==0 else -8)
    return y
def hace(id):
    e=S[id]; A,at,ev,song=e['A'],e['at'],e['ev'],e['song']; mesa.MUSICA=None; m=musica(id); mesa.MUSICA=m; x=efectos13.hace(id); n=min(len(m),len(x),int((at+song+1.1)*SR)); m=m[:n]; x=x[:n]; t=np.arange(n)/SR
    if id not in ('rosa','pixel','muertos'): I=mesa.ir(2.4,.55,.02,11); w=np.stack([mesa.fftconvolve(m[:,c],I[:,c])[:n] for c in (0,1)],1); m=m+filt(w,170,9000)*.14
    q=int(at*SR); m=m*10**((-15.5-lufs(m[int(A*SR):])[0])/20); seco=lambda c,a,db:np.where((t>c-a)&(t<=c-.012),db*np.clip((t-c+a)/(a*.45),0,1),0)
    # entrada: si el tema empieza casi mudo, se acerca hasta quedar unos 7 dB por debajo del golpe
    e=20*np.log10(np.sqrt(np.convolve((filt(m,120,None)**2).mean(1)[::441],np.ones(140)/140,'same'))+1e-6); ref=np.percentile(e[int(A*100):],70); lev=np.interp(t,np.arange(len(e))*.01,np.clip((ref-7-e)*.8,0,15)*(e>ref-45))
    g=np.where(t<A-.012,-1.5+lev*np.clip((A-t)/.25,0,1),1.)+seco(A,.22,-13. if id not in ('rosa','pixel','muertos') else -4.)
    for k in range(int(round(song/ev))+1): g=g+seco(at+k*ev,.13,-5.)
    m=m*10**(g/20)[:,None]; x=x*10**((-18.2-lufs(x)[0]+SFX.get(id,0))/20)+firma(id,n)
    y=mesa.junta(x,m,MUS.get(id,0.),5.); i=int(.02*SR); y[:i]*=np.linspace(0,1,i)[:,None]; y=master(y,-14.8)
    # cierre del bucle: justo antes de volver, el sonido pasa a ser el de justo antes de `at`; así el salto no se oye aunque el mp3 llegue corrido unos ms
    z=int((at+song)*SR); d=z-q; a,b=int(.20*SR),int(.07*SR); w=np.linspace(0,1,a-b)[:,None]; y[z-a:z-b]=y[z-a:z-b]*np.cos(w*np.pi/2)+y[q-a:q-b]*np.sin(w*np.pi/2); r=min(n-z,int(1.*SR)); y[z-b:z+r]=y[q-b:q+r]; y=y[:z+r]; return y,m,x
def saca(p):
    d,id=p; y,m,x=hace(id); np.savez_compressed(f'{d}/{id}.npz',y=y.astype(np.float32),m=m.astype(np.float32),x=x.astype(np.float32)); subprocess.run(['ffmpeg','-y','-v','error','-f','f64le','-ar','44100','-ac','2','-i','-','-c:a','libmp3lame','-b:a','160k',f'{d}/{id}.mp3'],input=y.tobytes(),check=True)
    D=lambda z:20*np.log10(np.sqrt((z**2).mean())+1e-9); return f"{id:8s} {len(y)/SR:5.2f}s {lufs(y)[0]:.1f} LUFS pico {20*np.log10(np.abs(y).max()):.1f} | música {D(m):.1f} efectos {D(x):.1f} | {os.path.getsize(f'{d}/{id}.mp3')//1024} KB"
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor; os.makedirs(sys.argv[1],exist_ok=True)
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(saca,[(sys.argv[1],i) for i in sys.argv[2:]]): print(r,flush=True)
