# Dokola

Kvízová hra pro více hráčů v prohlížeči. Každé kolo má jedno téma uprostřed a kolem něj
8, 10 nebo 12 otázek, jejichž odpovědi jsou zakryté žetony.

- **Typy otázek:** ano/ne (odkrývá se jen to, co platí; „ne“ = chyba), výběr ze 2–3 možností, pořadí (určit místo položky mezi otázkami na desce)
  a odpověď na otázku; některé s obrázkem v kulatém žetonu.
- Správná odpověď = 1 bod do kola. Špatná = konec kola pro hráče a 0 bodů za kolo.
  Kdo neví, může kolo vzdát a body z kola si ponechat.
- **Obtížnost** (lehká, střední, těžká) a **tematické okruhy** (zeměpis, příroda, historie, kultura,
  věda, sport, jazyk) se volí před hrou. Kolo vždy míchá lehčí a těžší otázky, vyšší obtížnost
  posouvá celé pásmo.
- Volitelně **okamžité odkrytí**: klepnutí na žeton hned ukáže odpověď.
- Volitelně **bez otázek s delším zněním** (na žetonu je jen zkratka a celé znění až v panelu).
- **Zvukové otázky**: skutečné nahrávky zvířat, ptáků, hudebních nástrojů a věcí z Wikimedia Commons
  (volné licence, autor je uveden u otázky). Potřebují internet.
- **Editor otázek**: každou kartu jde vypnout nebo upravit (ukládá se v zařízení).
- Hraje se do 20 bodů (lze změnit v nastavení).
- **Hra na jednom zařízení** (předávání telefonu) nebo **online** – zakladatel pošle ostatním
  kód nebo odkaz, každý hraje na svém zařízení a svou odpověď potvrzuje sám.
- Funguje offline a jde nainstalovat na plochu (Android i iPhone).

Spuštění lokálně: `python3 -m http.server 8080` a otevřít `http://127.0.0.1:8080/`.
