# Kvíz – pokyny pro Claude

Kvízová hra v prohlížeči. Bez build kroku a bez npm: čisté HTML, CSS a JS, aplikace se nasazuje
tak, jak leží v repu, a funguje offline. Cílem je hlavně telefon (dotyk, na výšku), funguje i na
počítači.

Název zobrazený v aplikaci je na jednom místě (`APP_NAME` v `js/data.js`), aby šel snadno změnit.

Repo je zatím prázdné. Jakmile vznikne první verze, doplň sem popis hry (režimy, pravidla,
bodování) a udržuj sekci Struktura podle skutečnosti.

## Jak pracovat (šetři kód i tokeny)

1. **Než něco napíšeš, najdi, jestli to už neexistuje.** Grepni název nebo podobnou funkci.
   Pomocné funkce patří do `js/util.js`.
2. **Nejmenší změna, která funguje.** Žádné refaktory, přejmenovávání ani „úklid“, o které nikdo
   nežádal. Nepřidávej abstrakce pro jedno použití.
3. **Žádné závislosti, frameworky ani build nástroje.** Hra musí běžet offline jen ze složky repa.
4. **Nečti celé velké soubory.** Grepni název funkce a čti jen okolí (Read s offset/limit).
   Soubory s otázkami nikdy nečti celé – stačí pár záznamů na ukázku formátu.
5. **Čísla laď v datech, ne v kódu.** Časové limity, bodování, počty otázek a obtížnosti jsou
   v `js/data.js`.
6. **Otázky jsou data, ne kód.** Přidání otázky ani kategorie nesmí vyžadovat změnu logiky.
7. Když zadání jde udělat jednodušeji, než bylo popsáno, řekni to dřív, než začneš psát.

## Struktura

Výchozí rozvržení; uprav podle toho, co skutečně vznikne.

- `index.html` – kostra stránky, načítá klasické skripty v pořadí `util, data, game, ui, app`.
- `js/util.js` – pomocné funkce (náhoda se seedem, míchání, formátování času).
- `js/data.js` – `APP_NAME`, nastavení hry, obtížnosti, bodování.
- `js/game.js` – logika kvízu bez DOM: výběr otázek, vyhodnocení odpovědi, body, konec hry.
  Musí jít spustit v Node kvůli testům.
- `js/ui.js` – obrazovky a vykreslování; `js/app.js` – přepínání obrazovek a start.
- `css/style.css` – vzhled.
- `otazky/` – otázky v JSON po kategoriích. Formát záznamu popiš tady, jakmile bude daný.
- `tests/run.js` – testy logiky v Node; `tests/browser.js` – Playwright.

## Rozhraní

- Na telefonu je vždy vidět otázka, odpovědi, zbývající čas a stav hry (kolikátá otázka, body).
- Tlačítka odpovědí jsou dost velká na palec; po odpovědi je hned poznat, co bylo správně.
- Hra se nesmí zaseknout: vypršení času, zavření a návrat do aplikace mají vždy cestu dál.

## Ukládání (localStorage)

Klíče s předponou `kviz-` (nastavení, statistiky, rozehraná hra). Při změně formátu uložených dat
zachovej zpětnou kompatibilitu (doplň chybějící pole výchozí hodnotou). Přístup vždy v `try/catch`.

## Spuštění a ověření

- `python3 -m http.server 8080` a otevřít `http://127.0.0.1:8080/` (z `file://` se data nenačtou).
- **Po každé změně logiky spusť `node tests/run.js`** (bez prohlížeče, bez npm): výběr otázek bez
  opakování, vyhodnocení odpovědí, bodování, časový limit, konec hry, starší uložená data.
  Testy používají pevný seed náhody, takže jsou opakovatelné.
- Test dat: každá otázka má text, odpovědi a právě jednu správnou; žádné duplicity; platný JSON.
- Po změně rozhraní spusť i `node tests/browser.js` (Playwright s Chromiem: projde obrazovky,
  odehraje jednu hru, hlídá chyby v konzoli a pořídí snímek na výšku). Na snímek se podívej.
- Syntaxi rychle zkontroluješ `node --check js/<soubor>.js`.
- **Když opravíš chybu nebo přidáš pravidlo, přidej k tomu test.**

## Vydání verze

- Při vydání zvyš `version` ve `version.json` a nastav `date`.
- Commit ve stylu `1.2: krátký popis změn`.
- Když přibude nebo se změní funkce viditelná pro hráče, uprav i `README.md` (je česky).

## Styl

- Texty ve hře, komentáře v kódu, README i commity česky. Texty ve hře neutrálně.
- Krátké názvy, kompaktní kód, sekce oddělené `// ---------- název ----------`.
