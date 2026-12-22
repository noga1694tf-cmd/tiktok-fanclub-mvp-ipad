# Banda sonora de cada escena, con los mismos tiempos que public/scenes/designs/*.js
from mesa import *
def fenix():
    s=Mix(14.5,'cueva',.3); E,O,H,N=1.35,3.15,4.25,5.9
    s.g(385098,0,-7,2,16.4,fi=.5,fo=5,al=0,lp=2600,send=.3); s.g(385098,0,-3,20,21.6,p=.7,fi=.7,fo=.3,al=0,lp=500)
    s.g(563138,O-.3,-21,0,9,fi=1.2,fo=4,al=0,hp=250,lp=7000,send=.2)
    s.n_('vc','D2',0,1.3,-6,swell=1.25,fo=.2); s.n_('tuba','D2',.05,1.2,-8,swell=1.2,fo=.25)
    s.g('Timpani3_Roll_v5_rr1_Sum',0,-3,0,1.45,p=.94,fi=1.2,fo=.12,al=0)
    # Erupción
    s.golpe(E)
    s.g(721072,E,9,.7,6,fo=2.5); s.g(675740,E+.55,3,3.4,7.2,p=.85,fo=1.2,lp=6000); s.g('BDrumNew_hit_v7_rr1_Sum',E,11,al='on'); s.g(554148,E+.12,-3,4,7,pan=.3,p=.8,fo=1); s.g(554148,E+.5,-7,8,10.6,pan=-.35,fo=1); s.g('susCymb1_hit_fff1',E,-3,0,5,fo=3)
    s.ch(E,1.5,[('tbn','D2 A2',0),('tuba','D2',1),('horn','D3 A3',-1)],0,fo=1.1)
    # Sube batiendo las alas
    for i,(t,d,p) in enumerate(((1.86,-2,.72),(2.3,0,.76),(2.72,2,.8))): s.g(362405,t,d,1.15,1.75,p=p,al='pk',pan=(-.3,.3,0)[i],fo=.2); s.g(651753,t,-9+d,1.5,2.3,p=.7,pan=(.3,-.3,0)[i],fi=.1,fo=.3)
    s.g(244926,2.55,-2,.1,3.4,p=.9,fi=.25,fo=1.2,al='on',lp=7000); s.n_('trem','D5',1.95,1.1,-9,swell=1.1); s.n_('trem','A5',1.95,1.1,-10,swell=1.1)
    s.g('susCymb1_cresc_1.5s',O,-4,0,2.6,fo=1.2)
    # Abre las alas y grita
    s.golpe(O,-9)
    s.g(381200,O+.02,8,.36,2.05,p=.86,al='on',hp=500,fo=.4,send=1.6); s.g(563685,O+.1,-1,.3,3.4,p=1.0,al='on',hp=700,fo=1.5,send=1.4); s.g(558826,O+.12,2,.3,3.2,p=.85,fo=1); s.g(362405,O+.08,7,4.1,4.75,p=.62,fo=.25); s.g('BDrumNew_hit_v7_rr2_Sum',O+.03,8,al='on')
    s.ch(O+.03,1.05,[('horn','D4 F4 A4',2),('tbn','D3 A3',1),('tuba','D2',1),('vc','D3',-1),('vln','D5 A5',-2)],0,fo=.6)
    # Corazón de rubí
    s.run('harp',H-.32,'D4 F#4 A4 D5 F#5 A5 D6',.05,-4,3); s.g('BellTree_Stroke_1_Mid',H+.25,-8,.2,4,fo=2); s.n_('glock','D7',H+.32,3,-6); s.n_('glock','A6',H+.5,3,-9); s.g(177242,H+.05,-4,1.1,5,fo=2,lp=900)
    s.ch(H+.05,1.45,[('vln','D5 F#5 A5',0),('vc','D3 A3',0),('horn','F#4',-4)],-3,fi=.12,fo=.6)
    for t in (5.42,5.62): s.g(683031,t,-7,.1,.6,p=.7,lp=400)
    # Letras de lava que caen
    for i in range(7): s.g((554148,843339,429402)[i%2],N+.27+i*.11,1+i*.3,*((4,4.5) if i%2==0 else (3.18,3.6)),p=.72+.05*(i%3),pan=-.5+i/6,al='on',fo=.2); s.g('EthnicLargeMallet_hit_mf_1',N+.27+i*.11,1+i*.8,al='on',p=.9+.04*(i%2))
    s.g('Timpani3_Roll_v5_rr1_Sum',N+.2,-4,.2,1.4,p=1.0,fi=.9,fo=.15,al=0)
    F=N+1.3; s.golpe(F,-8)
    s.g('BDrumNew_hit_v7_rr1_Sum',F,10,al='on'); s.g('cymbal_crash1_ff2',F,0,0,7,fo=4,al='on'); s.g(244926,F-.1,-3,.1,3.4,fo=1.4,al='on')
    s.ch(F,3.0,[('tpt','D5 A5',0),('tpt','F#5',-1),('horn','D4 F#4 A4',1),('tbn','D3 A3',1),('tuba','D2',1),('vln','D6 F#6',-3),('vc','D2 A2',0)],1,fo=2.2); s.n_('bell','D5',F,5,-7,fo=2); s.g(381200,F+1.9,-14,.36,2.05,p=.8,al='on',hp=500,fo=.4,send=2.5,pan=.5)
    # Aleteos: uno por cada golpe de ala de la animación
    for i,(t,d) in enumerate(((4.28,3),(6.0,-3),(8.27,-5),(10.8,-9))): s.g(362405,t-.1,d,*((1.1,1.75) if i%2==0 else (4.05,4.75)),p=.72,al='pk',fo=.25,pan=-.35); s.g(362405,t-.08,d-1,*((4.05,4.75) if i%2==0 else (1.1,1.75)),p=.76,al='pk',fo=.25,pan=.35); s.g(651753,t-.35,d-6,1.5,3.0,p=.7,fi=.2,fo=.6,al=0,lp=2500)
    return s
