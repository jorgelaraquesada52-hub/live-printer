# Subir la Live Printer gratis (Render, sin tarjeta, desde el celular)

Elegido: **Render free**. Verificado dic-2026: web service Node gratis,
sin tarjeta, 512 MB RAM, 750 horas/mes. Duerme tras 15 min sin tráfico
y tarda ~1 min en despertar: abre tu enlace 2 minutos antes de la live.
La página se mantiene despierta sola mientras está abierta.

Descartados: Fly.io (tarjeta tras 7 días), Hugging Face Docker (de pago),
Glitch (cerró), Railway (crédito mensual que se agota y duerme antes),
Northflank (pide método de pago para crear recursos).

## El paso mínimo que solo puede hacer Jorge (una sola vez, ~5 min)
Nadie puede crear la cuenta por ti, y nunca des tu contraseña en el chat.

1. En Chrome del celular entra a **render.com** → **Get Started** →
   entra con tu cuenta de **Google** (sin tarjeta).
2. Render despliega desde un repo Git. Si no tienes GitHub:
   entra a **github.com** → **Sign up** con tu correo, crea un repo
   nuevo llamado `live-printer` (público) y sube los archivos de esta
   carpeta con **Add file → Upload files** (desde el celular se puede;
   el zip hay que descomprimirlo antes o subir archivo por archivo).
3. En Render: **+ New → Blueprint** → conecta ese repo. Render lee
   `render.yaml` solo y crea el servicio gratis. Toca
   **Deploy Blueprint** y espera unos minutos.
   - Alternativa sin Blueprint: **+ New → Web Service** → repo →
     Runtime **Node**, Build `npm install`, Start `npm start`,
     Instance Type **Free** → **Create Web Service**.
4. Render te da tu enlace tipo `https://live-printer-jorge.onrender.com`.
   Ese es tu enlace para siempre. Guárdalo en favoritos de Chrome.

## Usarlo en tu live (Android, sin PC)
1. Abre tu enlace en Chrome 2 minutos antes (despierta el servidor).
2. Prueba los botones Rosa/BIG/LEGENDARY: así se verá.
3. En TikTok: **+ → LIVE → Juegos para móviles** → inicia la live
   compartiendo pantalla.
4. Vuelve a Chrome (la impresora llena la pantalla), escribe tu
   usuario de TikTok (sin contraseña) y toca **Conectar**.
5. Los regalos imprimen solos: rosa = PRINT, 10+ monedas = BIG,
   100+ = LEGENDARY dorado.

## Límites del plan gratis
- Duerme a los 15 min sin visitas; despertar tarda ~1 min.
- 750 horas/mes: sobra para lives diarias.
- La conexión a TikTok es no oficial (librería de terceros + firmante
  gratis con límite): puede fallar algún día; reintenta Conectar.
- No compartas tu enlace con desconocidos: cualquiera podría
  conectarlo a otra live.

## Actualizar la impresora (versión animada, 2026-12-20)
Solo cambian 2 archivos: `index.html` y `server.js`.
1. Descarga el zip nuevo y descomprímelo en el celular.
2. En Chrome entra a github.com → tu repo `live-printer`.
3. Toca **Add file → Upload files**.
4. Selecciona `index.html` y `server.js` descomprimidos
   (mismo nombre = reemplaza los viejos).
5. Abajo toca **Commit changes**.
6. Espera 1-2 minutos: Render se actualiza solo.
7. Abre tu enlace de la impresora y recarga la página.
   Si se ve la versión vieja, cierra la pestaña y ábrela de nuevo.
