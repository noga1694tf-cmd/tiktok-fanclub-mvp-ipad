# Lista de grabaciones CC0 y su descarga. Uso, desde una carpeta de trabajo con ffmpeg instalado: python fuentes.py
# Deja los originales en snd/orq y snd/campo, y las versiones listas para mezclar en snd/npy.
import glob, html, json, os, re, subprocess, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
FS="69572 488348 263115 571288 546516 366672 344903 145729 546391 381200 39338 770032 563685 651753 362405 530479 561009 402450 840628 721072 534023 260555 244926 186374 33943 563138 385098 675740 554148 843339 558254 708027 593484 263595 840717 471097 342546 329744 452645 685253 397548 119127 172304 459443 552635 836521 197179 173439 539823 547522 119937 460100 442773 469608 485743 818514 854261 684168 814881 340598 212941 416080 470710 683031 202230 392624 86113 86114 223697 177242 118934 558826 523978".split()
S="Idiophones/Struck Idiophones/"
V={'VSCO-2-CE':{"Brass/F Horn/sus/MOHorn_sus_":["A#1_v3_1","C1_v3_1","D#1_v3_1","D2_v4_1","F2_v3_1","G1_v3_1","A2_v3_1","C3_v4_1"],
 "Brass/Tenor Trombone/sus/tenortbn_sus_":["A#1_v3_1","D2_v3_1","F2_v3_1","F1_v3_1","C3_v3_1","C#1_v2_1","D#1_v3_1"],
 "Brass/Tuba/sus/Tuba3_sus_":["A#0_v3_rr1_Mid","D#1_v3_rr1_Mid","F1_v3_rr1_Mid"],
 "Brass/Trumpet/sus/Sum_SHTrumpet_sus_":["F2_v3_rr1","A2_v3_rr1","C3_v3_rr1","D#3_v3_rr1","G3_v3_rr1","A#3_v3_rr1","D4_v3_rr1","F4_v3_rr1"],
 "Strings/Harp/KSHarp_":["C3_mf","E3_mf","G3_mf","B3_mf","D4_mf","F4_mf","A4_mf","C5_mf","E5_mf","G5_mf","B5_mf","D6_mf","F6_mf","A6_mf","F2_mf","A2_mf","D2_mf"],
 "Strings/Violin Section/susVib/VlnEns_susVib_":["A3_v1","C4_v1","D3_v1","E4_v1","F#3_v1","G4_v1","B4_v1","D5_v1"],
 "Strings/Violin Section/Trem/VlnEns_Trem_":["A3_v2","C4_v2","D5_v2","E4_v2","G4_v2"],
 "Strings/Cello Section/susvib/susvib_":["C1_v3_1","G1_v3_1","D2_v3_1","F2_v3_1","A2_v3_1","C3_v3_1","E3_v3_1","G3_v3_1"],
 "Percussion/Timpani/Rolls/":["Timpani1_Roll_v5_rr1_Sum","Timpani3_Roll_v5_rr1_Sum"],
 "VSCO 1 Percussion/drums/other/ethnic/giant/mallet/":["EthnicLargeMallet_hit_f_1","EthnicLargeMallet_hit_ff_1","EthnicLargeMallet_hit_ff_2","EthnicLargeMallet_hit_mf_1"],
 "VSCO 1 Percussion/varMetal/Gong/":["gong_hit_ff","gong_hit_p_2","gong_scrape_1","gong_roll_medium_f"],
 "VSCO 1 Percussion/varMetal/Cymbals/susp/":["susp_hit_softmall_roll2_cresc","susp_hit_softmall_roll3_ff","susp_FX_scrape_1"],
 "Percussion/Glock/":["glock_medium_C5","glock_medium_G5","glock_medium_C6","glock_medium_G6","glock_medium_C7"]},
 'VCSL':{S+"Anvil/":["Anvil_Hit1_v3_rr1_Mid","Anvil_Hit2_v3_rr1_Mid","Anvil_Hit3_v3_rr1_Mid"],S+"Bell Tree/Stroke/":["BellTree_Stroke_10_Mid","BellTree_Stroke_1_Mid","BellTree_Stroke_4_Mid"],
 S+"Mark Trees/Legacy/":["windchimes_asc1","windchimes_desc1","windchimes_random","windchimes_slowDesc1"],S+"Suspended Cymbal 1/":["susCymb1_cresc_1.5s","susCymb1_cresc_4s","susCymb1_bow_17","susCymb1_hit_fff1"],
 S+"Clash Cymbals 1/":["cymbal_crash1_ff2"],S+"Tubular Bells 1/chimes_":["C4_ff_rr2","E4_ff_rr2","C3_f_rr1","D3_ff_rr1"],S+"Hand Bells, Nepalese/":["HB_1","HB_3"],
 S+"Vibraphone/Bowed/Vibes_bowed_":["A4_rr1_Main","D4_rr1_Main","E5_rr1_Main","G3_rr1_Main"],"Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/":["glass1_D#4_Slow_1_Main","glass3_A#4_Slow_1_Main","glass4_D5_Slow_2_Main"],
 "Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_":["v7_rr1_Sum","v7_rr2_Sum","v5_rr1_Sum"],"Membranophones/Other Membranophones/Ocean Drum/":["OceanDrum_Sus_2_Mid"]}}

H = {'User-Agent': 'Mozilla/5.0'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60).read()

def orquesta(x):
    repo, ruta = x; dest = 'snd/orq/' + ruta.split('/')[-1]
    if not os.path.exists(dest): open(dest, 'wb').write(get(f'https://raw.githubusercontent.com/sgossner/{repo}/master/' + urllib.parse.quote(ruta)))

def campo(i):
    dest = f'snd/campo/{i}.mp3'
    if os.path.exists(dest): return
    t = get(f'https://freesound.org/s/{i}/').decode('utf8', 'ignore')
    if 'creativecommons.org/publicdomain/zero' not in t: print('Sin licencia CC0, no se usa:', i); return
    u = re.search(r'data-mp3="(https://cdn\.freesound\.org/previews/\d+/%s_\d+)-lq\.mp3"' % i, t).group(1)
    open(dest, 'wb').write(get(u + '-hq.mp3'))

def abrir(f):
    dest = 'snd/npy/' + os.path.splitext(os.path.basename(f))[0] + '.npy'
    if os.path.exists(dest): return
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], capture_output=True)
    np.save(dest, np.frombuffer(r.stdout, np.float32).reshape(-1, 2))

if __name__ == '__main__':
    for d in ('orq', 'campo', 'npy', 'mix'): os.makedirs('snd/' + d, exist_ok=True)
    with ThreadPoolExecutor(6) as ex: list(ex.map(orquesta, [(r, k + a + '.wav') for r, d in V.items() for k, n in d.items() for a in n]))
    with ThreadPoolExecutor(3) as ex: list(ex.map(campo, FS))
    with ThreadPoolExecutor(6) as ex: list(ex.map(abrir, glob.glob('snd/orq/*.wav') + glob.glob('snd/campo/*.mp3')))
