// Náhrada js/net.js pro tests/browser.js: stejné rozhraní, přenos přes BroadcastChannel
// mezi záložkami jednoho prohlížeče (bez PeerJS a bez sítě).
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 5;
export const newCode = () => Array.from({ length: CODE_LEN }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
export const cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);

function mk(ch, me, to) {
  const q = [];
  let fn = null, open = true;
  const c = {
    send: (d) => { if (open) ch.postMessage({ k: 'm', from: me, to, d }); },
    listen: (f) => { fn = f; q.splice(0).forEach(f); },
    close: () => { if (!open) return; open = false; ch.postMessage({ k: 'close', from: me, to }); c.onclose?.(); },
    onclose: null,
    recv: (d) => (fn ? fn(d) : q.push(d)),
    lost: () => { if (open) { open = false; c.onclose?.(); } },
  };
  return c;
}

export async function host(code, onconn) {
  const ch = new BroadcastChannel('fake-' + code);
  const conns = new Map();
  ch.onmessage = ({ data: m }) => {
    if (m.k === 'conn') {
      const c = mk(ch, 'host', m.from);
      conns.set(m.from, c);
      ch.postMessage({ k: 'ok', to: m.from });
      onconn(c);
    } else if (m.to === 'host' && conns.has(m.from)) {
      if (m.k === 'm') conns.get(m.from).recv(m.d);
      else if (m.k === 'close') conns.get(m.from).lost();
    }
  };
  return { close: () => ch.close() };
}

export async function join(code) {
  const ch = new BroadcastChannel('fake-' + code);
  const me = 'c' + Math.random().toString(36).slice(2);
  return new Promise((resolve, reject) => {
    const c = mk(ch, me, 'host');
    const t = setTimeout(() => reject(new Error('nogame')), 1500);
    ch.onmessage = ({ data: m }) => {
      if (m.to !== me) return;
      if (m.k === 'ok') { clearTimeout(t); resolve(c); } else if (m.k === 'm') c.recv(m.d);
      else if (m.k === 'close') c.lost();
    };
    ch.postMessage({ k: 'conn', from: me });
  });
}
