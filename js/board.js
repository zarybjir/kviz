// ---------- herní obrazovka: deska, body, panel s akcemi ----------
// draw(v, ctl): v = pohled na hru (view z game.js), ctl = {
//   me: 'all' (jedno zařízení) | id hráče, on: [online?] | null, lead: smí spustit další kolo,
//   act(akce bez p), next(), again() (nová hra po konci, jen místní), quit() }
import { $, el, toast } from './ui.js';
import { CATS, DIFFS } from './data.js';
import { panelOnly, isSnd } from './topics.js';
import { play, known } from './sound.js';

// přehrání zvuku: chyba = hláška, po načtení překreslit (ukáže autora a licenci)
let last = null;
function sound(spec) {
  play(spec).then(() => last && draw(...last)).catch(() => toast('Zvuk se nepodařilo načíst. Je zařízení online?'));
}

let peek = null; // index odkryté otázky, jejíž detail je v panelu
let lastKey = '';

const pos = (i, n) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [50 + 37 * Math.cos(a), 48 + 38 * Math.sin(a)];
};
const yn = (b) => (b ? 'ano' : 'ne');
const num = (x) => x.toLocaleString('cs-CZ');
const ansText = (r, q) => (r.typ === 'ano' ? yn(q.a) : r.typ === 'poradi' ? `${q.a}.` : q.a);
const ansFull = (r, q) => (r.typ === 'poradi' ? `${q.a}. místo · ${num(q.v)}${r.unit ? ' ' + r.unit : ''}` : ansText(r, q));
const guess = (r, x) => (r.typ === 'ano' ? yn(x) : r.typ === 'poradi' ? `${x}.` : x);
const HINT = { ano: 'odkrývá se jen „ano“', text: 'odpověď', poradi: 'pořadí' };
const isPic = (img) => img && img.startsWith('img/');
// velikost písma odpovědi v kolečku podle délky
const fit = (s) => {
  const w = Math.max(...String(s).split(/\s+/).map((x) => x.length)); // nejdelší slovo
  const n = String(s).length;
  return n <= 2 ? 'l1' : n <= 5 ? 'l2' : w <= 7 && n <= 16 ? 'l3' : w <= 10 ? 'l4' : 'l5';
};

function pic(img, cls) {
  if (!img) return null;
  if (isSnd(img)) return el('span', { class: cls }, '🔊');
  return isPic(img) ? el('span', { class: cls }, el('img', { src: './' + img, alt: '' })) : el('span', { class: cls }, img);
}

