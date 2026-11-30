// ---------- spojení přes internet (WebRTC přes PeerJS) ----------
// Převzato z Braindamage. Knihovna lib/peerjs.min.js se načte až při první online hře.
// Veřejný zprostředkovatel PeerJS jen propojí zařízení; data jdou přímo mezi nimi
// (případně přes přenosový server PeerJS). Zakladatel přijímá víc spojení najednou.
const PREFIX = 'dokola-kviz-';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bez snadno zaměnitelných znaků
export const CODE_LEN = 5;
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LEN)), (x) => ABC[x % ABC.length]).join('');
export const cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);

let lib = null;
function loadLib() {
  lib ??= new Promise((resolve, reject) => {
    if (window.Peer) return resolve();
    const s = document.createElement('script');
    s.src = './lib/peerjs.min.js';
    s.onload = resolve;
    s.onerror = () => { lib = null; reject(new Error('network')); };
    document.head.append(s);
  });
  return lib;
}

// jen pro testy: vlastní zprostředkovatel v localStorage 'kviz-peer' ({ host, port, path, secure })
function opts() {
  try { return JSON.parse(localStorage.getItem('kviz-peer')) || {}; } catch { return {}; }
}

// obal spojení: send, listen (zprávy došlé před listen se podrží), close, onclose
function wrap(conn, closeAll) {
  const queue = [];
  let onmsg = null, closed = false;
  const c = {
    send: (m) => { if (conn.open) conn.send(m); },
    close: () => (closeAll ? closeAll() : conn.close()),
    listen: (fn) => { onmsg = fn; queue.splice(0).forEach(fn); },
    onclose: null,
  };
  const lost = () => { if (!closed) { closed = true; c.onclose?.(); } };
  conn.on('data', (d) => (onmsg ? onmsg(d) : queue.push(d)));
  conn.on('close', lost);
  conn.on('error', lost);
  return c;
}

// chyby: 'taken' (kód obsazený), 'nogame' (hra s kódem neexistuje), 'network'
const errType = (e) => (e?.type === 'unavailable-id' ? 'taken' : e?.type === 'peer-unavailable' ? 'nogame' : 'network');

// Založí hru s kódem. Každé nové spojení předá onconn(spojení). Vrací { close() }.
export async function host(code, onconn, onlost) {
  await loadLib();
  const peer = new window.Peer(PREFIX + code, opts());
  await new Promise((resolve, reject) => {
    peer.on('open', resolve);
    peer.on('error', (e) => reject(new Error(errType(e))));
  });
  peer.on('connection', (conn) => conn.on('open', () => onconn(wrap(conn))));
  // ztráta spojení se zprostředkovatelem: zkusit znovu, stávající spojení běží dál
  peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { onlost?.(); } }, 2000); });
  return { close: () => peer.destroy() };
}

// Připojí se ke hře s kódem. Vrací spojení.
export async function join(code) {
  await loadLib();
  const peer = new window.Peer(opts());
  return new Promise((resolve, reject) => {
    let done = false;
    const fail = (e) => { if (done) return; done = true; peer.destroy(); reject(new Error(errType(e))); };
    peer.on('error', fail);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', () => { if (done) return; done = true; resolve(wrap(conn, () => peer.destroy())); });
    });
    setTimeout(() => fail({ type: 'network' }), 20000);
  });
}
