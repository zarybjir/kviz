// Test v prohlížeči (Playwright s Chromiem): node tests/browser.js
// Spustí vlastní server, odehraje hru na jednom zařízení až do vítězství, online hru ve třech
// záložkách (net.js nahrazený tests/fakenet.js), hlídá chyby v konzoli a pořídí snímky
// do tests/out/.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'tests', 'out');
fs.mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (f === '/js/net.js') f = '/tests/fakenet.js';
  if (f.endsWith('/')) f += 'index.html';
  const p = path.join(root, f);
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/`;

const errs = [];
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const watch = (p, who) => {
  p.on('pageerror', (e) => errs.push(`${who}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(`${who}: ${m.text()}`); });
};

// odehraje jeden tah hráče na tahu; správně s pravděpodobností pOk
async function turn(p, pOk) {
  const good = Math.random() < pOk;
  if (await p.$('text=/^Vzdát kolo/') && Math.random() < 0.1) return p.click('text=/^Vzdát kolo/');
  await p.click('.it.pickable >> nth=0');
  if (await p.$('#panel >> text=/^Odkrýt/')) {
    await p.click('#panel >> text=/^Odkrýt/');
    if (await p.$('#panel button:text-is("Správně")')) await p.click(good ? '#panel button:text-is("Správně")' : '#panel button:text-is("Špatně")');
    return;
  }
  // ano/ne, volba, pořadí: správnou odpověď test nezná – zkusí první povolené tlačítko
  return p.click('#panel .btns:not(:last-child) .btn.pri:not([disabled]) >> nth=0');
}

