# Elige y recorta la firma de aparición de cada personaje: 'sub' crece hasta el golpe, 'gol' ataca seco y deja cola
import glob,sys,os,subprocess,numpy as np
from oye import carga,rasgos,SR,FR
from scipy.ndimage import uniform_filter1d
def env(x): return np.sqrt(uniform_filter1d((x**2).mean(1),1323))[::441]
def gol(x):
    e=env(x); db=20*np.log10(e+1e-6); mx=db.max(); best=(-99,0)
    for i in range(3,min(len(e)-150,450)):
        if db[i+4]-db[max(0,i-12):i+1].max()<5: continue
        pico=db[i:i+25].max()-mx; ant=db[max(0,i-30):i].mean()-mx if i>5 else -40; cola=db[i+60:i+200].mean()-mx
        q=pico*1.2+min(18,db[i+2:i+14].max()-db[max(0,i-4):i+1].mean())*.6-abs(cola+16)*.25
        if q>best[0]: best=(q,i)
    q,i=best; a=max(0,i*441-660); y=x[a:].copy(); k=min(len(y),int(1.2*SR)); y[-k:]*=np.cos(np.linspace(0,np.pi/2,k))[:,None]; y[:220]*=np.linspace(0,1,220)[:,None]; return q,y,i/100
def sub(x,L=2.2):
    e=env(x); z=20*np.log10(e+1e-6); fin=int(np.nonzero(z>z.max()-13)[0][-1]); x=x[:min(len(x),(fin+3)*441)]; x=np.vstack([np.zeros((max(0,int(L*SR)+441-len(x)),2)),x]); e=env(x); db=20*np.log10(e+1e-6); n=int(L*100); best=(-99,0)
    for j in sorted({*range(n,len(e)+1,4),len(e)}):
        w=np.maximum(db[j-n:j],db.max()-45); t=np.linspace(0,1,n); pend=np.polyfit(t,w,1)[0]; fin=w[-25:].mean()-db.max(); q=min(26,pend)*.5+fin*.8-np.abs(w-np.polyval(np.polyfit(t,w,1),t)).mean()*.5
        if q>best[0]: best=(q,j)
    q,j=best; y=x[(j-n)*441:j*441].copy(); m=len(y); y*=((.12+.88*np.linspace(0,1,m)**1.6))[:,None]; y[-600:]*=np.linspace(1,0,600)[:,None]; return q,y,j/100
if __name__=='__main__':
    ids=sys.argv[1:] or sorted({os.path.basename(f).split('_')[0] for f in glob.glob('mus/*_gol_*.flac')})
    for id in ids:
        for tipo,fn in (('gol',gol),('sub',sub)):
            R=[]
            for f in glob.glob(f'mus/{id}_{tipo}_*.flac'):
                x=carga(f)
                if np.abs(x).max()<.02: continue
                q,y,t=fn(x); R.append((q,f,y,t))
            if not R: continue
            R.sort(key=lambda r:-r[0]); q,f,y,t=R[0]
            if id=='libro' and tipo=='gol': y=y[:int(2.6*SR)].copy(); y[-SR//2:]*=np.linspace(1,0,SR//2)[:,None]
            subprocess.run(['ffmpeg','-y','-v','error','-f','f64le','-ac','2','-ar',str(SR),'-i','-',f'mus/elegidas/{id}_{tipo}.flac'],input=y.tobytes(),check=True)
            print(id,tipo,os.path.basename(f)[:-5],f'nota {q:.1f} en {t:.2f}s dura {len(y)/SR:.1f}','| otras',' '.join(f'{r[0]:.1f}' for r in R[1:]))
