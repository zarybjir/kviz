// ---------- nastavení a konstanty ----------
export const APP_NAME = 'Dokola';
export const PROTO = 5; // verze zpráv online hry – při změně zpráv nebo pravidel zvyš

export const RULES = {
  target: 20, // výchozí počet bodů k vítězství
  targets: [10, 15, 20, 25, 30, 40],
  count: 10, // výchozí počet otázek v kole
  counts: [8, 10, 12],
  maxPlayers: 8,
  nameLen: 16,
  diff: 2, // výchozí obtížnost
};

// tematické okruhy (id → název); každé téma v otazky/ má jeden okruh v poli cat
export const CATS = {
  zem: 'Zeměpis', pri: 'Příroda', his: 'Historie', kul: 'Kultura', ved: 'Věda', fyz: 'Fyzika', ene: 'Energetika',
  spo: 'Sport', jaz: 'Jazyk', film: 'Filmové hlášky', scifi: 'Sci-fi a fantasy', nab: 'Náboženství', mem: 'Memy a internet', zvu: 'Zvuky',
};
// celé znění otázky do této délky se vejde přímo na žeton (drobným písmem); delší jen v panelu
export const FULL_ON_CARD = 40;

// obtížnosti: otázky mají úroveň 1–5, obtížnost bere pásmo lo..lo+2
// a míchá ho v poměru MIX (lehčí / střední / těžší část pásma)
export const DIFFS = { 1: { name: 'Lehká', lo: 1 }, 2: { name: 'Střední', lo: 2 }, 3: { name: 'Těžká', lo: 3 } };
export const MIX = [0.3, 0.4, 0.3];
export const IN_BAND = 0.6; // téma se hraje, jen když má v pásmu aspoň tento podíl otázek kola
