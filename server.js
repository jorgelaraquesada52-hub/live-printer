// Backend mínimo: la librería tiktok-live-connector es de Node.js, NO corre en el navegador.
// Este servidor lee el LIVE (solo username, sin contraseña) y pasa eventos a la página por SSE.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const clients = new Set();
let conn = null;
const send = obj => { const s = `data: ${JSON.stringify(obj)}\n\n`; clients.forEach(c => c.write(s)); };

function levelFromCoins(coins) {
  if (coins >= 100) return { level: '★ LEGENDARY ★', kind: 'legendary' };
  if (coins >= 10) return { level: '🎁 BIG', kind: 'big' };
  return { level: '🌹 PRINT', kind: 'rose' };
}
function userOf(d) {
  const u = d.user || d;
  return {
    name: u.uniqueId || u.nickname || 'espectador',
    avatar: u.profilePictureUrl || u.profilePicture?.url?.[0] || u.avatarThumb?.url?.[0] || ''
  };
}

async function connectLive(username) {
  let lib;
  try { lib = await import('tiktok-live-connector'); }
  catch { throw new Error('Falta instalar: npm install (en esta carpeta)'); }
  if (conn) { try { conn.disconnect(); } catch {} conn = null; }
  const { TikTokLiveConnection, WebcastEvent } = lib;
  conn = new TikTokLiveConnection(username, { enableExtendedGiftInfo: true });
  conn.on(WebcastEvent.GIFT, d => {
    // Regalos en racha: imprimir solo al terminar la racha (repeatEnd) para no duplicar.
    if (d.giftType === 1 && !d.repeatEnd) return;
    const coins = (d.giftDetails?.diamondCount ?? d.diamondCount ?? 1) * (d.repeatCount || 1);
    send({ type: 'print', ...userOf(d), ...levelFromCoins(coins), coins, msg: `¡Gracias por tu ${d.giftDetails?.giftName || 'regalo'}!` });
  });
  // Likes: corazones en pantalla, NO imprimen (si no, la cola se satura).
  conn.on(WebcastEvent.LIKE, d => send({ type: 'like', ...userOf(d), count: d.likeCount || 1 }));
  conn.on(WebcastEvent.SOCIAL, d => {
    const t = d.displayType || '';
    if (t.includes('follow')) send({ type: 'follow', ...userOf(d) });
    else if (t.includes('share')) send({ type: 'share', ...userOf(d) });
  });
  // Comentarios: burbujas flotantes con foto y texto.
  conn.on(WebcastEvent.CHAT, d => send({ type: 'chat', ...userOf(d), text: String(d.comment || '').slice(0, 90) }));
  conn.on('disconnected', () => send({ type: 'status', msg: 'Desconectado del LIVE.' }));
  conn.on('error', e => send({ type: 'status', msg: 'Error: ' + (e?.message || e) }));
  await conn.connect(); // falla si el usuario no está en live
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end('{"ok":true,"app":"live-printer"}'); return;
  }
  if (url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(': conectado\n\n');
    clients.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); }); return;
  }
  if (url.pathname === '/connect') {
    const user = (url.searchParams.get('user') || '').replace(/^@/, '');
    try { await connectLive(user); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); }
    catch (e) { res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'No conectó: ' + (e?.message || e) + ' (¿estás en LIVE?)' })); }
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(path.join(dir, 'index.html')));
}).listen(process.env.PORT || 3000, () => console.log('Live Printer en http://localhost:' + (process.env.PORT || 3000)));
