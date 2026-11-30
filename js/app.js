// ---------- start, menu, nastavení, průběh hry ----------
import { APP_NAME, RULES, CATS, DIFFS } from './data.js';
import { cleanName } from './util.js';
import { $, el, show, screen, toast, seg } from './ui.js';
import * as store from './store.js';
import { newGame, act, view, fits } from './game.js';
import { draw, resetBoard } from './board.js';
import { Host, Client } from './online.js';
import { initPwa } from './pwa.js';
import base from '../otazky/cs.js';
import { merged, isSnd } from './topics.js';
import { openEditor } from './editor.js';

const rand = Math.random;
// témata ke hře: původní + úpravy z editoru
// bez internetu se zvuková témata nehrají (nahrávky se načítají z Wikimedia Commons)
const withSnd = (t) => Object.values(t.q).flat().some((x) => isSnd(x[2]));
let all = merged(base, store.edits());
let topics = all;
const reloadTopics = () => { all = merged(base, store.edits()); topics = navigator.onLine ? all : all.filter((t) => !withSnd(t)); };
reloadTopics();
addEventListener('online', reloadTopics);
addEventListener('offline', reloadTopics);
let sess = null; // běžící hra: { kind: 'local' | 'host' | 'client', ... }

document.title = APP_NAME;
$('title').textContent = APP_NAME;

// ---------- volby (cíl, počet otázek) ----------
// volby hry; startBtn se vypne, když volbám neodpovídá žádné téma
const avail = (s) => topics.filter((t) => fits(t, s)).length;
function optsInto(box, s, onchange, startBtn) {
  const info = el('p', { class: 'hint' });
  const upd = () => {
    const n = avail(s);
    info.textContent = n ? `Témat pro tyto volby: ${n}` : 'Těmto volbám neodpovídá žádné téma.';
    if (startBtn) startBtn.disabled = !n;
    onchange(s);
  };
  const ch = (k) => (v) => { s[k] = v; upd(); };
  const all = Object.keys(CATS), chips = el('div', { class: 'chips' });
  const paint = () => [...chips.children].forEach((b, i) => b.classList.toggle('on', !s.cats || s.cats.includes(all[i])));
  all.forEach((id) => {
    const b = el('button', { type: 'button' }, CATS[id]);
    b.onclick = () => {
      const cur = s.cats || all;
      const c = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      if (!c.length) return toast('Aspoň jeden okruh musí zůstat.');
      s.cats = c.length === all.length ? null : all.filter((x) => c.includes(x));
      paint(); upd();
    };
    chips.append(b);
  });
  paint();
  box.replaceChildren(
    seg('Obtížnost', Object.keys(DIFFS).map(Number), s.diff, ch('diff'), (d) => DIFFS[d].name),
    el('div', { class: 'opt' }, el('span', {}, 'Okruhy'), chips),
    seg('Hraje se do', RULES.targets, s.target, ch('target'), (v) => `${v} b.`),
    seg('Otázek v kole', RULES.counts, s.count, ch('count')),
    seg('Odkrytí žetonu', [false, true], s.instant, ch('instant'), (v) => (v ? 'Hned po klepnutí' : 'Až po odpovědi')),
    seg('Otázky, jejichž celé znění je až v panelu', [true, false], s.long, ch('long'), (v) => (v ? 'Ano' : 'Ne')),
    info,
  );
  upd();
}

// ---------- menu ----------
function menu() {
  sess = null;
  const g = store.loadGame();
  $('resume').hidden = !(g && g.winner === null);
  show('menu');
}
document.querySelectorAll('[data-back]').forEach((b) => { b.onclick = () => leaveOnline(); });
$('goRules').onclick = () => show('rules');
$('goEditor').onclick = () => openEditor(base, reloadTopics);
$('edBack').onclick = () => openEditor(base, reloadTopics);
$('goSettings').onclick = () => {
  optsInto($('setOpts'), store.settings(), store.saveSettings);
  show('settings');
};