def leon():
    s=Mix(14.5,'templo',.3); W,B,P,N=1.6,3.5,4.6,5.7
    s.g('gong_hit_p_2',.15,-6,0,8,al='on',fo=3); s.ch(0,3.2,[('vc','C2 G2',0)],-8,swell=2.8,fo=.3); s.g(385098,0,-15,25,29,p=.6,fi=.8,fo=1,al=0,lp=300)
    s.g('susCymb1_bow_17',W-.4,-13,.5,4,fi=.5,fo=1.2,al=0); s.n_('glass','D#5',W-.2,1.9,-13,swell=1.2,fo=.4); s.n_('glass','G5',W,1.7,-14,swell=1.2,fo=.4); s.run('harp',W,'C4 Eb4 G4 C5 Eb5 G5',.13,-9,2)
    for t,d,a,p in ((2.05,-8,(3.18,3.6),.8),(2.5,-6,(0.05,.35),.75),(2.85,-4,(6.15,6.7),.8),(3.12,-2,(3.18,3.6),.66),(3.32,0,(6.15,6.7),.6)): s.g(843339,t,d,*a,p=p,pan=(.4,-.4)[int(t*10)%2],al='on',fo=.12)
    s.g(558254,2.2,-7,p=.6,fi=.1,fo=.3,al='on',lp=2500); s.g(558254,2.95,-4,p=.5,fi=.1,fo=.3,al='on',lp=2500,pan=-.2)
    s.g('Timpani1_Roll_v5_rr1_Sum',2.0,-3,.3,1.85,p=1.0,fi=1.3,fo=.1,al=0); s.g('susp_hit_softmall_roll2_cresc',B-.05,-4,1.6,4.2,fo=.2)
    # Rompe la piedra y ruge
    s.golpe(B,-15)
    s.g(554148,B,6,0,2.9,p=.78,al='on',fo=1); s.g(554148,B+.2,-3,8,10.6,p=.9,pan=.4,al='on',fo=1); s.g('BDrumNew_hit_v7_rr1_Sum',B,11,al='on'); s.g('gong_hit_ff',B,-1,0,8,al='on',fo=5)
    s.g(69572,B+.02,12,14.6,15.25,p=.72,al=0,fi=.02,fo=.2,send=1.5); s.g(69572,B-.2,9,8.45,9.75,p=.88,al=0,fi=.05,fo=.15,send=1.5); s.g(571288,B+.02,8,0,1.2,p=.72,al='on',fo=.3); s.g(546516,B+.05,4,.35,3.6,p=.8,al='on',fo=1,lp=1800)
    s.ch(B,1.0,[('tbn','C2 G2',0),('tuba','C2',1),('horn','C3 G3 C4',0)],-1,fo=.5)
    # El escudo
    s.g('Anvil_Hit1_v3_rr1_Mid',P,4,al='on',p=.62,send=1.6); s.g('Anvil_Hit2_v3_rr1_Mid',P+.01,-5,al='on',p=.5); s.g(814881,P,3,1.2,3,p=1.1,fo=1,al='on',hp=80); s.g('gong_scrape_1',P-.3,-12,0,1.6,fo=.8,al=0)
    s.ch(P,1.0,[('horn','Eb4 G4',0),('tbn','C3',0),('vc','C3 G3',0)],-4,fo=.5); s.run('harp',P+.25,'G4 C5 Eb5 G5 C6',.06,-8,2)
    # Losa con el nombre
    s.g(558254,N,3,p=.55,fi=.08,fo=.2,al='on',lp=3500,pan=-.2); s.g(558254,N+.32,4,p=.5,fi=.05,fo=.2,al='on',lp=3500,pan=.2); s.g('Timpani3_Roll_v5_rr1_Sum',N,-3,.2,1.1,p=1.12,fi=.6,fo=.1,al=0)
    s.g('BDrumNew_hit_v7_rr2_Sum',N+.8,9,al='on'); s.g(340598,N+.8,-6,1.1,1.9,p=.6,al='on',fo=.4,lp=3000)
    # Fanfarria real de metales
    F=N+.85
    s.ch(F,.26,[('tpt','G4 C5',0),('tbn','C3 G3',0)],0,fo=.12); s.ch(F+.3,.16,[('tpt','G4 C5',0),('tbn','C3 G3',0)],0,fo=.1); s.ch(F+.48,.2,[('tpt','C5 Eb5',0),('tbn','C3 G3',0)],0,fo=.1)
    F+=.72; s.g('cymbal_crash1_ff2',F,-3,0,7,fo=4,al='on'); s.g('BDrumNew_hit_v7_rr1_Sum',F,9,al='on'); s.g('Timpani1_Roll_v5_rr1_Sum',F,-4,0,2.8,fo=1.8,al=0)
    s.ch(F,2.6,[('tpt','G5 C6',-1),('tpt','E5',0),('horn','C4 E4 G4',1),('tbn','C3 G3',1),('tuba','C2',1),('vc','C2 G2',0),('vln','E6',-5)],1,fo=2.4); s.n_('bell','C5',F,5,-7,fo=2)
    s.g(488348,8.3,-8,33.6,35.6,p=.9,fi=.3,fo=1,al=0,hp=90,lp=1500,send=1.5)
    return s
