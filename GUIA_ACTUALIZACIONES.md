# Guía de Actualizaciones, Modelos 3D, Animaciones y Cuenta de Google

Esta guía explica cómo actualizar la página, añadir/modificar animaciones o modelos 3D **sin que ocurran errores de caché en el iPad**, y cómo activar la sincronización en la nube con **Google Drive**.

---

## 1. Cómo funciona la detección automática de actualizaciones (Anti-Errores de Caché)

El mayor problema al actualizar apps web en **iPad (Safari / PWA)** es que el navegador guarda en caché archivos viejos (`.js`, `.css`, `.glb`, `.json`), lo que puede mezclar código nuevo con modelos viejos y provocar errores.

Para evitarlo, este proyecto ya incluye un sistema automático de huellas (`lib/version.js`):

1. **Huella automática (`buildId`) al arrancar el servidor:**
   Cada vez que inicias o redespliegas el servidor (`node server.js` o Render), calcula un hash único (`buildId`, ej. `2.2.0-a4f9c21b`) combinando:
   - `package.json`
   - `public/index.html`, `public/control.html`, `public/styles.css`, `public/app.js`, `public/plaque3d.js`, `public/animations.js`
   - `public/models/plaques_meta.json` y los 6 archivos 3D `public/models/plaque_1.glb` … `plaque_6.glb`.
2. **Cabeceras HTTP anti-caché:**
   Los `.html` no se guardan nunca. Los `.js`, `.css` y `.json` se preguntan siempre al servidor, que solo los reenvía si cambiaron.
   Los archivos pesados (modelos `.glb`, dibujos, música y letras 3D) se piden con `?v=<huella de su contenido>` y se guardan un año: al publicar solo se vuelve a bajar lo que de verdad cambió (`lib/assetMap.js` y `public/assets.js`).
3. **Aviso automático en pantalla y en el iPad:**
   - El iPad compara su versión con la del servidor al reconectar por Socket.IO y cada **60 segundos** (`GET /api/version`).
   - En cuanto detecta un cambio, aparece el aviso superior **«✨ Nueva actualización disponible — [Actualizar ahora]»**.
   - Al pulsar **Actualizar ahora** (o activar **«Auto-actualizar iPad sin tocar»** en **⚙️ Studio → ☁️ Nube**), la página borra las cachés del navegador y recarga limpiamente con la nueva versión.

---

## 2. Reglas para actualizar sin errores

### A. Al editar animaciones, luces, textos o interfaz (`public/plaque3d.js`, `public/app.js`, `public/index.html`, `public/styles.css`)
1. Si añades una nueva animación en `public/plaque3d.js`:
   - Agrégala también a `VALID_ANIMATIONS` en `server.js` (para que el servidor la acepte al guardar).
   - Agrégala al `<select id="cfg-anim">` en `public/index.html` y `public/control.html`.
2. Verifica sintaxis antes de reiniciar:
   ```powershell
   node --check server.js
   node --check public/plaque3d.js
   node --check public/app.js
   ```
3. (Opcional pero recomendado) Sube el número `"version"` en `package.json` (ej. `2.2.0` → `2.3.0`).
4. **Reinicia el servidor** (o haz push a Render). El `buildId` cambia solo y el iPad te avisará automáticamente para actualizar sin errores.

### B. Al actualizar los modelos 3D o texturas en Blender (`scripts/blender_build_plaques.py`)
1. Ejecuta el script de horneado en Blender 5.2:
   ```powershell
   & "H:\Blender\blender.exe" --factory-startup --background --python scripts/blender_build_plaques.py
   ```
2. Confirma que se actualizaron los 6 archivos en `public/models/plaque_1..6.glb` y `public/models/plaques_meta.json`.
3. Ejecuta `npm run huellas` antes de guardar en git, también si cambiaste dibujos, música o letras.
4. **Reinicia el servidor:** cada archivo cambiado tiene una huella nueva y el iPad baja solo ese (nunca mezcla un `.glb` viejo con coordenadas nuevas).

