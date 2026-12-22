# Sonido de las Escenas MVP

Todo se ejecuta desde una carpeta de trabajo vacía, que se llena con `snd/` (grabaciones) y `mus/` (música). Hace falta ffmpeg y Python con numpy y scipy. En Windows, con `PYTHONUTF8=1`.

1. `python fuentes.py`: prepara las grabaciones reales en `snd/npy/`.
2. Con ComfyUI abierto en el puerto 8188: `python compone.py ace 30 101 7 fenix` compone siete temas para el fénix. Los pedidos están en `temas.py`.
3. `python compone.py gol 8 1 4 fenix` y `python compone.py sub 4 1 4 fenix` crean el golpe y la subida de aparición (`apariciones.py`). `python firmas.py fenix` elige los mejores.
4. `python arregla.py "mus/fenix_ace*"` ordena las tomas según lo bien que encajan con la animación. La elegida de cada escena está en `elegidas.txt`.
5. `python une.py salida fenix=mus/fenix_ace_106.flac` encaja el tema, suma los sonidos y deja `salida/fenix.mp3`, que va en `public/scenes/sound/`.

6. `python placas.py salida` hace los ocho sonidos cortos de las Placas de Estudio, que van en `public/studio/sound/`. Usa los mismos temas de `mus/` y pone el gran golpe de la música justo en el golpe de la animación. Para rehacer una sola con otra toma: `python placas.py salida drift=mus/la_toma.flac`. Si cambia el momento del golpe de una placa se corrige en `temas.py` (`A`), y si cambia su duración, en la tabla `P` de `placas.py`.

`render.py` hace la mezcla antigua, solo con grabaciones reales y sin música compuesta.