def dragon():
    s=Mix(14.5,'abierto',.34); P,C,R,N=1.0,4.75,5.5,5.95
    s.g('gong_hit_p_2',.12,-4,0,10,p=.9,al='on',fo=4); s.g(558826,0,-16,1.4,4,p=.4,fi=1,fo=2,al=0,lp=900); s.g('OceanDrum_Sus_2_Mid',0,-20,2,9,fi=1.5,fo=3,al=0,lp=1800)
    s.run('harp',P-.25,'A4 C5 D5 E5 G5 A5 C6',.075,-6,2); s.n_('glass','E5',P,3,-14,swell=.8,fo=1); s.g('HB_1',P+.05,-9,al='on',send=2)
    s.g(546516,1.55,-7,.35,3.6,p=.72,al='on',fo=1.3,lp=1400,send=3)
    # Tambores mientras vuela
    T=[(1.9,0),(2.2,-4),(2.5,0),(2.65,-5),(2.8,-3),(3.1,0),(3.25,-5),(3.4,-2),(3.55,-5),(3.7,0),(3.85,-3),(4.0,-1),(4.15,-3),(4.25,-1),(4.35,-1),(4.45,0),(4.55,1),(4.64,2)]
    for i,(t,d) in enumerate(T if s.guia is None else T[-5:]): s.g(('EthnicLargeMallet_hit_ff_1','EthnicLargeMallet_hit_f_1','EthnicLargeMallet_hit_ff_2')[i%3],t,2+d+t*.8,al='on',p=(.8,1.02,.9)[i%3],pan=(-.35,.35,.1)[i%3])
    for t,a,b,n,p,d,q in ((2.62,.2,3,558826,.95,0,-.5),(3.42,0,2.2,523978,1.1,1,.5),(4.3,.2,2.4,558826,1.2,-3,-.2)): s.g(n,t,d,a,b,p=p,pan=q,fo=.8)
    s.g(571288,2.66,6,.35,1.2,p=.62,al='on',fo=.3,send=1.6,pan=-.4); s.g(344903,2.7,-6,1,2.1,p=.8,al='on',fo=.3,pan=-.4)
    s.ch(1.9,2.7,[('vc','A2 E3',0)],-7,swell=2.6,fo=.15); s.ch(3.3,1.35,[('trem','A4 E5',0)],-8,swell=1.3,fo=.1)
    # Se enrosca en la perla
    s.golpe(C)
    s.g('gong_hit_ff',C,3,0,9,al='on',fo=5,p=.94); s.g('BDrumNew_hit_v7_rr1_Sum',C,10,al='on'); s.g('EthnicLargeMallet_hit_ff_1',C,9,al='on',p=.7); s.g(558254,C-.15,-5,p=.6,fi=.1,fo=.3,al='on',lp=2500)
    s.g('BellTree_Stroke_4_Mid',C+.35,-11,.1,3.5,fo=2)
    # Toma aire... y ruge con fuego
    s.g(416080,R-.62,-6,0,.62,rev=True,p=.8,fi=.3,fo=.05,al=0,hp=200,lp=3500)
    s.golpe(R,-12,a=.08)
    s.g(546391,R,10,.45,2.3,p=.92,al='on',fo=.6,send=1.4); s.g(571288,R,9,0,1.2,p=.6,al='on',fo=.3); s.g(69572,R+.02,7,12.15,12.85,p=.58,al=0,fi=.02,fo=.3); s.g(244926,R+.05,4,.1,3.4,al='on',fo=1.5,pan=.35); s.g(33943,R+.05,0,3.0,4.8,al='on',fi=.05,fo=.8,pan=.3,hp=60,lp=6500); s.g('BDrumNew_hit_v7_rr2_Sum',R,8,al='on')
    s.ch(R,1.2,[('tbn','A2 E3',0),('tuba','A1',1),('horn','A3 E4',0)],-1,fo=.6)
    for i in range(6): s.g(554148,N+.1+i*.12,-14,4+i*.2,4.3+i*.2,p=1.5,pan=-.5+i*.2,al='on',fo=.15,hp=900)
    F=N+1.12; s.run('harp',F-.42,'A3 C4 D4 E4 G4 A4 C5 D5 E5 G5 A5',.04,-3,3); s.g('gong_hit_ff',F,-3,0,7,al='on',fo=5); s.g('BDrumNew_hit_v7_rr1_Sum',F,9,al='on'); s.g('EthnicLargeMallet_hit_ff_2',F,8,al='on',p=.75); s.g('cymbal_crash1_ff2',F,-7,0,6,al='on',fo=4)
    s.ch(F,3,[('horn','A3 C4 E4',1),('tbn','A2 E3',0),('tuba','A1',1),('tpt','A4 E5',-1),('vln','A5 E6',-3),('vc','A2 E3',0)],0,fo=2.2); s.n_('bell','A5',F,4,-10,fo=2); s.run('glock',F+.3,'E7 A7 C8',.14,-14,1)
    s.g(571288,9.15,-9,.35,1.2,p=.58,al='on',fo=.4,lp=1500,send=1.6)
    return s
