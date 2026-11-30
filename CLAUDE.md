# Dokola – pokyny pro Claude

Kvízová hra pro více hráčů v prohlížeči (PWA), repo se jmenuje kviz. Každé kolo má jedno téma
uprostřed a kolem něj 8, 10 nebo 12 otázek, jejichž odpovědi jsou zakryté kulatými žetony.
Hraje se na jednom zařízení (předávání) nebo online (každý na svém, na čestnost). Bez build
kroku a bez npm: čisté HTML, CSS a JS, aplikace se nasazuje tak, jak leží v repu, a funguje
offline (kromě online hry). Cílem je hlavně telefon na výšku.

Název zobrazený v aplikaci je `APP_NAME` v `js/data.js` a v `manifest.webmanifest`
a `index.html` (`<title>`, `apple-mobile-web-app-title`).

## Pravidla

- **Typy otázek:** `ano` (odkrývají se jen položky, které platí; odkrytí „ne“ = chyba;
  kolo i tak končí až odkrytím všech žetonů nebo když všichni vzdají či vypadnou), `volba` (jedna ze 2–3 možností tématu `opt`), `poradi`
  (místo položky 1..N mezi vylosovanými otázkami podle hodnoty, směr `sort`; místa už odkrytých
  položek nejdou zvolit) – u těchto tří hra vyhodnotí odpověď sama. `text` (odpověď na otázku –
  hráč odpoví, odkryje žeton a potvrdí Správně/Špatně). Otázka může mít obrázek,
  vždy v kulatém žetonu (emoji nebo soubor `img/…`).
- Hráči se v kole střídají. Na tahu: vybrat zakrytou otázku a odpovědět, nebo **vzdát kolo**
  (body z kola si ponechá, v kole už nehraje; jde i po výběru otázky, ne po odkrytí odpovědi).
  Vybranou otázku jde před odpovědí volně přepnout klepnutím na jinou (tlačítko Zpět není).
- Správně = +1 bod do kola, hraje další hráč. Špatně = konec kola pro hráče a 0 bodů za kolo.
- Kolo končí, když jsou odkryté všechny otázky nebo nikdo nehraje; pak se odkryje zbytek
  a body z kola se připíšou. Další kolo začíná další hráč v pořadí.
- Vítěz: po kole má aspoň cílový počet bodů (výchozí 20, volitelné v nastavení) a je sám první.
  Při shodě na prvním místě se hraje dál.
- Témata se neopakují, dokud se neodehrají všechna (`kviz-used`, platí napříč hrami).
- **Okruhy** (`CATS` v `data.js`, pole `cat` u tématu) – hrají se jen zvolené.
- **Obtížnost** (`DIFFS`): otázky mají úroveň 1–5, obtížnost bere pásmo `lo..lo+2` a kolo skládá
  v poměru `MIX` (lehčí/střední/těžší část pásma), chybějící doplní z nejbližších úrovní. Téma se
  hraje, jen když má v pásmu aspoň `IN_BAND` podíl otázek kola (`fits`). U ano/ne je v kole
  zhruba půl „ano“ a půl „ne“, aspoň 2 od každého.
- **Okamžité odkrytí** (`g.instant`): klepnutí na žeton odkryje odpověď; ano/ne se vyhodnotí,
  ostatní (i volba a pořadí) potvrdí hráč Správně/Špatně. Otázku s celým zněním (`full`) první
  klepnutí jen vybere, odkryje druhé klepnutí nebo tlačítko.
- **Otázky s delším zněním** (`g.long`, výchozí ano): při vypnutí se vynechají položky s `full`
  (`items(t, long)`, platí i pro `fits`).
- **Celé znění na žetonu:** krátké celé znění (do `FULL_ON_CARD` znaků) je přímo na žetonu
  drobným písmem; jen delší vyžaduje rozkliknutí (`panelOnly` v `topics.js`). Na to se vážou
  `long` i dvojí klepnutí při okamžitém odkrytí.
