// ---------- pravidla hry (bez DOM a sítě) ----------
// Stav hry g je čistý objekt (jde uložit i poslat). Všechny změny jdou přes act().
// Kolo: jedno téma, count otázek dokola. Hráči se střídají; kdo je na tahu, vybere otázku
// a odpoví. Správně = +1 bod do kola a hraje další. Špatně = konec kola pro hráče a 0 bodů
// z kola. Vzdát = konec kola pro hráče, body z kola si nechá. Kolo končí, když jsou odkryté
// všechny otázky nebo ve hře nikdo nezůstal. Vyhrává, kdo po kole má aspoň target bodů
// a je sám první; při shodě na prvním místě se hraje dál.
import { shuffle, clone } from './util.js';

// stav žetonu: null = zakrytý, 'ok' / 'bad' = odkrytý při hře, 'end' = odkrytý po konci kola
// out[p]: null = hraje, 'pass' = vzdal, 'bad' = odpověděl špatně
// typy: 'ano' (odkrývají se jen položky s odpovědí ano; odkrytí „ne“ = chyba), 'volba' (jedna z r.opt), 'poradi' (místo 1..count podle hodnoty v, r.sort),
// 'text' (odpověď potvrdí hráč). U 'ano', 'volba' a 'poradi' hra vyhodnotí odpověď sama.
// phase: 'pick' (výběr otázky) → 'answer' (otázka vybraná, jde přepnout na jinou) → u typu 'text' 'check'
//        (odpověď odkrytá, čeká se na potvrzení) → zpět 'pick'; po kole 'end'

export function newGame({ names, target, count, topics, used = [], rand }) {
  const g = {
    players: names.map((name) => ({ name, score: 0 })),
    target, count, used: [...used], roundNo: 0, r: null, winner: null,
  };
  newRound(g, topics, rand);
  return g;
}

export function newRound(g, topics, rand) {
  const fit = topics.filter((t) => t.q.length >= g.count);
  let pool = fit.filter((t) => !g.used.includes(t.id));
  if (!pool.length) { g.used = g.used.filter((id) => !fit.some((t) => t.id === id)); pool = fit; }
  const t = pool[Math.floor(rand() * pool.length)];
  g.used.push(t.id);
  const n = g.players.length;
  g.r = {
    id: t.id, t: t.t, typ: t.typ, opt: t.opt || null, sort: t.sort || null, unit: t.unit || null,
    q: shuffle(t.q.slice(), rand).slice(0, g.count).map(([k, a, img, full]) => ({ k, a, img: img || null, full: full || null })),
    st: Array(g.count).fill(null), by: Array(g.count).fill(null), yes: Array(g.count).fill(null),
    pts: Array(n).fill(0), out: Array(n).fill(null),
    turn: g.roundNo % n, sel: null, phase: 'pick', last: null, gain: null,
  };
  if (t.typ === 'poradi') {
    // odpověď = místo mezi vylosovanými položkami, hodnota zůstane ve v
    const r = g.r, ord = r.q.map((q) => q.a).sort((x, y) => (t.sort === 'asc' ? x - y : y - x));
    r.q.forEach((q) => { q.v = q.a; q.a = ord.indexOf(q.v) + 1; });
  }
  g.roundNo++;
}

// vrací null, nebo důvod odmítnutí: 'phase' | 'turn' | 'bad'
// a = { type, p, ... }; ctx = { topics, rand } jen pro 'next'
export function act(g, a, ctx) {
  const r = g.r;
  if (a.type === 'next') {
    if (r.phase !== 'end' || g.winner !== null) return 'phase';
    newRound(g, ctx.topics, ctx.rand);
    return null;
  }
  if (r.phase === 'end') return 'phase';
  if (a.p !== r.turn) return 'turn';
  switch (a.type) {
    case 'pick':
      if (r.phase !== 'pick' && r.phase !== 'answer') return 'phase'; // výběr jde volně přepínat
      if (!Number.isInteger(a.i) || r.st[a.i] !== null || a.i >= r.q.length) return 'bad';
      r.sel = a.i; r.phase = 'answer'; r.last = null;
      return null;
    case 'choose': {
      if (r.phase !== 'answer') return 'phase';
      const okV = r.typ === 'volba' ? r.opt.includes(a.v) : r.typ === 'poradi' ? Number.isInteger(a.v) && a.v >= 1 && a.v <= r.q.length : false;
      if (!okV) return 'phase';
      r.yes[r.sel] = a.v;
      resolve(g, a.v === r.q[r.sel].a);
      return null;
    }
    case 'reveal':
      if (r.phase !== 'answer' || (r.typ !== 'text' && r.typ !== 'ano')) return 'phase';
      if (r.typ === 'ano') resolve(g, r.q[r.sel].a === true); // odkrývá se jen „ano“
      else r.phase = 'check';
      return null;
    case 'judge':
      if (r.phase !== 'check' || typeof a.ok !== 'boolean') return 'phase';
      resolve(g, a.ok);
      return null;
    case 'pass':
      if (r.phase !== 'pick' && r.phase !== 'answer') return 'phase';
      r.sel = null; r.phase = 'pick';
      r.out[a.p] = 'pass';
      r.last = { p: a.p, pass: true };
      advance(g, a.p);
      return null;
  }
  return 'bad';
}

function resolve(g, ok) {
  const r = g.r, p = r.turn, i = r.sel;
  r.st[i] = ok ? 'ok' : 'bad';
  r.by[i] = p;
  if (ok) r.pts[p]++;
  else { r.pts[p] = 0; r.out[p] = 'bad'; }
  r.last = { p, i, ok };
  r.sel = null; r.phase = 'pick';
  advance(g, p);
}

// další hráč na tahu, případně konec kola
function advance(g, from) {
  const r = g.r, n = g.players.length;
  if (!r.st.includes(null) || r.out.every((o) => o)) return endRound(g);
  for (let k = 1; k <= n; k++) {
    const p = (from + k) % n;
    if (!r.out[p]) { r.turn = p; return; }
  }
}

function endRound(g) {
  const r = g.r;
  r.gain = r.pts.map((x, p) => (r.out[p] === 'bad' ? 0 : x));
  g.players.forEach((pl, p) => { pl.score += r.gain[p]; });
  r.st = r.st.map((s) => s ?? 'end');
  r.phase = 'end'; r.sel = null; r.turn = -1;
  const top = Math.max(...g.players.map((p) => p.score));
  const leaders = g.players.map((p, i) => (p.score === top ? i : -1)).filter((i) => i >= 0);
  if (top >= g.target && leaders.length === 1) g.winner = leaders[0];
}

// co smí vidět hráči: odpovědi zakrytých otázek se neposílají
export function view(g) {
  const v = clone(g);
  delete v.used;
  v.r.q.forEach((q, i) => {
    if (v.r.st[i] === null && !(v.r.phase === 'check' && v.r.sel === i)) { delete q.a; delete q.v; }
  });
  return v;
}

// kolik je ještě zakrytých otázek
export const hidden = (r) => r.st.filter((s) => s === null).length;