def mariposa():
    s=Mix(14,'cristal',.32); H,P,N=3.0,4.3,5.7
    s.g(561009,0,-15,0,2.05,fi=.2,fo=.3,al=0,hp=300,pan=-.4); s.g(561009,1.2,-11,0,2.05,fi=.2,fo=.2,al=0,hp=300,pan=.4,p=1.15); s.g(651753,1.5,-12,.9,3.3,p=1.5,fi=.6,fo=.2,al=0,hp=250)
    s.g('windchimes_random',.05,-13,1,5,fi=.3,fo=2,al=0); s.run('harp',.25,'F4 A4 C5 E5 G5 C5 E5 G5 A5 C6',.17,-7,2); s.ch(.1,2.8,[('vc','F2 C3',0),('vln','A4',-3)],-6,swell=2.7,fo=.2,dec=9)
    s.g('windchimes_asc1',H-1.35,-8,0,2.4,al=0,fo=.6); s.g('susCymb1_cresc_1.5s',H,-7,0,3,fo=1.5)
    # Nacen las alas de vitral
    s.golpe(H,-9,a=.12); s.g('BellTree_Stroke_10_Mid',H+.1,2,.2,5,fo=2); s.g('BDrumNew_hit_v5_rr1_Sum',H,4,al='on'); s.g(651753,H+.12,-1,1.5,3.6,p=.8,fo=.8); s.g(362405,H+.05,0,1.15,1.75,p=.9,fo=.25); s.g(362405,H+.55,-4,4.1,4.75,p=1,fo=.25,pan=.3)
    s.ch(H,1.4,[('vln','A4 C5 E5 G5',3),('vc','F2 C3',3),('horn','A3 C4',0),('harp','F2 C3 F4 A4',3)],-1,fi=.06,fo=.9); s.n_('glock','E7',H+.12,3,-8); s.n_('glock','G7',H+.28,3,-10)
    # El retrato florece
    s.run('harp',P-.42,'C4 D4 E4 G4 A4 C5 D5 E5 G5 A5 C6',.042,-3,3); s.g('windchimes_desc1',P+.1,-9,1.6,5,al=0,fo=2); s.n_('glock','C7',P+.05,3,-5); s.n_('glock','G6',P+.24,3,-8); s.ch(P,1.4,[('vln','D5 G5 B5',2),('vc','G2 D3',2)],-2,fi=.1,fo=.8)
    # Nombre: una nota por letra
    for i,q in enumerate('C6 D6 E6 G6 A6 G6 C7'.split()): s.n_('glock',q,N+i*.11,2.4,-6,pan=-.5+i/6); s.n_('harp',M(q)-12,N+i*.11,2,-6,pan=-.5+i/6)
    s.g(561009,N,-10,0,2,p=1.2,hp=300,fi=.1,fo=.5,al=0)
    F=N+1.02; s.ch(F,3,[('vln','C5 E5 A5',3),('horn','F4 A4 C5',2),('vc','F2 C3',3),('tpt','F5',-4),('tuba','F2',-3)],0,fi=.05,fo=2.2); s.run('harp',F-.2,'F3 A3 C4 F4 A4 C5 F5 A5',.035,-2,2); s.g('BDrumNew_hit_v5_rr1_Sum',F,4,al='on'); s.g('BellTree_Stroke_1_Mid',F+.6,-6,.2,4.3,fo=2); s.n_('bell','F5',F,4,-11,fo=2); s.g('susCymb1_cresc_1.5s',F,-9,0,4,fo=2)
    s.run('harp',9.0,'C5 E5 A5 G5 E5 C6',.24,-11,-2)
    return s
def hielo():
    s=Mix(14.5,'cristal',.36); Me,H,T,N=3.0,3.2,4.5,5.7
    s.g(558826,0,-13,1.2,4,p=.35,fi=1.2,fo=3,al=0,lp=1100,pan=-.2); s.n_('glass','E5',.1,3,-11,fi=1.2,fo=1); s.n_('glass','B5',.8,2.4,-13,fi=1,fo=1); s.n_('vibe','E4',.2,3.2,-9,fi=.6,fo=.8)
    s.g(119937,.3,-15,2.9,6.2,p=.8,fi=.5,fo=.8,al=0,lp=3500); s.g(223697,1.0,-4,1.35,2.4,al=0,hp=400,fi=.08,fo=.35,send=2.6,pan=-.45); s.g(223697,1.95,-6,4.0,4.75,p=1.06,al=0,hp=400,fi=.08,fo=.3,send=2.6,pan=.45)
    # Los cisnes se tocan
    s.golpe(Me,-8); s.g('HB_1',Me,1,al='on',send=2); s.n_('bell','B5',Me,3,-3); s.n_('glock','E7',Me+.03,3,-5); s.g(651753,Me+.25,-6,1.4,3.4,p=.75,fo=.7,hp=120)
    # Crece el corazón de hielo
    s.g(685253,H,2,.05,3.1,al=0,fi=.02,fo=.5,hp=90); s.g(452645,H,-2,.3,2.2,fi=.05,fo=.5,al=0,hp=700)
    for i,(a,b) in enumerate(((.45,.65),(1.3,1.5),(2.55,2.85),(4.0,4.25),(4.55,4.75),(4.85,5.1))): s.g(342546,H+.06+i*.13,2-i*.4,a,b,al='pk',pan=(-1)**i*.45,fo=.08,send=1.4)
    s.g('BDrumNew_hit_v5_rr1_Sum',H,5,al='on',p=.85); s.ch(H+.05,1.3,[('vc','E2 B2',2),('vln','B4 E5 G5',2),('horn','E4',0)],-1,fi=.1,fo=.6)
    # Deshielo: aparece la foto
    s.g(119937,T-.1,-7,4.6,6.3,p=1.1,fi=.2,fo=.5,al=0,hp=250); s.run('harp',T-.2,'G4 B4 D5 F#5 B5 D6',.07,-3,2); s.n_('vibe','D5',T-.5,1.9,-6,fi=.3,fo=.7); s.ch(T,1.3,[('vln','D5 G5 B5',2),('vc','G2 D3',2)],-3,fi=.15,fo=.7)
    for i,q in enumerate('E6 G6 B6 D7 B6 E7 G7'.split()): s.n_('glock',q,N+i*.06,2.4,-5-.3*i,pan=-.5+i/6); s.g(342546,N+i*.06,-7,*((1.3,1.42) if i%2 else (.45,.57)),p=1.5,al='pk',pan=-.5+i/6,fo=.05,hp=1500)
    F=N+.95; s.g('BDrumNew_hit_v7_rr2_Sum',F,6,al='on'); s.ch(F,3,[('vln','B4 E5 G#5',3),('vln','E6',-2),('vc','E2 B2',3),('horn','E4 G#4 B4',2),('tpt','B4',-4),('tuba','E2',0)],0,fi=.04,fo=2.4); s.n_('bell','E5',F,5,-4,fo=2); s.g('BellTree_Stroke_4_Mid',F+.3,-6,.1,4.4,fo=2); s.g(329744,F+.02,-2,6.55,7.2,al='pk',fo=.3); s.g('susCymb1_cresc_1.5s',F,-7,0,5,fo=3)
    s.g(223697,9.6,-13,6.05,7.0,al=0,hp=400,fi=.05,fo=.3,send=3,pan=.6)
    return s
