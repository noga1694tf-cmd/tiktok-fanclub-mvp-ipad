# Mudar la página a Railway

La página funciona igual en Render y en Railway. Los MVP, las fotos, el historial y la configuración están en la base de datos (Supabase), así que no se pierden.

Railway da 5 USD de uso para los primeros 30 días y, después, 5 USD cada mes con el plan gratuito. No pide tarjeta. Si el saldo se acaba, la página se detiene hasta el mes siguiente.

## 1. Crear la cuenta

1. Entra a [railway.com](https://railway.com) y elige iniciar sesión con **GitHub**, con la cuenta dueña del repositorio.
2. Abre [railway.com/verify](https://railway.com/verify) y completa la verificación.

**Compruébalo antes de seguir.** Si la prueba queda como *Limited Trial*, Railway limita las conexiones de salida y puede fallar la conexión con TikTok. Lo que se necesita es *Full Trial*.

## 2. Crear el proyecto

1. **New Project → Deploy from GitHub repo** y elige `tiktok-fanclub-mvp-ipad`. Si no aparece, da permiso a Railway para ver ese repositorio.
2. No hay que configurar la construcción: Railway reconoce Node, instala y arranca con `npm start`.

## 3. Pegar las claves

En el servicio, pestaña **Variables**, agrega estas con los mismos valores que tienen en Render (**Environment**):

| Variable | Para qué |
|---|---|
| `SUPABASE_URL` | Base de datos |
| `SUPABASE_SERVICE_ROLE_KEY` | Base de datos |
| `EULER_API_KEY` | Leer el LIVE de TikTok |
| `GOOGLE_CLIENT_ID` | Iniciar sesión con Google |
| `GOOGLE_CLIENT_SECRET` | Iniciar sesión con Google |

- Si en Render también están `TIKTOK_USERNAME`, `SESSION_SECRET`, `STUDIO_PIN` o `CAMERA_ICE_SERVERS`, cópialas igual.
- **No copies** `PUBLIC_BASE_URL` ni `PORT`. La primera apunta a la dirección vieja y rompería el inicio de sesión y el enlace de la cámara.
- No escribas las claves en este repositorio ni en un chat.

Después pulsa **Deploy** para aplicar los cambios.

## 4. Obtener la dirección

1. **Settings → Networking → Generate Domain**. La dirección termina en `.up.railway.app`.
2. Abre `https://TU-DIRECCION/health`. Tiene que mostrar un texto con `ok` y la versión.
3. **Settings → Healthcheck Path**: escribe `/health`.
4. En **Settings → Source**, desactiva los despliegues automáticos. Así, subir cambios a GitHub no corta un LIVE. Para publicar: `Ctrl + K` → **Deploy Latest Commit**.

## 5. Permitir el inicio de sesión con Google

En [Google Cloud Console](https://console.cloud.google.com/apis/credentials), abre el cliente OAuth de la página y agrega en **URI de redireccionamiento autorizados**:

```
https://TU-DIRECCION/auth/google/callback
```

Deja también la de Render mientras se usen las dos.

## 6. Cambiar el iPad

1. Abre la dirección nueva en Safari y agrégala a la pantalla de inicio. Borra el icono viejo.
2. Vuelve a poner el PIN del Studio e inicia sesión con Google. Como la dirección es nueva, el iPad no recuerda nada de la anterior.
3. Toca para conectar el micrófono y acepta el permiso.
4. Si se usa la cámara del iPhone, vuelve a vincularla desde `/camara`.

## 7. Apagar Render

**No dejes las dos páginas encendidas a la vez.** Las dos se conectarían al mismo LIVE y guardarían en la misma base de datos, así que una podría borrar lo que guardó la otra.

Render está suspendido hasta que se renueva su límite, el día 1 de cada mes. Antes de esa fecha, en Render: **Settings → Suspend Web Service**. Si no lo permite estando ya suspendido, hazlo en cuanto vuelva a activarse.

Para volver a Render, suspende primero Railway.

## 8. Vigilar el saldo

- El consumo se ve en Railway, en **Usage**. El tráfico cuesta 0,05 USD por GB.
- Los modelos, dibujos y música pueden salir de GitHub Pages y no gastar ese saldo. Ver «Que el tráfico no se agote» en `GUIA_ACTUALIZACIONES.md`.
- A los 30 días termina la prueba y la página se detiene. Entra a [railway.com/workspace/plans](https://railway.com/workspace/plans), elige **Free** y vuelve a desplegar.
- En el plan gratuito, la página se duerme tras 5 a 10 minutos sin actividad y despierta al abrirla. Con la pantalla abierta o un LIVE conectado sigue despierta.

Condiciones oficiales: [plan gratuito](https://docs.railway.com/pricing/free-plan) y [precios](https://docs.railway.com/pricing/plans).
