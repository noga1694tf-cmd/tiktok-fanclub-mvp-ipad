# Efectos de los 13 Ascensos nuevos, clavados a los tiempos de cada animación. Grabaciones reales (ver CREDITOS.md) y, donde no hay
# grabación posible (graznido, motor, gradas, silbato, consola), sonido modelado aquí. fijo(): una sola vez; vuelve(t): en cada momento fuerte.
import numpy as np
from mesa import Mix,SR,filt,M,loud,sosfilt,butter,pitch
from tiempos import S
R=np.random.default_rng(3)
def N(n,c=2): return R.standard_normal((n,c))
def banda(x,a,b,o=1): return sosfilt(butter(o,(a,b),'band',fs=SR,output='sos'),x,axis=0)
def X(d): return np.arange(int(d*SR))/SR
def P(s,y,at,db,pan=0,send=1.,a=.003,r=.01):
    if y.ndim==1: y=np.repeat(y[:,None],2,1)
    y=y.copy(); k=max(2,min(len(y)//2,int(a*SR))); y[:k]*=np.linspace(0,1,k)[:,None]; k=max(2,min(len(y)//2,int(r*SR))); y[-k:]*=np.linspace(1,0,k)[:,None]; s.add(y*.126/loud(y),at,db,pan,send)
def cur(x,*pts): a=np.array(pts,float); return np.interp(x,a[:,0],a[:,1])
# ---------- sonidos modelados
def graznido(f0=530,d=.42,seed=0):
    r=np.random.default_rng(seed); x=X(d); u=x/d; ji=np.interp(np.arange(len(x)),np.arange(0,len(x)+200,200),r.standard_normal(len(x)//200+2)); f=f0*cur(u,(0,.82),(.12,1.06),(.55,1.),(1,.72))*(1+.035*ji); p=np.cumsum(f)/SR
    y=np.sign(np.sin(2*np.pi*p))*.5+(2*(p%1)-1)*.7; y*=1+.55*np.sign(np.sin(2*np.pi*p*.5+.6)); y=y*(1+.5*np.sin(2*np.pi*(72+9*ji)*x))+r.standard_normal(len(x))*.55*np.abs(np.sin(np.pi*p))
    z=sum(banda(y,c*(1-w),c*(1+w))*g for c,w,g in ((1080,.13,1.),(1620,.11,1.15),(2550,.12,.75),(3900,.15,.3)))+y*.05; e=cur(u,(0,0),(.05,1),(.3,.85),(.75,.8),(1,0)); return np.tanh(z*e*2.2)
def viento(d,lo=250,hi=900,seed=1):
    r=np.random.default_rng(seed); n=int(d*SR); z=r.standard_normal((n,2)); k=np.interp(np.arange(n),np.linspace(0,n,int(d*1.3)+3),r.uniform(.15,1,int(d*1.3)+3)); return banda(z,lo,hi)*(k**1.5)[:,None]+banda(z,hi,hi*2.2)*(k**3)[:,None]*.5
def pasa(d,c=1200,pico=.5,agudo=1.):
    x=X(d); u=x/d; e=np.where(u<pico,(u/pico)**2.2,np.exp(-(u-pico)/(1-pico)*4.2)); z=N(len(x)); a=np.clip(e,0,1)[:,None]; return filt(z,c*.35,c)*e[:,None]*(1-a*.5)+filt(z,c,c*5*agudo)*e[:,None]*a
def boom(d=1.6,f=46,tau=.4,duro=1.): x=X(d); return np.tanh((np.sin(2*np.pi*np.cumsum(f+110*np.exp(-x/.03))/SR)*np.exp(-x/tau))[:,None]*1.6+filt(N(len(x)),60,900)*np.exp(-x/.09)[:,None]*.8*duro+filt(N(len(x)),1500,9000)*np.exp(-x/.02)[:,None]*.3*duro)
def grada(d,gol=0.,seed=5):
    # estadio: miles de gargantas = ruido con formantes de vocal que se mueven, más voces sueltas
    r=np.random.default_rng(seed); n=int(d*SR); x=np.arange(n)/SR; z=r.standard_normal((n,2)); y=banda(z,380,640)*1.1+banda(z,800,1250)*.8+banda(z,2100,3000)*.22; w=np.interp(x,np.arange(0,d+.2,.11),r.uniform(.75,1.15,int((d+.2)/.11)+1)[:len(np.arange(0,d+.2,.11))]); y*=w[:,None]
    for _ in range(26):
        f=r.uniform(150,330)*(1+.04*np.sin(2*np.pi*r.uniform(.6,3)*x+r.uniform(0,6)))*(1+.10*np.clip(x/.6,0,1)*gol); q=2*((np.cumsum(f)/SR+r.random())%1)-1; q=banda(q,430,640)*1.+banda(q,820,1150)*.6; a=np.clip(np.sin(2*np.pi*r.uniform(.15,.5)*x+r.uniform(0,6))*.5+.6,0,1); p=r.uniform(-.9,.9); y+=q[:,None]*a[:,None]*np.array([1-p,1+p])*.20
    return y
def silbato(d=.5): x=X(d); t=np.sign(np.sin(2*np.pi*34*x))*.5+.5; f=2950+70*t; ph=2*np.pi*np.cumsum(f)/SR; return (np.sin(ph)+.35*np.sin(ph*1.045)+.15*np.sin(2*ph))*(.62+.38*t)+filt(N(len(x),1)[:,0],2500,6000)*.12
def motor(d,rpm,carga=1.,seed=2):
    # seis cilindros: tren de explosiones irregulares pasado por la resonancia del escape
    r=np.random.default_rng(seed); x=X(d); f=np.interp(x,*zip(*rpm))/60*3; p=np.cumsum(f)/SR; j=1+.16*np.interp(p,np.arange(int(p[-1])+3),r.standard_normal(int(p[-1])+3)); q=p%1; y=np.exp(-q*7)*j-.14; y=y+.45*np.exp(-((p/3)%1)*5)-.09+r.standard_normal(len(x))*np.exp(-q*5)*.22
    z=banda(y,70,190)*1.3+banda(y,260,520)*.9+banda(y,800,1700)*.5*carga+banda(y,2500,5200)*.22*carga; return np.tanh(z*(2+carga))
def chirrido(d,seed=4):
    r=np.random.default_rng(seed); x=X(d); k=np.interp(x,np.arange(0,d+.2,.06),r.standard_normal(int((d+.2)/.06)+2)[:len(np.arange(0,d+.2,.06))]); y=0
    for f,g in ((790,1.),(1180,.8),(1610,.45),(2380,.2)): ph=2*np.pi*np.cumsum(f*(1+.03*k+.012*np.sin(2*np.pi*21*x)))/SR; y=y+np.tanh(1.8*np.sin(ph+1.6*np.sin(ph*.5)))*g
    z=banda(N(len(x)),650,2600); return y[:,None]*(.62+.38*np.abs(k))[:,None]*.5+z*1.3
def respira(d,mete=True): x=X(d); u=x/d; e=np.sin(np.pi*np.clip(u,0,1))**1.4; z=N(len(x),1)[:,0]; c=(700,1500) if mete else (380,980); return (banda(z,*c)+banda(z,2300,4200)*(.55 if mete else .2))*e
def lluvia(d,seed=9):
    r=np.random.default_rng(seed); n=int(d*SR); y=filt(r.standard_normal((n,2)),1800,11000)*.10; 
    for _ in range(int(d*85)): i=r.integers(0,n-1500); m=int(r.uniform(150,900)); t=np.arange(m)/SR; f=r.uniform(1500,5200); y[i:i+m]+=(np.sin(2*np.pi*f*t*(1+t*9))*np.exp(-t*r.uniform(350,900)))[:,None]*r.uniform(.1,.55)*r.uniform(.3,1,2)
    return y
def neon(d,f=100): x=X(d); y=np.sign(np.sin(2*np.pi*f*x))*.3+np.sin(2*np.pi*f*2*x)*.4; return filt(y,180,3800)+filt(N(len(x),1)[:,0],3000,9000)*.06*(np.sin(2*np.pi*f*x)>0)
def chispa(d=.12): x=X(d); return filt(N(len(x)),2500,14000)*(R.random(len(x)//90+1).repeat(90)[:len(x)]>.55)[:,None]*np.exp(-x/(d*.45))[:,None]
def crepita(d,n=70,seed=6):
    r=np.random.default_rng(seed); L=int(d*SR); y=np.zeros((L,2))
    for _ in range(n): i=int(min(L-600,abs(r.normal(.12,.42))*L)); m=int(r.uniform(60,420)); y[i:i+m]+=filt(r.standard_normal((m,1)),1800,None)*np.exp(-np.arange(m)/m*4)[:,None]*r.uniform(.15,1)*r.uniform(.3,1,2)
    return y
def fuegos(s,t,db=0,pan=0,seed=0):
    x=X(.5); f=1500+1500*(x/.5); P(s,np.sin(2*np.pi*np.cumsum(f)/SR+2*np.sin(2*np.pi*31*x))*(x/.5)**1.5+filt(N(len(x),1)[:,0],1500,5000)*.3*(x/.5),t-.5,db-20,pan,1.2); P(s,boom(1.2,58,.22,1.3),t,db-3,pan,1.6); P(s,crepita(1.6,80,seed),t+.12,db-13,pan,1.2)
def libre(s,*a,**k): g,s.guia=s.guia,None; s.n_(*a,**k); s.guia=g   # nota sin afinar al tema
# consola
def chip(s,f,d,db,at,duty=.5,tau=None,pan=0):
    from compone13 import pulso
    x=X(d); y=pulso(np.interp(x/d,np.linspace(0,1,len(f)),f) if np.ndim(f) else np.full(len(x),float(f)),duty); P(s,filt(y*(np.exp(-x/tau) if tau else 1),120,14000),at,db,pan,.35,.001,.006)
def rch(d,paso,tau): x=X(d); k=np.maximum(1,np.interp(x,[0,d],paso).astype(int)); i=np.cumsum(1/k).astype(int); return R.choice([-1.,1.],i[-1]+2)[i]*np.exp(-x/tau)
def brillo(s,t,ns='C6 E6 G6 C7',db=-10,p=.05,ins='glock'): s.run(ins,t,ns,p,db,dur=.9,send=1.4)
def nivel(s,t,db=0,d=1.05,ns=(72,74,76,79,81,84,86,88,91)):
    # la barra que sube: notas que trepan y remate
    for k,m in enumerate(ns): s.n_('glock',m+12,t+.1+k*(d-.1)/len(ns),.3,db-17+k*.5,pan=-.4+.8*k/len(ns),fo=.3)
    for m in (ns[-1]+5,ns[-1]+12): s.n_('glock',m+(0 if m<97 else 0),t+d,1.,db-13,fo=.8)
# ---------- escenas: cada una devuelve (fijo, vuelve, sala, mojado)
def cuervos():
    BL,CAW,FLY,SLOW,CLEAR,MOON,NAME,PERCH,LEVEL=.95,1.75,2.45,3.75,5.6,6.6,8.2,9.,9.9
    def f(s,L):
        P(s,viento(7,180,620,3),0,-13,a=1.2,r=1.5); P(s,viento(L-6,200,700,8),6,-19,a=1.5,r=.5); s.g(552635,BL-.05,-22,.3,1.1,p=.62,lp=2600,send=2); libre(s,'vibe','A4',0,3.,-21,fi=1.2,fo=1.5)
        for t,q,g,p,z in ((CAW,540,-1,0,1),(CAW+.46,520,-3,.1,2),(CAW+4.35,590,-17,-.6,3),(PERCH+.25,505,-7,-.35,4),(PERCH+.68,490,-9,-.35,5)): P(s,graznido(q,.40,z),t,g,p,1.7 if g<-10 else 1.)
        s.g(546391,CAW,-15,2.2,2.8,p=1.7,al='on',hp=300)
        for k in range(5): s.g(651753,FLY+.12+k*.27,-3-k*1.2,.75,1.35,p=1.05-.02*k,pan=(-1)**k*.2,hp=70)
        s.g(362405,FLY,-6,0,.8,p=.9,al='on',lp=2500); P(s,pasa(1.1,900,.45),FLY-.3,-9)
        for k in range(3): s.g(651753,SLOW+.25+k*.62,-9,.7,1.7,p=.5,lp=1800,send=1.8)
        s.g(530479,CLEAR-.35,-4,2.2,5.4,al='on',fi=.2,fo=.8,pan=.2); s.g(530479,CLEAR-.1,-7,.2,3.4,p=1.18,al='on',fi=.1,fo=.8,pan=-.4); s.g(402450,CLEAR+.05,-12,0,2.,p=.8,al='on',fo=.6); s.g('gong_hit_p_2',MOON,-8,0,4,al='on',fo=1.5)
        s.n_('bell','D4',MOON,3,-10,fo=1.5); s.g(651753,PERCH-.12,-8,.8,1.5,p=1.15); s.g(552635,PERCH+.1,-15,.35,.8,p=.9); s.g('windchimes_slowDesc1',NAME,-17,0,2.5,al='on',fo=1); P(s,pasa(.7,1500,.6),LEVEL-.35,-14); s.n_('bell','D4',LEVEL+.32,2.4,-11,fo=1.); s.g(651753,LEVEL+.1,-12,.75,1.35,p=.9)
    def v(s,t): P(s,graznido(515,.46,11),t,-6,.15,1.6); s.g(530479,t+.1,-9,2.2,4.6,al='on',fi=.1,fo=.9); s.n_('bell','D4',t,2.6,-13,fo=1.2); P(s,viento(1.6,260,900,12),t-1.1,-15,a=1.,r=.4)
    return f,v,'templo',.30
def otaku():
    P1,P2,P3,EY,FU,PA,FI,CR,SH,LE,PU,HI,LA,NA,LV=.1,.68,1.26,1.98,2.42,3.35,3.78,4.95,5.42,6.85,7.78,8.36,8.98,9.98,11.46
    def f(s,L):
        for t,q in ((P1,1.),(P2,1.06),(P3,.94)): s.g(397548,t,-3,p=q); s.g(470710,t+.02,-8,.35,.8,p=q); s.g(86113,t+.05,-15,0,.5,al='on',p=1.3)
        s.g(840717,EY,-5,p=.8); s.g(471097,EY,-8,1.6,2.6,p=1.4); libre(s,'trem','E4',EY,1.2,-16,fi=.05); P(s,pasa(.6,2200,.75),FU-.4,-9); P(s,boom(1.2,50,.3),FU+.02,-6); s.g(683031,PA,-7,p=.8)
        s.g(244926,FI-.05,-3,.0,2.6,al='on',fo=.8); s.g(260555,FI,-3,0,1.6,al='on'); s.g(563138,FI+.3,-13,0,1.6,al='on',fi=.2,fo=.3); P(s,viento(1.3,500,2200,4),CR-.75,-9,a=1.1,r=.03); P(s,boom(2.4,40,.6,1.4),SH,2); s.g(554148,SH+.02,0,.3,3.6,fo=1.4); s.g(675740,SH+.1,-7,2.6,5.2,al='on',fo=1.4); s.g(843339,SH+.18,-6,1.6,3)
        P(s,pasa(.7,1500,.4),LE-.12,-3); s.g(554148,LE+.08,-9,.3,1.6,p=1.3); P(s,pasa(.62,2600,.92,1.2),PU-.05,-2); s.g(263595,PU+.1,-8,p=1.1); s.g(329744,HI,2,8.2,10.4,p=1.05,fo=.9); s.g(342546,HI+.03,-3,3.2,5.4,al='on',p=1.4,fo=1.,hp=700); P(s,boom(2,44,.45,1.6),HI,1); s.g('glass1_D#4_Slow_1_Main',HI+.25,-18,0,2,al='on',fo=1)
        s.g(683031,LA,-1,p=.7); s.g(554148,LA+.03,-7,.3,1.8,p=1.1); P(s,boom(1,52,.2),LA,-4)
        for k in range(5): s.g(86114,NA-.1+k*.09,-9,0,.5,al='on',p=1.35+.05*k,pan=-.4+.2*k)
        s.g(244926,LV,-2,.1,1.4,al='on',p=1.2,fo=.5); s.g(840717,LV+.30,-2,p=.9); s.g(470710,LV+.32,3,.35,.8,p=.8); P(s,boom(1,50,.25,1.6),LV+.32,0)
    def v(s,t): P(s,pasa(1.1,1800,.93),t-1.02,-7); P(s,boom(1.8,44,.4,1.4),t,-2); s.g(260555,t,-6,0,1.6,al='on'); s.g(554148,t+.04,-9,.3,2.2,fo=1); s.g(840717,t+.35,-10,p=.9)
    return f,v,'abierto',.24
def rosa():
    OP,DI,LE,PE,LO,WI,HO,SH,NA,LV=.22,1.5,2.34,3.8,5.,6.02,6.4,7.25,7.9,9.6
    def f(s,L):
        brillo(s,OP,'G#6 C7 D#7 G#7',-8,.045); s.g(840717,OP+.05,-17,p=1.7); P(s,pasa(.95,1300,.8),DI-.35,-8); s.g(263595,LE-.05,-10,p=1.25); P(s,pasa(.75,1900,.4),LE-.1,-8); s.g(202230,PE,-3,p=1.15); brillo(s,PE+.09,'D#7 G#7 C8',-9,.05); s.g(202230,PE+.24,-9,p=1.5)
        for k,t in enumerate((LO,LO+.17,LO+.47,LO+.64)): P(s,boom(.4,58,.08,.2),t,-8 if k%2==0 else -11)
        for k in range(6): s.g(202230,LO+.1+k*.13,-14,p=1.2+.12*k,pan=(-1)**k*.5)
        P(s,pasa(.6,2400,.5),WI-.12,-8); s.g(212941,HO+.34,-20,1.2,1.5,p=2.); s.g(552635,SH-.1,-14,.4,.7,p=2.1,hp=900); s.g(340598,SH,-13,.0,.35,p=2.3,hp=1600); s.g(397548,SH+.02,-7,p=1.9,hp=700); P(s,pasa(.3,5000,.05),SH+.03,-17)
        for k in range(7): s.g(202230,NA+k*.06,-10,p=.95+.09*k,pan=-.5+.16*k)
        nivel(s,LV,2,1.05,(68,70,72,75,77,80,82,84,87)); s.g(202230,LV,-9)
    def v(s,t): P(s,pasa(.8,2000,.85),t-.7,-10); s.g(202230,t,-5,p=1.1); brillo(s,t+.09,'D#7 G#7 C8',-9,.05); s.g(202230,t+.24,-11,p=1.5); s.g(397548,t+1.3,-12,p=1.9,hp=700)
    return f,v,'sala',.24
def bano():
    KN=(.85,1.08,1.34); SHO,FL,FR,OPN,TH,DV,SP,NA,LV=1.78,2.75,3.75,4.1,5.,6.1,6.75,8.1,9.7
    def f(s,L):
        P(s,filt(N(int(4*SR)),100,420),0,-34,a=.3,r=.6)
        for t in (.28,1.62): x=X(.16); P(s,np.sin(2*np.pi*np.cumsum(900+1400*np.exp(-x/.012))/SR)*np.exp(-x/.03),t,-17,.3,2.2)
        for k,t in enumerate(KN): s.g(683031,t,0,p=1.25-.05*k,hp=90); s.g(470710,t,-7,.38,.7,p=.8); s.g(836521,t,-9,1.1,1.6,p=1.3)
        for k,(m,d) in enumerate((('A#3',.16),('A#3',.12),('F3',.42))): libre(s,'tbn',m,SHO+(0,.2,.36)[k],d,-6,fo=.07,lp=1500)
        s.g(340598,FL-.12,-12,.3,.9,p=1.5); s.g(442773,FL+.02,-6,0,2.,p=.72,al='on',fo=.9); s.g(119937,FL+.1,-3,.3,2.2,p=.9,al='on',fi=.1,fo=.8); s.g(173439,FL+.3,-8,0,2.4,p=1.3,al='on',fi=.2,fo=1.)
        x=X(2.2); z=N(len(x)); e=cur(x,(0,0),(.12,1),(1.1,.8),(2.2,0)); P(s,(banda(z,300,900)*(1+.5*np.sin(2*np.pi*np.cumsum(cur(x,(0,4),(2.2,11)))/SR))[:,None]+banda(z,1500,4200)*.5)*e[:,None],FL,-4,r=.3)
        for k in range(6): x=X(.09); P(s,np.sin(2*np.pi*np.cumsum(260+190*x/.09+40*k)/SR)*np.exp(-x/.03),FL+1.35+k*(.14-.012*k),-13+k*.5,.1)
        s.g(814881,FR,-10,2.,2.6,p=1.6); s.g(552635,OPN,-3,.3,1.6,p=.72,fo=.3); s.g(552635,OPN+.35,-9,.3,1.4,p=.6); s.g(836521,TH+.42,-8,1.1,1.8,p=1.1); s.g(683031,TH+.45,-8,p=1.1); s.run('harp',TH-.35,'C4 E4 G4 C5 E5 G5 C6 E6',.055,-10,3,dur=1.)
        x=X(.62); P(s,np.sin(2*np.pi*np.cumsum(1500*np.exp(-x*1.9))/SR)*.8,DV,-14,0,1.); P(s,pasa(.75,1500,.85),DV-.05,-7); s.g(469608,SP,2,0,1.6,al='on'); s.g(442773,SP+.02,-1,0,2.1,p=1.05,al='on',fo=.8); s.g(460100,SP+.4,-8,.8,3.2,al='on',fo=.6); s.g(539823,SP+.7,-11,1.,3.6,al='on',fi=.2,fo=.6)
        s.g(172304,NA-.4,-6,.2,1.8,p=1.2,al='on',fo=.4); s.g(197179,NA+.2,-13,.5,1.4,p=1.3); s.g(397548,NA+.95,-7); nivel(s,LV,0); s.g(202230,LV+.32,-7)
    def v(s,t):
        s.g(119937,t-.3,-9,.3,1.8,al='on',fi=.2,fo=.6)
        for k in range(4): s.g(202230,t+k*.11,-6-k*1.5,p=.62+.16*k,pan=(-1)**k*.35)
        s.g(469608,t+.05,-9,0,1.2,al='on',p=1.15); s.g(202230,t+1.05,-10,p=1.3)
    return f,v,'cuarto',.4
def pirata():
    WA,CU,FI,BO,PI,ST,NA,BT,HA,CH,OP=1.5,2.45,2.95,3.45,5.05,5.6,7.,7.9,9.,9.3,9.75
    def canon(s,t,db=0,p=1.,pan=0): P(s,boom(2.6,42*p,.55,1.8),t,db,pan,1.5); s.g(675740,t+.03,db-5,2.7,5.,p=1.1*p,al='on',fo=1.5,pan=pan); s.g(534023,t,db-5,1.,3.2,p=1.1,pan=pan,fo=1.4)
    def f(s,L):
        for i,(t,g) in enumerate(((0,-11),(6,-19),(6+12,-19))): s.g('OceanDrum_Sus_2_Mid',t,g,2+i*3,min(22,2+i*3+13),al='on',fi=1.2 if i else .3,fo=1.6)
        s.g(442773,WA,-1,0,2.1,p=.8,al='on',fo=.9); s.g(469608,WA+.06,-4,0,1.5,p=.8,al='on'); s.g(552635,.6,-15,.3,1.5,p=.5); s.g(552635,1.9,-15,.3,1.5,p=.55,pan=-.4); P(s,pasa(.6,1200,.6),CU-.35,-10); s.g(186374,FI-.35,-7,1.05,1.7,p=1.3,al='on'); P(s,crepita(.5,30,3),FI-.05,-14); canon(s,FI+.05,-5,1.15,-.3)
        canon(s,BO,2); s.g(554148,BO+.1,-6,.3,3,fo=1.2)
        for k in range(9): s.g((397548,197179,119127)[k%3],BO+.65+k*.13,-11+(k%3),.0 if k%3!=1 else .5,.5 if k%3!=1 else 1.,p=.9+.07*k,pan=(-1)**k*.6)
        P(s,pasa(.5,2600,.9,1.2),ST-.45,-5); s.g(471097,ST-.03,-3,1.6,2.8,p=1.1); s.g(683031,ST,0,p=.9); s.g(470710,ST+.01,-3,.35,.8,p=.7); x=X(.8); P(s,(np.sin(2*np.pi*610*x)+.6*np.sin(2*np.pi*1690*x))*np.exp(-x/.18)*(1+.8*np.sin(2*np.pi*27*x)),ST+.02,-15,.1)
        s.g(470710,NA+.1,-6,.35,1.,p=1.); s.g(470710,BT,-3,.35,1.,p=.85); s.g(683031,BT,-6,p=.8); s.g(684168,BT+.35,-12,0,1.2,p=1.1,al='on'); P(s,pasa(1.,1100,.6),HA-1.05,-14); s.g(397548,HA+.02,-9,p=.8)
        s.g(836521,CH+.05,-3,1.1,2.,p=.8); s.g(683031,CH+.05,-3,p=.7); s.g(340598,CH+.12,-13,.3,.9,p=1.3); s.g(552635,OP-.1,-3,.3,1.6,p=.62); s.g(684168,OP+.12,-3,0,1.7,al='on'); s.g(684168,OP+.4,-6,0,1.7,p=1.2,al='on',pan=.4); s.g(485743,OP+.3,-14,.5,2.6,p=1.2,al='on',fo=.6); brillo(s,OP+.12,'D6 F#6 A6 D7',-12,.06)
    def v(s,t): canon(s,t,-2,1.05,-.35); canon(s,t+.42,-6,1.2,.4); canon(s,t+.9,-7,.95,0); s.g(442773,t+1.7,-8,0,1.8,al='on',p=.8)
    return f,v,'abierto',.28
def pixel():
    from compone13 import hz
    ST,RU,BS,FI,SL,BO,JO,FU,NA,LV=.3,1.25,2.95,3.8,4.75,5.55,6.35,7.3,7.95,9.6
    def f(s,L):
        P(s,np.repeat(rch(.1,(2,2),.03)[:,None],2,1),.04,-20,send=.2)
        for t in (RU+.35,RU+1.05): chip(s,[330,900],.16,-14,t,.5)
        for k in range(3): chip(s,[988,988,1319,1319,1319,1319],.22,-14,RU+.62+k*.3,.5,.12)
        for k in range(4): chip(s,[210,120],.18,-10,BS+k*.21,.25)
        P(s,rch(.8,(18,30),.5),BS+.05,-8,send=.3); P(s,rch(.85,(3,12),.6),FI,-5,send=.3); chip(s,[900,90],.7,-16,FI,.12)
        chip(s,[2600,300],.2,-9,SL,.25); P(s,rch(.22,(1,3),.09),SL,-7,send=.3); 
        for k in range(4): chip(s,[1760+k*220]*2,.05,-15,SL+.22+k*.06,.25)
        P(s,rch(1.5,(3,46),.5),BO,2,send=.6); chip(s,[420,34],.8,-4,BO,.5,.35); x=X(1.); P(s,np.sin(2*np.pi*np.cumsum(40+120*np.exp(-x/.05))/SR)*np.exp(-x/.3),BO,0,send=.3)
        for k in range(16): chip(s,[500+90*k,700+100*k],.045,-19,JO+k*.058,.25,pan=(-1)**k*.6)
        chip(s,[1047]*4+[1568]*8,.3,-13,FU,.5,.15)
        for k in range(8): chip(s,[190,70],.06,-6,NA+.12+k*.105,.5,.03,-.5+k/7); P(s,rch(.05,(4,9),.02),NA+.12+k*.105,-9,send=.2)
        for k in range(14): chip(s,float(hz(67+k*1.5)),.05,-15+k*.2,LV+.1+k*.068,.25)
        for k,m in enumerate((79,83,86,91)): chip(s,float(hz(m)),.09 if k<3 else .5,-8,LV+1.12+k*.075,.5,None if k<3 else .18)
    def v(s,t):
        for k,m in enumerate((83,86,91,95,98)): chip(s,float(hz(m)),.07 if k<4 else .45,-10,t+k*.06,.25,None if k<4 else .16)
        chip(s,[988,988,1319,1319,1319,1319],.3,-13,t+.5,.5,.14); P(s,rch(.5,(2,10),.16),t,-13,send=.3)
    return f,v,'cuarto',.08
def agujero():
    FA,CR,OU,VI,NA,LV=1.7,3.95,5.45,6.65,7.9,9.7
    def f(s,L):
        for k,(t,m) in enumerate(((.15,1),(1.02,0),(1.95,1),(2.7,0),(3.35,1),(8.6,1),(9.6,0))): P(s,respira(.8 if k<2 else .62,m),t,-6 if k<5 else -17,0,.25,.05,.05)
        x=X(6); P(s,np.sin(2*np.pi*np.cumsum(cur(x,(0,38),(1.7,38),(3.9,58),(6,30)))/SR)+.5*np.sin(2*np.pi*np.cumsum(cur(x,(0,57.4),(1.7,57),(3.9,88),(6,45)))/SR),0,-5,a=.6,r=.6)
        for t in (.6,1.25,8.95): x=X(.09); P(s,np.sin(2*np.pi*1420*x),t,-23,.4,1.2)
        s.g('gong_scrape_1',FA-.2,-9,0,3.,al='on',fi=.3,fo=1); P(s,pasa(2.2,700,.93),FA+.05,-4); s.g('gong_roll_medium_f',CR-1.6,-8,0,2.,al='on',fi=1.2,fo=.2); P(s,pasa(1.,2200,.8),CR-.8,-6)
        P(s,boom(3,34,.9,.9),CR,1,0,1.6); s.g(177242,CR,-9,.8,4.,al='on',p=.7,fo=1.4); s.g('gong_hit_ff',OU-1.35,-8,0,1.3,rev=True,al='on'); s.g('gong_hit_ff',OU,-5,0,5,al='on',fo=2.5); s.g('BellTree_Stroke_10_Mid',OU+.05,-15,0,3,al='on',fo=1); P(s,boom(2.4,38,.6),OU,-1)
        s.g(212941,VI-.45,-9,1.2,2.2,p=1.25,al='on',fo=.2); s.g(416080,VI-.05,-8,0,1.6,al='on',p=1.1,fo=.6); s.g('glass3_A#4_Slow_1_Main',VI,-15,0,2.4,al='on',fo=1.); brillo(s,VI+.1,'E6 A6 C7 E7',-14,.07)
        s.run('harp',NA-.1,'A4 E5',.3,-13,dur=2.); s.g('windchimes_asc1',NA,-17,0,2.,al='on',fo=.8); P(s,pasa(.8,1500,.8),LV-.6,-12); nivel(s,LV,-3,1.05,(69,72,76,77,81,84,86,88,93)); P(s,boom(1.6,44,.4,.4),LV+.3,-8)
    def v(s,t): P(s,pasa(1.7,1100,.95),t-1.6,-7); P(s,boom(2.6,36,.7,.7),t,-3,0,1.5); s.g('gong_hit_p_2',t,-9,0,4,al='on',fo=1.8); s.g(33943,t+.05,-11,3.1,6.,al='on',fo=1.6,p=.8); s.g('BellTree_Stroke_4_Mid',t+.9,-20,0,2.4,al='on',fo=1)
    return f,v,'cristal',.34
def muertos():
    DR,LA,GR,BI,HE,BA,NA,LV=.55,1.35,2.5,3.7,5.1,6.4,7.8,9.6
    def f(s,L):
        P(s,viento(3.6,300,900,21),0,-20,a=.4,r=1.2); s.g(260555,.1,-14,0,1.2,p=1.2,al='on'); P(s,pasa(.5,900,.8),DR-.25,-10); s.g(836521,DR+.38,-5,1.1,2.,p=1.2); s.g(683031,DR+.38,-5,p=1.1)
        for k in range(9): s.g(470710,LA+k*.118+.01*(k%2),-4-(k%3)*1.5,.38,.62,p=1.55-.1*(k%2)-.02*k,hp=250); s.g(552635,LA+k*.118+.01,-17,.38,.6,p=2.)
        P(s,pasa(.8,1500,.75),GR-.35,-7); s.g(552635,GR-.05,-6,.3,1.4,p=.85); s.g(344903,GR+.05,-10,.4,2.,p=1.5,al='on',fo=.5); s.g(340598,BI+.5,-5,.0,.5,p=1.25); s.g(836521,BI+.52,-2,1.1,1.7,p=1.4); s.g(470710,BI+.52,-3,.35,.8,p=1.1); P(s,pasa(.7,1000,.8),BI-.05,-8)
        s.g('Anvil_Hit3_v3_rr1_Mid',HE,-11,0,2.,al='on',p=1.2,fo=.8); s.g('cymbal_crash1_ff2',HE,-10,0,3,al='on',fo=1.4); brillo(s,HE+.05,'D6 F#6 A6 D7',-10,.05); P(s,boom(1.,55,.2,.6),HE,-6)
        for k in range(3): s.g(202230,BA+k*.16,-9,p=.9+.12*k,pan=(k-1)*.6); s.g(397548,BA+k*.16+.03,-10,pan=(k-1)*.6)
        for k in range(5): s.g(397548,NA+k*.09,-12,p=1.05+.05*k,pan=-.4+.2*k)
        s.g(470710,LV+.3,-6,.35,.8); fuegos(s,LV+1.05,-9,.4,3)
    def v(s,t):
        for d,g,p,z in ((0,-3,-.4,1),(.38,-6,.5,2),(.85,-5,0,4),(1.45,-8,-.5,5),(1.95,-9,.5,6)): fuegos(s,t+d,g,p,z)
    return f,v,'abierto',.26
def futbol():
    TE,KI,GO,PA,CU,CR,NA,LV=1.2,4.15,5.8,7.05,9.75,10.7,11.65,12.85
    def f(s,L):
        x=X(4.2); P(s,grada(4.2,0,1),0,-17,a=.8,r=.1)
        for k in range(6): s.g(86114,.12+k*.16,-12,.1*k,.1*k+.3,p=1.5+.05*k,al='on')
        s.g(197179,TE,-1,.5,2.2,p=1.1,fo=.4); s.g(397548,TE,-5,p=.8); P(s,pasa(.8,1400,.35),TE-.1,-9); P(s,silbato(.22),2.0,-11,.2,1.4); P(s,silbato(.5),2.3,-10,.2,1.4)
        for k,t in enumerate((3.05,3.32,3.57,3.8)): s.g(683031,t,-13+k,p=.62,lp=500)
        s.duck(KI,-9,.45,.02,.25); s.g(683031,KI,3,p=.85); P(s,boom(1.,62,.16,1.6),KI,1); s.g('EthnicLargeMallet_hit_ff_1',KI,-3,0,1.4,al='on',p=1.1,fo=.5); s.g(397548,KI,-4,p=.7); P(s,pasa(1.5,1300,.9),KI+.12,-4)
        P(s,grada(7.5,1.,2),GO-.12,1,0,.8,.25,3.2); P(s,grada(L-GO-5,0,7),GO+5,-14,0,.8,2.5,.5); s.g(172304,GO,-3,.5,1.5,p=1.35,al='on',hp=900,fo=.4); P(s,filt(pasa(.55,3800,.1),1500),GO,-5); P(s,boom(1.6,48,.3),GO,-1)
        for k in range(6): s.g(392624,PA+k*.11,-8,p=.8+.07*k,pan=(-1)**k*.6)
        P(s,crepita(2.,60,8),PA,-15); s.g('gong_scrape_1',CU-1.,-16,0,1.,al='on'); s.g('Anvil_Hit1_v3_rr1_Mid',CU,-12,0,2.4,al='on',p=.9,fo=1.2); brillo(s,CU+.05,'C6 E6 G6 C7 E7',-10,.055); s.g(683031,CU,-6,p=.8); s.g(471097,CR-.05,-11,1.6,2.6,p=1.3); s.g(470710,CR+.02,-6,.35,.8)
        for k in range(5): s.g(470710,NA+k*.1,-5,.38,.7,p=1.1+.05*k,pan=-.4+.2*k)
        s.g(471097,LV-.02,-6,1.6,2.4,p=1.2); nivel(s,LV,3); s.g('cymbal_crash1_ff2',LV+1.05,-14,0,2,al='on',fo=1)
    def v(s,t): s.g(392624,t,-4,p=.7,pan=-.6); s.g(392624,t+.05,-4,p=.75,pan=.6); s.g(416080,t,-8,0,1.,al='on'); P(s,grada(4.6,1.,31),t-.15,-3,0,.8,.3,2.6); P(s,crepita(1.8,60,9),t+.1,-16); s.g('cymbal_crash1_ff2',t,-13,0,3,al='on',fo=1.5)
    return f,v,'abierto',.26
def neon_():
    AR,HO,NA,LV=5.,5.7,7.7,9.7
    def f(s,L):
        P(s,lluvia(6,1),0,-15,a=.3,r=1.); P(s,lluvia(L-5,2),5,-22,a=1.,r=.4)
        x=X(5.6); f=cur(x,(0,62),(1.2,84),(2.6,78),(4.2,112),(5.,70),(5.6,38)); y=sum((2*((np.cumsum(f*q)/SR)%1)-1) for q in (1,1.007,2.01,2.99))/4; P(s,(filt(y,50,1400)+banda(filt(N(len(x),1)[:,0]),700,2400)*.5)*cur(x,(0,.25),(1,.8),(4.8,1),(5.6,0)),0,-5,a=.3)
        for t,p,c in ((.75,-.8,900),(1.55,.8,1200),(2.35,-.7,1000),(3.05,.8,1500),(3.75,-.6,1200),(4.35,.7,1700)): z=pasa(.75,c,.45); P(s,z,t-.34,-6,p)
        x=X(.9); P(s,filt(np.sin(2*np.pi*np.cumsum(900*np.exp(-x*2.6)+60)/SR),80)*np.exp(-x/.5)+pasa(.9,1500,.2)[:,0]*.6,AR-.5,-5); s.g(416080,AR+.1,-8,0,1.6,al='on',p=.9,fo=.7)
        P(s,neon(2.4,100),HO-.2,-15,a=.05,r=1.4)
        for k,t in enumerate((HO-.2,HO-.12,HO-.02,HO+.09,HO+.2)): P(s,chispa(.09),t,-9+k,(-1)**k*.4)
        P(s,pasa(1.1,2600,.7),HO-.1,-8); brillo(s,HO+.8,'F6 A#6 C7 F7',-14,.05)
        for k in range(8): P(s,chispa(.07),NA-.05+k*.085,-10,(-1)**k*.6); P(s,neon(.16,120),NA-.05+k*.085,-17,(-1)**k*.5)
        P(s,neon(L-NA-.6,100),NA+.6,-33,a=.4,r=.3); nivel(s,LV,-2,1.05,(65,68,70,72,75,77,80,82,84)); s.g(202230,LV+.3,-9,p=.7); s.g(840628,3.4,-17,.6,3.6,al='on',lp=1200,fo=1.5,send=1.6)
    def v(s,t):
        for k in range(7): P(s,chispa(.06+.02*(k%3)),t-.08+k*.075,-7-(k%2)*3,(-1)**k*.5)
        x=X(.5); P(s,np.sign(np.sin(2*np.pi*np.cumsum(np.repeat(R.uniform(180,2400,14),len(x)//14+1)[:len(x)])/SR)),t,-15,0,.6); P(s,boom(1.4,46,.3),t,-5); P(s,pasa(.7,2400,.8),t+.3,-13)
    return f,v,'cristal',.2
def faraon():
    AR,TO,BR,HA,MA,EY,OP,WI,NA,LV=1.7,2.02,2.8,3.5,4.3,5.45,6.4,6.7,7.9,9.7
    def f(s,L):
        s.g(186374,.0,-10,1.1,1.9,al='on',p=.8); P(s,crepita(3.,60,2),0,-19); P(s,filt(viento(3.,120,420,6),None,1500),0,-13,a=.3,r=.4)
        for k,t in enumerate((.45,.78,1.1,1.42,AR)): s.g(558254,t,-8+k*.6,0,.8,p=.8+.04*(k%2),pan=(-1)**k*.5,al='on'); s.g(683031,t,-10,p=.62)
        s.g(558254,TO,-2,p=.62); s.n_('bell','C#4',TO,1.4,-14); s.g(843339,TO+.25,-9,1.6,2.6,al='on',p=.9); s.g(554148,TO+.45,-10,8.2,9.6,al='on',fi=.2)
        P(s,boom(2.8,40,.7,1.6),BR,2); s.g(843339,BR,2,1.6,3.); s.g(554148,BR+.04,-1,.3,4.,fo=1.6); s.g(675740,BR+.05,-6,2.7,5.4,al='on',fo=1.4)
        P(s,filt(N(int(4.4*SR)),2600,9000)*cur(X(4.4),(0,0),(.6,1),(3,.5),(4.4,0))[:,None],HA,-20); 
        r=np.random.default_rng(4)
        for k in range(34): t=MA-.45+1.25*r.random()**.8; s.g(402450,t,-13+r.uniform(-3,2),(q:=r.uniform(0,2.)),q+.12,p=r.uniform(1.5,2.4),pan=r.uniform(-.9,.9),hp=1200)
        s.g(402450,MA-.3,-9,0,1.7,p=.75,al='on',fi=.3,fo=.5); s.g('gong_scrape_1',EY-.55,-11,0,1.6,al='on',fi=.1,fo=.5); s.g('gong_hit_p_2',EY,-4,0,3,al='on',fo=1.2); libre(s,'vibe','C#5',EY,2,-14,fi=.1); s.g('susp_FX_scrape_1',EY,-16,0,1.6,al='on',fo=.6)
        s.g(558254,OP-.02,-2,p=.55); s.g(558254,OP+.3,-5,p=.6); s.g(340598,OP,-9,.0,1.6,p=.6,fo=.5); P(s,pasa(1.,1000,.35),WI-.2,-3); s.g(362405,WI,-2,0,1.6,p=.8,al='on'); s.g('gong_hit_ff',WI,-6,0,5,al='on',fo=2.4); s.g('BellTree_Stroke_1_Mid',WI+.05,-15,0,3,al='on',fo=1)
        for k in range(6): s.g('Anvil_Hit2_v3_rr1_Mid',NA+k*.08,-19+k*.5,0,.7,p=1.5+.06*k,al='on',pan=-.4+.16*k,fo=.4); s.g(558254,NA+k*.08,-15,0,.3,p=1.3,al='on')
        s.g(558254,LV,-6,p=.8); s.g('EthnicLargeMallet_hit_ff_2',LV+.3,-4,0,2,al='on',fo=.8); s.n_('bell','C#4',LV+.3,2,-13)
    def v(s,t): s.g('gong_roll_medium_f',t-1.3,-12,0,1.4,al='on',fi=1.,fo=.1); s.g('gong_hit_ff',t,-6,0,5,al='on',fo=2.5); P(s,boom(2,42,.5),t,-4); s.g(402450,t+.1,-9,0,1.8,p=.85,al='on',fo=.8); s.g(362405,t+.05,-8,0,1.4,p=.9,al='on'); s.g('BellTree_Stroke_1_Mid',t+.05,-18,0,2.6,al='on',fo=1)
    return f,v,'templo',.36
def drift():
    PO,GO,DR,SU,ST,NA,LV=.72,1.6,3.3,5.35,6.25,7.8,9.6
    def f(s,L):
        P(s,motor(2.,((0,900),(1.05,950),(1.2,3600),(1.35,2100),(1.5,4600),(1.6,3000),(2,4200)),.7),0,-6,a=.12,r=.25); s.g(212941,PO-.12,-7,.25,.75,p=1.7,al='on'); s.g(470710,PO+.22,-8,.35,.7,p=1.3); s.g(202230,PO+.24,-13,p=.7)
        P(s,motor(5.6,((0,3800),(.75,6900),(.78,4400),(1.65,7200),(1.7,5300),(2.4,6800),(3.2,6100),(3.9,7000),(4.65,4200),(5.6,1100)),1.),GO,-3,a=.02,r=.8); P(s,pasa(.9,1000,.3),GO-.1,-4); s.g(416080,GO+.76,-11,0,.6,al='on',p=1.5); s.g(416080,GO+1.67,-9,0,.8,al='on',p=1.4)
        P(s,chirrido(3.05),DR-.05,-4,0,1.1,.12,.5); P(s,chirrido(.45,9),GO,-10,0,1,.02,.2); P(s,pasa(1.3,800,.6),DR-.2,-8); P(s,pasa(1.6,900,.4),DR+1.4,-9,.4); P(s,chirrido(.5,12),ST-.35,-6,0,1.,.03,.2); s.g(416080,ST+.1,-9,0,1.6,al='on',fo=.6)
        P(s,pasa(1.4,1500,.6),SU+.1,-10); brillo(s,SU+.95,'F#6 A6 C#7 F#7',-12,.06)
        for k in range(5): s.g(470710,NA+k*.08,-5,.38,.7,p=1.2+.06*k,pan=-.4+.2*k)
        P(s,pasa(.6,1600,.6),NA-.35,-9); s.g(558254,LV,-9,p=1.2); s.g(340598,LV+.3,-7,0,.8,p=1.3,fo=.3); s.g(470710,LV+.3,-3,.35,1.); P(s,motor(L-8.2,((0,950),(L-8,950)),.15,8),8.2,-24,a=1.2,r=.4)
    def v(s,t): P(s,motor(2.,((0,1000),(.35,5200),(.5,3300),(.8,6600),(1.3,3000),(2.,1000)),.9,14),t-.1,-6,a=.05,r=.6); s.g(416080,t+.82,-11,0,.8,al='on',p=1.4); P(s,chirrido(.7,15),t+.2,-12,.2,1,.05,.4); P(s,pasa(.9,1200,.4),t+1.3,-13)
    return f,v,'abierto',.2
def garra():
    CO,ZO,D1,G1,SL,D2,G2,FA,OP,NA,LV=.75,1.15,2.35,2.85,3.35,4.1,4.55,5.35,6.35,7.9,9.7
    def f(s,L):
        def baja(t,d,g=-8): x=X(d); P(s,filt(motor(d,((0,2600),(d*.3,3300),(d,3000)),.5,17),260,3800)*.6+filt(np.sin(2*np.pi*np.cumsum(cur(x,(0,420),(d,360)))/SR),200),t,g,a=.02,r=.03); s.g(212941,t,g-3,3.2,3.2+d,p=1.5,al='on')
        s.g(818514,CO-.05,-3,.85,2.,al='on',fo=.3); s.g(552635,CO+.18,-8,.4,.8,p=1.7); s.g(684168,CO+.25,-14,0,.6,al='on',p=1.3); brillo(s,CO+.32,'C6 G6 C7',-10,.08); baja(ZO,.9,-13); s.g(202230,ZO+.95,-9,p=.8)
        baja(D1,.48); s.g(340598,G1,-5,0,.45,p=1.5); s.g(552635,G1+.02,-6,.4,.9,p=1.4); baja(G1+.18,.34,-10); x=X(.62); P(s,np.sin(2*np.pi*np.cumsum(1350*np.exp(-x*1.7)*(1+.02*np.sin(2*np.pi*7*x)))/SR),SL,-9); s.g(683031,SL+.62,-7,p=1.3); libre(s,'tpt','A3',SL+.72,.12,-12,fo=.06,lp=1400); 
        baja(D2,.42); s.g(340598,G2,-3,0,.5,p=1.35); s.g(552635,G2+.02,-4,.4,.9,p=1.3); baja(G2+.2,.5,-10); s.run('harp',G2+.15,'G3 C4 E4 G4 C5 E5 G5',.09,-10,4,dur=.7)
        x=X(.4); P(s,np.sin(2*np.pi*np.cumsum(1100*np.exp(-x*3.2))/SR),FA-.05,-13)
        for k in range(6): s.g(683031,FA+.28+.13*k-.008*k*k,-5-k*1.7,p=1.2+.08*k,pan=(-1)**k*.2)
        s.g(814881,FA+.6,-16,2.,2.5,p=1.9); P(s,pasa(.6,2000,.9),OP-.55,-8); s.g(392624,OP,1,p=.9); s.g(202230,OP,-2,p=.8); brillo(s,OP+.04,'C6 E6 G6 C7 E7 G7',-7,.045); s.g('BellTree_Stroke_10_Mid',OP+.05,-14,0,2.4,al='on',fo=1); P(s,crepita(1.4,40,5),OP,-17)
        for k in range(7): s.g(202230,NA+k*.07,-8,p=.8+.09*k,pan=-.5+.16*k)
        nivel(s,LV,1); s.g(202230,LV+.3,-6,p=.8)
    def v(s,t):
        s.g(392624,t,-4,p=.95); s.g(684168,t+.08,-6,0,1.7,al='on',p=1.1); s.g(684168,t+.45,-10,0,1.7,al='on',p=1.3,pan=.4); brillo(s,t+.05,'C6 E6 G6 C7 E7 G7',-10,.06); s.g(202230,t+1.05,-8,p=1.1)
    return f,v,'sala',.24
TODAS=dict(cuervos=cuervos,otaku=otaku,rosa=rosa,bano=bano,pirata=pirata,pixel=pixel,agujero=agujero,muertos=muertos,futbol=futbol,neon=neon_,faraon=faraon,drift=drift,garra=garra)
def hace(id):
    e=S[id]; L=e['at']+e['song']+1.4; f,v,sala,mojado=TODAS[id](); s=Mix(L,sala,mojado); f(s,L)
    for k in range(int(round(e['song']/e['ev']))+1): v(s,e['at']+k*e['ev'])
    return s.out(.02)
