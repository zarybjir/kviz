// ---------- ukládání (localStorage) ----------
// kviz-set {target, count, diff, cats, instant, long} – výchozí nastavení (cats null = všechny okruhy), kviz-names [jména] – poslední hráči na jednom zařízení,
// kviz-game – rozehraná hra na jednom zařízení, kviz-used [id témat] – odehraná témata,
// kviz-edit – úpravy otázek z editoru, kviz-me – jméno pro online hru, kviz-peer – jen pro testy (vlastní zprostředkovatel PeerJS)
import { RULES, DIFFS, CATS } from './data.js';

function get(k, def) {
  try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; }
}
function put(k, v) {
  try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* plné nebo zakázané */ }
}

export function settings() {
  const s = get('kviz-set', {});
  return {
    target: RULES.targets.includes(s.target) ? s.target : RULES.target,
    count: RULES.counts.includes(s.count) ? s.count : RULES.count,
    diff: DIFFS[s.diff] ? s.diff : RULES.diff,
    cats: Array.isArray(s.cats) && s.cats.length && s.cats.every((c) => CATS[c]) ? s.cats : null,
    instant: s.instant === true,
    long: s.long !== false,
  };
}
export const saveSettings = (s) => put('kviz-set', s);
// úpravy témat z editoru (kviz-edit): { id: { off?: true, t?: téma } }
export const edits = () => { const e = get('kviz-edit', {}); return e && typeof e === 'object' && !Array.isArray(e) ? e : {}; };
export const saveEdits = (e) => put('kviz-edit', e);
export const names = () => { const n = get('kviz-names', null); return Array.isArray(n) && n.length ? n : ['Hráč 1', 'Hráč 2']; };
export const saveNames = (n) => put('kviz-names', n);
export const used = () => { const u = get('kviz-used', []); return Array.isArray(u) ? u : []; };
export const saveUsed = (u) => put('kviz-used', u);
export const myName = () => get('kviz-me', '');
export const saveMyName = (n) => put('kviz-me', n);

// rozehraná hra: jen když má očekávaný tvar
export function loadGame() {
  const g = get('kviz-game', null);
  return g && Array.isArray(g.players) && g.r && Array.isArray(g.r.q) ? g : null;
}
export const saveGame = (g) => put('kviz-game', g);