def ronin():
    s=Mix(12.5,'templo',.26); K,C,N,Z=.9,3.0,4.9,6.7
    s.g(86113,.12,-2,.05,.95,al=0,hp=180,fo=.15,pan=-.2); s.g(86114,.45,-3,.2,.75,al=0,hp=180,p=.8,fo=.15,pan=.3)
    s.g('EthnicLargeMallet_hit_ff_1',K+.1,8,al='on',p=.68,send=1.5); s.g('BDrumNew_hit_v7_rr1_Sum',K+.1,4,al='on',p=.9); s.g('gong_hit_p_2',K+.1,-8,0,3,al='on',p=.7,fo=.8); s.n_('vc','D2',K,1.9,-7,swell=1.8,fo=.05)
    for i,t in enumerate((1.62,1.9,2.12,2.3) if s.guia is None else ()): s.g('EthnicLargeMallet_hit_f_1',t,-1+i,al='on',p=.8,pan=(-1)**i*.3)
    # Desenvaina, grita... y silencio
    s.g(593484,1.72,1,1.75,3.3,al=0,hp=700,fi=.05,fo=.1,send=1.3); s.g(708027,2.02,-1,.65,1.9,al=0,hp=900,fi=.1,fo=.1,pan=.3)
    s.g(571288,2.4,7,.32,.95,p=.86,al='on',fi=.01,fo=.12); s.g(344903,2.4,4,1.0,1.55,p=1.1,al='on',fo=.12); s.g('Timpani3_Roll_v5_rr1_Sum',2.05,-3,.2,1.05,p=1.05,fi=.6,fo=.03,al=0)
    s.duck(C-.06,-34,a=.09,h=.04,r=.05)
    # El corte
    s.g(840717,C,12,0,.8,al='pk',hp=300,send=1.6); s.g(471097,C-.01,5,1.65,2.25,al='pk',hp=300,fo=.1); s.g(263595,C-.02,3,.45,.75,p=.8,fo=.1); s.g('gong_scrape_1',C+.02,-6,.05,3.5,p=1.6,al=0,hp=1200,fi=.01,fo=2,send=1.8); s.g('Anvil_Hit3_v3_rr1_Mid',C,-3,al='on',p=1.5,send=2.5)
    s.g(843339,C+.36,2,3.18,3.7,p=.9,al='on',fo=.15); s.g('BDrumNew_hit_v7_rr2_Sum',C+.42,9,al='on'); s.g('EthnicLargeMallet_hit_ff_2',C+.42,7,al='on',p=.66); s.g(554148,C+.5,-5,4,6.4,al='on',p=.8,fo=1); s.g(558826,C+.65,-3,.2,3,p=.6,fo=1)
    # Arpa a modo de koto
    for t,q,d in ((3.75,'D4',0),(3.98,'Eb4',-2),(4.2,'G4',-1),(4.5,'A4',0),(4.62,'Bb4',-3),(4.74,'A4',-2)): s.n_('harp',q,t,2.2,-3+d,pan=.2); s.n_('harp',M(q)-12,t+.01,1.6,-9+d,pan=.2)
    # Nombre a pincel y sello
    s.g(86114,N,3,1.15,1.75,al=0,hp=200,fo=.12,pan=-.4); s.g(86114,N+.5,3,2.3,3.35,al=0,hp=200,fo=.2,pan=.3); s.g(263595,N+.02,-6,.0,.22,p=.6,fo=.1,al='on',pan=-.4)
    for t,q in ((5.5,'D5'),(5.72,'A4'),(5.94,'Bb4'),(6.16,'G4')): s.n_('harp',q,t,2,-5,pan=-.2)
    s.golpe(Z+.12,-12,a=.2); s.g(470710,Z+.12,9,.42,1.3,al='pk',p=.85); s.g(683031,Z+.12,6,.1,.65,al='pk',p=.8); s.g('EthnicLargeMallet_hit_ff_1',Z+.12,9,al='on',p=.66); s.g('BDrumNew_hit_v7_rr1_Sum',Z+.12,8,al='on'); s.g('gong_hit_ff',Z+.14,-3,0,6,al='on',p=.8,fo=4)
    s.run('harp',Z+.45,'D4 G4 A4 D5 Eb5 G5 A5 D6',.05,-6,2); s.ch(Z+.14,2.4,[('vc','D2 A2',2),('horn','D4 A4',-1),('tbn','D3',0)],-2,fo=1.8)
    return s
