import { build } from 'esbuild'; import { spawnSync } from 'node:child_process'; import { mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true }); await build({ entryPoints: ['tests/world.test.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.cache/world.test.mjs', logLevel: 'error' });
process.exit(spawnSync(process.execPath, ['node_modules/.cache/world.test.mjs'], { stdio: 'inherit' }).status ?? 1);
