// ---------- editor otázek: zakázání a úprava témat (karet) ----------
// Úpravy se ukládají do localStorage (kviz-edit) jako { id: { off?: true, t?: upravené téma } };
// ke hře je skládá merged() z topics.js. Původní data v otazky/ se nemění.
import { CATS } from './data.js';
import { $, el, show, toast } from './ui.js';
import { problems, all, isSnd } from './topics.js';
import { play } from './sound.js';
import * as store from './store.js';

const TYP = { ano: 'ano / ne', text: 'odpověď na otázku', volba: 'výběr z možností', poradi: 'pořadí' };
let base = [], onchange = () => {}, filter = '';

export function openEditor(baseTopics, changed) {
  base = baseTopics; onchange = changed;
  $('edFilter').value = filter;
  $('edFilter').oninput = (e) => { filter = e.target.value.trim().toLowerCase(); list(); };
  list();
  show('editor');
}

const cur = (id) => store.edits()[id]?.t || base.find((t) => t.id === id);
function save(id, e) {
  const all2 = store.edits();
  if (e) all2[id] = e; else delete all2[id];
  store.saveEdits(all2);
  onchange();
}

// ---------- seznam karet ----------
function list() {
  const edits = store.edits(), box = $('edList');
  const rows = [];
  for (const [cat, name] of Object.entries(CATS)) {
    const ts = base.filter((t) => t.cat === cat || edits[t.id]?.t?.cat === cat)
      .filter((t) => (cur(t.id).cat === cat))
      .filter((t) => !filter || `${cur(t.id).t} ${t.id}`.toLowerCase().includes(filter));
    if (!ts.length) continue;
    rows.push(el('h3', {}, name));
    for (const t0 of ts) {
      const e = edits[t0.id], t = cur(t0.id), on = !e?.off;
      const sw = el('input', { type: 'checkbox', 'aria-label': 'Hrát toto téma' });
      sw.checked = on;
      sw.onchange = () => {
        const n = { ...(edits[t0.id] || {}) };
        if (sw.checked) delete n.off; else n.off = true;
        save(t0.id, Object.keys(n).length ? n : null);
        list();
      };
      const open = el('button', { class: 'edname' }, el('b', {}, t.t),
        el('small', {}, `${t0.id} · ${TYP[t.typ]} · ${all(t).length} otázek${e?.t ? ' · upraveno' : ''}`));
      open.onclick = () => edit(t0.id);
      rows.push(el('div', { class: 'edrow' + (on ? '' : ' off') }, el('label', { class: 'sw' }, sw, el('span', {})), open));
    }
  }
  box.replaceChildren(...(rows.length ? rows : [el('p', { class: 'hint' }, 'Nic neodpovídá hledání.')]));
}