def oceano():
    s=Mix(14.5,'agua',.34); O,R,P,N=1.7,2.5,4.0,5.5
    s.g(547522,0,-9,0,8,fi=.6,fo=2,al=0,lp=900); s.g(547522,6.2,-10,0,8,fi=2,fo=4,al=0,lp=900); s.g(173439,.2,-10,0,5.5,fi=.5,fo=2,al=0,lp=2500,pan=.2); s.g('OceanDrum_Sus_2_Mid',0,-14,2,12,fi=1,fo=5,al=0,lp=1500)
    s.g(539823,.35,-10,.2,2.7,p=.8,al=0,fo=.4,pan=-.4); s.n_('vibe','Bb3',.1,2.4,-8,fi=.7,fo=.8); s.run('harp',.5,'Bb3 D4 F4 A4 C5 F5',.17,-7,1,lp=5000)
    # Se abre la concha
    s.golpe(O,-6); s.g(558254,O+.1,3,p=.55,fi=.1,fo=.3,al='on',lp=1400); s.g(558254,O+.75,0,p=.45,fi=.1,fo=.3,al='on',lp=1200,pan=.2); s.g('BDrumNew_hit_v7_rr2_Sum',O,5,al='on',p=.85); s.g(119937,O+.1,-3,4.6,6.3,p=.7,fi=.1,fo=.4,al=0,lp=2800); s.g('windchimes_asc1',O+.1,-11,0,3,al=0,fo=1)
    s.ch(O,2.2,[('vc','Bb2 F3',2),('horn','D4 F4',0),('vln','A4 C5',1)],-3,swell=1.3,fo=.5,dec=9)
    # Sube la perla
    for i in range(9): s.g(539823,R+i*.15,-9+i*.4,*[(.22,.38),(.62,.72),(.85,1.1),(3.05,3.22),(3.45,3.6)][i%5],p=.75+i*.07,al='on',pan=(-1)**i*.35,fo=.04)
    s.run('harp',R+.1,'F4 A4 Bb4 C5 D5 F5 A5 Bb5 C6 D6',.14,-6,5); s.g('susp_hit_softmall_roll2_cresc',P-.02,-7,1.8,4.4,fo=.3,lp=5000)
    # La burbuja revela la foto
    s.golpe(P,-9); s.g(442773,P,4,0,2.1,p=.75,al='on',lp=3800,fo=.6); s.g(202230,P,4,.12,.6,p=.6,al='on'); s.g('BellTree_Stroke_1_Mid',P+.4,-5,.2,4,fo=2); s.n_('glass','D6',P,2.5,-10,fi=.1,fo=1.2); s.ch(P,1.6,[('vln','D5 F5 A5',2),('vc','Bb2 F3',2),('horn','F4 Bb4',1)],-1,fi=.05,fo=.8); s.g('BDrumNew_hit_v5_rr1_Sum',P,5,al='on')
    # Letras en burbujas que revientan
    for i in range(7): s.g(460100,N+i*.1+.98,1,*[(.2,.34),(.55,.68),(2.05,2.2),(2.8,2.98)][i%4],p=.8+.05*i,al='on',pan=-.5+i/6,fo=.05); s.g(539823,N+i*.1,-10,*[(.22,.38),(.85,1.1)][i%2],p=.9+i*.05,al='on',pan=-.5+i/6); s.n_('glock',['Bb5','C6','D6','F6','A6','Bb6','D7'][i],N+i*.1+.98,2.2,-9,pan=-.5+i/6)
    F=N+1.72; s.g('BDrumNew_hit_v7_rr2_Sum',F,6,al='on'); s.g(469608,F,-2,0,1.9,p=.7,lp=3500,al='on',fo=.6); s.ch(F,3,[('horn','D4 F4 Bb4',3),('vln','D5 F5 Bb5',2),('vc','Bb2 F3',3),('tuba','Bb1',1),('tpt','F5',-4)],0,fi=.04,fo=2.3); s.run('harp',F-.15,'Bb3 D4 F4 Bb4 D5 F5 Bb5 D6',.04,-3,2); s.g('windchimes_desc1',F+.6,-10,1.6,6,al=0,fo=2.5); s.g(539823,9.6,-14,1.2,3,p=.7,al=0,fo=.4,pan=.4)
    return s
