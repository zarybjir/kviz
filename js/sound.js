// ---------- zvuky otázek: skutečné nahrávky z Wikimedia Commons ----------
// V poli obrázku položky je 'snd:<dotaz>' (hledání mezi zvukovými soubory na Commons, např.
// 'snd:Cuculus canorus') nebo 'snd:File:<název souboru>' (konkrétní soubor). Nahrávka se hledá až
// na zařízení hráče (potřebuje internet), vybraný soubor se pamatuje v localStorage 'kviz-snd',
// aby se při dalším hraní neměnil. Přehrává se nejvýš MAX_S sekund. Všechny soubory na Commons
// mají volnou licenci; autor a licence se ukazují u otázky.
const API = 'https://commons.wikimedia.org/w/api.php';
const MAX_S = 8;
const KEY = 'kviz-snd';
let audio = null, timer = 0;

export const query = (spec) => String(spec).replace(/^snd:/, '').trim();

function cache(k, v) {
  try {
    const c = JSON.parse(localStorage.getItem(KEY)) || {};
    if (v === undefined) return c[k] || null;
    c[k] = v; localStorage.setItem(KEY, JSON.stringify(c));
  } catch { return null; }
  return v;
}

const strip = (html) => String(html || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

// najde nahrávku: { url, mp3, title, author, license, page }
export async function resolve(spec) {
  const q = query(spec);
  const hit = cache(q);
  if (hit) return hit;
  const p = new URLSearchParams({ action: 'query', format: 'json', origin: '*', prop: 'imageinfo', iiprop: 'url|mime|extmetadata' });
  if (q.startsWith('File:')) p.set('titles', q);
  else { p.set('generator', 'search'); p.set('gsrsearch', `${q} filetype:audio`); p.set('gsrnamespace', '6'); p.set('gsrlimit', '10'); }
  const res = await fetch(`${API}?${p}`);
  if (!res.ok) throw new Error('commons');
  const pages = Object.values((await res.json()).query?.pages || {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const pg = pages.find((x) => x.imageinfo?.[0]?.mime?.startsWith('audio/') || /\.(ogg|oga|mp3|wav|flac|opus)$/i.test(x.title));
  if (!pg) throw new Error('nenalezeno');
  const ii = pg.imageinfo[0], md = ii.extmetadata || {};
  const name = ii.url.split('/').pop();
  const out = {
    url: ii.url,
    // Commons nabízí ke zvukům převod do MP3 (přehraje i Safari, které neumí Ogg)
    mp3: /\.mp3$/i.test(name) ? ii.url : ii.url.replace('/wikipedia/commons/', '/wikipedia/commons/transcoded/') + '/' + name + '.mp3',
    title: pg.title.replace(/^File:/, ''),
    author: strip(md.Artist?.value) || 'neuveden',
    license: strip(md.LicenseShortName?.value) || 'volná licence',
    page: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(pg.title)}`,
  };
  return cache(q, out);
}

export function stop() {
  clearTimeout(timer);
  if (audio) { audio.pause(); audio = null; }
}

// přehraje zvuk (volat z klepnutí); vrací Promise s údaji o nahrávce, nebo chybu
export async function play(spec) {
  stop();
  const a = new Audio();
  audio = a; // hned, ať druhé klepnutí během načítání předchozí zastaví
  const info = await resolve(spec);
  if (audio !== a) return info; // mezitím klepnuto jinam
  a.src = info.mp3;
  a.onerror = () => { if (a.src !== info.url) { a.src = info.url; a.play().catch(() => {}); } };
  await a.play().catch(() => { a.src = info.url; return a.play(); });
  timer = setTimeout(() => { if (audio === a) stop(); }, MAX_S * 1000);
  return info;
}

export const known = (spec) => cache(query(spec));
