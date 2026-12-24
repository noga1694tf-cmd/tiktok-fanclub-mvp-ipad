# Guía para la IA que continúa este proyecto

Estado al 23 de diciembre de 2026. Léela entera antes de cambiar algo. Responde siempre en español.

## 1. Qué es

Página web para un iPad con Safari que acompaña los LIVE de TikTok de una streamer: placas 3D de los MVP, animaciones de subida de nivel (Ascensos), tops de batallas, historial y asistente de voz. El servidor es Node con Express y Socket.IO. Los gráficos usan three.js 0.187.

## 2. Carpetas

El repositorio es público: no escribas en él claves, datos personales ni detalles de la PC.

Estas carpetas están junto a la del proyecto, solo en la PC:

| Carpeta | Qué hay |
|---|---|
| `_taller_ascensos` | Plantillas, música original y herramientas de prueba |
| `dibujos_rosa` y `dibujos_anime` | Dibujos originales de la chica y del chico anime |
| `mixamo_futbol` | Personajes y movimientos de Mixamo. No se pueden subir sueltos al repositorio |
| `_respaldo_ascensos` | Copias de seguridad |

Lee también `_taller_ascensos/NOTAS_PRIVADAS.md`, con los cuidados de esa PC.

## 3. Estado

- **La página funciona en Railway** desde el 23 de diciembre de 2026: `https://tiktok-fanclub-mvp-ipad-production.up.railway.app`. Subir a GitHub no publica: el despliegue automático está desactivado y se publica a mano en Railway. Pasos de la mudanza en `MUDANZA_A_RAILWAY.md`.
- **Render quedó suspendido** (última versión publicada allí: 3.4.0) por agotar los 5 GB de tráfico del mes. No dejes Render y Railway encendidos a la vez: comparten la base de datos.
- **3.5.3, sin publicar todavía:** TikTok cambió dónde manda el nivel del club (`badgeList` con `sceneType` 10: ahora `combine.str` es el nombre del club y el nivel va en `privilegeLogExtra.level`). Sin este arreglo, quien participa sale como nivel 0: no se agregan MVP nuevos ni se actualizan sus fotos. Un evento sin insignia no significa nivel 0: no lo uses para calcular subidas.
- **También en 3.5.3:** los Ascensos asignados se bajan de a uno mientras no hay nada especial en pantalla (`warmScenes` en `public/app.js`) y esperan hasta 18 s antes de rendirse. Antes, si el puesto anterior del top salía con una placa, el Ascenso empezaba a bajar cuando ya le tocaba y con internet lento salía el emblema clásico. Si una pantalla no puede mostrar uno, el registro dice cuál y por qué.
- **Falta la opinión de la persona usuaria** sobre el fútbol nuevo, el faraón y la música.
- **Falta probar** la Parte 2 en el iPad real con Safari. En la PC va a unos 60 cuadros por segundo.
- La persona usuaria pidió publicar la 3.5.0 en Render cuando se pueda.

## 4. Arrancar

```powershell
npm install
npm start
```

Abre `http://localhost:3000`. Se usó Node 26. Las variables de `.env.example` son opcionales en local.

`data/` tiene datos reales y la página puede conectarse sola a TikTok. Para probar, usa una copia del proyecto sin `data/`, con otro puerto (`PORT`) y con cuentas inventadas.

## 5. Mapa del código

- `server.js` y `lib/`: servidor, conexión con TikTok, historial y guardado.
- `public/app.js`: pantalla principal y Studio. `public/mvpTray.js`: pestaña MVP del borde.
- `public/scenes/`: Ascensos. `stage.js` es el motor, `kit.js` las utilidades, `catalog.js` la lista, `designs/<id>.js` cada escena y `audio.js` la música.
- `public/studio/`: Placas de Estudio en 2D.
- `lib/hosting.js`: diferencias entre Render, Railway y una PC.
- `lib/assetMap.js` y `public/assets.js`: dirección y huella de los archivos pesados. Cárgalos siempre con `loadAsset`, `fetchAsset` o `assetUrl`, y ejecuta `npm run huellas` antes de guardar en git si cambias alguno.
- `scripts/sonido_escenas/LEEME.md`: cómo se hizo la música. Créditos en `public/scenes/sound/CREDITOS.md`.
- `GUIA_ACTUALIZACIONES.md`: versiones y aviso de actualización.

