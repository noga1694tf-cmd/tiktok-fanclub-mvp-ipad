# Reloj de cada escena para la música: A golpe, at momento fuerte, every, song
from arma13 import E
def z(A,at,b,n,V,**k): bpm=60/b; return dict(A=A,at=at,bpm=bpm,ev=n*b,song=n*b*V,**k)
S={k:dict(v) for k,v in E.items()}
b=(12.4-5.55)/16; S['pixel']=z(5.55,12.4,b,16,2)
b=1/2.28; S['muertos']=z(12.98-18*b,12.98,b,18,2)
b=.46875; S['rosa']=z(12.5-18.5*b,12.5,b,32,1)
if __name__=='__main__':
    for k,v in S.items(): print(f"{k:8s} A {v['A']:.3f} at {v['at']:.4f} every {v['ev']:.4f} song {v['song']:.4f}")
