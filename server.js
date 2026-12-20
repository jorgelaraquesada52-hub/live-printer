// Servidor de la impresora de perfiles para TikTok LIVE.
//
// Por qué existe: la librería gratuita tiktok-live-connector es de Node.js y
// NO corre en el navegador. Este servidor lee el LIVE en tiempo real (solo el
// nombre de usuario público, NUNCA la contraseña) y pasa cada evento a la
// página por SSE (Server-Sent Events).
//
// Qué hace:
//  - Conecta al LIVE de un usuario y reintenta solo si se cae (reconexión
//    automática con espera creciente, hasta que Jorge desconecte a mano).
//  - Estado claro en todo momento: desconectado / conectando / conectado /
//    reconectando / error, visible en la página y en /health.
//  - Registra cada evento que entra (hora, tipo, usuario, detalle) en la
//    consola, en memoria (últimos 80, en /log) y en el panel de la página.
//  - Niveles según monedas del regalo: Print desde 1, Big desde 30,
//    Legendary VIP desde 100 (ajustables desde el panel, ver /settings).
//  - Rachas de regalos sin duplicar: se imprime una sola vez al terminar la
//    racha, con el total de monedas; además se ignoran eventos repetidos.
//  - Compartir = solo el nombre, like = corazones, follow = tarjeta,
//    comentario = burbuja. Eso lo dibuja la página; aquí solo se clasifica.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

/* ---------- estado ---------- */
const clients = new Set();          // páginas abiertas (SSE)
let conn = null;                    // conexión actual a TikTok
let desiredUser = '';               // usuario que Jorge quiere seguir ('' = ninguno)
let status = 'desconectado';        // desconectado|conectando|conectado|reconectando|error
let statusMsg = 'Sin conectar. Escribe tu usuario y toca Conectar estando EN LIVE.';
let attempts = 0;                   // intentos seguidos de reconexión
let reconnectTimer = null;
let connecting = false;
const settings = { big: 30, legendary: 100 };   // monedas mínimas por nivel
const eventLog = [];                // últimos eventos, para el panel y /log
const seenIds = new Set();          // ids de eventos ya procesados (anti-duplicado)

/* ---------- utilidades ---------- */
const now = () => new Date().toISOString();
function broadcast(obj) {
  const s = `data: ${JSON.stringify(obj)}\n\n`;
  for (const c of clients) { try { c.write(s); } catch { /* cliente cerrado */ } }
}
function logEvent(kind, name, detail) {
  const entry = { at: now(), kind, name: name || '', detail: detail || '' };
  eventLog.push(entry);
  if (eventLog.length > 80) eventLog.splice(0, eventLog.length - 80);
  console.log(`[${entry.at}] ${kind} @${entry.name} ${entry.detail}`.trim());
  broadcast({ type: 'log', ...entry });
  return entry;
}
function setStatus(next, msg) {
  status = next;
  statusMsg = msg;
  console.log(`[${now()}] estado=${next} ${msg}`);
  broadcast({ type: 'status', state: next, msg, user: desiredUser, attempts });
}
function levelFromCoins(coins) {
  if (coins >= settings.legendary) return { level: '★ LEGENDARY VIP ★', kind: 'legendary' };
  if (coins >= settings.big) return { level: '★ BIG ★', kind: 'big' };
  return { level: '🌹 PRINT', kind: 'rose' };
}
function userOf(d) {
  const u = d?.user || d || {};
  return {
    name: u.uniqueId || u.nickname || d?.uniqueId || 'espectador',
    avatar: u.profilePictureUrl || u.profilePicture?.url?.[0] ||
            u.avatarThumb?.url?.[0] || u.avatarMedium?.url?.[0] || ''
  };
}
function isDuplicate(d) {
  const id = d?.msgId || d?.common?.msgId;
  if (!id) return false;
  if (seenIds.has(id)) return true;
  seenIds.add(id);
  if (seenIds.size > 2000) { // no crecer sin fin en una live larga
    const it = seenIds.values();
    for (let i = 0; i < 1000; i++) seenIds.delete(it.next().value);
  }
  return false;
}

