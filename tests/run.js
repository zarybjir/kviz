// Testy logiky v Node (bez prohlížeče a bez npm): node tests/run.js [filtr]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng } from '../js/util.js';
import { RULES, PROTO, CATS, DIFFS } from '../js/data.js';
import { newGame, act, view, hidden, fits } from '../js/game.js';
import { Host, Client } from '../js/online.js';
import topics from '../otazky/cs.js';
import { panelOnly, isSnd, problems, merged } from '../js/topics.js';
import { query } from '../js/sound.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv[2];
let fails = 0, count = 0;
function test(name, fn) {
  if (only && !name.includes(only)) return;
  count++;
  try { fn(); console.log('ok  ', name); } catch (e) { fails++; console.log('FAIL', name, '\n   ', e.stack); }
}
function eq(a, b, msg = '') {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${msg} očekáváno ${B}, je ${A}`);
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'podmínka nesplněna'); };

const game = (n = 3, opt = {}) => newGame({ names: Array.from({ length: n }, (_, i) => 'H' + i), target: 20, count: 10, topics, rand: rng(1), ...opt });
const T = (typ) => topics.filter((t) => t.typ === typ);
const ans = (g, i) => g.r.q[i].a;
const free = (g) => g.r.st.indexOf(null);
const all = (t) => Object.values(t.q).flat(); // položky tématu bez úrovní

// ---------- otázky ----------
test('otázky: formát, aspoň 12 položek, bez duplicit', () => {
  const ids = new Set();
  for (const t of topics) {
    ok(t.id && !ids.has(t.id), 'id ' + t.id); ids.add(t.id);
    ok(t.t && ['ano', 'text', 'volba', 'poradi'].includes(t.typ), 'typ ' + t.id);
    if (t.typ === 'volba') ok(Array.isArray(t.opt) && t.opt.length >= 2 && t.opt.length <= 3, `${t.id}: 2–3 možnosti`);
    if (t.typ === 'poradi') {
      ok(['asc', 'desc'].includes(t.sort) && typeof t.unit === 'string', `${t.id}: sort a unit`);
      ok(new Set(all(t).map((x) => x[1])).size === all(t).length, `${t.id}: hodnoty se nesmí opakovat`);
    }
    ok(CATS[t.cat], `${t.id}: okruh ${t.cat}`);
    ok(Object.keys(t.q).every((l) => /^[1-5]$/.test(l)), `${t.id}: úrovně 1–5`);
    ok(all(t).length >= Math.max(...RULES.counts), `${t.id}: málo položek (${all(t).length})`);
    const keys = new Set();
    for (const [k, a, img, full] of all(t)) {
      ok(typeof k === 'string' && k && k.length <= 18, `${t.id}: štítek „${k}“`);
      ok(!keys.has(k.toLowerCase()), `${t.id}: duplicitní „${k}“`); keys.add(k.toLowerCase());
      if (t.typ === 'ano') ok(typeof a === 'boolean', `${t.id}/${k}: odpověď ano/ne`);
      else if (t.typ === 'volba') ok(t.opt.includes(a), `${t.id}/${k}: odpověď mimo možnosti`);
      else if (t.typ === 'poradi') ok(typeof a === 'number' && isFinite(a), `${t.id}/${k}: hodnota`);
      else ok(typeof a === 'string' && a.trim(), `${t.id}/${k}: odpověď`);
      ok(img == null || typeof img === 'string', `${t.id}/${k}: obrázek`);
      ok(full == null || (typeof full === 'string' && full !== k), `${t.id}/${k}: celé znění`);
      if (typeof img === 'string' && img.startsWith('img/')) ok(fs.existsSync(path.join(root, img)), 'chybí ' + img);
    }
    if (t.typ === 'volba') for (const o of t.opt) ok(all(t).filter((x) => x[1] === o).length >= 3, `${t.id}: málo „${o}“`);
    if (t.typ === 'ano') {
      const yes = all(t).filter((x) => x[1]).length;
      ok(yes >= 4 && all(t).length - yes >= 4, `${t.id}: málo ano nebo ne`);
    }
  }
  for (const typ of ['ano', 'text', 'volba', 'poradi']) ok(T(typ).length, 'typ ' + typ);
});

// ---------- pravidla ----------
test('otázky projdou kontrolou editoru, zvuky jdou přehrát, id jsou unikátní', () => {
  for (const t of topics) eq(problems(t), [], t.id);
  eq(new Set(topics.map((t) => t.id)).size, topics.length, 'unikátní id');
  for (const t of topics) for (const x of Object.values(t.q).flat()) if (isSnd(x[2])) ok(query(x[2]).length >= 3, x[2]);
});

test('editor: zakázání, úprava, neplatná úprava se ignoruje', () => {
  const [a, b, c] = topics;
  const ed = JSON.parse(JSON.stringify(b)); ed.t = 'Upravená karta';
  const bad = JSON.parse(JSON.stringify(c)); bad.q = { 1: [['x', 'y']] };
  const m = merged(topics, { [a.id]: { off: true }, [b.id]: { t: ed }, [c.id]: { t: bad } });
  ok(!m.some((t) => t.id === a.id), 'zakázaná vypadne');
  eq(m.find((t) => t.id === b.id).t, 'Upravená karta');
  eq(m.find((t) => t.id === c.id), c, 'neplatná úprava → původní');
  eq(m.length, topics.length - 1);
  ok(problems(bad).length > 0, 'kontrola najde chybu');
});

test('pokrytí: každá obtížnost má témata z každého okruhu', () => {
  for (const diff of Object.keys(DIFFS).map(Number)) {
    for (const count of RULES.counts) {
      const n = topics.filter((t) => fits(t, { count, diff })).length;
      ok(n >= 15, `obtížnost ${diff}, ${count} otázek: jen ${n} témat`);
    }
    for (const c of Object.keys(CATS)) {
      const n = topics.filter((t) => fits(t, { count: 10, diff, cats: [c] })).length;
      ok(n >= 2, `obtížnost ${diff}, okruh ${c}: jen ${n} témat`);
    }
  }
});

test('obtížnost: s vyšší roste úroveň všech otázek, v kole se míchají', () => {
  const avg = {}, mins = {}, maxs = {};
  for (const diff of [1, 2, 3]) {
    let sum = 0, cnt = 0, mixed = 0, rounds = 0;
    mins[diff] = []; maxs[diff] = [];
    for (let s = 1; s <= 200; s++) {
      const g = game(1, { diff, rand: rng(s), count: 10 });
      const lv = g.r.q.map((q) => q.lv);
      sum += lv.reduce((a, b) => a + b, 0); cnt += lv.length; rounds++;
      if (new Set(lv).size >= 2) mixed++;
      mins[diff].push(Math.min(...lv)); maxs[diff].push(Math.max(...lv));
    }
    avg[diff] = sum / cnt;
    ok(mixed / rounds > 0.95, `obtížnost ${diff}: kola nemíchají úrovně`);
  }
  ok(avg[1] + 0.6 < avg[2] && avg[2] + 0.6 < avg[3], `průměrné úrovně ${JSON.stringify(avg)}`);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  ok(mean(mins[1]) < mean(mins[2]) && mean(mins[2]) < mean(mins[3]), 'roste i nejlehčí otázka kola');
  ok(mean(maxs[1]) < mean(maxs[2]) && mean(maxs[2]) < mean(maxs[3]), 'roste i nejtěžší otázka kola');
});

test('okruhy: hrají se jen zvolené', () => {
  for (let s = 1; s <= 30; s++) {
    const g = game(1, { cats: ['spo', 'jaz'], rand: rng(s) });
    ok(['spo', 'jaz'].includes(g.r.cat), 'okruh ' + g.r.cat);
  }
});

test('ano/ne: v kole jsou aspoň 2 „ano“ i 2 „ne“', () => {
  for (let s = 1; s <= 200; s++) for (const count of RULES.counts) {
    const g = game(1, { topics: T('ano'), rand: rng(s), count, diff: 1 + (s % 3) });
    const y = g.r.q.filter((q) => q.a).length;
    ok(y >= 2 && count - y >= 2, `${g.r.id}: ${y} ano z ${count}`);
  }
});

test('okamžité odkrytí: klepnutí odkryje, otázku s celým zněním až druhé', () => {
  let g = game(2, { topics: T('ano'), instant: true });
  const i = g.r.q.findIndex((q) => !panelOnly(q.full) && q.a);
  act(g, { type: 'pick', p: 0, i });
  eq(g.r.st[i], 'ok'); eq(g.r.turn, 1);
  g = game(2, { topics: T('poradi'), instant: true });
  act(g, { type: 'pick', p: 0, i: 0 });
  eq(g.r.phase, 'check'); ok('a' in view(g).r.q[0] && 'v' in view(g).r.q[0], 'pořadí je vidět');
  act(g, { type: 'judge', p: 0, ok: true }); eq(g.r.pts, [1, 0]);
  const longT = [{ id: 'dlouhe', cat: 'zem', t: 'Test', typ: 'text', q: { 2: Array.from({ length: 12 }, (_, i) => ['k' + i, 'a',
    null, i % 2 ? 'Velmi dlouhé znění otázky, které se na žeton nevejde ' + i : null]) } }];
  let f = -1;
  for (let s = 1; f < 0; s++) { g = game(2, { topics: longT, instant: true, rand: rng(s) }); f = g.r.q.findIndex((q) => panelOnly(q.full)); }
  const nf = g.r.q.findIndex((q) => !panelOnly(q.full));
  act(g, { type: 'pick', p: 0, i: f });
  eq(g.r.phase, 'answer', 'celé znění: jen výběr'); ok(!('a' in view(g).r.q[f]), 'odpověď ještě skrytá');
  act(g, { type: 'pick', p: 0, i: f });
  eq(g.r.phase, 'check', 'druhé klepnutí odkryje');
  if (nf >= 0) {
    const s2 = JSON.parse(JSON.stringify(g));
    s2.r.phase = 'pick'; s2.r.sel = null; s2.r.st = s2.r.st.map(() => null); s2.r.turn = 0;
    act(s2, { type: 'pick', p: 0, i: f }); eq(act(s2, { type: 'reveal', p: 0 }), null); eq(s2.r.phase, 'check', 'tlačítko Odkrýt');
  }
  g = game(2, { topics: T('volba') });
  act(g, { type: 'pick', p: 0, i: 0 }); eq(act(g, { type: 'reveal', p: 0 }), 'phase', 'bez okamžitého odkrytí se volba neodkrývá');
});

test('bez otázek s delším zněním: žádná položka s full, témata stále pokrytá', () => {
  for (const diff of [1, 2, 3]) {
    const n = topics.filter((t) => fits(t, { count: 10, diff, long: false })).length;
    ok(n >= 15, `obtížnost ${diff}: jen ${n} témat`);
    for (let s = 1; s <= 60; s++) {
      const g = game(1, { diff, long: false, rand: rng(s) });
      ok(g.r.q.every((q) => !panelOnly(q.full)), `${g.r.id}: otázka s celým zněním jen v panelu`);
    }
  }
  const longOnly = { id: 'x', cat: 'zem', t: 'x', typ: 'text', q: { 2: Array.from({ length: 12 }, (_, i) => ['k' + i, 'a', null, 'x'.repeat(60)]) } };
  ok(!fits(longOnly, { count: 8, long: false }) && fits(longOnly, { count: 8, long: true }), 'téma jen s dlouhými otázkami se nehraje');
});

test('starší uložená hra bez obtížnosti a okruhů pokračuje', () => {
  const g = game(2);
  delete g.diff; delete g.cats; delete g.instant; delete g.long;
  for (const p of [0, 1]) act(g, { type: 'pass', p });
  eq(act(g, { type: 'next' }, { topics, rand: rng(4) }), null);
  eq(g.r.q.length, 10);
});

test('nová hra: téma, počet otázek, první na tahu', () => {
  for (const count of RULES.counts) {
    const g = game(3, { count });
    eq(g.r.q.length, count); eq(hidden(g.r), count); eq(g.r.turn, 0); eq(g.r.phase, 'pick');
  }
});

test('cizí tah a neplatné akce se odmítnou', () => {
  const g = game();
  eq(act(g, { type: 'pick', p: 1, i: 0 }), 'turn');
  eq(act(g, { type: 'pick', p: 0, i: 99 }), 'bad');
  eq(act(g, { type: 'reveal', p: 0 }), 'phase');
  eq(act(g, { type: 'judge', p: 0, ok: true }), 'phase');
  eq(act(g, { type: 'next' }, {}), 'phase');
  eq(act(g, { type: 'nesmysl', p: 0 }), 'bad');
  eq(act(g, { type: 'pick', p: 0, i: 0 }), null);
  eq(act(g, { type: 'pick', p: 0, i: 1 }), null, 'výběr jde přepnout');
  eq(g.r.sel, 1); eq(g.r.phase, 'answer');
  eq(act(g, { type: 'back', p: 0 }), 'bad', 'zpět už není');
});

function textGame(n = 3, opt = {}) {
  return game(n, { topics: T('text'), ...opt });
}

test('text: správně +1 a hraje další, špatně 0 a ven', () => {
  const g = textGame();
  act(g, { type: 'pick', p: 0, i: 0 });
  eq(act(g, { type: 'choose', p: 0, v: 'x' }), 'phase');
  act(g, { type: 'reveal', p: 0 });
  eq(g.r.phase, 'check');
  act(g, { type: 'judge', p: 0, ok: true });
  eq(g.r.pts, [1, 0, 0]); eq(g.r.turn, 1); eq(g.r.st[0], 'ok');
  act(g, { type: 'pick', p: 1, i: 1 }); act(g, { type: 'reveal', p: 1 }); act(g, { type: 'judge', p: 1, ok: true });
  act(g, { type: 'pick', p: 2, i: 2 }); act(g, { type: 'reveal', p: 2 }); act(g, { type: 'judge', p: 2, ok: false });
  eq(g.r.out, [null, null, 'bad']); eq(g.r.turn, 0);
  act(g, { type: 'pick', p: 0, i: 3 }); act(g, { type: 'reveal', p: 0 }); act(g, { type: 'judge', p: 0, ok: true });
  eq(g.r.turn, 1, 'vypadlý se přeskakuje');
  act(g, { type: 'pass', p: 1 });
  eq(g.r.turn, 0, 'zbyl jen jeden');
  act(g, { type: 'pick', p: 0, i: 4 }); act(g, { type: 'reveal', p: 0 }); act(g, { type: 'judge', p: 0, ok: false });
  eq(g.r.phase, 'end');
  eq(g.r.gain, [0, 1, 0]); eq(g.players.map((p) => p.score), [0, 1, 0]);
  ok(g.r.st.every((s) => s), 'po kole odkryto vše');
});

test('ano/ne: odkrývá se jen ano, ne = chyba; kolo končí až vzdáním nebo odkrytím všeho', () => {
  const g = game(2, { topics: T('ano') });
  const yes = g.r.q.map((q, i) => (q.a ? i : -1)).filter((i) => i >= 0), no = g.r.q.findIndex((q) => !q.a);
  ok(yes.length && no >= 0, 'téma má ano i ne');
  act(g, { type: 'pick', p: 0, i: yes[0] }); eq(act(g, { type: 'reveal', p: 0 }), null);
  eq(g.r.pts, [1, 0]); eq(g.r.st[yes[0]], 'ok'); eq(g.r.turn, 1);
  act(g, { type: 'pick', p: 1, i: no }); act(g, { type: 'reveal', p: 1 });
  eq(g.r.out, [null, 'bad']); eq(g.r.st[no], 'bad'); eq(g.r.turn, 0);
  for (const i of yes.slice(1)) { act(g, { type: 'pick', p: 0, i }); act(g, { type: 'reveal', p: 0 }); }
  eq(g.r.phase, 'pick', 'kolo neskončí, i když zbyla jen ne');
  act(g, { type: 'pass', p: 0 });
  eq(g.r.phase, 'end'); eq(g.r.gain, [yes.length, 0]);
  ok(g.r.st.includes('end'), 'zbylá ne se odkryjí');
});

test('volba: vyhodnotí se sama, jen platná možnost', () => {
  const g = game(2, { topics: T('volba') });
  act(g, { type: 'pick', p: 0, i: 0 });
  eq(act(g, { type: 'choose', p: 0, v: 'nesmysl' }), 'phase');
  eq(act(g, { type: 'reveal', p: 0 }), 'phase');
  act(g, { type: 'choose', p: 0, v: ans(g, 0) });
  eq(g.r.pts, [1, 0]);
  const wrong = g.r.opt.find((o) => o !== ans(g, 1));
  act(g, { type: 'pick', p: 1, i: 1 }); act(g, { type: 'choose', p: 1, v: wrong });
  eq(g.r.out, [null, 'bad']); eq(g.r.yes[1], wrong);
  ok(!('a' in view(g).r.q[2]), 'view skrývá volbu');
});

test('pořadí: místo mezi vylosovanými položkami podle sort', () => {
  for (const t of T('poradi')) for (const count of RULES.counts) {
    if (all(t).length < count) continue;
    const g = game(2, { topics: [t], count });
    const ranks = g.r.q.map((q) => q.a).sort((a, b) => a - b);
    eq(ranks, Array.from({ length: count }, (_, i) => i + 1), t.id);
    const best = g.r.q.find((q) => q.a === 1).v, vs = g.r.q.map((q) => q.v);
    eq(best, t.sort === 'asc' ? Math.min(...vs) : Math.max(...vs), t.id + ' směr');
  }
  const g = game(2, { topics: T('poradi'), count: 8 });
  act(g, { type: 'pick', p: 0, i: 0 });
  eq(act(g, { type: 'choose', p: 0, v: 9 }), 'phase');
  eq(act(g, { type: 'choose', p: 0, v: '1' }), 'phase');
  ok(!('v' in view(g).r.q[0]) && !('a' in view(g).r.q[0]), 'view skrývá místo i hodnotu');
  act(g, { type: 'choose', p: 0, v: ans(g, 0) });
  eq(g.r.pts, [1, 0]); ok('v' in view(g).r.q[0], 'po odkrytí je hodnota vidět');
});

test('vzdát i během otázky, body z kola zůstanou', () => {
  const g = textGame(2);
  act(g, { type: 'pick', p: 0, i: 0 }); act(g, { type: 'reveal', p: 0 }); act(g, { type: 'judge', p: 0, ok: true });
  act(g, { type: 'pick', p: 1, i: 1 }); act(g, { type: 'pass', p: 1 });
  eq(g.r.st[1], null, 'otázka zůstane zakrytá');
  act(g, { type: 'pick', p: 0, i: 2 });
  eq(act(g, { type: 'pass', p: 0 }), null);
  eq(g.r.phase, 'end'); eq(g.r.gain, [1, 0]);
  eq(act(g, { type: 'pass', p: 0 }), 'phase');
  eq(act(g, { type: 'reveal', p: 0 }), 'phase');
  eq(act(g, { type: 'check', p: 0 }), 'phase');
});

test('v check fázi nejde vzdát (odpověď už je vidět)', () => {
  const g = textGame(2);
  act(g, { type: 'pick', p: 0, i: 0 }); act(g, { type: 'reveal', p: 0 });
  eq(act(g, { type: 'pass', p: 0 }), 'phase');
  eq(act(g, { type: 'pick', p: 0, i: 1 }), 'phase', 'po odkrytí nejde přepnout');
});

test('kolo končí odkrytím všech otázek, body zůstanou všem', () => {
  const g = textGame(2, { count: 8 });
  for (let k = 0; k < 8; k++) {
    const p = g.r.turn;
    act(g, { type: 'pick', p, i: free(g) }); act(g, { type: 'reveal', p }); act(g, { type: 'judge', p, ok: true });
  }
  eq(g.r.phase, 'end'); eq(g.r.gain, [4, 4]);
});

test('další kolo: jiné téma, začíná další hráč', () => {
  const g = textGame(3);
  const first = g.r.id;
  for (const p of [0, 1, 2]) act(g, { type: 'pass', p });
  eq(g.r.phase, 'end');
  eq(act(g, { type: 'next' }, { topics: T('text'), rand: rng(2) }), null);
  ok(g.r.id !== first, 'jiné téma'); eq(g.r.turn, 1);
  for (const p of [1, 2, 0]) act(g, { type: 'pass', p });
  act(g, { type: 'next' }, { topics: T('text'), rand: rng(3) });
  eq(g.r.turn, 2);
});

test('témata se neopakují, dokud nedojdou', () => {
  const g = game(1);
  const seen = new Set([g.r.id]);
  const nFit = topics.filter((t) => fits(t, { count: 10, diff: 2 })).length;
  for (let k = 1; k < nFit; k++) {
    act(g, { type: 'pass', p: 0 }); act(g, { type: 'next' }, { topics, rand: rng(k) });
    ok(!seen.has(g.r.id), 'opakování ' + g.r.id); seen.add(g.r.id);
  }
  act(g, { type: 'pass', p: 0 }); eq(act(g, { type: 'next' }, { topics, rand: rng(99) }), null);
  ok(g.r.id, 'po vyčerpání začne znovu');
});

test('vítěz: aspoň target bodů a sám první; při shodě se hraje dál', () => {
  const g = textGame(2, { count: 8, target: 4 });
  for (let k = 0; k < 8; k++) {
    const p = g.r.turn;
    act(g, { type: 'pick', p, i: free(g) }); act(g, { type: 'reveal', p }); act(g, { type: 'judge', p, ok: true });
  }
  eq(g.players.map((p) => p.score), [4, 4]); eq(g.winner, null, 'shoda');
  act(g, { type: 'next' }, { topics: T('text'), rand: rng(5) });
  const p = g.r.turn;
  act(g, { type: 'pick', p, i: 0 }); act(g, { type: 'reveal', p }); act(g, { type: 'judge', p, ok: true });
  act(g, { type: 'pass', p: 1 - p }); act(g, { type: 'pass', p });
  eq(g.winner, p);
  eq(act(g, { type: 'next' }, { topics, rand: rng(6) }), 'phase');
});

test('view skrývá odpovědi zakrytých otázek', () => {
  const g = textGame(2);
  let v = view(g);
  ok(v.r.q.every((q) => !('a' in q)), 'nic odkrytého'); ok(!('used' in v), 'bez used');
  act(g, { type: 'pick', p: 0, i: 3 });
  ok(!('a' in view(g).r.q[3]), 'vybraná, ještě neodkrytá');
  act(g, { type: 'reveal', p: 0 });
  v = view(g);
  eq(v.r.q[3].a, ans(g, 3)); ok(v.r.q.filter((q) => 'a' in q).length === 1, 'jen jedna');
  act(g, { type: 'judge', p: 0, ok: false });
  eq(view(g).r.q[3].a, ans(g, 3));
  ok('a' in g.r.q[0], 'stav zakladatele odpovědi má');
});

test('náhodné hry doběhnou bez chyby a body sedí', () => {
  for (let s = 1; s <= 300; s++) {
    const rand = rng(s);
    const n = 1 + (s % 6);
    const g = game(n, { rand, count: RULES.counts[s % 3], target: 10 });
    let steps = 0;
    while (g.winner === null && steps < 5000) {
      steps++;
      const r = g.r;
      if (r.phase === 'end') {
        const before = g.players.reduce((a, p) => a + p.score, 0);
        eq(act(g, { type: 'next' }, { topics, rand }), null); continue;
        void before;
      }
      const p = r.turn, x = rand();
      if (r.phase === 'pick') {
        if (x < 0.1) { eq(act(g, { type: 'pass', p }), null); continue; }
        const free = r.st.map((s, i) => (s === null ? i : -1)).filter((i) => i >= 0);
        eq(act(g, { type: 'pick', p, i: free[Math.floor(rand() * free.length)] }), null);
      } else if (r.phase === 'answer') {
        const q = r.q[r.sel];
        if (r.typ === 'ano' || r.typ === 'text') eq(act(g, { type: 'reveal', p }), null);
        else if (r.typ === 'volba') eq(act(g, { type: 'choose', p, v: x < 0.8 ? q.a : r.opt.find((o) => o !== q.a) }), null);
        else if (r.typ === 'poradi') eq(act(g, { type: 'choose', p, v: x < 0.8 ? q.a : (q.a % r.q.length) + 1 }), null);
      } else eq(act(g, { type: 'judge', p, ok: x < 0.75 }), null);
      // invarianty
      const R = g.r;
      if (R.phase !== 'end') {
        ok(!R.out[R.turn], 'na tahu je vypadlý');
        eq(R.pts.reduce((a, b) => a + b, 0) <= R.st.filter((s) => s === 'ok').length, true, 'body kola');
      }
    }
    ok(g.winner !== null, `hra ${s} neskončila`);
    ok(g.players[g.winner].score >= 10, 'vítěz má dost bodů');
  }
});

// ---------- online přes paměťový přenos ----------
function pair() {
  const mk = () => ({ q: [], fn: null, onclose: null, open: true, other: null,
    send(m) { if (this.open && this.other.open) this.other.recv(JSON.parse(JSON.stringify(m))); },
    recv(m) { this.fn ? this.fn(m) : this.q.push(m); },
    listen(fn) { this.fn = fn; this.q.splice(0).forEach(fn); },
    close() { if (!this.open) return; this.open = false; this.other.open = false; this.onclose?.(); this.other.onclose?.(); } });
  const a = mk(), b = mk(); a.other = b; b.other = a;
  return [a, b];
}
const host = () => new Host({ name: 'Zakladatel', target: 20, count: 10, topics, used: [], rand: rng(7) });
function joinAs(h, name) {
  const [hc, cc] = pair();
  h.add(hc);
  const ends = [];
  const c = new Client(cc, name, { onend: (w) => ends.push(w) });
  c.ends = ends; c.cc = cc;
  return c;
}

test('online: čekárna, jména, start, akce jen za sebe', () => {
  const h = host();
  const a = joinAs(h, 'Anna'), b = joinAs(h, 'Bára');
  eq(a.id, 1); eq(b.id, 2); eq(b.lobby.players, ['Zakladatel', 'Anna', 'Bára']);
  const dup = joinAs(h, 'anna'); eq(dup.ends, ['name']);
  h.set({ target: 15, count: 12 }); eq(a.lobby.target, 15); eq(a.lobby.count, 12);
  h.set({ target: 7 }); eq(h.target, 15, 'neplatný cíl');
  ok(h.start(), 'start');
  eq(a.g.r.q.length, 12); ok(a.g.r.q.every((q) => !('a' in q)), 'klient nevidí odpovědi');
  eq(h.act({ type: 'pick', p: 0, i: 0 }), null);
  a.act({ type: 'pick', i: 1 }); eq(h.g.r.sel, 0, 'Anna nesmí hrát za zakladatele');
  h.act({ type: 'pass', p: 0 });
  eq(a.g.r.turn, 1);
  a.act({ type: 'pick', i: 2 }); eq(b.g.r.sel, 2);
  const late = joinAs(h, 'Cyril'); eq(late.ends, ['started']);
});

test('online: jiná verze se odmítne', () => {
  const h = host();
  const [hc, cc] = pair(); h.add(hc);
  const got = []; cc.listen((m) => got.push(m)); cc.send({ t: 'hello', name: 'X', v: PROTO + 1 });
  eq(got[0], { t: 'bad', why: 'version' });
});

test('online: odpojený na tahu vzdá, návrat pod stejným jménem', () => {
  const h = host();
  const a = joinAs(h, 'Anna'); joinAs(h, 'Bára');
  h.start();
  h.act({ type: 'pick', p: 0, i: 0 }); h.act({ type: 'pass', p: 0 });
  eq(h.g.r.turn, 1);
  a.cc.close();
  eq(h.g.r.out[1], 'pass'); eq(h.g.r.turn, 2); eq(h.players[1].on, false);
  const a2 = joinAs(h, 'Anna');
  eq(a2.id, 1); eq(a2.on, [true, true, true]); eq(a2.g.r.turn, 2);
});

test('online: odchod v čekárně uvolní místo, plná hra', () => {
  const h = host();
  const a = joinAs(h, 'Anna');
  a.leave(); a.cc.close();
  eq(h.players.length, 1);
  for (let k = 1; k < RULES.maxPlayers; k++) joinAs(h, 'H' + k);
  eq(joinAs(h, 'Navíc').ends, ['full']);
});

test('online: poškozené zprávy zakladatele neshodí', () => {
  const h = host();
  const [hc, cc] = pair(); h.add(hc);
  for (const m of [null, 5, 'x', {}, { t: 'act' }, { t: 'act', a: 3 }, { t: 'hello' }]) cc.send(m);
  const a = joinAs(h, 'Anna'); h.start();
  a.cc.send({ t: 'act', a: { type: 'pick', i: 'x' } });
  a.cc.send({ t: 'act', a: { type: 'next' } });
  eq(h.g.r.phase, 'pick');
});

// ---------- soubory aplikace ----------
test('service worker obsahuje všechny soubory aplikace', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const want = ['index.html', 'manifest.webmanifest', 'css/style.css',
    ...fs.readdirSync(path.join(root, 'js')).map((f) => 'js/' + f),
    ...fs.readdirSync(path.join(root, 'otazky')).map((f) => 'otazky/' + f),
    'lib/peerjs.min.js'];
  for (const f of want) ok(sw.includes(`'./${f}'`), 'sw.js: chybí ' + f);
});

console.log(fails ? `\n${fails} z ${count} testů selhalo` : `\nvšech ${count} testů prošlo`);
process.exit(fails ? 1 : 0);