## 6. Reglas del motor de Ascensos

- Cada escena tiene `build(ctx)`, que devuelve `update(t, rig, dt)`. La imagen depende solo de `t`, para poder saltar a cualquier segundo.
- Se diseña en un cuadro de 10 unidades de alto y al menos 5.6 de ancho, con campo de visión 30. La cámara libre usa `rig.eye`, `rig.at` y `rig.up`.
- Un Ascenso sigue vivo mientras está en pantalla y solo se despide cuando va a cambiar (`bye` y `leave()`).
- `beat { at, every, song, len }`: segundo del momento fuerte, cada cuánto vuelve, cuánto dura la vuelta de la canción y duración de la entrada. `at`, `every` y `song` deben coincidir con `tiempos.py`.
- Prueba siempre las cuatro formas de pantalla, nombres largos o con emotes, y el modo Top con puntos.

## 7. Escenas generadas: no editarlas a mano

`designs/faraon.js`, `tumba.js`, `designs/futbol.js`, `designs/otaku.js` y `heroe.js` salen de plantillas del taller. Cambia la plantilla y vuelve a generar, desde Git Bash:

```bash
cd ../_taller_ascensos
bash regenera.sh faraon   # plantillas en far/
bash regenera.sh futbol   # mx/parche.py
bash regenera.sh otaku    # otk/otaku.tpl.js
```

## 8. Probar una escena

```bash
cd ../_taller_ascensos
node dev2.mjs                              # servidor de pruebas, puerto 4518. Déjalo abierto en otra terminal
bash ver.sh prueba faraon '2,6,12.5' 3     # hoja de cuadros: shots/prueba.jpg
bash formap.sh faraon '12.5'               # las cuatro pantallas: shots/h_faraon.jpg
bash viva.sh v faraon '13,22,40,60'        # aguante y despedida: shots/v.jpg
```

Estas pruebas dibujan con el procesador, no con la tarjeta gráfica. No abras más de dos navegadores de prueba a la vez.

Para rehacer un sonido: `PYTHONUTF8=1 python une13.py son2/o neon`. Luego copia `son2/o/neon.mp3` a `public/scenes/sound/`.

## 9. Lo que quiere la persona usuaria

- Movimiento natural: nada de dibujos estirados, cabezas deformadas ni brazos en bloque. Todo personaje mueve la boca, los ojos y las manos.
- Nada que parezca hecho por IA, ni en imagen ni en sonido.
- Efectos trabajados, que no tapen la cara, el nombre ni el nivel.
- Rellenos y recortes que sigan la ropa y el pelo del dibujo. Al cerrar los ojos, el párpado nunca va por encima del pelo.
- En los Ascensos anime pidió personajes dibujados en 2D.
- Revisar las capturas en grande antes de dar algo por bueno.
- Ver la página abierta, no videos, y verlo antes de que se publique.
- Prompts de imagen escritos en el chat, uno por imagen.

## 10. Cuidados

- No uses ComfyUI, Blender ni otra generación con la tarjeta gráfica sin su permiso.
- No leas ni muestres claves. En internet, las variables están en Render.
- Guardar, subir y publicar solo cuando lo pida. No fuerces subidas (`force push`).
- El despliegue automático está apagado: se publica a mano en Render (Manual Deploy). Publicar desconecta el iPad cerca de un minuto.
- Pide permiso antes de descargar algo, con nombre, origen y tamaño.

## 11. Pedido en pausa: «Top de Top»

Todavía no hay código. Lo que pidió:

- Un botón especial «Top de Top» en la pantalla de inicio, junto a donde se muestran las placas.
- Una placa súper premium para la mejor anfitriona. La idea es tomar el nombre y la foto de la cuenta del LIVE conectado y poder editarlos.
- Un concierto 3D con una idol que baila y canta: escenario, luces, cámaras, shaders, partículas, físicas y gestos, todo coordinado con la música.
- Máxima calidad, sin prisa y sin publicarlo todavía.

