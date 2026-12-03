/**
 * Builds Feather's bundles per page type into skin/frontend/feather/default/{css,js}, or a child
 * theme's bundles into the child theme's skin folder.
 *
 *   npm run build    builds everything and prints sizes (raw and gzip)
 *   npm run watch    rebuilds on changes
 *
 *   node path/to/feather/build/build.mjs --theme <package>/<theme> [--root <dir>] [--watch]
 *                    builds a child theme (see "Child themes" in the README)
 *
 * Css: src/css/bundles/<name>.css is run through Tailwind. Each bundle reads only the templates for its
 * page type (@source), so it contains only classes the page type uses.
 * JS: src/js/alpine.js is Alpine, shared by all page types (js/alpine.js). src/js/bundles/<name>.js holds a
 * page type's components and must not import Alpine (the build stops if it does). Page types without
 * their own JS bundle get default.js (see CtrlGuru_Feather_Block_Page_Html_Head).
 *
 * A child theme gets every css bundle, built from Feather's bundle plus:
 *   - the child theme's templates at the same paths as the templates Feather's bundle reads;
 *   - src/css/theme.css, in every bundle (tokens, @source for the child theme's own templates);
 *   - src/css/bundles/<name>.css, in that bundle only.
 * It gets a JS bundle only where it has src/js/bundles/<name>.js: Feather's bundle of that name (if
 * any) plus the child theme's. Other page types and Alpine fall back to Feather's files through the
 * design fallback. The child theme's JS can import Feather's components as '@ctrlguru/feather/components/<name>.js'.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const feather = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return null;
  if (!args[i + 1] || args[i + 1].startsWith('--')) fail(`${name} needs a value`);
  return args[i + 1];
};
function fail(message) {
  console.error(`build: ${message}`);
  process.exit(1);
}

const watch = args.includes('--watch');
const theme = option('--theme');
if (theme !== null && !/^[a-z0-9_]+\/[a-z0-9_]+$/i.test(theme)) fail(`--theme takes <package>/<theme>, like nmc/default (got ${theme})`);
// Feather itself, or the child theme's root: the folder with its app/, skin/ and src/.
const root = theme ? resolve(option('--root') ?? process.cwd()) : feather;
const skin = join(root, 'skin/frontend', theme ?? 'feather/default');

// Build tools are looked up from the root, so a child theme uses its own node_modules (Feather in
// vendor/ has none).
const require = createRequire(join(root, 'package.json'));
const esbuild = (() => {
  try {
    return require('esbuild');
  } catch {
    return fail(`esbuild not found from ${root}: install Feather's devDependencies there (see package.json)`);
  }
})();
function findUp(from, path) {
  for (let dir = from; ; dir = dirname(dir)) {
    if (existsSync(join(dir, path))) return join(dir, path);
    if (dirname(dir) === dir) return null;
  }
}
const tailwindBin = findUp(root, 'node_modules/.bin/tailwindcss') ?? fail(`tailwindcss not found from ${root}: install @tailwindcss/cli`);

const list = (dir, ext) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort().map((f) => join(dir, f)) : []);
const name = (file) => basename(file).replace(/\.[^.]+$/, '');
/** An import path from the generated file in `from` to `to`. */
const rel = (from, to) => {
  const path = relative(from, to).split(sep).join('/');
  return path.startsWith('.') ? path : `./${path}`;
};

function tailwind(input, output) {
  const args = ['-i', input, '-o', output, '--minify', ...(watch ? ['--watch'] : [])];
  return new Promise((resolve, reject) => {
    const child = spawn(tailwindBin, args, { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; if (watch) process.stderr.write(d); });
    child.on('close', (code) => (code === 0 ? resolve(output) : reject(new Error(`${basename(output)}: ${err}`))));
    if (watch) resolve(output);
  });
}

