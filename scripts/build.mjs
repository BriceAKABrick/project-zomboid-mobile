// Bundles the game with esbuild into dist/ and stamps the service worker with a content hash.
import { build, context } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const serve = process.argv.includes('--serve');
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist'); cpSync('public', 'dist', { recursive: true }); cpSync('index.html', 'dist/index.html');
const opts = { entryPoints: { game: 'src/main.ts' }, bundle: true, outdir: 'dist', format: 'iife', target: ['es2022', 'safari16'], minify: !serve, sourcemap: serve, logLevel: 'info' };
const fonts = () => { const f = n => readFileSync(`assets/${n}`).toString('base64'); writeFileSync('dist/game.css', `@font-face{font-family:RC;src:url(data:font/woff;base64,${f('ui.woff')}) format("woff");font-weight:400 800;font-display:block}@font-face{font-family:AN;src:url(data:font/woff;base64,${f('title.woff')}) format("woff");font-display:block}` + readFileSync('src/ui/game.css', 'utf8')); };
fonts();
if (serve) { const c = await context(opts); await c.watch(); const s = await c.serve({ servedir: 'dist', port: 5173 }); console.log(`http://localhost:${s.port}`); }
else {
  await build(opts);
  const files = ['index.html', 'game.js', 'game.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
  const h = createHash('sha256'); for (const f of files) h.update(readFileSync(`dist/${f}`));
  writeFileSync('dist/sw.js', readFileSync('public/sw.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(['./', ...files.map(f => './' + f)])));
  console.log(`game.js ${(readFileSync('dist/game.js').length / 1024).toFixed(0)} KB`);
}