Cómo quedó:

- La primera idea era Hatsune Miku, pero es un personaje con dueño y no se usa. Se propuso una idol original, **Coral Volt**, y falta saber si le gusta.
- No le gustaron los cuerpos de muestra de VRoid ni quiso movimientos de Mixamo para esto. Quiere el personaje desde cero, con imágenes pasadas a 3D, y el baile programado a mano.
- La voz la quiere elegir. No descargues ninguna antes.
- La trenza larga de luz de Coral iría hecha con código, para que tenga físicas. Por eso no aparece en los prompts: en la nuca va un conector.
- Antes de pasar imágenes a 3D, revisa que el plan gratis del convertidor permita usar el modelo en una página pública.

### Prompts de Coral Volt

**De frente**

```text
Crea un personaje 100 % original llamado Coral Volt, una idol virtual de pop electrónico.
No uses ni imites a ningún personaje existente. Mujer adulta joven, de unos 22 años.

POSE: pose en T perfecta, vista exacta de frente. Brazos rectos en horizontal, los cinco
dedos de cada mano estirados y separados. Piernas rectas que no se tocan, pies al frente.

PELO: bob asimétrico, corto detrás de su oreja izquierda y largo hasta la mandíbula en su
lado derecho. Coral intenso en la raíz, violeta en las puntas. Mechones gruesos y sólidos.
El pelo no toca los hombros. Sin coletas y sin mechones largos.
Tiara dorada gruesa en forma de rama de coral, solo en su lado izquierdo. Sin auriculares.

CARA: ojos grandes color ámbar dorado con un brillo en forma de rayo, piel cálida, boca
cerrada y relajada, expresión neutra.

ROPA: chaqueta corta color marfil con cuello alto y mangas largas completas, paneles
violeta noche, ribetes dorados y finas líneas de luz coral. Hombrera izquierda grande en
forma de concha; hombro derecho liso. En el pecho, un panel liso de cristal oscuro.
Falda corta rígida de pétalos de tela holográfica rosada y dorada, con dos cinturones
dorados cruzados. Mallas negras opacas completas. Botas marfil de plataforma con suela
violeta luminosa.

COLORES: solo coral, violeta, marfil, dorado y negro. Nada de turquesa, verde agua ni azul.
Sin números, sin letras, sin tatuajes y sin lazo en el cuello.

ESTILO: anime limpio con contorno fino y sombreado suave, todas las piezas bien separadas.
IMAGEN: cuadrada, máxima resolución, cuerpo entero con margen, cámara recta sin
perspectiva, luz pareja, fondo gris claro liso, sin sombra en el suelo, sin otros personajes.
```

**De perfil** (una vez desde su lado izquierdo y otra desde el derecho)

```text
Usa la imagen anterior como referencia exacta: mismo personaje, ropa, colores y proporciones.
Muéstrala de perfil, vista exacta desde su lado izquierdo, en la misma pose en T.
Mismo tamaño, misma luz y mismo fondo gris claro liso. Sin texto.
```

**De espaldas**

```text
Usa la primera imagen como referencia exacta: mismo personaje, ropa, colores y proporciones.
Muéstrala exactamente de espaldas, en la misma pose en T. Detrás de la cabeza lleva un
pequeño conector redondo dorado. En la espalda de la chaqueta, un panel liso de cristal
oscuro con forma de rayo. Mismo tamaño, misma luz y mismo fondo. Sin texto.
```

**Gestos para cantar**

```text
Con la misma cara y el mismo pelo de la primera imagen, haz una hoja de 3 columnas y 3 filas
con la cabeza exactamente de frente, siempre del mismo tamaño y en la misma posición.
Solo cambian los ojos, las cejas y la boca, en este orden:
neutra con boca cerrada, sonrisa grande con ojos cerrados, guiño con sonrisa,
cantando la A, cantando la E, cantando la I,
cantando la O, cantando la U, nota alta con la boca muy abierta y ojos entrecerrados.
Fondo gris claro liso, misma luz, sin texto, sin números y sin líneas entre las caras.
```
