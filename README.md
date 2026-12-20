# Live Printer de Jorge 🖨️

Impresora de perfiles para TikTok LIVE, tipo web, sin app de pago.
Nunca pongas tu contraseña de TikTok: solo tu usuario público.

## La verdad de la conexión (verificado)
- TikTok no tiene API oficial para leer regalos. La vía real es la librería
  no oficial `tiktok-live-connector` (Node.js): lee el servicio interno
  Webcast de TikTok solo con el username, sin contraseña.
- Esa librería NO corre en el navegador (Chrome): necesita un backend
  Node mínimo que escuche el LIVE y pase los eventos a la página.
  Por eso hay dos piezas: `index.html` (la impresora) + `server.js`.
- Firmar la conexión WebSocket lo hace un servidor de terceros
  (Euler Stream). El nivel gratis existe pero está muy limitado
  (rate-limit): puede fallar o tardar, sobre todo con muchos usuarios.
- Si TikTok cambia su sistema interno, la conexión se puede caer
  hasta que la librería se actualice. Es el riesgo de todas estas
  páginas (también de las de pago).

## Qué funciona ya
- La impresora vertical 9:16 con fogata, papel saliendo, foto + nombre.
- Niveles: rosa/pequeño = 🌹 PRINT, mediano (10+ monedas) = 🎁 BIG,
  grande (100+ monedas) = ★ LEGENDARY ★ dorado. Fila de espera.
- Modo prueba: botones Rosa / BIG / LEGENDARY / Like / Follow.
- Backend listo: regalos, likes, follows y comentarios del LIVE real
  llegan a la página (probado que el servidor arranca y sirve la página;
  la conexión a un LIVE real solo se puede probar estando en live).

## Cómo abrirla en tu Android (prueba)
1. Abre `index.html` en Chrome y toca los botones de prueba.
   Así se vería en tu live compartiendo pantalla.

## Para conectar tu LIVE real (gratis)
El servidor tiene que estar encendido en algún sitio mientras haces live.
Opciones sin pagar:
1. Una computadora encendida en casa: en esta carpeta
   `npm install` y luego `npm start`, y en el celular abres
   `http://IP-DE-LA-PC:3000` en Chrome (misma Wi-Fi).
2. Un hosting gratis de Node (ej. Render/Railway free tier, con límites):
   subes esta carpeta, comando de arranque `npm start`, y abres la
   URL que te den en Chrome del celular.
3. En TikTok: + → LIVE → Juegos para móviles, compartes pantalla,
   vuelves a Chrome, escribes tu usuario y tocas Conectar
   (tienes que estar ya en live).

## Riesgos
- Conexión no oficial: TikTok puede cambiarla y dejar de funcionar.
- El firmante gratis (Euler Stream) limita mucho: si falla, reintenta.
- No compartas la URL de tu servidor con desconocidos.
- Los regalos se imprimen al terminar la racha, para no duplicar.
