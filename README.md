# Club de Fans MVP · Placas Holográficas 3D para iPad (Sin App Store)

Aplicación web interactiva (PWA) con placas coleccionables 3D holográficas para mostrar **MVPs de niveles altos (30–50) por defecto** e **interrumpir automáticamente** con una animación premium cada vez que alguien sube de nivel en el **Club de Fans de tu TikTok LIVE**.

## Características principales

- **Encendido en 1 clic (`⚡ ENCENDER PANTALLA`)**: activa sonido, pantalla despierta (Wake Lock), carrusel MVP 3D y detección automática de tu TikTok LIVE (reintenta solo cuando inicias transmisión).
- **10 Niveles de Calidad Visual (sube cada 5 niveles hasta Nivel 50)**:
  - Nv. 1–4: Obsidiana Rubí
  - Nv. 5–9: Acero Cobalto
  - Nv. 10–14: Esmeralda Cristal
  - Nv. 15–19: Amatista Real
  - Nv. 20–24: Oro Imperial
  - Nv. 25–29: Platino Estelar
  - Nv. 30–34: Diamante MVP *(vitral tríptico + halo)*
  - Nv. 35–39: Solar Obsidiana MVP
  - Nv. 40–44: Espectro Cósmico MVP
  - **Nv. 45–50: Holográfico Supremo / Mythic 50** *(placa 3D acrílica con grosor físico, foil holográfico arcoíris, vitral arquitectónico, destellos de estrella de 4 puntas sincronizados y corona)*
- **5 animaciones de entrada/interrupción**: Giro 3D Holográfico, Ascenso Imperial, Impacto Prismático, Portal Celestial y Destello Cinematográfico.
- **Studio Interactivo en la web**: cambia tipografía, colores del nombre/acento, tiempos, qué se muestra y qué no, gestiona tus MVPs y prueba cualquier nivel del 1 al 50 al instante.

---

## Opción A: Subirla a internet GRATIS (Render · Sin tener PC prendida)

1. Sube esta carpeta a un repositorio de GitHub.
2. Entra a [render.com](https://render.com) → **New +** → **Blueprint** (o **Web Service**) y conecta tu repositorio (`render.yaml` ya viene configurado).
3. Render te dará una URL fija (ej. `https://tu-club-mvp.onrender.com`).
4. Ábrela en **Safari en tu iPad** → **Compartir** → **Agregar a pantalla de inicio**.
5. Cada vez que hagas LIVE, solo abre el ícono y toca **⚡ ENCENDER PANTALLA**.

> También funciona en **Railway**, sin tarjeta: sigue los pasos de [MUDANZA_A_RAILWAY.md](MUDANZA_A_RAILWAY.md).

## Opción B: Probarla ahora mismo en tu PC + iPad (Wi-Fi)

```powershell
cd C:\Users\cjcc1\.gemini\antigravity\scratch\tiktok-fanclub-ipad
npm start
```

- Abre `http://localhost:3000` en tu PC para ver la muestra interactiva ahora mismo.
- Abre `http://<TU_IP_LOCAL>:3000` en Safari en tu iPad (aparece en la consola al iniciar) y agrégala a la pantalla de inicio.
- Usa `http://<TU_IP_LOCAL>:3000/control` si quieres controlarla a distancia desde otro dispositivo.
