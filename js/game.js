// ---------- pravidla hry (bez DOM a sítě) ----------
// Stav hry g je čistý objekt (jde uložit i poslat). Všechny změny jdou přes act().
// Kolo: jedno téma, count otázek dokola. Hráči se střídají; kdo je na tahu, vybere otázku
// a odpoví. Správně = +1 bod do kola a hraje další. Špatně = konec kola pro hráče a 0 bodů
// z kola. Vzdát = konec kola pro hráče, body z kola si nechá. Kolo končí, když jsou odkryté
// všechny otázky nebo ve hře nikdo nezůstal. Vyhrává, kdo po kole má aspoň target bodů
// a je sám první; při shodě na prvním místě se hraje dál.
import { shuffle, clone } from './util.js';
import { DIFFS, MIX, IN_BAND } from './data.js';
import { panelOnly, isSnd } from './topics.js';

// stav žetonu: null = zakrytý, 'ok' / 'bad' = odkrytý při hře, 'end' = odkrytý po konci kola
// out[p]: null = hraje, 'pass' = vzdal, 'bad' = odpověděl špatně
// typy: 'ano' (odkrývají se jen položky s odpovědí ano; odkrytí „ne“ = chyba), 'volba' (jedna z r.opt), 'poradi' (místo 1..count podle hodnoty v, r.sort),
// 'text' (odpověď potvrdí hráč). U 'ano', 'volba' a 'poradi' hra vyhodnotí odpověď sama.
// g.instant: pick rovnou odkryje (ano/ne vyhodnotí, jinak 'check' i pro volbu a pořadí);
//   otázku s celým zněním jen v panelu (panelOnly) první pick jen vybere, odkryje druhý pick nebo 'reveal';
//   zvukovou otázku (isSnd) pick jen vybere, odkryje 'reveal'
// phase: 'pick' (výběr otázky) → 'answer' (otázka vybraná, jde přepnout na jinou) → u typu 'text' 'check'
//        (odpověď odkrytá, čeká se na potvrzení) → zpět 'pick'; po kole 'end'

// volby hry: target, count, diff (1–3), cats (pole id okruhů, null = všechny),
// instant (klepnutí na žeton hned odkryje odpověď), long (i otázky s celým zněním jen v panelu)
export function newGame({ names, target, count, diff = 2, cats = null, instant = false, long = true, topics, used = [], rand }) {
  const g = {
    players: names.map((name) => ({ name, score: 0 })),
    target, count, diff, cats, instant, long, used: [...used], roundNo: 0, r: null, winner: null,
  };
  newRound(g, topics, rand);
  return g;
}

// otázky tématu jako [{ x: položka, lv: úroveň }]; long = false vynechá otázky, jejichž celé
// znění se na žeton nevejde (je jen v panelu)
const items = (t, long = true) => Object.entries(t.q)
  .flatMap(([lv, arr]) => arr.filter((x) => long || !panelOnly(x[3])).map((x) => ({ x, lv: +lv })));

// hraje se téma při daných volbách? (okruh, dost otázek, dost otázek v pásmu obtížnosti)
export function fits(t, { count, diff = 2, cats = null, long = true }) {
  if (cats && !cats.includes(t.cat)) return false;
  const it = items(t, long), lo = DIFFS[diff].lo;
  return it.length >= count && it.filter((i) => i.lv >= lo && i.lv <= lo + 2).length >= Math.ceil(count * IN_BAND);
}

// n otázek z pásma lo..lo+2 v poměru MIX; chybějící se doplní z nejbližších úrovní
function pickLv(list, n, lo, rand) {
  const quota = MIX.map((m) => Math.round(n * m));
  quota[1] = n - quota[0] - quota[2];
  const out = [];
  quota.forEach((k, j) => out.push(...shuffle(list.filter((i) => i.lv === lo + j), rand).slice(0, k)));
  const rest = shuffle(list.filter((i) => !out.includes(i)), rand)
    .sort((a, b) => Math.abs(a.lv - lo - 1) - Math.abs(b.lv - lo - 1));
  return out.concat(rest.slice(0, n - out.length));
}

function pickItems(t, n, diff, long, rand) {
  const it = items(t, long), lo = DIFFS[diff].lo;
  if (t.typ !== 'ano') return pickLv(it, n, lo, rand);
  // ano/ne: zhruba půl na půl, aspoň 2 od každého
  const yes = it.filter((i) => i.x[1]), no = it.filter((i) => !i.x[1]);
  let ny = Math.round(n / 2 + (rand() < 0.5 ? -1 : 0));
  ny = Math.max(2, Math.min(ny, yes.length, n - 2));
  ny = Math.max(ny, n - no.length);
  return pickLv(yes, ny, lo, rand).concat(pickLv(no, n - ny, lo, rand));
}

export function newRound(g, topics, rand) {
  const opt = { count: g.count, diff: g.diff ?? 2, cats: g.cats ?? null, long: g.long ?? true };
  let fit = topics.filter((t) => fits(t, opt));
  if (!fit.length) fit = topics.filter((t) => items(t).length >= g.count); // pojistka
  let pool = fit.filter((t) => !g.used.includes(t.id));
  if (!pool.length) { g.used = g.used.filter((id) => !fit.some((t) => t.id === id)); pool = fit; }
  const t = pool[Math.floor(rand() * pool.length)];
  g.used.push(t.id);
  const n = g.players.length;
  g.r = {
    id: t.id, cat: t.cat, t: t.t, typ: t.typ, opt: t.opt || null, sort: t.sort || null, unit: t.unit || null,
    q: shuffle(pickItems(t, g.count, opt.diff, opt.long, rand), rand).map(({ x: [k, a, img, full], lv }) => ({ k, a, img: img || null, full: full || null, lv })),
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
      // okamžité odkrytí: klepnutí hned odkryje; otázku s celým zněním jen v panelu nejdřív vybere
      // (přečíst) a odkryje druhé klepnutí; zvuk jen vybere (přehrát), odkryje se tlačítkem
      const q = r.q[a.i], twoStep = panelOnly(q.full), snd = isSnd(q.img);
      if (g.instant && r.phase === 'answer' && r.sel === a.i) return snd ? null : reveal(g);
      r.sel = a.i; r.phase = 'answer'; r.last = null;
      if (g.instant && !twoStep && !snd) return reveal(g);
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
      if (r.phase !== 'answer' || (!g.instant && r.typ !== 'text' && r.typ !== 'ano')) return 'phase';
      return reveal(g);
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

// odkrytí vybrané otázky: ano/ne se vyhodnotí (odkrývá se jen „ano“), jinak potvrdí hráč
function reveal(g) {
  const r = g.r;
  if (r.typ === 'ano') resolve(g, r.q[r.sel].a === true);
  else r.phase = 'check';
  return null;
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
