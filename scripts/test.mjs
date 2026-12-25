import { build } from 'esbuild'; import { spawnSync } from 'node:child_process';
let bad = 0; for (const t of ['world', 'survival', 'making', 'county']) { const out = `node_modules/.cache/${t}.test.mjs`; await build({ entryPoints: [`tests/${t}.test.ts`], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' }); if (spawnSync(process.execPath, [out], { stdio: 'inherit' }).status) bad = 1; }
process.exit(bad);
