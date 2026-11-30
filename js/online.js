// ---------- online hra: zakladatel a klient (bez DOM, přenos dostává zvenku) ----------
// Spojení conn: { send(zpráva), listen(fn), close(), onclose }. Stav drží jen zakladatel,
// klienti posílají akce a dostávají pohled view(g) – odpovědi zakrytých otázek k nim nedorazí.
// Zprávy klient → zakladatel: hello {name, v}, act {a}, bye
// zakladatel → klient: welcome {id}, bad {why: 'version'|'full'|'name'|'started'}, lobby {players, target, count, diff, cats, instant, long},
//   state {g, on}, bye
// Kdo se odpojí uprostřed hry, zůstává mu místo; je-li na tahu, kolo za něj vzdá (body si nechá).
// Vrátí se připojením pod stejným jménem.
import { PROTO, RULES, DIFFS, CATS } from './data.js';
import { newGame, act, view } from './game.js';
import { cleanName } from './util.js';

export class Host {
  // onchange() se volá po každé změně (pro překreslení u zakladatele)
  constructor({ name, target, count, diff = 2, cats = null, instant = false, long = true, topics, used, rand, onchange }) {
    Object.assign(this, { target, count, diff, cats, instant, long, topics, used, rand, onchange });
    this.players = [{ name, conn: null, on: true }]; // zakladatel má id 0
    this.g = null;
  }
  add(conn) {
    conn.listen((m) => this.msg(conn, m));
    conn.onclose = () => this.drop(conn);
  }
  msg(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') return this.hello(conn, m);
    const id = this.players.findIndex((p) => p.conn === conn);
    if (id < 0) return;
    if (m.t === 'act' && m.a && typeof m.a === 'object') this.act({ ...m.a, p: id });
    else if (m.t === 'bye') { conn.close(); this.drop(conn); }
  }
  hello(conn, m) {
    const bad = (why) => { conn.send({ t: 'bad', why }); setTimeout(() => conn.close(), 300); };
    if (m.v !== PROTO) return bad('version');
    const name = cleanName(m.name, RULES.nameLen);
    if (!name) return bad('name');
    const same = this.players.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
    let id;
    if (this.g) {
      if (same < 0 || this.players[same].on) return bad(same < 0 ? 'started' : 'name');
      id = same; // návrat do rozehrané hry
      Object.assign(this.players[id], { conn, on: true });
    } else {
      if (same >= 0) return bad('name');
      if (this.players.length >= RULES.maxPlayers) return bad('full');
      id = this.players.push({ name, conn, on: true }) - 1;
    }
    conn.send({ t: 'welcome', id });
    this.sync();
  }
  drop(conn) {
    const id = this.players.findIndex((p) => p.conn === conn);
    if (id < 0) return;
    if (!this.g) this.players.splice(id, 1);
    else Object.assign(this.players[id], { conn: null, on: false });
    this.auto();
    this.sync();
  }
  set({ target, count, diff, cats, instant, long }) {
    if (this.g) return;
    if (RULES.targets.includes(target)) this.target = target;
    if (RULES.counts.includes(count)) this.count = count;
    if (DIFFS[diff]) this.diff = diff;
    if (cats === null || (Array.isArray(cats) && cats.length && cats.every((c) => CATS[c]))) this.cats = cats;
    if (typeof instant === 'boolean') this.instant = instant;
    if (typeof long === 'boolean') this.long = long;
    this.sync();
  }
  start() {
    if (this.g || this.players.length < 2) return false;
    this.g = newGame({ names: this.players.map((p) => p.name), target: this.target, count: this.count, diff: this.diff,
      cats: this.cats, instant: this.instant, long: this.long, topics: this.topics, used: this.used, rand: this.rand });
    this.sync();
    return true;
  }
  act(a) {
    if (!this.g) return 'phase';
    const err = act(this.g, a, { topics: this.topics, rand: this.rand });
    if (err) return err;
    this.auto();
    this.sync();
    return null;
  }
  // odpojený hráč na tahu kolo vzdá
  auto() {
    const g = this.g;
    while (g && g.r.phase !== 'end' && !this.players[g.r.turn].on) act(g, { type: 'pass', p: g.r.turn });
  }
  lobby() {
    return { t: 'lobby', players: this.players.map((p) => p.name), target: this.target, count: this.count,
      diff: this.diff, cats: this.cats, instant: this.instant, long: this.long };
  }
  sync() {
    const m = this.g ? { t: 'state', g: view(this.g), on: this.players.map((p) => p.on) } : this.lobby();
    this.players.forEach((p) => p.conn?.send(m));
    this.onchange?.();
  }
  close() {
    this.players.forEach((p) => { p.conn?.send({ t: 'bye' }); p.conn?.close(); });
  }
}

export class Client {
  // onupdate(klient) po každé zprávě; onend(důvod) při konci spojení
  constructor(conn, name, { onupdate, onend }) {
    Object.assign(this, { conn, onupdate, onend, id: null, lobby: null, g: null, on: null, ended: false });
    conn.listen((m) => this.msg(m));
    conn.onclose = () => this.end('lost');
    conn.send({ t: 'hello', name, v: PROTO });
  }
  msg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'welcome') this.id = m.id;
    else if (m.t === 'lobby') this.lobby = m;
    else if (m.t === 'state') { this.g = m.g; this.on = m.on; }
    else if (m.t === 'bad') return this.end(m.why);
    else if (m.t === 'bye') return this.end('bye');
    this.onupdate?.(this);
  }
  act(a) { this.conn.send({ t: 'act', a }); }
  leave() { this.conn.send({ t: 'bye' }); this.ended = true; setTimeout(() => this.conn.close(), 200); }
  end(why) {
    if (this.ended) return;
    this.ended = true;
    this.onend?.(why);
  }
}
