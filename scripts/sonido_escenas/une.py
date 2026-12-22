# python une.py salida_dir id=toma.flac ...   Encaja el tema, suma los sonidos reales y la firma del personaje, y masteriza
import sys,os,subprocess,numpy as np,glob
import mesa,escenas
from mesa import lufs,master,SR,filt
from arregla import planea,monta,T,DUR
from oye import carga
# Refuerzos puntuales de efectos: (desde, hasta, dB)
MAS=dict(fenix=[(3.1,4.1,.5),(6.1,7.1,2)],leon=[(3.4,4.6,1.5),(4.55,5.1,3),(5.65,6.7,9)],dragon=[(4.7,5.2,2),(5.45,7,.5)],mariposa=[(2.95,3.7,3),(4.2,4.9,3),(5.65,6.7,4)],hielo=[(3.15,4.3,3),(4.35,5.3,3),(5.65,6.4,7)],ronin=[(6.7,7.4,4)],oceano=[(5.4,7.3,0)],libro=[(4.35,5.1,5),(5.35,6.2,4)],moneda=[(4.25,4.9,4),(6.05,7.6,13)],estrellas=[(4.85,5.7,5),(6.2,7.5,9)])
def refuerza(id,x):
    t=np.arange(len(x))/SR; g=np.zeros(len(x))
    for a,b,d in MAS.get(id,()): g=np.maximum(g,d*np.clip((t-a+.06)/.06,0,1)*np.clip((b+.35-t)/.35,0,1))
    return x*10**(g/20)[:,None]
def firma(id,A,n):
    # Subida que termina en el golpe y golpe con cola (Stable Audio), si ya están elegidos
    y=np.zeros((n,2)); 
    for tipo in ('sub','gol'):
        fs=sorted(glob.glob(f'mus/elegidas/{id}_{tipo}.flac'))
        if not fs: continue
        x=carga(fs[0]); x*=.126/mesa.loud(x)
        if tipo=='sub': i=int((2.93 if id=='ronin' else A)*SR)-len(x); u=max(0,-i); y[i+u:i+len(x)]+=x[u:]*.55
        else: i=int(A*SR); x=x[:n-i]; y[i:i+len(x)]+=x*1.25
    return y
def hace(id,toma,mus_db=0.,sfx_db=-1.5):
    m=monta(planea(toma)); k=int(.35*SR); m[:k]*=(np.linspace(0,1,k)**1.3)[:,None]
    # La misma sala que los efectos: une las dos capas y deja respirar el final
    I=mesa.ir(2.9,.55,.025,11); w=np.stack([mesa.fftconvolve(m[:,c],I[:,c])[:len(m)] for c in (0,1)],1); w=filt(w,170,9000); m=m+w*.2; k=int(1.1*SR); m[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]; m=m*10**((-15.5-lufs(m)[0])/20); mesa.MUSICA=m
    # Dinámica de tráiler: entrada contenida, respiro casi en silencio y golpe a todo volumen
    A,F=T[id]['A'],T[id]['F']; t=np.arange(len(m))/SR; g=np.where(t<A-.012,-3.,1.2); q=lambda c,a,db:np.where((t>c-a)&(t<=c-.012),db*np.clip((t-c+a)/(a*.45),0,1),0); m=m*10**((g+(q(A,.5,-26.) if id=='ronin' else q(A,.24,-15.))+q(F,.13,-7.))/20)[:,None]
    s=getattr(escenas,id)(); x=s.out()
    n=min(len(x),len(m)); x=x[:n]; m=m[:n]; x=x*10**((-17.5-lufs(x)[0]+sfx_db)/20)+0; x=refuerza(id,x)+firma(id,T[id]['A'],n)
    return master(mesa.junta(x,m,mus_db,6.5),-14.8),m,x
if __name__=='__main__':
    os.makedirs(sys.argv[1],exist_ok=True)
    for a in sys.argv[2:]:
        id,t=a.split('='); y,m,x=hace(id,t); np.savez_compressed(f'{sys.argv[1]}/{id}.npz',y=y[::1].astype(np.float32),m=m.astype(np.float32),x=x.astype(np.float32))
        subprocess.run(['ffmpeg','-y','-v','error','-f','f64le','-ar','44100','-ac','2','-i','-','-c:a','libmp3lame','-b:a','160k',f'{sys.argv[1]}/{id}.mp3'],input=y.tobytes(),check=True)
        d=lambda z:20*np.log10(np.sqrt((z**2).mean())+1e-9); print(id,f'{lufs(y)[0]:.1f} LUFS pico {20*np.log10(np.abs(y).max()):.1f} dB | musica {d(m):.1f} efectos {d(x):.1f}')
