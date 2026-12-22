# Uso: python fuentes.py (una vez) y luego python render.py fenix leon ...  Las mezclas quedan en snd/mix/*.mp3
import subprocess, sys
import escenas
from mesa import lufs, master

for n in sys.argv[1:]:
    x = master(getattr(escenas, n)().out())
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f64le', '-ar', '44100', '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '144k', f'snd/mix/{n}.mp3'], input=x.tobytes(), check=True)
    print(n, f'{lufs(x)[0]:.1f} LUFS')
