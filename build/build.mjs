/**
 * Bygger Feathers paket per sidtyp till skin/frontend/feather/default/{css,js}.
 *
 *   npm run build    bygger allt och skriver storlekar (rått och gzip)
 *   npm run watch    bygger om vid ändringar
 *
 * Css: src/css/bundles/<namn>.css körs genom Tailwind. Varje paket läser bara mallarna för sin
 * sidtyp (@source), så att det bara innehåller klasser som sidtypen använder.
 * JS: src/js/bundles/<namn>.js paketeras med esbuild (Alpine och sidtypens komponenter i en fil).
 * Sidtyper utan eget JS-paket får default.js (se CtrlGuru_Feather_Block_Page_Html_Head).
 */
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skin = join(root, 'skin/frontend/feather/default');
const watch = process.argv.includes('--watch');
const alpineVersion = JSON.parse(readFileSync(join(root, 'node_modules/alpinejs/package.json'), 'utf8')).version;

const list = (dir, ext) => readdirSync(join(root, dir)).filter((f) => f.endsWith(ext)).map((f) => join(root, dir, f));

function tailwind(input) {
  const output = join(skin, 'css', basename(input));
  const args = ['-i', input, '-o', output, '--minify', ...(watch ? ['--watch'] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn(join(root, 'node_modules/.bin/tailwindcss'), args, { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; if (watch) process.stderr.write(d); });
    child.on('close', (code) => (code === 0 ? resolve(output) : reject(new Error(`${basename(input)}: ${err}`))));
    if (watch) resolve(output);
  });
}

const jsOptions = {
  entryPoints: list('src/js/bundles', '.js'),
  outdir: join(skin, 'js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
  banner: { js: `/*! Feather | Alpine.js ${alpineVersion} (MIT, Caleb Porzio and contributors) */` },
  logLevel: 'warning',
};

function sizes() {
  const rows = [];
  for (const dir of ['css', 'js']) {
    for (const file of readdirSync(join(skin, dir)).filter((f) => f.endsWith(`.${dir}`)).sort()) {
      const buf = readFileSync(join(skin, dir, file));
      rows.push({ fil: `${dir}/${file}`, 'rå KB': (statSync(join(skin, dir, file)).size / 1024).toFixed(1), 'gzip KB': (gzipSync(buf, { level: 5 }).length / 1024).toFixed(1) });
    }
  }
  console.table(rows);
}

if (watch) {
  const ctx = await esbuild.context(jsOptions);
  await ctx.watch();
  await Promise.all(list('src/css/bundles', '.css').map(tailwind));
  console.log('Bevakar src/ och mallarna. Avsluta med Ctrl+C.');
} else {
  await Promise.all([esbuild.build(jsOptions), ...list('src/css/bundles', '.css').map(tailwind)]);
  sizes();
}