const browser = await chromium.launch();
try {
  // ---------- hra na jednom zařízení ----------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  watch(p, 'místní');
  await p.goto(url);
  await p.click('#goSettings');
  await p.click('#setOpts >> text=10 b.');
  await p.click('#setOpts >> text=8');
  await p.click('#settings [data-back]');
  await p.click('#goLocal');
  await p.click('#addName');
  ok((await p.$$('#names li')).length === 3, 'přidání hráče');
  await p.click('#localStart');
  ok((await p.$$('.it')).length === 8, 'kolo s 8 otázkami podle nastavení');
  await p.screenshot({ path: path.join(out, 'hra.png') });
  let rounds = 0;
  for (let k = 0; k < 600 && !(await p.$('.win')); k++) {
    if (await p.$('#panel >> text=Další kolo')) {
      rounds++;
      if (rounds === 1) {
        // rozehraná hra přežije návrat do menu i obnovení stránky
        await p.click('#quit'); await p.reload();
        ok(await p.isVisible('#resume'), 'nabídka Pokračovat ve hře');
        await p.click('#resume');
      }
      await p.click('#panel >> text=Další kolo');
      continue;
    }
    await turn(p, 0.8);
  }
  ok(await p.$('.win'), 'hra skončila vítězstvím');
  await p.screenshot({ path: path.join(out, 'konec.png') });
  await ctx.close();

  // ---------- editor otázek a zvukové otázky ----------
  {
    const c2 = await browser.newContext({ viewport: { width: 390, height: 860 } });
    const e = await c2.newPage();
    watch(e, 'editor');
    await e.goto(url);
    await e.click('#goEditor');
    await e.click('.edrow >> nth=0 >> .edname');
    await e.fill('.edform .fld input >> nth=0', 'Upravená karta');
    await e.click('#edForm >> text=Uložit');
    ok(await e.isVisible('.edrow >> nth=0 >> text=Upravená karta'), 'editor: úprava karty se uloží');
    await e.click('.edrow >> nth=0 >> .sw');
    const ed = await e.evaluate(() => JSON.parse(localStorage.getItem('kviz-edit')));
    ok(Object.values(ed)[0].off && Object.values(ed)[0].t, 'editor: karta vypnutá i s úpravou');
    // Wikimedia Commons nahradit: vyhledání vrátí jeden soubor, nahrávka je krátké ticho (WAV)
    const wav = Buffer.alloc(44 + 8000);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + 8000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28);
    wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(8000, 40); wav.fill(128, 44);
    const searched = [];
    await c2.route('https://commons.wikimedia.org/**', (r) => {
      searched.push(new URL(r.request().url()).searchParams.get('gsrsearch'));
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ query: { pages: { 7: { index: 1, title: 'File:Test zvuk.wav',
        imageinfo: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Test_zvuk.wav', mime: 'audio/wav', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Test',
          extmetadata: { Artist: { value: '<a href="#">Jan Autor</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] } } } }) });
    });
    await c2.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ contentType: 'audio/wav', body: wav }));
    // jen okruh Zvuky
    await e.evaluate(() => localStorage.setItem('kviz-set', JSON.stringify({ cats: ['zvu'] })));
    await e.goto(url);
    await e.click('#goLocal'); await e.click('#localStart');
    ok(await e.isVisible('.it .em >> text=🔊'), 'zvukové žetony mají 🔊');
    await e.click('.it.pickable >> nth=0');
    ok(await e.isVisible('#panel >> text=Přehrát znovu'), 'zvuk: tlačítko Přehrát znovu');
    await e.waitForSelector('#panel .credit');
    ok(await e.isVisible('#panel >> text=Jan Autor'), 'zvuk: autor a licence nahrávky v panelu');
    ok(searched.some((q) => q && q.includes('filetype:audio')), 'zvuk: hledání na Commons');
    await e.click('#panel >> text=Přehrát znovu');
    await e.screenshot({ path: path.join(out, 'zvuk.png') });
    await c2.close();
  }

  // ---------- online ve třech záložkách ----------
  const octx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const [h, a, b] = await Promise.all([octx.newPage(), octx.newPage(), octx.newPage()]);
  watch(h, 'zakladatel'); watch(a, 'Anna'); watch(b, 'Bára');
  for (const x of [h, a, b]) await x.goto(url);
  await h.click('#goHost'); await h.fill('#hostName', 'Zakladatel'); await h.click('#hostGo');
  await h.waitForFunction(() => document.getElementById('hostCode').textContent.trim().length === 5);
  const code = (await h.textContent('#hostCode')).trim();
  ok(await h.isDisabled('#hostStart'), 'sám zakladatel nezačne');
  await a.goto(url + '?join=' + code);
  await a.fill('#joinName', 'Anna'); await a.click('#joinGo');
  await b.click('#goJoin'); await b.fill('#joinName', 'anna'); await b.fill('#joinCode', code); await b.click('#joinGo');
  await b.waitForSelector('text=Hráč s tímto jménem už ve hře je.');
  ok(true, 'stejné jméno se odmítne');
  await b.fill('#joinName', 'Bára'); await b.click('#joinGo');
  await h.waitForFunction(() => document.querySelectorAll('#hostPlayers li').length === 3);
  await h.click('#hostOpts >> text=12');
  await b.waitForSelector('text=/12 otázek v kole/');
  ok(true, 'čekárna ukazuje volby zakladatele');
  await h.click('#hostStart');
  await a.waitForSelector('#game.on .it');
  ok((await a.$$('.it')).length === 12, 'klient vidí desku s 12 otázkami');
  ok(!(await a.$('.it.pickable')), 'klient nehraje, když není na tahu');
  // zakladatel zahraje, pak je na tahu Anna
  await h.click('.it.pickable >> nth=0');
  await a.waitForSelector('.card');
  ok(await a.isVisible('text=/odpovídá|potvrzuje/'), 'ostatní vidí, že hráč odpovídá');
  await h.click('text=/^Vzdát kolo/');
  await a.waitForSelector('.it.pickable');
  ok(true, 'Anna je na tahu');
  await a.screenshot({ path: path.join(out, 'online.png') });
  // Anna zavře záložku: kolo za ni skončí a hraje Bára
  await a.close();
  await b.waitForSelector('.it.pickable');
  ok(await h.isVisible('.chip.off'), 'odpojený hráč je označen');
  await b.click('text=/^Vzdát kolo/');
  await h.waitForSelector('#panel >> text=Další kolo');
  await b.waitForSelector('text=Další kolo spustí zakladatel hry.');
  ok(true, 'konec kola u všech');
  // Anna se vrátí pod stejným jménem
  const a2 = await octx.newPage(); watch(a2, 'Anna 2');
  await a2.goto(url + '?join=' + code); await a2.fill('#joinName', 'Anna'); await a2.click('#joinGo');
  await a2.waitForSelector('#game.on');
  ok(!(await h.isVisible('.chip.off')), 'návrat do hry pod stejným jménem');
  await h.click('#panel >> text=Další kolo');
  await a2.waitForSelector('.chip.turn');
  // zakladatel ukončí hru
  h.on('dialog', (d) => d.accept());
  await h.click('#quit');
  await a2.waitForSelector('#menu.on');
  ok(true, 'ukončení zakladatelem vrátí ostatní do menu');
  await octx.close();
} catch (e) {
  fails++; console.log('FAIL', e.message);
} finally {
  await browser.close();
  srv.close();
}
ok(!errs.length, 'bez chyb v konzoli' + (errs.length ? ':\n  ' + errs.join('\n  ') : ''));
console.log(fails ? `\n${fails} kontrol selhalo` : '\nvše prošlo');
process.exit(fails ? 1 : 0);
