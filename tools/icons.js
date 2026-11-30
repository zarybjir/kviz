// Vyrenderuje PNG ikony z icons/icon.svg (Playwright s Chromiem): node tools/icons.js
// Motiv leží v bezpečné zóně (střední 80 %), takže stejný obrázek slouží i jako maskable.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
const out = { 'icon-192.png': 192, 'icon-512.png': 512, 'apple-touch-icon.png': 180, 'favicon-32.png': 32 };

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, s] of Object.entries(out)) {
  await page.setViewportSize({ width: s, height: s });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`);
  await page.screenshot({ path: path.join(dir, file) });
  console.log('icons/' + file);
}
await browser.close();
