// Renders the county-route shield into PWA icons. Run once when the mark changes: node scripts/icons.mjs
import { chromium } from 'playwright'; import { readFileSync } from 'node:fs';
const svg = readFileSync('src/ui/icons.ts', 'utf8').match(/SHIELD = `(.*)`;/s)[1]; const b = await chromium.launch(), p = await b.newPage();
for (const n of [192, 512]) { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<body style="margin:0;background:#171a13;display:grid;place-items:center;height:100vh"><div style="width:62%">${svg}</div>`); await p.screenshot({ path: `public/icon-${n}.png` }); } await b.close();
