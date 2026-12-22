# Analiza tomas de música: dónde cae el gran golpe, si va a tempo, tonalidad y calidad. python oye.py mus/fenix_*.flac
import numpy as np,subprocess,sys,os,json,glob
from scipy.signal import stft
from scipy.ndimage import uniform_filter1d,maximum_filter1d
from temas import T
SR=44100; H=512; FR=SR/H
def carga(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).reshape(-1,2).astype(np.float64)
NOM='C C# D D# E F F# G G# A A# B'.split(); PM=np.array([6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]); Pm=np.array([6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17])
def ton(C):
    c=C-C.mean(); r=[]
    for m,P in (('major',PM),('minor',Pm)):
        for k in range(12): p=np.roll(P,k)-P.mean(); r.append((float((c*p).sum()/np.sqrt((c**2).sum()*(p**2).sum()+1e-12)),NOM[k]+' '+m))
    return sorted(r,reverse=True)
def rasgos(x):
    f,t,Z=stft(x.mean(1),SR,nperseg=2048,noverlap=2048-H,padded=False); S=np.abs(Z); L=np.log1p(2000*S)
    b=np.unique(np.geomspace(2,900,48).astype(int)); B=np.array([L[a:c].mean(0) for a,c in zip(b[:-1],b[1:])]); on=np.maximum(0,np.diff(B,axis=1,prepend=B[:,:1])).mean(0); lo=np.maximum(0,np.diff(B[:14],axis=1,prepend=B[:14,:1])).mean(0)
    e=np.sqrt(uniform_filter1d((x**2).mean(1),2048)[::H][:S.shape[1]]+1e-10); n=min(len(e),len(on)); 
    q=(f>65)&(f<2100); pc=np.round(12*np.log2(f[q]/440)+69).astype(int)%12; C=np.zeros(12); W=(S[q]**.7).mean(1); np.add.at(C,pc,W)
    return dict(S=S,f=f,on=on[:n],lo=lo[:n],db=20*np.log10(e[:n]),C=C)
def tempo(on,bpm):
    # Fuerza del pulso pedido frente a otros y desfase del primer tiempo
    o=on-uniform_filter1d(on,43); o=np.maximum(o,0); t=np.arange(len(o))/FR; bs=np.arange(55,190,.25); m=np.array([abs((o*np.exp(-2j*np.pi*t*b/60)).sum()) for b in bs])/(o.sum()+1e-9); k=np.argmax(m*(np.abs(bs/bpm-1)<.05)); return bs[k],m[k]/m.max(),(-np.angle((o*np.exp(-2j*np.pi*t*bs[k]/60)).sum())/(2*np.pi)*60/bs[k])%(60/bs[k]),bs[np.argmax(m)]
def golpe(r,t,dur=14.5):
    A,D=t['A'],t['F']-t['A']; db=r['db']; n=len(db); on=r['on']/np.percentile(r['on'],99); lo=r['lo']/(np.percentile(r['lo'],99)+1e-9); m3=maximum_filter1d(np.maximum(on,lo),5); ref=np.percentile(db,92)
    c=np.concatenate([[0],np.cumsum(np.maximum(db,ref-34))]); me=lambda a,b:(c[int(np.clip(b*FR,1,n))]-c[int(np.clip(a*FR,0,n-1))])/max(1,int(np.clip(b*FR,1,n))-int(np.clip(a*FR,0,n-1)))
    R=[]
    for a in np.arange(A*.55,n/FR-D-2.2,.02):
        i=int(a*FR); k=int((a+D)*FR)
        sub=me(a+.05,a+D)-me(max(0,a-A),a-.25); fuerza=me(a+.05,a+D)-ref; fin=me(a+D,a+D+1.8)-ref
        p=np.clip(sub,0,16)*.5+fuerza*.7+fin*.5+4.5*min(1.3,m3[i])+2.5*min(1.2,m3[min(n-1,k)])
        R.append((p,a,sub,fuerza,fin,float(m3[i]),float(m3[min(n-1,k)])))
    return sorted(R,reverse=True)
def informe(f):
    b=os.path.basename(f)[:-5]; id=b.split('_')[0]; t=T[id]; x=carga(f); r=rasgos(x); g=golpe(r,t)[0]; te=tempo(r['on'],t['bpm']); k=ton(r['C']); S2=(r['S']**2).mean(1); hf=10*np.log10(S2[r['f']>9000].sum()/S2.sum()); bajo=10*np.log10(S2[r['f']<120].sum()/S2.sum()); co=np.corrcoef(x[:,0],x[:,1])[0,1]
    return dict(n=b,dur=len(x)/SR,nota=g[0],en=g[1],sube=g[2],fuerza=g[3],fin=g[4],onA=g[5],onF=g[6],bpm=te[0],pulso=te[1],libre=te[3],key=k[0][1],pedida=[round(v,2) for v,q in k if q==t['key'].replace('Bb','A#').replace('Eb','D#')][0],hf=hf,bajo=bajo,est=co,pico=np.abs(x).max())
def dibuja(fs,out,W=760,Hh=150):
    from PIL import Image,ImageDraw
    im=Image.new('RGB',(W,(Hh+18)*len(fs)),(10,10,16)); d=ImageDraw.Draw(im)
    for j,f in enumerate(fs):
        x=carga(f); r=rasgos(x); id=os.path.basename(f).split('_')[0]; g=golpe(r,T[id])[0]; S=r['S']; y=np.geomspace(3,900,Hh).astype(int); D=20*np.log10(S[y][::-1]+1e-7); X=np.linspace(0,D.shape[1]-1,W).astype(int); D=np.clip((D[:,X]+95)/70,0,1); rgb=np.stack([np.clip(D*1.9,0,1),np.clip(D*1.7-.55,0,1),np.clip(.35*D+np.clip(D*3-2.1,0,1),0,1)],2); y0=j*(Hh+18)+18; im.paste(Image.fromarray((rgb*255).astype('uint8')),(0,y0)); L=len(x)/SR
        for s,c in ((g[1],'cyan'),(g[1]+T[id]['F']-T[id]['A'],'lime'),(g[1]-T[id]['A'],'gray')): d.line([(s/L*W,y0),(s/L*W,y0+Hh)],fill=c)
        db=r['db'][np.linspace(0,len(r['db'])-1,W).astype(int)]; d.line([(i,y0+Hh-2-max(0,(v+50))*Hh/52) for i,v in enumerate(db)],fill='white'); d.text((4,y0-15),f'{os.path.basename(f)}  {L:.0f}s  golpe {g[1]:.2f}',fill='white')
    im.save(out)
if __name__=='__main__':
    fs=sorted(sum((glob.glob(a) for a in sys.argv[1:]),[])); R=sorted((informe(f) for f in fs),key=lambda r:-r['nota'])
    for r in R: print(f"{r['n']:24s} nota {r['nota']:5.1f} | golpe {r['en']:5.2f} sube {r['sube']:4.1f} fuerza {r['fuerza']:5.1f} fin {r['fin']:5.1f} ataque {r['onA']:.2f}/{r['onF']:.2f} | bpm {r['bpm']:.1f} pulso {r['pulso']:.2f} (libre {r['libre']:.0f}) | {r['key']} pedida {r['pedida']} | agudos {r['hf']:.0f} graves {r['bajo']:.0f} estéreo {r['est']:.2f} pico {r['pico']:.2f}")