// ---------- hra na jednom zařízení ----------
let local = null; // { names, s }
$('goLocal').onclick = () => {
  local = { names: store.names(), s: store.settings() };
  paintNames();
  optsInto($('localOpts'), local.s, () => {}, $('localStart'));
  show('local');
};
function paintNames() {
  const list = $('names');
  list.replaceChildren(...local.names.map((n, i) => {
    const inp = el('input', { value: n, maxlength: RULES.nameLen, 'aria-label': `Hráč ${i + 1}` });
    inp.oninput = () => { local.names[i] = inp.value; };
    const del = el('button', { class: 'del', 'aria-label': 'Odebrat', disabled: local.names.length <= 1 }, '✕');
    del.onclick = () => { local.names.splice(i, 1); paintNames(); };
    return el('li', {}, inp, del);
  }));
  $('addName').disabled = local.names.length >= RULES.maxPlayers;
}
$('addName').onclick = () => {
  local.names.push(`Hráč ${local.names.length + 1}`);
  paintNames();
  $('names').lastChild.querySelector('input').select();
};
$('localStart').onclick = () => {
  const names = local.names.map((n, i) => cleanName(n, RULES.nameLen) || `Hráč ${i + 1}`);
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return toast('Jména hráčů se nesmí opakovat.');
  store.saveNames(names);
  startLocal(names, local.s);
};
function startLocal(names, s) {
  const g = newGame({ names, ...s, topics, used: store.used(), rand });
  playLocal(g);
}
$('resume').onclick = () => { const g = store.loadGame(); if (g) playLocal(g); };

function playLocal(g) {
  const save = () => { store.saveGame(g); store.saveUsed(g.used); };
  const ctl = {
    me: 'all', on: null, lead: true,
    act: (a) => { if (!act(g, { ...a, p: g.r.turn })) { save(); paint(); } },
    next: () => { if (!act(g, { type: 'next' }, { topics, rand })) { save(); paint(); } },
    again: () => startLocal(g.players.map((p) => p.name), { target: g.target, count: g.count, diff: g.diff ?? 2, cats: g.cats ?? null, instant: !!g.instant, long: g.long ?? true }),
    quit: menu,
  };
  const paint = () => draw(view(g), ctl);
  sess = { kind: 'local', paint };
  save();
  resetBoard();
  show('game');
  paint();
}

// ---------- online: založení ----------
let net = null; // načte se až při první online hře
const loadNet = async () => (net ??= await import('./net.js'));
const WHY = {
  taken: 'Kód je obsazený, zkuste to znovu.', nogame: 'Hra s tímto kódem neexistuje.',
  network: 'Nepodařilo se připojit. Je zařízení online?', version: 'Jiná verze aplikace. Je potřeba ji aktualizovat na všech zařízeních.',
  full: 'Hra je plná.', name: 'Hráč s tímto jménem už ve hře je.', started: 'Hra už začala.',
  lost: 'Spojení se přerušilo.', bye: 'Zakladatel hru ukončil.',
};
let hostNet = null;