export function draw(v, ctl) {
  last = [v, ctl];
  const r = v.r, n = r.q.length;
  const mine = r.phase !== 'end' && (ctl.me === 'all' || ctl.me === r.turn);
  const name = (p) => v.players[p].name;
  // posledně vyhodnocená otázka bliká jen jednou
  const key = `${v.roundNo}:${r.last ? `${r.last.p}-${r.last.i}-${r.last.ok}` : ''}`;
  const fresh = key !== lastKey ? r.last?.i : null;
  lastKey = key;
  if (peek !== null && (r.st[peek] === null || r.phase === 'answer' || r.phase === 'check')) peek = null;

  $('roundNo').textContent = `Kolo ${v.roundNo} · ${DIFFS[v.diff ?? 2].name}${CATS[r.cat] ? ' · ' + CATS[r.cat] : ''}`;
  $('goal').textContent = `do ${v.target} b.`;

  // ---------- deska ----------
  const b = $('board');
  b.className = `board n${n}`;
  b.replaceChildren(el('div', { class: 'topic' }, r.t, el('small', {}, r.typ === 'volba' ? r.opt.join(' / ') : HINT[r.typ])));
  r.q.forEach((q, i) => {
    const st = r.st[i];
    const [x, y] = pos(i, n);
    const snd = isSnd(q.img);
    const pickable = mine && (r.phase === 'pick' || r.phase === 'answer') && st === null && (r.sel !== i || v.instant || snd);
    const shown = 'a' in q; // odkrytá, nebo právě odkrytá k potvrzení
    const c = el('span', { class: 'c' + (q.img ? ' pic' : '') + (shown ? ' shown' : '') });
    if (snd) c.append(el('span', { class: 'em' }, '🔊'));
    else if (q.img) c.append(isPic(q.img) ? el('img', { src: './' + q.img, alt: '' }) : el('span', { class: 'em' }, q.img));
    // popisek: u zvuku pořadí, jinak celé znění, když se vejde, jinak štítek
    const onCard = q.full && !panelOnly(q.full);
    const label = snd ? String(i + 1) : onCard ? q.full : q.k;
    if (shown) { const t = ansText(r, q); c.append(el('span', { class: 'ans ' + fit(t) }, t)); }
    const it = el('button', {
      class: `it ${st || ''}${r.sel === i ? ' sel' : ''}${pickable ? ' pickable' : ''}${fresh === i ? ' fresh' : ''}`,
      style: `left:${x}%;top:${y}%`,
      disabled: !(pickable || st || r.sel === i),
      'aria-label': q.full || q.k,
    }, c, st === 'ok' || st === 'bad' ? el('span', { class: 'mk' }, st === 'ok' ? '✓' : '✗') : null,
      el('span', { class: 'k' + (onCard ? ' long' : '') }, label));
    it.onclick = () => {
      if (snd && (pickable || st)) sound(q.img); // zvuk se přehraje při každém klepnutí
      if (pickable) { if (r.sel !== i || !snd) ctl.act({ type: 'pick', i }); }
      else if (st) { peek = peek === i ? null : i; draw(v, ctl); }
    };
    b.append(it);
  });

  // ---------- body ----------
  $('scores').replaceChildren(...v.players.map((p, i) => {
    const o = r.out[i], off = ctl.on && !ctl.on[i];
    const rp = r.phase === 'end' ? null : o === 'bad' ? '✗' : `+${r.pts[i]}${o === 'pass' ? ' ✋' : ''}`;
    return el('div', { class: `chip${r.turn === i ? ' turn' : ''}${o ? ' out' : ''}${off ? ' off' : ''}${ctl.me === i ? ' me' : ''}` },
      el('span', { class: 'nm' }, p.name), el('b', {}, p.score), rp ? el('span', { class: 'rp' }, rp) : null);
  }));

  // ---------- panel ----------
  const pn = $('panel');
  const out = [];
  const card = (i, showA) => {
    const q = r.q[i];
    return el('div', { class: 'card' }, q.img ? pic(q.img, 'pic') : null,
      el('div', { class: 'tx' }, el('div', { class: 'tt' }, r.t),
        isSnd(q.img) ? sndBtn(q.img) : el('div', { class: 'qq' }, q.full || q.k),
        isSnd(q.img) && known(q.img) ? credit(known(q.img)) : null,
        showA && 'a' in q ? el('div', { class: 'aa' }, ansFull(r, q)) : null,
        showA && r.typ !== 'text' && r.yes[i] !== null ? el('div', { class: 'tt' }, `Odpověď hráče: ${guess(r, r.yes[i])}`) : null));
  };
  const sndBtn = (spec) => { const x = el('button', { class: 'btn sm' }, '🔊 Přehrát znovu'); x.onclick = () => sound(spec); return x; };
  // autor a licence nahrávky (licence CC vyžadují uvedení)
  const credit = (s) => el('div', { class: 'credit' }, 'Nahrávka: ', el('a', { href: s.page, target: '_blank', rel: 'noopener' }, s.author), ` · ${s.license} · Wikimedia Commons`);
  const btns = (...bs) => el('div', { class: 'btns' + (bs.length === 1 ? ' one' : '') }, ...bs);
  const btn = (txt, cls, fn) => { const x = el('button', { class: 'btn ' + cls }, txt); x.onclick = fn; return x; };

  if (r.phase === 'end') {
    const gain = r.gain;
    if (v.winner !== null) out.push(el('div', { class: 'win' }, `Vítězství: ${name(v.winner)}`));
    else out.push(el('div', { class: 'status' }, 'Konec kola'));
    const order = v.players.map((p, i) => i).sort((a, c) => v.players[c].score - v.players[a].score);
    out.push(el('ul', { class: 'sum' }, ...order.map((i) => el('li', {},
      el('span', { class: 'nm' }, name(i)),
      el('span', { class: 'gn' + (gain[i] ? '' : ' z') }, r.out[i] === 'bad' ? '✗ 0' : `+${gain[i]}`),
      el('span', { class: 'sc' }, v.players[i].score)))));
    if (peek !== null) out.push(card(peek, true));
    if (v.winner !== null) {
      out.push(btns(...[ctl.again && btn('Nová hra', 'pri', ctl.again), btn('Menu', '', ctl.quit)].filter(Boolean)));
    } else if (ctl.lead) out.push(btns(btn('Další kolo', 'pri', () => ctl.next())));
    else out.push(el('div', { class: 'last' }, 'Další kolo spustí zakladatel hry.'));
    return pn.replaceChildren(...out);
  }

  // výsledek posledního tahu
  const L = r.last;
  out.push(el('div', { class: 'last' + (L ? (L.pass ? '' : L.ok ? ' ok' : ' bad') : '') },
    !L ? '' : L.pass ? `${name(L.p)} – konec kola, ponechává ${r.pts[L.p]} b.`
      : L.ok ? `${name(L.p)} – správně, +1` : `${name(L.p)} – špatně, v tomto kole 0 b.`));

  const who = name(r.turn);
  const pass = () => btn(r.pts[r.turn] ? `Vzdát kolo (ponechat ${r.pts[r.turn]} b.)` : 'Vzdát kolo', 'ghost', () => ctl.act({ type: 'pass' }));
  if (r.phase === 'pick') {
    out.push(el('div', { class: 'status' }, 'Na tahu: ', el('b', {}, who), mine ? ' – výběr otázky' : ''));
    if (peek !== null) out.push(card(peek, true));
    if (mine) out.push(btns(pass()));
  } else if (r.phase === 'answer') {
    out.push(card(r.sel, false));
    if (!mine) out.push(el('div', { class: 'status' }, el('b', {}, who), ' odpovídá…'));
    else if (v.instant) {
      out.push(el('div', { class: 'tt' }, r.typ === 'ano' ? 'Platí to? Pod žetonem „ne“ = konec kola s 0 body.' : 'Nejdřív odpovědět, pak odkrýt žeton.'));
      out.push(btns(btn('Odkrýt žeton', 'pri', () => ctl.act({ type: 'reveal' }))));
      out.push(btns(pass()));
    } else if (r.typ === 'ano') {
      out.push(el('div', { class: 'tt' }, 'Platí to? Pod žetonem „ne“ = konec kola s 0 body.'));
      out.push(btns(btn('Odkrýt žeton', 'pri', () => ctl.act({ type: 'reveal' }))));
      out.push(btns(pass()));
    } else if (r.typ === 'volba') {
      out.push(el('div', { class: `btns n${r.opt.length}` }, ...r.opt.map((o) => btn(o, 'pri', () => ctl.act({ type: 'choose', v: o })))));
      out.push(btns(pass()));
    } else if (r.typ === 'poradi') {
      // místa už odkrytých položek nejdou zvolit
      const used = new Set(r.q.filter((x, j) => r.st[j]).map((x) => x.a));
      out.push(el('div', { class: 'tt' }, `Místo mezi ${n} položkami na desce:`));
      out.push(el('div', { class: 'btns nums' }, ...r.q.map((x, j) => {
        const b2 = btn(String(j + 1), 'pri', () => ctl.act({ type: 'choose', v: j + 1 }));
        b2.disabled = used.has(j + 1);
        return b2;
      })));
      out.push(btns(pass()));
    } else {
      out.push(el('div', { class: 'status' }, el('b', {}, who), ': nejdřív odpovědět, pak odkrýt žeton.'));
      out.push(btns(btn('Odkrýt odpověď', 'pri', () => ctl.act({ type: 'reveal' }))));
      out.push(btns(pass()));
    }
  } else if (r.phase === 'check') {
    out.push(card(r.sel, true));
    if (mine) {
      out.push(el('div', { class: 'status' }, 'Byla odpověď správná?'));
      out.push(btns(btn('Správně', 'ok', () => ctl.act({ type: 'judge', ok: true })), btn('Špatně', 'bad', () => ctl.act({ type: 'judge', ok: false }))));
    } else out.push(el('div', { class: 'status' }, el('b', {}, who), ' potvrzuje odpověď…'));
  }
  pn.replaceChildren(...out);
}

export const resetBoard = () => { peek = null; lastKey = ''; };
