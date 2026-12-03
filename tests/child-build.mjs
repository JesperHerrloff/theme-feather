/**
 * Builds a small child theme with Feather's build (--theme) and checks what each bundle got.
 *
 *   npm run test:child
 *
 * The child theme is written to tests/results/child-theme and removed afterwards (--keep keeps it).
 * Exits with code 1 if a test fails.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const feather = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(feather, 'tests/results/child-theme');
const theme = 'feathertest/default';
const design = `app/design/frontend/${theme}`;
const skin = join(root, 'skin/frontend', theme);

let failures = 0;
function check(label, ok) {
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}`);
}
function write(path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}
const read = (path) => (existsSync(join(skin, path)) ? readFileSync(join(skin, path), 'utf8') : '');
function build(extra = []) {
  return execFileSync(process.execPath, [join(feather, 'build/build.mjs'), '--theme', theme, '--root', root, ...extra], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

rmSync(root, { recursive: true, force: true });
try {
  // A template at a path Feather's category bundle reads, with a class Feather doesn't use.
  write(`${design}/template/catalog/category/view.phtml`, '<div class="tracking-[0.123em]"></div>\n');
  // A template of the child theme's own, read by every bundle through theme.css.
  write(`${design}/template/feathertest/banner.phtml`, '<div class="bg-brand"></div>\n');
  write('src/css/theme.css', [
    '@theme { --color-brand: #123456; }',
    `@source "../../${design}/template/feathertest";`,
    '',
  ].join('\n'));
  write('src/css/bundles/product.css', '@layer base { .child-product-marker { color: var(--color-brand); } }\n');
  // A bundle Feather doesn't have.
  write('src/css/bundles/landing.css', '@layer base { .child-landing-marker { color: var(--color-brand); } }\n');
  write('src/js/bundles/product.js', [
    "import price from '@ctrlguru/feather/components/price.js';",
    "document.addEventListener('alpine:init', () => { window.Alpine.data('childMarker', () => ({ total: price })); });",
    '',
  ].join('\n'));
  write('src/js/bundles/landing.js', "document.addEventListener('alpine:init', () => { window.Alpine.data('childLanding', () => ({})); });\n");

  build();

  const featherCss = readdirSync(join(feather, 'src/css/bundles')).filter((f) => f.endsWith('.css'));
  check(`a css file for each of Feather's ${featherCss.length} bundles`, featherCss.every((f) => read(`css/${f}`) !== ''));
  check('... and for the child theme\'s own bundle (landing)', read('css/landing.css').includes('.child-landing-marker'));

  const category = read('css/category.css');
  const product = read('css/product.css');
  check('category.css has the class from the child theme\'s catalog/category template', category.includes('.tracking-\\[0\\.123em\\]'));
  check('... product.css doesn\'t (it doesn\'t read catalog/category)', !product.includes('.tracking-\\[0\\.123em\\]'));

  const all = [...featherCss, 'landing.css'].map((f) => [f, read(`css/${f}`)]);
  check('every bundle has the class from the child theme\'s own template (theme.css @source)', all.every(([, css]) => css.includes('.bg-brand')));
  check('every bundle has the token from theme.css', all.every(([, css]) => css.includes('#123456')));
  check('only product.css has the child theme\'s product.css', product.includes('.child-product-marker') && !category.includes('.child-product-marker'));

  // Everything in Feather's bundle is still there: its class selectors are a subset.
  const selectors = (css) => new Set(css.match(/\.(?:\\.|[\w-])+/g) ?? []);
  const missing = featherCss.flatMap((f) => {
    const own = selectors(read(`css/${f}`));
    return [...selectors(readFileSync(join(feather, 'skin/frontend/feather/default/css', f), 'utf8'))]
      .filter((s) => !own.has(s)).map((s) => `${f} ${s}`);
  });
  check(`every class in Feather's bundles is in the child theme's${missing.length ? ` (missing: ${missing.slice(0, 5).join(', ')})` : ''}`, missing.length === 0);
  // The cascade follows the order layers first appear in: the child theme's css mustn't change it.
  const layers = (css) => [...new Set([...css.matchAll(/@layer ([\w-]+)[{;,]/g)].map((m) => m[1]))].join(',');
  const featherLayers = layers(readFileSync(join(feather, 'skin/frontend/feather/default/css/category.css'), 'utf8'));
  check(`the layers come in Feather's order (${featherLayers})`, layers(category) === featherLayers && layers(product) === featherLayers);

  const productJs = read('js/product.js');
  check('js/product.js has Feather\'s product components and the child theme\'s', productJs.includes('featherGallery') && productJs.includes('childMarker'));
  check('js/landing.js has only the child theme\'s components', read('js/landing.js').includes('childLanding') && !read('js/landing.js').includes('featherNav'));
  check('no js where the child theme has none, and no alpine.js (Feather\'s are used)', !existsSync(join(skin, 'js/category.js')) && !existsSync(join(skin, 'js/alpine.js')));

  // A child bundle that imports Alpine stops the build.
  write('src/js/bundles/bad.js', "import Alpine from 'alpinejs';\nAlpine.start();\n");
  let stopped = false;
  try {
    build();
  } catch (e) {
    stopped = String(e.stderr).includes('imports Alpine');
  }
  check('a child bundle that imports Alpine stops the build', stopped);
  rmSync(join(root, 'src/js/bundles/bad.js'));

  let refused = false;
  try {
    execFileSync(process.execPath, [join(feather, 'build/build.mjs'), '--theme', 'nothere/default', '--root', root], { stdio: 'pipe' });
  } catch (e) {
    refused = String(e.stderr).includes("doesn't exist");
  }
  check('a theme without a design folder is refused', refused);
} finally {
  if (!process.argv.includes('--keep')) rmSync(root, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} failures.` : '\nNo failures.');
process.exit(failures ? 1 : 0);