// A second copy of Alpine in a page bundle would start a second Alpine on the page.
const noAlpine = {
  name: 'no-alpine',
  setup(build) {
    build.onResolve({ filter: /^alpinejs(\/|$)/ }, (args) => ({
      errors: [{ text: `${args.importer} imports Alpine: page bundles get it from Feather's js/alpine.js` }],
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

const featherCss = list(join(feather, 'src/css/bundles'), '.css');
const featherJs = list(join(feather, 'src/js/bundles'), '.js');
let cssBuilds; // [input, output]
let jsBuilds;

if (!theme) {
  const alpineVersion = JSON.parse(readFileSync(require.resolve('alpinejs/package.json'), 'utf8')).version;
  cssBuilds = featherCss.map((input) => [input, join(skin, 'css', basename(input))]);
  jsBuilds = [
    {
      ...common,
      entryPoints: [{ in: join(feather, 'src/js/alpine.js'), out: 'alpine' }],
      banner: { js: `/*! Alpine.js ${alpineVersion} (MIT, Caleb Porzio and contributors) */` },
    },
    { ...common, entryPoints: featherJs, plugins: [noAlpine] },
  ];
} else {
  const design = join(root, 'app/design/frontend', theme);
  if (!existsSync(design)) fail(`${design} doesn't exist: --theme names the child theme's design folder under app/design/frontend`);
  const src = join(root, 'src');
  const featherTemplates = join(feather, 'app/design/frontend/feather/default') + sep;
  // Generated entry files, one per bundle. Written again on every build.
  const gen = join(findUp(root, 'node_modules') ?? join(root, 'node_modules'), '.cache/feather-build', theme.replace('/', '-'));
  rmSync(gen, { recursive: true, force: true });
  mkdirSync(join(gen, 'css'), { recursive: true });
  mkdirSync(join(gen, 'js'), { recursive: true });

  /** The @source paths of a css file and the files it imports, resolved. */
  const sources = (file, seen = new Set()) => {
    if (seen.has(file) || !existsSync(file)) return [];
    seen.add(file);
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const found = [...css.matchAll(/@source\s+"([^"]+)"/g)].map((m) => resolve(dirname(file), m[1]));
    for (const m of css.matchAll(/@import\s+"(\.[^"]+)"/g)) found.push(...sources(resolve(dirname(file), m[1]), seen));
    return found;
  };
  /** The child theme's templates at the paths of Feather's templates that a bundle reads. */
  const mirrored = (file) => [...new Set(sources(file)
    .filter((path) => path.startsWith(featherTemplates))
    .map((path) => join(design, path.slice(featherTemplates.length)))
    .filter((path) => existsSync(path)))];

  const themeCss = join(src, 'css/theme.css');
  const childCss = list(join(src, 'css/bundles'), '.css');
  const featherNames = featherCss.map(name);
  for (const file of childCss) {
    if (!featherNames.includes(name(file))) console.warn(`build: ${rel(root, file)} has no Feather bundle of that name: it's built on Feather's base.css`);
  }
  cssBuilds = [...new Set([...featherNames, ...childCss.map(name)])].map((bundle) => {
    const base = join(feather, 'src/css/bundles', `${bundle}.css`);
    const parent = existsSync(base) ? base : join(feather, 'src/css/base.css');
    const own = join(src, 'css/bundles', `${bundle}.css`);
    const entry = join(gen, 'css', `${bundle}.css`);
    const lines = [
      `/* Generated by Feather's build for ${theme}: Feather's ${rel(feather, parent)}, the child theme's templates at the same paths, its theme.css and its bundle. */`,
      `@import "${rel(dirname(entry), parent)}";`,
      ...(existsSync(themeCss) ? [`@import "${rel(dirname(entry), themeCss)}";`] : []),
      ...(existsSync(own) ? [`@import "${rel(dirname(entry), own)}";`] : []),
      ...mirrored(parent).map((path) => `@source "${rel(dirname(entry), path)}";`),
    ];
    writeFileSync(entry, lines.join('\n') + '\n');
    return [entry, join(skin, 'css', `${bundle}.css`)];
  });

  const childJs = list(join(src, 'js/bundles'), '.js');
  const entries = childJs.map((file) => {
    const entry = join(gen, 'js', basename(file));
    const parent = join(feather, 'src/js/bundles', basename(file));
    const imports = [...(existsSync(parent) ? [parent] : []), file];
    writeFileSync(entry, imports.map((path) => `import "${rel(dirname(entry), path)}";`).join('\n') + '\n');
    return { in: entry, out: name(file) };
  });
  jsBuilds = entries.length
    ? [{ ...common, entryPoints: entries, plugins: [noAlpine], alias: { '@ctrlguru/feather': join(feather, 'src/js') } }]
    : [];
}

function sizes() {
  const rows = [];
  for (const dir of ['css', 'js']) {
    if (!existsSync(join(skin, dir))) continue;
    for (const file of readdirSync(join(skin, dir)).filter((f) => f.endsWith(`.${dir}`)).sort()) {
      const buf = readFileSync(join(skin, dir, file));
      rows.push({ file: `${dir}/${file}`, 'raw KB': (statSync(join(skin, dir, file)).size / 1024).toFixed(1), 'gzip KB': (gzipSync(buf, { level: 5 }).length / 1024).toFixed(1) });
    }
  }
  console.table(rows);
}

mkdirSync(join(skin, 'css'), { recursive: true });
if (watch) {
  for (const options of jsBuilds) await (await esbuild.context(options)).watch();
  await Promise.all(cssBuilds.map(([input, output]) => tailwind(input, output)));
  console.log(`Watching src/ and the templates${theme ? ` of ${theme}` : ''}. A new template folder needs a restart. Exit with Ctrl+C.`);
} else {
  await Promise.all([...jsBuilds.map((options) => esbuild.build(options)), ...cssBuilds.map(([input, output]) => tailwind(input, output))]);
  sizes();
}
