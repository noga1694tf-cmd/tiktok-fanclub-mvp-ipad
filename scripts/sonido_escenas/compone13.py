# Tres temas escritos nota a nota para su escena: pixel (consola de 16 bits), rosa (future bass dulce y urbano) y muertos (son mexicano
# con trompetas, violines y arpa grabados de verdad).   python compone13.py pixel rosa muertos
import numpy as np,sys,os,re
import mesa
from mesa import SR,filt,fftconvolve,M,Mix,ir
R=np.random.default_rng(7)
def hz(m): return 440*2**((np.asarray(m,float)-69)/12)
def blep(p,dt):
    y=np.zeros_like(p); a=p<dt; t=p[a]/dt[a]; y[a]=t+t-t*t-1; b=p>1-dt; t=(p[b]-1)/dt[b]; y[b]=t*t+t+t+1; return y
def saw(f,ph=0.): dt=f/SR; p=(np.cumsum(dt)+ph)%1; return 2*p-1-blep(p,dt)
def pulso(f,d=.5,ph=0.): dt=f/SR; p=(np.cumsum(dt)+ph)%1; q=(p+1-d)%1; return (2*p-1-blep(p,dt)-(2*q-1-blep(q,dt)))*.5+(.5-d)*0
def tri(f,ph=0.): p=(np.cumsum(f/SR)+ph)%1; return 4*np.abs(p-.5)-1
def exp(n,tau): return np.exp(-np.arange(n)/SR/tau)
def atk(y,a=.003,r=.012):
    k=min(len(y)//2,max(2,int(a*SR))); y[:k]=(y[:k].T*np.linspace(0,1,k)).T; k=min(len(y)//2,max(2,int(r*SR))); y[-k:]=(y[-k:].T*np.linspace(1,0,k)).T; return y
class Pista:
    def __init__(s,dur): s.n=int(dur*SR); s.b=np.zeros((s.n+SR*3,2))
    def pon(s,y,at,db=0.,pan=0.):
        if y.ndim==1: th=(pan+1)*np.pi/4; y=y[:,None]*np.array([np.cos(th),np.sin(th)])*1.414
        i=int(round(at*SR)); y=y*10**(db/20)
        if i<0: y=y[-i:]; i=0
        y=y[:max(0,len(s.b)-i)]; s.b[i:i+len(y)]+=y
def eco(x,t,fb,n=4,lp=5000,cruz=True):
    y=x.copy(); z=x
    for k in range(1,n+1):
        z=filt(z,200,lp)*fb; d=int(k*t*SR); w=z[:,::-1] if cruz and k%2 else z; y[d:]+=w[:-d]
    return y
def sala(x,tipo,wet,hp=200):
    I=ir(*mesa.IR[tipo]); w=np.stack([fftconvolve(x[:,c],I[:,c])[:len(x)] for c in (0,1)],1); return x+filt(w,hp,None)*wet
def sat(x,g): return np.tanh(x*g)/np.tanh(g)
def pasos(s): # 'pos:nota:largo ...' en semicorcheas
    return [(int(a),M(b),float(c)) for a,b,c in (z.split(':') for z in s.split())]
# ---------- 16 bits
def pixel():
    from tiempos import S; e=S['pixel']; b=60/e['bpm']; q=b/4; A,at,song=e['A'],e['at'],e['song']; fin=at+song+1.2; L=Pista(fin); H=Pista(fin); B=Pista(fin); D=Pista(fin); P=Pista(fin)
    def nota(tr,m,t,l,db,duty=.25,vib=.18,pan=0,tau=None,glide=0):
        n=int(l*SR); x=np.arange(n)/SR; f=hz(m+vib*np.sin(2*np.pi*5.8*x)*np.clip((x-.12)/.1,0,1)-glide*np.exp(-x/.02)); y=pulso(f,duty)*(.72+.28*np.exp(-x/.05))*(np.exp(-x/tau) if tau else 1); tr.pon(atk(y,.0015,.01),t,db,pan)
    def bajo(m,t,l,db=0): n=int(l*SR); f=np.full(n,hz(m)); y=np.round(tri(f)*7.5)/7.5*.8+pulso(f,.5)*.16; B.pon(atk(y,.002,.008),t,db)
    def arp(ns,t,l,db,duty=.5,v=.0165,pan=0): n=int(l*SR); k=(np.arange(n)/SR/v).astype(int)%len(ns); f=hz(np.array(ns)[k]); H.pon(atk(pulso(f,duty)*(.55+.45*np.exp(-np.arange(n)/SR/.09)),.002,.02),t,db,pan)
    def ruido(n,paso):
        k=max(1,paso); r=np.repeat(R.choice([-1.,1.],n//k+2),k)[:n]; return r
    def bombo(t,db=0): n=int(.2*SR); x=np.arange(n)/SR; D.pon(atk(np.sin(2*np.pi*np.cumsum(48+190*np.exp(-x/.022))/SR)*np.exp(-x/.075)+ruido(n,3)*.12*np.exp(-x/.006),.0005,.01),t,db)
    def caja(t,db=0): n=int(.2*SR); x=np.arange(n)/SR; D.pon(atk(ruido(n,3)*.62*np.exp(-x/.055)+np.sin(2*np.pi*np.cumsum(185+120*np.exp(-x/.015))/SR)*.55*np.exp(-x/.05),.0005,.01),t,db)
    def plato(t,db=0,tau=.018,pan=.2): n=int(tau*6*SR); D.pon(atk(filt(ruido(n,1),6500,None)*exp(n,tau),.0005,.004),t,db-9,pan)
    def crash(t,db=0): n=int(1.1*SR); D.pon(atk(filt(ruido(n,1),3000,None)*exp(n,.3),.001,.05),t,db-10)
    CH={'C':(48,[72,76,79]),'D':(50,[74,78,81]),'Bm':(47,[71,74,78]),'Em':(52,[71,76,79]),'G':(43,[74,79,83]),'B7':(47,[75,78,81])}
    MEL=[('C','0:G5:2 2:E5:2 4:G5:2 6:C6:4 10:B5:2 12:A5:2 14:G5:2'),('D','0:A5:4 4:F#5:2 6:D5:4 10:E5:2 12:F#5:2 14:A5:2'),('Bm','0:B5:3 3:A5:3 6:F#5:2 8:D5:4 12:F#5:2 14:A5:2'),('Em','0:G5:6 6:F#5:2 8:E5:4 12:B4:2 14:E5:2'),
         ('C','0:E5:2 2:G5:2 4:C6:4 8:E6:4 12:D6:2 14:C6:2'),('D','0:D6:3 3:C6:3 6:A5:2 8:F#5:4 12:A5:2 14:C6:2'),('G','0:B5:4 4:D6:4 8:G6:6 14:F#6:2'),('B7','0:G6:4 4:D#6:2 6:B5:2 8:A5:2 10:B5:2 12:D#6:1 13:E6:1 14:F#6:2')]
    def compas(t,ch,mel,lead=True,tambor=True,db=0,relleno=False):
        r,ns=CH[ch]
        for i in range(8): bajo(r-12+(12 if i%2 else 0),t+i*2*q,1.75*q,db-1)
        for i,l in ((0,3),(3,3),(6,4),(10,3),(13,3)): arp(ns,t+i*q,l*q*.96,db-14,pan=-.35); arp([n+12 for n in ns[::-1]],t+i*q+.011,l*q*.96,db-19,.25,pan=.4)
        if lead:
            for p,m,l in pasos(mel): nota(L,m,t+p*q,l*q*.94,db-6,.25,glide=.6 if l>3 else 0); nota(L,m-12 if m>84 else m-12,t+p*q,l*q*.9,db-15,.5,pan=.25)
        if tambor:
            for i in (0,6,8) if not relleno else (0,4): bombo(t+i*q,db-3)
            for i in (4,12): caja(t+i*q,db-5)
            for i in range(0,16,2): plato(t+i*q,db-(3 if i%4 else 6),.012 if i%4 else .03)
            if relleno:
                for k,i in enumerate((10,11,13,14,15)): caja(t+i*q,db-9+k)
    # inicio: encendido, carrera y jefe
    for k,m in enumerate((76,83,88)): nota(P,m,.30+k*.075,.07 if k<2 else .34,-7,.5,0,tau=None if k<2 else .12)
    t0=A-10*b
    for i,m in enumerate((79,83,86,83,88,86,83,86)): nota(L,m,t0+i*b/2,b*.42,-7,.25)
    for i in range(8): bajo(43+(12 if i%2 else 0),t0+i*b/2,b*.42,-2); plato(t0+i*b/2,-4)
    for i in range(4): (bombo if i%2==0 else caja)(t0+i*b,-5)
    t1=A-6*b
    for i in range(16): bajo((28,28,34,28,28,35,34,33)[i%8]+12,t1+i*b/4,b*.2,0); nota(H,(52,58)[(i//2)%2],t1+i*b/4,b*.2,-13,.12,0,pan=-.3 if i%2 else .3)
    for i in range(4): bombo(t1+i*b,-3); caja(t1+(i+.5)*b,-9)
    n=int(1.85*b*SR); x=np.arange(n)/SR; y=pulso(hz(52+31*(x/x[-1])**1.7)*(1+.012*np.sin(2*np.pi*24*x)),.25)*np.linspace(.15,.8,n); P.pon(atk(y,.01,.01),A-1.9*b,-13)
    # estallido: cae el jefe y los cubos se ordenan
    crash(A,2); bombo(A,1); crash(A+.12,-3)
    for i in range(14): ns=(64,67,71,74,76,79,83,86,88,91,95,98,100,103); nota(H,ns[i],A+2*b+i*b/7,b*.16,-12+i*.25,.25,0,pan=(-1)**i*.45)
    for k,(p,m,l) in enumerate(pasos('0:G5:1 1:G5:1 2:G5:1 3:B5:5 8:D6:4 12:B5:2 14:D6:2')): nota(L,m,A+4*b+p*q,l*q*.94,-5,.25); nota(L,m-(5 if k<3 else 4 if m==83 else 3),A+4*b+p*q,l*q*.94,-11,.5,pan=.3)
    compas(A+4*b,'G','',False); crash(A+4*b,-1); compas(A+8*b,'C',MEL[4][1]); compas(A+12*b,'D','0:F#5:2 2:A5:2 4:D6:2 6:F#6:4 10:E6:2 12:D6:2 14:F#6:2',relleno=True)
    # canción en bucle, con los primeros compases otra vez al final para el empalme
    for k in range(9):
        t=at+k*4*b; ch,m=MEL[k%8]
        if t<fin: compas(t,ch,m,relleno=k%8==7)
        if k%4==0: crash(t,-1)
    l=eco(L.b,3*q,.34,3); m=l*.62+eco(H.b,2*q,.22,2)*.62+B.b*.62+sala(D.b,'cuarto',.12)*.8+eco(P.b,.12,.3,3)*.7
    return filt(m,32,15500)[:L.n]
# ---------- Pink City
def rosa():
    from tiempos import S; e=S['rosa']; b=60/e['bpm']; q=b/4; at,song=e['at'],e['song']; fin=at+song+1.2; bar=4*b
    SA=Pista(fin); PL=Pista(fin); BA=Pista(fin); DR=Pista(fin); CL=Pista(fin); VO=Pista(fin); FX=Pista(fin); G=Mix(fin,'sala',.3); K=[]
    CH={'Db':(37,[56,60,63,65,68]),'Eb':(39,[55,58,62,65,67]),'Cm':(36,[55,58,60,63,67]),'Fm':(41,[56,60,63,67,68]),'Ab':(44,[55,60,63,67,70])}
    MEL=[('Db','0:C5:3 3:D#5:3 6:F5:2 8:G#5:4 12:F5:2 14:D#5:2'),('Eb','0:G5:3 3:F5:3 6:D#5:2 8:A#4:3 11:C5:1 12:D#5:4'),('Cm','0:G5:3 3:G#5:1 4:G5:2 6:D#5:2 8:F5:3 11:D#5:3 14:C5:2'),('Fm','0:D#5:3 3:C5:3 6:G#4:2 8:C5:4 12:D#5:2 14:F5:2'),
         ('Db','0:G#5:3 3:C6:3 6:A#5:2 8:G#5:3 11:F5:3 14:G#5:2'),('Eb','0:A#5:3 3:G#5:3 6:G5:2 8:D#5:4 12:G5:2 14:A#5:2'),('Fm','0:C6:4 4:A#5:2 6:G#5:4 10:G5:2 12:F5:2 14:D#5:2'),('Ab','0:F5:3 3:D#5:3 6:C5:2 8:D#5:2 10:D#5:2 12:D#5:1 13:F5:1 14:G5:2')]
    def sup(ns,t,l,db,ab=1.,abre=None,sub=0.):
        # acorde de sierras desafinadas en estéreo con filtro que respira
        n=int((l+.05)*SR); y=np.zeros((n,2)); x=np.arange(n)/SR
        for m in ns:
            for d,p in ((-15,-.9),(-9,.6),(-4,-.3),(0,0),(5,.35),(10,-.65),(16,.9)):
                z=saw(np.full(n,hz(m+(d+R.uniform(-1,1))/100)),R.random()); th=(p+1)*np.pi/4; y+=z[:,None]*np.array([np.cos(th),np.sin(th)])
        y/=len(ns)**.6*5; lo=filt(y,None,520); mi=filt(y,None,2300); hi=filt(y,140,11000); a=np.clip(ab if abre is None else abre(x),0,1)
        a=np.broadcast_to(a,(n,)); w1=np.clip(1-a*2,0,1); w3=np.clip(a*2-1,0,1); w2=1-w1-w3; y=lo*w1[:,None]*1.5+mi*w2[:,None]+hi*w3[:,None]; SA.pon(atk(y,.006,.05),t,db)
    def plu(m,t,l,db,pan=0): n=int(max(.22,l+.12)*SR); x=np.arange(n)/SR; f=np.full(n,hz(m)); y=saw(f*1.003)*.5+saw(f*.997,.3)*.5+pulso(f*2,.3)*.18; c=np.exp(-x/.07); y=filt(y,None,1500)*(1-c*.8)+filt(y,None,9000)*c; PL.pon(atk(y*np.exp(-x/.2),.002,.03),t,db,pan)
    def sub(m,t,l,db=0,cae=0.):
        n=int(l*SR); x=np.arange(n)/SR; f=hz(m+7*np.exp(-x/.018)-cae*np.clip(x/l,0,1)**2); ph=2*np.pi*np.cumsum(f)/SR; y=sat(np.sin(ph)+.22*np.sin(2*ph)+.1*np.sin(3*ph),1.6); BA.pon(atk(y*(.55+.45*np.exp(-x/.3)),.004,.03),t,db)
    def bombo(t,db=0): K.append(t); n=int(.34*SR); x=np.arange(n)/SR; DR.pon(atk(sat(np.sin(2*np.pi*np.cumsum(46+150*np.exp(-x/.028)+500*np.exp(-x/.004))/SR)*np.exp(-x/.13),1.5)+filt(R.standard_normal(n),2500,None)*.10*np.exp(-x/.004),.0004,.02),t,db)
    def palmas(t,db=0):
        n=int(.32*SR); x=np.arange(n)/SR; g=sum(np.where(x>=o,np.exp(-(x-o)/(.008 if o<.03 else .075)),0) for o in (0,.011,.022,.034)); z=R.standard_normal((n,2))*.7+R.standard_normal((n,1))*.5; CL.pon(atk(filt(filt(z,850,None),None,6800)*g[:,None]*.6+(np.sin(2*np.pi*(190+70*np.exp(-x/.01))*x)*np.exp(-x/.05)*.45)[:,None],.0003,.02),t,db)
    def hat(t,db=0,tau=.02,pan=.25): n=int(tau*7*SR); DR.pon(atk(filt(R.standard_normal(n),7800,16000)*exp(n,tau),.0004,.004),t,db-12,pan)
    def voz(m,t,l,db,v='a',pan=0):
        # recorte de voz sintética: soplo y dos formantes de timbre agudo, muy atrás en la mezcla
        n=int((l+.06)*SR); x=np.arange(n)/SR; f=hz(m-2.2*np.exp(-x/.03)+.25*np.sin(2*np.pi*6*x)*np.clip(x/.2,0,1)); s=saw(f)*.8+R.standard_normal(n)*.08; y=0
        for fr,bw,g in (((880,110,1.),(1450,150,.6),(3000,260,.32)) if v=='a' else ((480,90,1.),(2300,180,.5),(3100,260,.3))): k=mesa.sosfilt(mesa.butter(1,(fr-bw,fr+bw),'band',fs=SR,output='sos'),s); y=y+k*g
        VO.pon(atk(y*1.6,.012,.05),t,db,pan)
    def sube(t0,t1,db): n=int((t1-t0)*SR); x=np.linspace(0,1,n); z=R.standard_normal((n,2)); y=filt(z,500,2500)*((1-x)*x**1.2)[:,None]+filt(z,2500,14000)*(x**2.2)[:,None]; FX.pon(atk(y*.55,.02,.004),t0,db); y=saw(hz(56+24*x**1.4))*x**2*.25; FX.pon(filt(atk(y,.02,.004),300,6000),t0,db-6)
    def plat(t,db=0): n=int(1.7*SR); FX.pon(atk(filt(R.standard_normal((n,2)),3500,15000)*exp(n,.42)[:,None]*.5,.001,.05),t,db)
    RIT=((0,3),(3,3),(6,2),(8,3),(11,3),(14,2))
    def compas(t,i,modo='full',mel=True,rel=False):
        ch,ml=MEL[i]; r,ns=CH[ch]
        if modo=='full':
            for k,(p,l) in enumerate(RIT): sup(ns if k%2==0 else ns[1:]+[ns[1]+12],t+p*q,l*q*.93,-6.5,abre=lambda x,k=k:.98-.35*np.clip(x/(3*q),0,1)-(.12 if k%2 else 0))
            for p,l,o,c in ((0,3,0,0),(3,3,0,0),(6,2,12,0),(8,5,0,0),(13,1,12,0),(14,2,0,5)): sub(r-(0 if r<40 else 12)+o-0,t+p*q,l*q*.95,-6.5,c)
            for p in (0,6,10): bombo(t+p*q,-3.5)
            for p in (4,12): palmas(t+p*q,-6)
            for p in range(16): hat(t+p*q,(-1 if p%4==2 else -7 if p%2==0 else -12),.05 if p%4==2 else .016,.3 if p%2 else -.2)
            for k in range(6 if i%2 else 3): hat(t+(14 if i%2 else 7)*q+k*q/3,-8+k,.012,-.4+.15*k)
        elif modo=='medio':
            sup(ns,t,4*b*.97,-13,abre=lambda x:.35+.2*x/bar)
            for p,l in ((0,6),(6,2),(8,8)): sub(r-(0 if r<40 else 12),t+p*q,l*q*.95,-8)
            for p in (0,8): bombo(t+p*q,-5)
            for p in (4,12): palmas(t+p*q,-10)
            for p in range(2,16,4): hat(t+p*q,-4,.04)
        if mel:
            for k,(p,m,l) in enumerate(pasos(ml)):
                plu(m,t+p*q,l*q,-10,-.15); plu(m+12,t+p*q,l*q,-19,.35); G.n_('glock',m+12,t+p*q,.5,-15,pan=.25,fo=.5)
                if l>=3 and modo=='full': voz(m,t+p*q,l*q*.8,-15,'ae'[k%2],-.3 if k%2 else .3)
        if rel:
            for k in range(8): palmas(t+(8+k)*q,-15+k*1.1)
    # intro: el ojo se abre, la cámara entra y ella salta; el golpe de ✌ entra adelantado, a contratiempo
    a0,a1,a2,a3,a4,a5=(at-(6-k)*bar for k in range(6)); pz=a1+6*q
    G.run('glock',.22,'D#6 G#6 C7 D#7',.06,-12,dur=.8); G.n_('harp','F4',.22,1.6,-14); G.n_('harp','C5',.3,1.6,-15)
    sup(CH['Fm'][1],0,a0*.99,-15,abre=lambda x:.02+.15*(x/a0)); sup(CH['Fm'][1],a0,bar*.98,-13,abre=lambda x:.10+.5*(x/bar)**1.4); sup(CH['Eb'][1],a1,6*q*.94,-10,abre=lambda x:.5+.45*(x/(6*q)))
    for k,(p,m,l) in enumerate(pasos('0:G#4:3 3:C5:3 6:D#5:2 8:G5:4 12:F5:2 14:D#5:2')): plu(m,a0+p*q,l*q,-16+k*.4,(-1)**k*.3)
    for k in range(6): plu(70+(0,3,5,9,12,17)[k],a1+k*q,q,-14+k*.6,(-1)**k*.4); palmas(a1+k*q,-21+k*1.6)
    for k in range(4): bombo(a0+k*b,-9); hat(a0+(k+.5)*b,-4,.03)
    bombo(a1,-7); sube(a0+b,pz-.03,-9)
    plat(pz,-4); r,ns=CH['Db']; sup(ns,pz,10*q*.95,-7,abre=lambda x:.95-.6*np.clip(x/(9*q),0,1)); sub(r,pz,9*q,-6.5); bombo(pz,-2.5); palmas(pz,-8); bombo(a1+12*q,-6); palmas(a1+14*q,-9)
    for k,(p,m,l) in enumerate(pasos('6:G#5:2 8:C6:3 11:A#5:1 12:G#5:2 14:F5:2')): plu(m,a1+p*q,l*q,-9,-.15); plu(m+12,a1+p*q,l*q,-18,.35); G.n_('glock',m+12,a1+p*q,.5,-14,pan=.25,fo=.5)
    compas(a2,1,'medio',rel=True); sube(a2+b,a3-.02,-12)
    plat(a3,-4); compas(a3,6); compas(a4,4); compas(a5,5,rel=True); sube(a5,at-.02,-10)
    for k in range(9):
        t=at+k*bar
        if t<fin: compas(t,k%8,rel=k%8==7)
        if k%4==0: plat(t,-4)
        if k%8==7: sube(t,t+bar-.02,-11)
    t=np.arange(len(SA.b))/SR; g=np.ones(len(t))
    for k in sorted(set(K)): i=int(k*SR); n=min(len(t)-i,int(.36*SR)); x=np.arange(n)/SR; g[i:i+n]=np.minimum(g[i:i+n],1-.86*np.exp(-(x/.105)**1.6))
    g=g[:,None]; s=sala(SA.b,'cristal',.10)*g; p=eco(PL.b,3*q,.36,4,6500); p=sala(p,'sala',.14)*(.45+.55*g); v=sala(eco(VO.b,3*q,.4,3,5000),'cristal',.22)*(.4+.6*g); bb=filt(BA.b,None,4500)*(.15+.85*g)
    gl=G.out(.5); m=s*.62+p*.60+v*.42+bb*.60+DR.b*.62+sala(CL.b,'sala',.16)*.62+sala(FX.b,'sala',.2)*.36; m=m[:SA.n]; m[:len(gl)]+=gl[:len(m)]*.34
    return filt(sat(m*.8,1.1),30,17000)
# ---------- Son de calaveras
def cuerda(f,dur,br=.5,tau=1.1,pos=.22,seed=0,cuerpo=True):
    # cuerda pulsada (Karplus-Strong con retardo fraccionario): púa, punto de ataque y resonancia de la caja
    n=int(dur*SR); r=np.random.default_rng(seed); N=SR/f; Li=int(N-.5); fr=N-.5-Li; z=r.uniform(-1,1,Li+2); z=filt(z,None,min(16000,900+f*14*br*2)); k=max(1,int(Li*pos)); z=z-np.roll(z,k); y=np.zeros(n+Li+2); y[:Li+2]=z; g=10**(-3/(f*tau)); a=.5*(1-br*.55)
    y=y.astype(np.float64); C=(1-fr); 
    i=Li+2
    while i<n: # por bloques de un periodo: cada bloque solo depende del anterior
        e=min(n,i+Li-1); d=y[i-Li-2:e-Li]; v=C*d[2:]+fr*d[1:-1]; u=C*d[1:-1]+fr*d[:-2]; y[i:e]=g*((1-a)*v+a*u); i=e
    y=y[:n]
    if cuerpo: y=y+.7*mesa.sosfilt(mesa.butter(1,(95,130),'band',fs=SR,output='sos'),y)+.5*mesa.sosfilt(mesa.butter(1,(200,260),'band',fs=SR,output='sos'),y)
    return filt(y/(np.abs(y).max()+1e-9),48)
def muertos():
    from tiempos import S; e=S['muertos']; b=60/e['bpm']; at,song,A=e['at'],e['song'],e['A']; fin=at+song+1.2; bar=3*b; s=Mix(fin,'sala',.34); P=Pista(fin); GB=Pista(fin); T0=lambda k:A+k*bar
    @mesa.lru_cache(None)
    def ks(m,d,br,tau,seed): return cuerda(hz(m),d,br,tau,seed=seed)
    def rasgueo(t,ns,db,arriba=False,largo=.2):
        o=ns[::-1] if arriba else ns
        for lado in (-.55,.5):
            for i,m in enumerate(o): y=ks(m,.7,.72,.34,(m*3+int(lado*10))%97).copy(); n=int((largo+.05)*SR); y=y[:n]; y[-int(.05*SR):]*=np.linspace(1,0,int(.05*SR)); P.pon(y,t+i*.0065+abs(lado-.5)*.006,db-6+R.uniform(-1,.5),lado)
    def guitarron(t,m,db=0,l=.42):
        for d,g in ((0,0),(12,-5)): y=ks(m+d,.9,.42,.55,m+d).copy(); n=int(l*SR); y=y[:n]; y[-900:]*=np.linspace(1,0,900); GB.pon(filt(y,None,2600),t,db+g,.03)
        s.n_('harp',m,t,l,db-15,fo=.15)
    CH={'D':(38,45,[62,66,69,74,78]),'A7':(45,40,[61,64,67,73,76]),'D7':(38,45,[60,66,69,74,78]),'G':(43,38,[62,67,71,74,79]),'Gm':(43,38,[62,67,70,74,79]),'Dm':(38,45,[62,65,69,74,77]),'A7m':(45,40,[61,64,67,70,76]),'Bb':(46,41,[62,65,70,74,77])}
    def base(t,ch,db=0,vuelta=False):
        r1,r2,ns=CH[ch]; guitarron(t,r1,db); 
        if vuelta: guitarron(t+b,r1+(4 if ch!='A7' else 2),db-2); guitarron(t+2*b,r2 if ch!='A7' else 49,db-1)
        else: guitarron(t+2*b,r2,db-3,.3)
        rasgueo(t+b,ns,db-5,largo=.17); rasgueo(t+1.5*b,ns[1:],db-11,True,.1); rasgueo(t+2*b,ns,db-6,largo=.17); rasgueo(t+2.5*b,ns[1:],db-10,True,.1); rasgueo(t,ns[:3],db-13,largo=.1)
    def tpt(t,m,l,db=0,m2=None):
        s.n_('tpt',m,t,l*.86,db-7,pan=-.2,fo=.09,send=1.1,dec=None); 
        if m2: s.n_('tpt',m2,t+.008,l*.86,db-9,pan=.28,fo=.09,send=1.1)
    # frases en tercios, en tiempos (negras): posición, nota, largo, segunda voz
    def frase(t,z,db=0,ins='tpt'):
        for w in z.split():
            p,n,l,*m=w.split(':'); p=float(p); l=float(l)
            if ins=='tpt': tpt(t+p*b,M(n),l*b,db,M(m[0]) if m else None)
            else:
                for q,pa,g in ((n,-.4,0),(m[0] if m else n,.35,-2)): s.n_('vln',M(q),t+p*b-.02,l*b*.95,db-9+g,pan=pa,fi=.05,fo=.16,send=1.2)
    # intro: noche, campana y arpa en menor; la calavera ríe y suelta el grito
    s.n_('bell','D4',.12,3.,-10,fo=1.5); s.n_('vibe','D4',0,3.4,-19,fi=1.,fo=1.); s.n_('vibe','A4',.3,3.2,-21,fi=1.,fo=1.)
    for k,m in enumerate((50,57,62,65,69,74)): s.n_('harp',m,.55+k*.085,1.4,-10+k*.4,pan=-.4+.16*k,fo=.6)
    for i,(k,ch) in enumerate(((-3,'Dm'),(-2,'Bb'))): base(T0(k),ch,-5+i*2)
    for k,(p,n) in enumerate(((0,'D5'),(1,'C#5'),(1.5,'D5'),(2,'F5'),(3,'E5'),(4,'D5'),(4.5,'C#5'),(5,'D5'))): s.n_('harp',n,T0(-3)+p*b,.7,-7,pan=.2,fo=.3); s.n_('harp',M(n)-12,T0(-3)+p*b,.7,-11,pan=-.2,fo=.3)
    base(T0(-1),'A7m',0,True); frase(T0(-1),'0:A4:.5 .5:A4:.5 1:C#5:.5:A4 1.5:E5:.5:C#5 2:G5:.5:E5 2.5:A5:.5:G5',1); s.run('harp',T0(-1)+b*1.4,'A3 C#4 E4 G4 A4 C#5 E5 G5 A5 C#6 E6',b*1.55/11,-9,4,dur=1.)
    # el corazón: entra el mariachi entero
    for k,ch in enumerate(('D','D','A7','A7','D','A7')): base(T0(k),ch,1,k in (3,5))
    frase(T0(0),'0:F#5:2:D5 2:E5:.5:C#5 2.5:F#5:.5:D5 3:A5:2:F#5 5:F#5:1:D5',2)
    frase(T0(2),'0:G5:1.5:E5 1.5:F#5:.5:D5 2:E5:1:C#5 3:C#5:1:A4 4:E5:1:C#5 5:G5:1:E5',1); frase(T0(4),'0:F#5:3:D5',0)
    frase(T0(4),'1:A5:.5:F#5 1.5:B5:.5:G5 2:A5:1:F#5',-1,'vln'); frase(T0(5),'0:A4:.5:E4 .5:B4:.5:F#4 1:C#5:.5:A4 1.5:D5:.5:B4 2:E5:.5:C#5 2.5:G5:.5:E5',2); s.run('harp',T0(5)+b,'A3 C#4 E4 G4 A4 C#5 E5 G5 A5 C#6 E6 G6',b*1.95/12,-9,4,dur=1.)
    # canción de 12 compases en bucle: trompetas, respuesta de violines y vuelta
    LO=('D','D','A7','A7','D','D7','G','G','D','A7','D','A7')
    def vuelta(t,n=12):
        for k in range(n): base(t+k*bar,LO[k],1,k in (3,5,9,11))
        fr=[(0,'0:D5:1:F#4 1:F#5:1:D5 2:A5:1:F#5 3:D6:2:A5 5:C#6:.5:A5 5.5:B5:.5:G5','tpt',2),(2,'0:A5:1.5:F#5 1.5:G5:.5:E5 2:F#5:1:D5 3:E5:2:C#5 5:A4:1:E4','tpt',1),(4,'0:F#5:1:D5 1:A5:1:F#5 2:D6:1:A5 3:C6:2:A5 5:B5:.5:G5 5.5:A5:.5:F#5','vln',4),(6,'0:B5:1.5:G5 1.5:C#6:.5:A5 2:D6:1:B5 3:B5:1:G5 4:G5:1:D5 5:B5:1:G5','vln',4),
            (8,'0:A5:1.5:F#5 1.5:B5:.5:G5 2:A5:.5:F#5 2.5:F#5:.5:D5 3:G5:1:E5 4:E5:1:C#5 5:C#5:1:A4','tpt',2),(10,'0:D5:.66:F#4 .66:D5:.66:F#4 1.33:F#5:.66:D5 2:A5:1:F#5 3:G5:.5:E5 3.5:F#5:.5:D5 4:E5:.5:C#5 4.5:C#5:.5:A4 5:A4:.5:E4 5.5:C#5:.5:A4','tpt',1)]
        for k,z,i,d in fr:
            if k<n: frase(t+k*bar,z,d,i)
        if n>4:
            for k,ns in ((0,'D4 F#4'),(1,'D4 A4'),(2,'C#4 G4'),(3,'E4 A4'),(8,'D4 F#4'),(9,'C#4 G4')):
                for j,w in enumerate(ns.split()): s.n_('vln',w,t+k*bar,bar*.95,-14,pan=-.45+.3*j,fi=.12,fo=.2,send=1.2)
            s.run('harp',t+5*bar,'D4 F#4 A4 C5 D5 F#5 A5 C6',b*2.9/8,-10,3,dur=1.); s.run('harp',t+11*bar+b,'A3 C#4 E4 G4 A4 C#5 E5 G5 A5 C#6 E6 G6',b*1.95/12,-9,4,dur=1.)
    vuelta(at); vuelta(at+song,1)
    for t in (T0(0),at,at+e['ev'],at+song): s.g('BDrumNew_hit_v7_rr1_Sum',t,-9,0,1.4,al='on',fo=.5); s.g('cymbal_crash1_ff2',t,-17,0,2.4,al='on',fo=1.2)
    for k in range(-1,int((at+song-A)/bar+.5)): s.g('BDrumNew_hit_v5_rr1_Sum',T0(k),-17,0,.7,al='on',fo=.3)
    g=s.out(.3); p=sala(P.b,'sala',.16)[:len(g)]; return filt(g*1.+p*.32+GB.b[:len(g)]*.62,38,16000)
if __name__=='__main__':
    os.makedirs('mus/armado',exist_ok=True)
    for i in sys.argv[1:]:
        y=globals()[i](); np.save(f'mus/armado/{i}.npy',y.astype(np.float32)); print(i,f'{len(y)/SR:.2f}s pico {np.abs(y).max():.2f} {mesa.lufs(y)[0]:.1f} LUFS',flush=True)