- **Zvuky** = skutečné nahrávky z Wikimedia Commons (`snd:<hledání>` nebo `snd:File:<soubor>`
  v poli obrázku, `js/sound.js`). Hledá se až na zařízení hráče (ze sandboxu Commons dostupné
  není), vybraný soubor se pamatuje v `kviz-snd`, hraje se max. 8 s, v panelu je autor a licence
  (CC vyžaduje uvedení), název souboru se neukazuje (prozradil by odpověď). Bez internetu se
  zvuková témata nehrají. Klepnutí na žeton zvuk přehraje (i opakovaně), na žetonu je 🔊
  a pořadové číslo; odpověď se odkrývá tlačítkem v panelu, ani při okamžitém odkrytí ne klepnutím.
  Syntetizované zvuky uživatel nechce. Špatně vybranou nahrávku jde v editoru opravit dotazem
  nebo přesným `File:…` (tlačítko 🔊 v editoru ukáže název a autora).
- **Editor otázek** (`js/editor.js`, obrazovky `editor` a `edtopic`): každá karta (téma) má
  unikátní `id`; jde ji vypnout nebo upravit. Úpravy jsou v localStorage `kviz-edit`, ke hře je
  skládá `merged()` z `topics.js` (neplatná úprava se ignoruje). Původní `otazky/cs.js` se nemění.
- Odkrytá odpověď se ukazuje přímo v kolečku žetonu (✓/✗ jako odznak), celá v panelu po klepnutí.

## Jak pracovat (šetři kód i tokeny)

1. **Než něco napíšeš, najdi, jestli to už neexistuje.** Grepni název nebo podobnou funkci.
   Pomocné funkce jsou v `js/util.js`, DOM pomocníci (`$`, `el`, `show`, `toast`, `seg`) v `js/ui.js`.
2. **Nejmenší změna, která funguje.** Žádné refaktory, přejmenovávání ani „úklid“, o které nikdo
   nežádal. Nepřidávej abstrakce pro jedno použití.
3. **Žádné závislosti, frameworky ani build nástroje.** Jediná výjimka je `lib/peerjs.min.js`
   (PeerJS, MIT, licence v `lib/LICENSE-peerjs.txt`) – přibalený soubor, ne npm.
4. **Nečti celé velké soubory.** Grepni a čti jen okolí. **Nikdy nečti** `lib/` (cizí
   minifikovaný kód), `icons/*.png` ani celý `otazky/cs.js` – na formát stačí hlavička souboru.
5. **Čísla laď v datech, ne v kódu.** Cíle, počty otázek a limity jsou v `RULES` v `js/data.js`.
6. **Otázky jsou data.** Nové téma = nový záznam v `otazky/cs.js`, bez změny kódu.
7. **Pravidla patří do `js/game.js`.** Rozhraní ani síť nerozhodují, co je povolené – posílají
   akce do `act()` a vykreslují výsledek.
8. Když zadání jde udělat jednodušeji, než bylo popsáno, řekni to dřív, než začneš psát.

## Struktura

Kód jsou **ES moduly**; stejné soubory načítá prohlížeč i testy v Node. Cesty jsou relativní
(`./js/app.js`), aby aplikace běžela i v podadresáři. `package.json` obsahuje jen
`{"type":"module"}` – nic do něj nepřidávej.

- `index.html` – jedna stránka, obrazovky jako `<section class="scr">` (menu, local, host, join,
  game, rules, settings).
- `css/style.css` – barvy jako CSS proměnné, tmavý i světlý režim. Deska používá jednotky `cqw`;
  velikost žetonů a písma podle počtu otázek je ve třídách `.board.n8` / `.n12`.
- `js/data.js` – `APP_NAME`, `PROTO`, `RULES`, `CATS`, `DIFFS`, `MIX`, `IN_BAND`.
- `js/game.js` – pravidla bez DOM: `newGame`, `newRound`, `act(g, akce, ctx)` (vrací `null`
  nebo důvod odmítnutí), `view(g)` (bez odpovědí zakrytých otázek). Stav je čistý objekt.
  Akce: `pick {i}` (i v `answer` – výběr jde přepnout), `choose {v}` (volba i pořadí), `reveal`, `judge {ok}`, `pass`, `next`; vždy s `p`
  = hráč, kromě `next`.
- `js/board.js` – herní obrazovka: `draw(view, ctl)` vykreslí desku (otázky po elipse kolem tématu),
  body pod deskou a panel s akcemi. Kdo smí hrát, určuje `ctl.me` (`'all'` = jedno zařízení).