def libro():
    s=Mix(13,'cuarto',.3); O,P,F0,N,T=1.7,2.7,4.4,5.4,6.7
    s.g(836521,.25,2,1.15,1.9,p=.85,al='pk',hp=60); s.g(552635,.75,-3,.1,1.5,al=0,fo=.2)
    for i,q in enumerate('D5 G5 B5 D6 B5 G5'.split()): s.n_('glock',q,.5+i*.2,1.6,-7,send=2); s.n_('harp',M(q)-12,.5+i*.2,1.4,-8)
    # Se abre el libro
    s.g(552635,O,4,.1,1.5,p=.85,al=0,fo=.2); s.g(172304,O+.25,3,.3,1.3,al=0,fo=.1,pan=.2); s.g(119127,O+.55,3,.1,.9,al=0,pan=-.2); s.run('harp',O+.35,'D4 E4 F#4 G4 A4 B4 C5 D5 E5 F#5 G5',.055,-4,3)
    # El mundo de papel se levanta
    for i,(t,a,b) in enumerate(((0,.95,1.5),(.35,2.3,2.8),(.7,2.95,3.3),(1.02,4.0,4.6),(1.3,5.4,5.7))): s.g(459443,P+t,4,a,b,al='on',fo=.08,pan=(-.3,.3,-.15,.25,0)[i],p=1+.04*i); s.g(397548,P+t+.06,-1,0,.5,al=0,p=.9+.06*i,pan=(-.3,.3,-.15,.25,0)[i]); s.n_('harp',('G3','D4','G4','B4','D5')[i],P+t+.03,1.5,-3); s.n_('glock',('G5','B5','D6','G6','B6')[i],P+t+.03,1.5,-8)
    s.g('OceanDrum_Sus_2_Mid',P,-26,2,4,fi=.5,fo=1,al=0)
    # La foto salta con su resorte
    s.g(392624,F0,5,.1,.6,al='on',p=.8); s.g(202230,F0+.02,1,.12,.6,p=.55,al='on'); s.g(683031,F0,0,.1,.5,al='on',p=1.1)
    for i in range(5): s.n_('harp',74+[0,4,2,3,2][i],F0+.08+i*.085,.5,-8-i*1.5,fo=.2)
    s.g('Anvil_Hit2_v3_rr1_Mid',F0+.02,-14,al='on',p=2.2,send=2); s.g('BellTree_Stroke_1_Mid',F0+.45,-9,.2,3,fo=1.5); s.ch(F0+.02,.8,[('vln','G5 B5',2),('vc','G3 D4',2)],-3,fo=.3)
    # Letras: cada una es una nota y un golpecito de madera
    for i,q in enumerate('G4 A4 B4 D5 E5 F#5 G5'.split()): t=N+i*.09; s.g(202230,t,-1,.12,.45,p=.8+.09*i,al='on',pan=-.5+i/6); s.g(683031,t+.45,-9,.1,.3,hp=170,p=1.6+.05*i,al='on',pan=-.5+i/6); s.n_('glock',M(q)+12,t,1.5,-5,pan=-.5+i/6); s.n_('harp',q,t,1.4,-5,pan=-.5+i/6)
    s.g(197179,T,0,.4,1.3,al=0,fi=.05,fo=.15); s.g(119127,T+.3,2,.5,.95,al=0,p=1.1)
    F=T+.42; s.ch(F,.2,[('tpt','B4 D5',0),('horn','G4',0)],0,fo=.08); s.ch(F+.2,.14,[('tpt','B4 D5',0)],0,fo=.08); s.ch(F+.4,2.4,[('tpt','D5 G5',1),('horn','B4',1),('horn','G4 D4',1),('vc','G2 D3',3),('vln','B5 D6',1),('tuba','G2',-1)],0,fo=1.4); s.g('EthnicLargeMallet_hit_mf_1',F+.4,4,al='on',p=1.1); s.g('cymbal_crash1_ff2',F+.4,-8,0,4,al='on',fo=2.5); s.run('glock',F+.55,'G6 B6 D7 G7',.09,-8,1); s.run('harp',F+.3,'G3 B3 D4 G4 B4 D5 G5',.03,-3,1)
    return s
def moneda():
    s=Mix(14,'sala',.34); S,L,A,C,N=1.7,2.5,4.3,5.6,6.1
    s.g(212941,.1,-3,4.45,6.2,p=.62,al=0,fi=.15,fo=.1,hp=60,lp=5000); s.g(212941,.1,-8,.3,1.1,p=.5,al=0,fo=.3); s.g('Timpani1_Roll_v5_rr1_Sum',.3,-5,.2,1.45,p=.95,fi=1.1,fo=.04,al=0); s.ch(.1,1.45,[('vc','C2 G2',0)],-5,swell=1.4,fo=.05)
    s.duck(S-.04,-26,a=.08,h=.02,r=.05)
    # La prensa golpea
    s.g(340598,S,10,1.1,1.9,p=.62,al='on',fo=.4); s.g(814881,S,7,1.2,4.2,p=.7,al='on',fo=1.2); s.g('BDrumNew_hit_v7_rr1_Sum',S,12,al='on'); s.g('Anvil_Hit1_v3_rr1_Mid',S,8,al='on',p=.5,send=1.8); s.g('Anvil_Hit3_v3_rr1_Mid',S+.004,3,al='on',p=.75,send=1.8); s.g(177242,S,0,1.6,5,al='on',p=.9,fo=2,lp=700)
    s.g(416080,S+.25,-2,0,2.6,al=0,fi=.05,fo=1.2,hp=300,pan=.3); s.g(212941,L-.1,-4,2.95,3.95,p=.7,al=0,fi=.1,fo=.2,pan=-.2)
    # Sube y gira la moneda
    s.g(485743,L+.35,1,.66,2.15,p=.82,al=0,fi=.05,fo=.15,hp=500,send=1.3); s.n_('trem','C5',L+.3,1.5,-8,swell=1.45,fo=.08); s.n_('trem','G5',L+.3,1.5,-9,swell=1.45,fo=.08); s.g('susp_hit_softmall_roll2_cresc',A-.03,-5,1.9,4.3,fo=.2)
    # La cara queda de frente
    s.golpe(A,-10); s.g('Anvil_Hit2_v3_rr1_Mid',A,6,al='on',p=1.35,send=2.2); s.g(854261,A,-2,1.6,2.2,al='on',p=.8); s.n_('bell','C6',A,4,-3); s.g('BDrumNew_hit_v7_rr2_Sum',A,6,al='on'); s.ch(A,1.1,[('horn','C4 E4 G4',2),('tbn','C3 G3',1),('vc','C3 G3',1),('tuba','C2',0)],-1,fo=.6)
    s.run('harp',C-.25,'G4 C5 E5 G5 C6 E6',.055,-4,2); s.g('BellTree_Stroke_10_Mid',C+.3,-3,.2,4.5,fo=2); s.n_('glock','G7',C+.1,2.5,-7)
    # Lluvia de monedas
    s.g(684168,N,2,.05,1.75,al=0,fo=.2,pan=-.35); s.g(684168,N+.35,-1,.25,1.75,p=1.12,al=0,fo=.2,pan=.4); s.g(818514,N+.5,-4,.7,2.5,al=0,fo=.3,hp=500)
    F=N+.35; s.ch(F,.2,[('tpt','G4 C5',0),('tbn','C3',0)],0,fo=.08); s.ch(F+.2,.14,[('tpt','G4 C5',0)],0,fo=.07); s.ch(F+.37,.16,[('tpt','C5 E5',0),('tbn','C3 G3',0)],0,fo=.07); F+=.58
    s.golpe(F,-6); s.g('cymbal_crash1_ff2',F,0,0,6,al='on',fo=4); s.g('BDrumNew_hit_v7_rr1_Sum',F,10,al='on'); s.g('Timpani1_Roll_v5_rr1_Sum',F,-3,0,2.2,fo=1.5,al=0); s.ch(F,3,[('tpt','G5 C6',1),('tpt','E5',1),('horn','C4 E4 G4',2),('tbn','C3 G3',2),('tuba','C2',2),('vc','C2 G2',1),('vln','G5 E6',-1)],0,fo=2.3); s.n_('bell','C5',F,5,-4,fo=2)
    s.g(854261,F+1.6,-9,.05,2.1,al=0,fo=.3,pan=.5)
    return s
