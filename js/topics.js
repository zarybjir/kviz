// ---------- témata: kontrola, úpravy z editoru, pomocné funkce (bez DOM) ----------
import { CATS, RULES, FULL_ON_CARD } from './data.js';

export const TYPES = ['ano', 'text', 'volba', 'poradi'];
export const LABEL_LEN = 18;
export const all = (t) => Object.values(t.q).flat(); // položky bez úrovní

// celé znění je jen v panelu (na žeton se nevejde)
export const panelOnly = (full) => !!full && full.length > FULL_ON_CARD;
// zvuk: položka má v poli obrázku 'snd:…'
export const isSnd = (img) => typeof img === 'string' && img.startsWith('snd:');

// problémy tématu jako pole textů (prázdné = v pořádku); používá editor i testy
export function problems(t) {
  const P = [];
  const err = (m) => P.push(m);
  if (!t || typeof t !== 'object') return ['není to téma'];
  if (!/^[a-z0-9-]{2,40}$/.test(t.id || '')) err('id: malá písmena, číslice a pomlčky');
  if (!CATS[t.cat]) err(`neznámý okruh „${t.cat}“`);
  if (!t.t || typeof t.t !== 'string') err('chybí text tématu');
  if (!TYPES.includes(t.typ)) err(`neznámý typ „${t.typ}“`);
  if (t.typ === 'volba' && !(Array.isArray(t.opt) && t.opt.length >= 2 && t.opt.length <= 3 && t.opt.every((o) => o))) err('volba potřebuje 2–3 možnosti');
  if (t.typ === 'poradi' && !(['asc', 'desc'].includes(t.sort) && typeof t.unit === 'string')) err('pořadí potřebuje směr a jednotku');
  if (!t.q || typeof t.q !== 'object' || !Object.keys(t.q).every((l) => /^[1-5]$/.test(l))) { err('úrovně otázek musí být 1–5'); return P; }
  const it = all(t);
  if (it.length < Math.max(...RULES.counts)) err(`málo otázek (${it.length}, potřeba aspoň ${Math.max(...RULES.counts)})`);
  const keys = new Set();
  for (const x of it) {
    const [k, a, img, full] = x;
    if (typeof k !== 'string' || !k.trim() || k.length > LABEL_LEN) err(`štítek „${k}“: 1–${LABEL_LEN} znaků`);
    else if (keys.has(k.toLowerCase())) err(`duplicitní štítek „${k}“`);
    else keys.add(k.toLowerCase());
    if (t.typ === 'ano' && typeof a !== 'boolean') err(`${k}: odpověď ano/ne`);
    if (t.typ === 'volba' && !(t.opt || []).includes(a)) err(`${k}: odpověď mimo možnosti`);
    if (t.typ === 'poradi' && !(typeof a === 'number' && isFinite(a))) err(`${k}: hodnota musí být číslo`);
    if (t.typ === 'text' && !(typeof a === 'string' && a.trim())) err(`${k}: chybí odpověď`);
    if (img != null && typeof img !== 'string') err(`${k}: obrázek`);
    if (full != null && (typeof full !== 'string' || full === k)) err(`${k}: celé znění`);
  }
  if (t.typ === 'poradi' && new Set(it.map((x) => x[1])).size !== it.length) err('hodnoty pro pořadí se nesmí opakovat');
  if (t.typ === 'ano') {
    const y = it.filter((x) => x[1] === true).length;
    if (y < 4 || it.length - y < 4) err('potřeba aspoň 4 „ano“ a 4 „ne“');
  }
  if (t.typ === 'volba') for (const o of t.opt || []) if (it.filter((x) => x[1] === o).length < 3) err(`málo odpovědí „${o}“ (aspoň 3)`);
  return P;
}

// úpravy z editoru: { id: { off: true } | { t: upravené téma, off? } }
// vrací témata ke hře: upravená nahradí původní, zakázaná vypadnou, nová (jen v úpravách) přibudou
export function merged(base, edits = {}) {
  const out = [];
  for (const t of base) {
    const e = edits[t.id];
    if (e?.off) continue;
    out.push(e?.t && !problems(e.t).length ? e.t : t);
  }
  for (const [id, e] of Object.entries(edits)) {
    if (!e?.off && e?.t && !base.some((t) => t.id === id) && !problems(e.t).length) out.push(e.t);
  }
  return out;
}