### C. Que el tráfico no se agote
El plan gratuito de Render incluye 5 GB al mes, y al pasarse Render suspende la web hasta el mes siguiente. Por eso:
- Se adelantan solo las placas de los niveles que hay en la lista de MVP; las demás se bajan cuando hacen falta.
- Los archivos pesados pueden salir de **GitHub Pages**, que no gasta ese tráfico. Se activa una sola vez en GitHub: **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
- En Render y Railway se usa sola en cuanto existe la copia (lo comprueba cada pocos minutos). Otra dirección se pone en `ASSET_BASE_URL`; con `ASSET_BASE_URL=0` se apaga.
- Si la copia falla, falta un archivo o es de otra versión, ese archivo lo sirve la propia página como siempre.

---

## 3. Cómo activar la vinculación con Cuenta de Google (Gratis · Google Drive privado)

La app guarda toda la configuración, lista de MVPs, lista de excluidos e historial de subidas de nivel en la carpeta oculta **`appDataFolder`** del Google Drive de la streamer (100% gratis, privado y compatible con Render para no perder datos al reiniciar).

### Pasos (una sola vez, 2 minutos):
1. Entra a **[Google Cloud Console](https://console.cloud.google.com/)** y crea un proyecto (ej. `TikTok-MVP-iPad`).
2. Ve a **APIs y servicios → Biblioteca** y habilita **Google Drive API**.
3. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo: **Externo** (en modo *Pruebas* agrega el correo Gmail de la streamer como usuario de prueba, así funciona gratis sin verificación pública).
   - Alcances (Scopes): `openid`, `email`, `profile`, `https://www.googleapis.com/auth/drive.appdata`.
4. Ve a **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**:
   - En **URIs de redireccionamiento autorizados**, añade:
     - En PC local: `http://localhost:3000/auth/google/callback`
     - En Render (nube): `https://TU-APP.onrender.com/auth/google/callback`
5. Copia el **Client ID** y **Client Secret** y pégalos en tu archivo `.env` (o en *Environment Variables* de Render):
   ```env
   GOOGLE_CLIENT_ID=tu_client_id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=tu_client_secret
   PUBLIC_BASE_URL=https://TU-APP.onrender.com
   ```
6. Reinicia el servidor, abre **⚙️ Studio → ☁️ Nube** y pulsa **«Vincular con cuenta de Google»**.
   - A partir de ahí, cada cambio o nuevo MVP se guarda automáticamente en Drive, y si algún día abres la app en otro dispositivo o reinicias Render, al vincular la misma cuenta restaura todo automáticamente (y las fotos de perfil de TikTok de tus MVPs se recuperan solas).

> **Sin configurar Google:** También puedes usar **⬇ Descargar respaldo (.json)** y **⬆ Restaurar archivo** en la pestaña **☁️ Nube** en cualquier momento.

---

## 4. Cómo funciona el sistema mixto de MVPs
- **Manual con foto automática:** En **⚙️ Studio → 🏆 MVPs**, solo escribe el **`@usuario`** y el **nivel** (o pega varios a la vez). El servidor consulta automáticamente el nombre y la foto real de perfil de TikTok y la guarda en caché local sin errores CORS.
- **Automático en LIVE:** Cuando alguien alcanza **Nivel 30** (o el mínimo que elijas) o sube de nivel en tu LIVE, entra solo a la lista y se actualiza automáticamente (incluyendo a los que ya habías cargado manualmente).
- **Eliminar sin que vuelva a entrar:** Si la streamer pulsa **`✕`** en un MVP, pasa a la lista de **Eliminados / Excluidos** para que el LIVE no lo vuelva a agregar solo. Si cambia de opinión, puede pulsar **Restaurar** o volver a escribir su `@usuario`.