def estrellas():
    s=Mix(15,'cristal',.42); O,S,Ma,N=1.6,4.9,5.0,6.2
    s.n_('vibe','A3',0,4.2,-6,fi=1,fo=1.2); s.n_('vibe','E4',.3,4.2,-7,fi=1,fo=1.2); s.n_('glass','B5',.6,3.8,-14,fi=1.2,fo=1.2); s.g(385098,0,-17,30,35,p=.5,fi=1.5,fo=1.5,al=0,lp=260)
    for i,(t,q) in enumerate(((.25,'E6'),(.62,'B6'),(1.0,'A6'),(1.3,'E7'),(1.75,'C#7'),(2.05,'B6'),(2.4,'E7'),(2.7,'A7'),(2.95,'F#7'),(3.2,'B6'),(3.42,'E7'),(3.62,'C#7'),(3.8,'A7'),(3.97,'E7'),(4.12,'B7'),(4.27,'F#7'),(4.4,'A7'),(4.52,'E7'),(4.63,'C#7'))): s.n_('glock',q,t,2.2,-13+t*.8,pan=np.sin(i*2.4)*.7,send=1.8)
    s.g('windchimes_random',O,-12,2,6.2,fi=1,fo=1,al=0); s.g(558826,O+.1,-6,.2,3,p=.55,fo=1); s.ch(O,3.25,[('trem','A4 E5',1),('vc','A2 E3',2),('horn','C#4',-2)],-4,swell=3.2,fo=.1,dec=9); s.g('susCymb1_cresc_4s',S-.02,-3,.5,3.9,fo=.12)
    # Se forma el rostro
    s.golpe(S,-14); s.g(177242,S,7,.2,7,al='pk',fo=2.5); s.g('BDrumNew_hit_v7_rr1_Sum',S,10,al='on'); s.n_('bell','A5',S,5,-2,fo=2); s.g('BellTree_Stroke_10_Mid',S+.45,-3,.2,4.8,fo=2); s.ch(S,1.6,[('vln','C#5 E5 A5',3),('vln','E6',-1),('vc','A2 E3',3),('horn','A3 C#4 E4',1)],0,fi=.03,fo=.9)
    s.run('harp',Ma+.35,'A3 E4 A4 B4 C#5 E5 A5 B5 C#6 E6 A6',.085,-4,1)
    for i,q in enumerate('A6 B6 C#7 E7 F#7 E7 A7'.split()): s.n_('glock',q,N+.1+i*.13,2.4,-6,pan=-.6+i*.2,send=1.6)
    F=N+1.5; s.g('BDrumNew_hit_v7_rr2_Sum',F,7,al='on'); s.g('cymbal_crash1_ff2',F,-6,0,6,al='on',fo=4); s.ch(F,3.2,[('horn','A3 C#4 E4',3),('vln','E5 A5 C#6',3),('vc','A2 E3',3),('tuba','A1',1),('tpt','A4 E5',-1)],0,fo=2.6); s.n_('bell','A5',F,5,-5,fo=2); s.run('harp',F-.2,'A3 C#4 E4 A4 C#5 E5 A5 C#6 E6',.04,-3,2)
    for i,(t,q) in enumerate(((9.3,'E7'),(9.8,'B6'),(10.4,'A7'),(11.0,'C#7'),(11.7,'E7'))): s.n_('glock',q,t,2.4,-14,pan=np.sin(i*2)*.7,send=2)
    return s