// ---------- úprava jedné karty ----------
function edit(id) {
  const t = JSON.parse(JSON.stringify(cur(id)));
  const orig = base.find((x) => x.id === id);
  const box = $('edForm');
  const errs = el('ul', { class: 'errs' });
  const saveBtn = el('button', { class: 'btn big pri' }, 'Uložit');
  const check = () => {
    const p = problems(t);
    errs.replaceChildren(...p.map((m) => el('li', {}, m)));
    saveBtn.disabled = p.length > 0;
  };
  const inp = (val, onin, attrs = {}) => {
    const i = el('input', { value: val ?? '', ...attrs });
    i.oninput = () => { onin(i.value); check(); };
    return i;
  };
  const fld = (label, ctl) => el('label', { class: 'fld' }, label, ctl);

  // položky jako seznam [úroveň, položka]
  let items = Object.entries(t.q).flatMap(([lv, arr]) => arr.map((x) => [+lv, x]));
  const sync = () => {
    t.q = {};
    for (const [lv, x] of items) (t.q[lv] ||= []).push(x);
  };
  const answer = (x) => {
    if (t.typ === 'ano' || t.typ === 'volba') {
      const opts = t.typ === 'ano' ? [[true, 'ano'], [false, 'ne']] : (t.opt || []).map((o) => [o, o]);
      const s = el('select', {}, ...opts.map(([v, txt]) => { const o = el('option', {}, txt); o.selected = x[1] === v; return o; }));
      s.onchange = () => { x[1] = opts[s.selectedIndex][0]; check(); };
      return s;
    }
    if (t.typ === 'poradi') return inp(x[1], (v) => { x[1] = v === '' ? NaN : Number(v.replace(',', '.')); }, { inputmode: 'decimal', placeholder: 'hodnota' });
    return inp(x[1], (v) => { x[1] = v; }, { placeholder: 'odpověď' });
  };
  const itemsBox = el('div', { class: 'items' });
  const paintItems = () => {
    items.sort((a, b) => a[0] - b[0]);
    itemsBox.replaceChildren(...items.map((row, j) => {
      const [, x] = row;
      const lv = el('select', { 'aria-label': 'Úroveň' }, ...[1, 2, 3, 4, 5].map((l) => { const o = el('option', {}, `úr. ${l}`); o.selected = row[0] === l; return o; }));
      lv.onchange = () => { row[0] = lv.selectedIndex + 1; sync(); check(); };
      const del = el('button', { class: 'del', 'aria-label': 'Smazat otázku' }, '✕');
      del.onclick = () => { items.splice(j, 1); sync(); paintItems(); check(); };
      const extra = [
        inp(x[3], (v) => { x[3] = v.trim() ? v : null; }, { placeholder: 'celé znění (nepovinné)' }),
        inp(x[2], (v) => { x[2] = v.trim() ? v.trim() : null; }, { placeholder: 'emoji nebo snd:hledání na Commons' }),
      ];
      if (isSnd(x[2])) {
        const p = el('button', { class: 'btn sm' }, '🔊');
        p.onclick = () => play(x[2]).then((i) => toast(`${i.title} (${i.author}, ${i.license})`, 5000)).catch(() => toast('Nahrávka nenalezena nebo chybí internet.'));
        extra.push(p);
      }
      return el('div', { class: 'item' },
        el('div', { class: 'r1' }, lv, inp(x[0], (v) => { x[0] = v; }, { placeholder: 'štítek', maxlength: 18 }), del),
        el('div', { class: 'r2' }, answer(x)),
        el('div', { class: 'r3' }, ...extra));
    }));
  };
  const add = el('button', { class: 'btn' }, '+ Přidat otázku');
  add.onclick = () => {
    items.push([3, ['', t.typ === 'ano' ? true : t.typ === 'volba' ? (t.opt || [''])[0] : t.typ === 'poradi' ? NaN : '', null, null]]);
    sync(); paintItems(); check();
    itemsBox.lastChild?.querySelector('input')?.focus();
  };

  const head = [
    el('p', { class: 'hint' }, `Karta ${id} · ${TYP[t.typ]}`),
    fld('Text karty', inp(t.t, (v) => { t.t = v; })),
  ];
  const cat = el('select', {}, ...Object.entries(CATS).map(([c, n]) => { const o = el('option', {}, n); o.selected = t.cat === c; return o; }));
  cat.onchange = () => { t.cat = Object.keys(CATS)[cat.selectedIndex]; check(); };
  head.push(fld('Okruh', cat));
  if (t.typ === 'volba') {
    head.push(fld('Možnosti (oddělené čárkou, 2–3)', inp((t.opt || []).join(', '), (v) => { t.opt = v.split(',').map((o) => o.trim()).filter(Boolean); paintItems(); })));
  }
  if (t.typ === 'poradi') {
    const sort = el('select', {}, el('option', {}, 'od největšího (1 = největší)'), el('option', {}, 'od nejmenšího (1 = nejmenší)'));
    sort.selectedIndex = t.sort === 'asc' ? 1 : 0;
    sort.onchange = () => { t.sort = sort.selectedIndex ? 'asc' : 'desc'; check(); };
    head.push(fld('Řazení', sort), fld('Jednotka', inp(t.unit, (v) => { t.unit = v; })));
  }

  saveBtn.onclick = () => {
    if (problems(t).length) return;
    const e = store.edits()[id] || {};
    save(id, JSON.stringify(t) === JSON.stringify(orig) ? (e.off ? { off: true } : null) : { ...e, t });
    toast('Uloženo');
    list(); show('editor');
  };
  const reset = el('button', { class: 'btn ghost' }, 'Vrátit původní znění');
  reset.disabled = !store.edits()[id]?.t;
  reset.onclick = () => {
    if (!confirm('Zahodit úpravy této karty?')) return;
    const e = store.edits()[id] || {};
    save(id, e.off ? { off: true } : null);
    list(); show('editor');
  };

  box.replaceChildren(...head, el('h3', {}, 'Otázky'), itemsBox, add, errs, saveBtn, reset);
  paintItems(); check();
  show('edtopic');
}
