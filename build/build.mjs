/**
 * Builds Feather's bundles per page type into skin/frontend/feather/default/{css,js}.
 *
 *   npm run build    builds everything and prints sizes (raw and gzip)
 *   npm run watch    rebuilds on changes
 *
 * Css: src/css/bundles/<name>.css is run through Tailwind. Each bundle reads only the templates for its
 * page type (@source), so it contains only classes the page type uses.
 * JS: src/js/alpine.js is Alpine, shared by all page types (js/alpine.js). src/js/bundles/<name>.js holds a
 * page type's components and must not import Alpine (the build stops if it does). Page types without
 * their own JS bundle get default.js (see CtrlGuru_Feather_Block_Page_Html_Head).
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

// A second copy of Alpine in a page bundle would start a second Alpine on the page.
const noAlpine = {
  name: 'no-alpine',
  setup(build) {
    build.onResolve({ filter: /^alpinejs(\/|$)/ }, (args) => ({
      errors: [{ text: `${args.importer} imports Alpine: page bundles get it from src/js/alpine.js` }],
    }));
  },
};

const common = {
  outdir: join(skin, 'js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  legalComments: 'none',
  logLevel: 'warning',
};
const jsBuilds = [
  {
    ...common,
    entryPoints: [{ in: join(root, 'src/js/alpine.js'), out: 'alpine' }],
    banner: { js: `/*! Alpine.js ${alpineVersion} (MIT, Caleb Porzio and contributors) */` },
  },
  { ...common, entryPoints: list('src/js/bundles', '.js'), plugins: [noAlpine] },
];

function sizes() {
  const rows = [];
  for (const dir of ['css', 'js']) {
    for (const file of readdirSync(join(skin, dir)).filter((f) => f.endsWith(`.${dir}`)).sort()) {
      const buf = readFileSync(join(skin, dir, file));
      rows.push({ file: `${dir}/${file}`, 'raw KB': (statSync(join(skin, dir, file)).size / 1024).toFixed(1), 'gzip KB': (gzipSync(buf, { level: 5 }).length / 1024).toFixed(1) });
    }
  }
  console.table(rows);
}

if (watch) {
  for (const options of jsBuilds) await (await esbuild.context(options)).watch();
  await Promise.all(list('src/css/bundles', '.css').map(tailwind));
  console.log('Watching src/ and the templates. Exit with Ctrl+C.');
} else {
  await Promise.all([...jsBuilds.map((options) => esbuild.build(options)), ...list('src/css/bundles', '.css').map(tailwind)]);
  sizes();
}
