# python compone.py <ace|sa3> <segundos> <semilla0> <n> escena...   (encola, espera y descarga a mus/)
import sys,json,time,urllib.request,urllib.parse,os
from temas import T
from apariciones import S,Q
U='http://127.0.0.1:8188'; M,D,S0,N=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
def post(g): return json.load(urllib.request.urlopen(urllib.request.Request(U+'/prompt',json.dumps({'prompt':g,'client_id':'mvp-musica'}).encode(),{'Content-Type':'application/json'})))['prompt_id']
def graf(id,s,M=M,D=D):
    t=T[id]; out={'class_type':'SaveAudioAdvanced','inputs':{'audio':['9',0],'filename_prefix':f'mvp_musica/{id}_{M}_{s}','format':'flac'}}
    if M=='ace': return {'1':{'class_type':'CheckpointLoaderSimple','inputs':{'ckpt_name':'ace_step_1.5_turbo_aio.safetensors'}},'2':{'class_type':'ModelSamplingAuraFlow','inputs':{'model':['1',0],'shift':3}},
      '3':{'class_type':'TextEncodeAceStepAudio1.5','inputs':dict(clip=['1',1],tags='Instrumental, no lyrics. '+t['st'],lyrics='[Instrumental]\n\n'+t['ly'],seed=s,bpm=round(t['bpm']),duration=D,timesignature=t['sig'],language='en',keyscale=t['key'],generate_audio_codes=True,cfg_scale=2.0,temperature=.85,top_p=.9,top_k=0,min_p=0.)},
      '4':{'class_type':'ConditioningZeroOut','inputs':{'conditioning':['3',0]}},'5':{'class_type':'EmptyAceStep1.5LatentAudio','inputs':{'seconds':D,'batch_size':1}},
      '6':{'class_type':'KSampler','inputs':dict(model=['2',0],positive=['3',0],negative=['4',0],latent_image=['5',0],seed=s,steps=8,cfg=1,sampler_name='euler',scheduler='simple',denoise=1)},'9':{'class_type':'VAEDecodeAudio','inputs':{'samples':['6',0],'vae':['1',2]}},'10':out}
    tx=f"{t['st']} Instrumental, {t['bpm']:.0f} BPM, {t['key']}, {t['sig']}/4 time."
    if M in ('sub','gol'): tx=S[id][M=='gol']+'.'+Q
    return {'1':{'class_type':'CheckpointLoaderSimple','inputs':{'ckpt_name':'stable_audio_3_medium.safetensors'}},'2':{'class_type':'CLIPLoader','inputs':{'clip_name':'t5gemma_b_b_ul2.safetensors','type':'stable_audio','device':'default'}},
      '3':{'class_type':'CLIPTextEncode','inputs':{'clip':['2',0],'text':tx}},'4':{'class_type':'CLIPTextEncode','inputs':{'clip':['2',0],'text':''}},'5':{'class_type':'EmptyLatentAudio','inputs':{'seconds':D,'batch_size':1}},
      '6':{'class_type':'KSampler','inputs':dict(model=['1',0],positive=['3',0],negative=['4',0],latent_image=['5',0],seed=s,steps=8,cfg=1,sampler_name='lcm',scheduler='simple',denoise=1)},'9':{'class_type':'VAEDecodeAudio','inputs':{'samples':['6',0],'vae':['1',2]}},'10':out}
t0=time.time(); J={}
for id in sys.argv[5:]:
    for k in range(N):
        try: J[post(graf(id,S0+k))]=(id,S0+k)
        except urllib.error.HTTPError as e: print(id,'RECHAZADO',e.read().decode()[:900]); sys.exit(1)
while J:
    time.sleep(1.5)
    for p in list(J):
        h=json.load(urllib.request.urlopen(f'{U}/history/{p}')).get(p)
        if not h: continue
        id,s=J.pop(p); st=h['status']['status_str']; au=[a for o in h['outputs'].values() for a in o.get('audio',[])]
        for a in au: open(f'mus/{id}_{M}_{s}.flac','wb').write(urllib.request.urlopen(f'{U}/view?'+urllib.parse.urlencode(a)).read())
        print(f'{time.time()-t0:6.1f}s',id,M,s,st,len(au), '' if st=='success' else json.dumps(h['status'])[-900:],flush=True)