$('goHost').onclick = () => {
  $('hostName').value = store.myName();
  $('hostForm').hidden = false; $('hostLobby').hidden = true; $('hostMsg').textContent = '';
  show('host');
};
$('hostGo').onclick = async () => {
  const name = cleanName($('hostName').value, RULES.nameLen);
  if (!name) return $('hostName').focus();
  store.saveMyName(name);
  $('hostGo').disabled = true; $('hostMsg').textContent = '';
  const s = store.settings();
  const h = new Host({ name, ...s, topics, used: store.used(), rand, onchange: () => hostChanged(h) });
  try {
    await loadNet();
    let code;
    for (let k = 0; k < 3 && !hostNet; k++) {
      code = net.newCode();
      try { hostNet = await net.host(code, (c) => h.add(c)); } catch (e) { if (e.message !== 'taken') throw e; }
    }
    if (!hostNet) throw new Error('taken');
    sess = { kind: 'host', h, code };
    $('hostCode').textContent = code;
    $('hostForm').hidden = true; $('hostLobby').hidden = false;
    optsInto($('hostOpts'), { target: h.target, count: h.count, diff: h.diff, cats: h.cats, instant: h.instant, long: h.long }, (v) => h.set(v));
    hostChanged(h);
  } catch (e) {
    $('hostMsg').textContent = WHY[e.message] || WHY.network;
  } finally { $('hostGo').disabled = false; }
};
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}?join=${sess?.code}`;
  try {
    if (navigator.share) await navigator.share({ title: APP_NAME, text: `Kód hry: ${sess.code}`, url });
    else { await navigator.clipboard.writeText(url); toast('Odkaz zkopírován'); }
  } catch { /* zrušeno */ }
};
$('hostStart').onclick = () => { if (sess?.h.start()) { resetBoard(); show('game'); hostChanged(sess.h); } };

function hostChanged(h) {
  if (sess?.h !== h) return;
  if (!h.g) {
    $('hostPlayers').replaceChildren(...h.players.map((p, i) => el('li', {}, p.name + (i === 0 ? ' (zakladatel)' : ''))));
    $('hostStart').disabled = h.players.length < 2 || !avail(h);
    return;
  }
  store.saveUsed(h.g.used);
  draw(view(h.g), {
    me: 0, on: h.players.map((p) => p.on), lead: true,
    act: (a) => h.act({ ...a, p: 0 }), next: () => h.act({ type: 'next' }),
    quit: leaveOnline,
  });
}

// ---------- online: připojení ----------
$('goJoin').onclick = () => openJoin('');
function openJoin(code) {
  $('joinName').value = store.myName();
  $('joinCode').value = code;
  $('joinForm').hidden = false; $('joinLobby').hidden = true; $('joinMsg').textContent = '';
  show('join');
}
$('joinGo').onclick = async () => {
  const name = cleanName($('joinName').value, RULES.nameLen);
  if (!name) return $('joinName').focus();
  store.saveMyName(name);
  $('joinGo').disabled = true; $('joinMsg').textContent = '';
  try {
    await loadNet();
    const code = net.cleanCode($('joinCode').value);
    if (code.length !== net.CODE_LEN) throw new Error('nogame');
    const conn = await net.join(code);
    const c = new Client(conn, name, { onupdate: clientChanged, onend: clientEnded });
    sess = { kind: 'client', c };
  } catch (e) {
    $('joinMsg').textContent = WHY[e.message] || WHY.network;
  } finally { $('joinGo').disabled = false; }
};
$('joinCode').oninput = (e) => { e.target.value = e.target.value.toUpperCase(); };

function clientChanged(c) {
  if (sess?.c !== c) return;
  if (!c.g) {
    $('joinForm').hidden = true; $('joinLobby').hidden = false;
    if (c.lobby) {
      $('joinPlayers').replaceChildren(...c.lobby.players.map((n, i) => el('li', {}, n + (i === c.id ? ' (já)' : ''))));
      const L = c.lobby;
      $('joinOpts').textContent = `${DIFFS[L.diff].name} obtížnost, okruhy: ${L.cats ? L.cats.map((x) => CATS[x]).join(', ') : 'všechny'}. `
        + `Hraje se do ${L.target} b., ${L.count} otázek v kole${L.instant ? ', odkrytí hned po klepnutí' : ''}${L.long ? '' : ', bez otázek s delším zněním'}.`;
    }
    return;
  }
  if (screen() !== 'game') { resetBoard(); show('game'); }
  draw(c.g, { me: c.id, on: c.on, lead: false, act: (a) => c.act(a), quit: leaveOnline });
}
function clientEnded(why) {
  if (sess?.kind !== 'client') return;
  const inGame = screen() === 'game';
  sess = null;
  if (inGame || screen() !== 'join') menu();
  else { $('joinForm').hidden = false; $('joinLobby').hidden = true; }
  (inGame ? toast : (m) => { $('joinMsg').textContent = m; })(WHY[why] || WHY.lost);
}

// odchod z online hry nebo čekárny (i tlačítkem zpět)
function leaveOnline() {
  if (sess?.kind === 'host') {
    if (sess.h.g && sess.h.g.winner === null && !confirm('Ukončit hru pro všechny hráče?')) return;
    sess.h.close();
    setTimeout(() => { hostNet?.close(); hostNet = null; }, 300);
  } else if (sess?.kind === 'client') {
    if (sess.c.g && sess.c.g.winner === null && !confirm('Opustit hru? Vrátit se jde pod stejným jménem.')) return;
    sess.c.leave();
  }
  menu();
}
$('quit').onclick = () => (sess?.kind === 'local' ? menu() : leaveOnline());

// zavření stránky: ostatním dát vědět hned, ne až po vypršení spojení
addEventListener('pagehide', () => {
  if (sess?.kind === 'client') sess.c.conn.send({ t: 'bye' });
  else if (sess?.kind === 'host') sess.h.close();
});

// ---------- start ----------
initPwa(() => screen() === 'game');
const j = new URLSearchParams(location.search).get('join');
if (j) { history.replaceState(null, '', location.pathname); openJoin(j.toUpperCase().slice(0, 5)); }
else menu();

// pro testy
window.__kviz = { get sess() { return sess; } };