/* ---------- conexión a TikTok LIVE ---------- */
async function openConnection(username) {
  const lib = await import('tiktok-live-connector');
  const { TikTokLiveConnection, WebcastEvent } = lib;
  const c = new TikTokLiveConnection(username, { enableExtendedGiftInfo: true });

  c.on(WebcastEvent.GIFT, d => {
    const user = userOf(d);
    const giftName = d.giftDetails?.giftName || d.giftName || 'regalo';
    const perGift = d.giftDetails?.diamondCount ?? d.diamondCount ?? 1;
    // Racha en curso (giftType 1): no imprimir todavía, solo registrar.
    // Al terminar (repeatEnd) llega el total y se imprime UNA vez.
    if (d.giftType === 1 && !d.repeatEnd) {
      logEvent('racha', user.name, `${giftName} x${d.repeatCount || 1} (esperando fin de racha)`);
      return;
    }
    if (isDuplicate(d)) { logEvent('duplicado', user.name, `${giftName} ignorado`); return; }
    const coins = perGift * (d.repeatCount || 1);
    const lvl = levelFromCoins(coins);
    logEvent('regalo', user.name, `${giftName} = ${coins} monedas → ${lvl.level}`);
    broadcast({ type: 'print', ...user, ...lvl, coins, gift: giftName });
  });

  c.on(WebcastEvent.LIKE, d => {
    const user = userOf(d);
    logEvent('like', user.name, `x${d.likeCount || 1}`);
    broadcast({ type: 'like', ...user, count: d.likeCount || 1 });
  });

  const onFollow = d => {
    const user = userOf(d);
    logEvent('follow', user.name, 'nuevo seguidor');
    broadcast({ type: 'follow', ...user });
  };
  const onShare = d => {
    const user = userOf(d);
    logEvent('compartir', user.name, 'compartió la live');
    broadcast({ type: 'share', ...user });
  };
  if (WebcastEvent.FOLLOW) c.on(WebcastEvent.FOLLOW, onFollow);
  if (WebcastEvent.SHARE) c.on(WebcastEvent.SHARE, onShare);
  c.on(WebcastEvent.SOCIAL, d => {
    const t = String(d.displayType || '');
    if (t.includes('follow') && !WebcastEvent.FOLLOW) onFollow(d);
    else if (t.includes('share') && !WebcastEvent.SHARE) onShare(d);
  });

  c.on(WebcastEvent.CHAT, d => {
    const user = userOf(d);
    const text = String(d.comment || '').slice(0, 90);
    logEvent('comentario', user.name, text);
    broadcast({ type: 'chat', ...user, text });
  });

  if (WebcastEvent.JOIN) c.on(WebcastEvent.JOIN, d => {
    logEvent('entrada', userOf(d).name, 'entró a la live');
  });

  c.on('disconnected', () => {
    if (conn !== c) return;
    conn = null;
    if (desiredUser) {
      setStatus('reconectando', `Se cayó la conexión con @${desiredUser}. Reintentando solo…`);
      scheduleReconnect();
    } else {
      setStatus('desconectado', 'Desconectado del LIVE.');
    }
  });
  c.on('error', e => {
    logEvent('error', desiredUser, String(e?.message || e));
  });

  // Con tiempo límite: si TikTok/el firmante no responde, no quedarse colgado
  // en "conectando"; se corta y entra la reconexión automática.
  await Promise.race([
    c.connect(), // falla si el usuario no está en LIVE
    new Promise((_, reject) => setTimeout(
      () => reject(new Error('TikTok no respondió en 25s (¿estás EN LIVE?)')), 25000))
  ]);
  return c;
}

