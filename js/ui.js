// ---------- společné části rozhraní ----------
export const $ = (id) => document.getElementById(id);

// el('div', {class, style, disabled, …}, ...děti) – děti: uzel, text, číslo; null/false se vynechá
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}

let cur = 'menu';
export function show(id) {
  document.querySelectorAll('.scr').forEach((s) => s.classList.toggle('on', s.id === id));
  cur = id;
  scrollTo(0, 0);
}
export const screen = () => cur;

let tt = 0;
export function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => { t.hidden = true; }, ms);
}

// řádek se segmenty: seg('Popisek', [hodnoty], vybraná, onchange, formát)
export function seg(label, values, val, onchange, fmt = String) {
  const box = el('div', { class: 'seg', role: 'group', 'aria-label': label });
  const paint = () => [...box.children].forEach((b, i) => b.classList.toggle('on', values[i] === val));
  values.forEach((v) => {
    const b = el('button', { type: 'button' }, fmt(v));
    b.onclick = () => { val = v; paint(); onchange(v); };
    box.append(b);
  });
  paint();
  return el('div', { class: 'opt' }, el('span', {}, label), box);
}