- `js/app.js` – menu, nastavení, hráči, průběh místní hry, čekárny online hry.
- `js/online.js` – `Host` (drží stav, ověřuje, rozesílá `view`) a `Client`; bez DOM, přenos dostávají.
- `js/net.js` – spojení přes PeerJS (`host(kód, onconn)`, `join(kód)`), převzato z Braindamage.
- `js/store.js` – localStorage. `js/pwa.js` – instalace a nová verze (z Braindamage).
- `js/topics.js` – kontrola témat `problems`, úpravy `merged`, `panelOnly`, `isSnd`.
- `js/sound.js` – přehrávání zvuků otázek; `js/editor.js` – editor otázek.
- `otazky/cs.js` – témata a otázky po úrovních 1–5, formát popsaný v hlavičce souboru. Pokrytí
  (každá obtížnost × okruh má témata) hlídá `tests/run.js`; nové téma má mít otázky ve více úrovních.
- `sw.js`, `manifest.webmanifest`, `icons/` – PWA. Ikony: zdroj `icons/icon.svg`,
  PNG vyrobí `node tools/icons.js`.
- `tests/run.js` – testy logiky v Node; `tests/browser.js` – Playwright; `tests/fakenet.js` –
  náhrada `net.js` přes BroadcastChannel pro test online hry v prohlížeči.

## Online hra

- **Zakladatel rozhoduje, klient jen zobrazuje.** Stav drží `Host`, klienti posílají akce
  a dostávají `view(g)` – odpovědi zakrytých otázek k nim nedorazí. Akce za cizího hráče
  zakladatel odmítne. Odpověď potvrzuje hráč sám (čestnost).
- Zprávy: viz hlavička `js/online.js`. Při změně zpráv nebo pravidel zvyš `PROTO` v `data.js`.
- Kód hry má 5 znaků (`net.js`), připojení kódem nebo odkazem `?join=KÓD`. Max. 8 hráčů.
- Odpojený hráč si drží místo; když je na tahu, kolo za něj skončí jako vzdané. Vrátí se
  připojením pod stejným jménem. Při zavření stránky se ostatním pošle `bye` hned.
- Veřejný zprostředkovatel `0.peerjs.com` není ze sandboxu dostupný – online se tady ověřuje
  testy v Node (paměťový přenos) a `tests/browser.js` (BroadcastChannel); skutečné spojení
  jen na zařízeních.

## Ukládání (localStorage)

Klíče v hlavičce `js/store.js`. Při změně formátu uložených dat zachovej zpětnou kompatibilitu
(doplň chybějící pole výchozí hodnotou), ať nezmizí rozehraná hra. Přístup vždy v `try/catch`.

## Spuštění a ověření

- `python3 -m http.server 8080` a otevřít `http://127.0.0.1:8080/`.
- **Po každé změně logiky, otázek nebo online části spusť `node tests/run.js`** (bez prohlížeče):
  formát a úplnost otázek, pravidla, stovky náhodných her s invarianty, `view` bez odpovědí,
  online přes paměťový přenos, seznam souborů v `sw.js`.
- Po změně rozhraní spusť `node tests/browser.js` (Playwright s Chromiem; když Node nenajde
  `playwright`, `NODE_PATH=$(npm root -g)`): odehraje místní hru do vítězství, online hru ve třech
  záložkách, hlídá chyby v konzoli, snímky uloží do `tests/out/`. Na snímky se podívej.
- Syntaxi rychle zkontroluješ `node --check js/<soubor>.js`.
- **Když opravíš chybu nebo přidáš pravidlo, přidej k tomu test.**

## Vydání verze

- **Při každé změně souborů aplikace zvyš `CACHE_V` v `sw.js`**, jinak nainstalované aplikace
  zůstanou na staré verzi. Nový soubor = přidat do `FILES` v `sw.js` (hlídá `tests/run.js`).
- Nasazení: GitHub Pages z větve `main`, kořen repa. Push do `main` = vydání.
- Commit ve stylu `1.2: krátký popis změn`.
- Když přibude nebo se změní funkce viditelná pro hráče, uprav i `README.md` (je česky).

## Styl

- Texty ve hře, komentáře v kódu, README i commity česky. Texty ve hře neutrálně.
- Krátké názvy, kompaktní kód, sekce oddělené `// ---------- název ----------`.