function scheduleReconnect() {
  if (!desiredUser || reconnectTimer) return;
  attempts++;
  // Espera creciente: 5s, 10s, 20s, 40s y luego cada 60s.
  const delay = Math.min(5000 * 2 ** (attempts - 1), 60000);
  setStatus('reconectando',
    `Sin conexión con @${desiredUser} (¿sigues EN LIVE?). Reintento ${attempts} en ${Math.round(delay / 1000)}s…`);
  reconnectTimer = setTimeout(() => { reconnectTimer = null; tryConnect(); }, delay);
}

async function tryConnect() {
  if (!desiredUser || connecting || conn) return;
  connecting = true;
  setStatus(attempts ? 'reconectando' : 'conectando',
    `Conectando con @${desiredUser}… debes estar EN LIVE.`);
  try {
    conn = await openConnection(desiredUser);
    attempts = 0;
    setStatus('conectado', `✅ Conectado a @${desiredUser}. Esperando eventos…`);
    logEvent('conexion', desiredUser, 'conectado al LIVE');
  } catch (e) {
    conn = null;
    const msg = String(e?.message || e);
    logEvent('error', desiredUser, msg);
    if (desiredUser) scheduleReconnect();
    else setStatus('error', 'No conectó: ' + msg);
  } finally {
    connecting = false;
  }
}

function disconnect(manual) {
  desiredUser = '';
  attempts = 0;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (conn) { try { conn.disconnect(); } catch { /* ya cerrada */ } conn = null; }
  setStatus('desconectado', manual ? 'Desconectado a mano.' : 'Desconectado del LIVE.');
}

/* ---------- servidor web ---------- */
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');

  if (url.pathname === '/health') {
    return json(res, 200, { ok: true, app: 'live-printer', state: status, user: desiredUser, settings });
  }
  if (url.pathname === '/state') {
    return json(res, 200, { state: status, msg: statusMsg, user: desiredUser, attempts, settings });
  }
  if (url.pathname === '/log') {
    return json(res, 200, { events: eventLog.slice(-80) });
  }
  if (url.pathname === '/settings') {
    const big = parseInt(url.searchParams.get('big'), 10);
    const legendary = parseInt(url.searchParams.get('legendary'), 10);
    if (Number.isFinite(big) && big >= 1) settings.big = big;
    if (Number.isFinite(legendary) && legendary > settings.big) settings.legendary = legendary;
    logEvent('ajustes', desiredUser, `Big desde ${settings.big}, Legendary VIP desde ${settings.legendary}`);
    broadcast({ type: 'settings', settings });
    return json(res, 200, { ok: true, settings });
  }
  if (url.pathname === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
      Connection: 'keep-alive', 'X-Accel-Buffering': 'no'
    });
    clients.add(res);
    // Al abrir la página: estado y ajustes actuales, sin esperar al próximo evento.
    res.write(`data: ${JSON.stringify({ type: 'status', state: status, msg: statusMsg, user: desiredUser, attempts })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: 'settings', settings })}\n\n`);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* cerrado */ } }, 25000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }
  if (url.pathname === '/connect') {
    const user = (url.searchParams.get('user') || '').trim().replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{2,30}$/.test(user)) {
      return json(res, 400, { error: 'Usuario no válido. Escribe solo tu usuario de TikTok, sin contraseña.' });
    }
    if (desiredUser !== user) disconnect(false);
    desiredUser = user;
    attempts = 0;
    logEvent('conexion', user, 'Jorge pidió conectar');
    tryConnect(); // no bloquea: el estado llega a la página por SSE
    return json(res, 200, { ok: true, state: status, user });
  }
  if (url.pathname === '/disconnect') {
    disconnect(true);
    return json(res, 200, { ok: true, state: status });
  }

  // La página. no-store: que Chrome nunca muestre una versión vieja guardada.
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(path.join(dir, 'index.html')));
}).listen(PORT, () => console.log(`Impresora en http://localhost:${PORT} (estado: ${status})`));
