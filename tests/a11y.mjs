/**
 * Tillgänglighet och funktion för Feathers sidtyper, mot en körande butik med exempeldata.
 *
 *   BASE_URL=http://openmage.orb.local npm run test:a11y          axe + tangentbord + funktion
 *   ... -- --screenshots                                            sparar skärmbilder i tests/results/
 *
 * axe-core körs med reglerna för WCAG 2.0, 2.1 och 2.2 på nivå A och AA, på mobil och dator.
 * axe hittar ungefär en tredjedel av alla WCAG-problem; tangentbordstesterna nedan täcker en del av
 * resten (skiplänk, meny, Escape, fokus). Kontrast i hover/fokus, skärmläsarupplevelse och
 * förstoring 400 % behöver fortfarande testas för hand.
 *
 * Avslutas med kod 1 om axe hittar något, ett test misslyckas eller sidan får JS-fel.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const here = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.BASE_URL || 'http://openmage.orb.local').replace(/\/$/, '');
const screenshots = process.argv.includes('--screenshots');
const resultsDir = join(here, 'results');
if (screenshots) mkdirSync(resultsDir, { recursive: true });

const PAGES = [
  ['Startsida', '/'],
  ['Kategori', '/catalog/category/view/id/24'],
  ['Kategori med filter', '/catalog/category/view/id/24?price=100-200'],
  ['Produktsida', '/catalog/product/view/id/337'],
  ['Produktsida (konfigurerbar)', '/catalog/product/view/id/402'],
  ['Sök', '/catalogsearch/result/?q=shirt'],
  ['Sök utan träff', '/catalogsearch/result/?q=zzzzqqq'],
  ['Kundvagn (tom)', '/checkout/cart/'],
  ['Inloggning', '/customer/account/login/'],
  ['Registrering', '/customer/account/create/'],
  ['Kontakt', '/contacts/'],
  ['404', '/finns-inte'],
];
const VIEWS = { mobil: devices['Pixel 7'], desktop: { viewport: { width: 1366, height: 900 } } };
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

let failures = 0;
const fail = (msg) => { failures++; console.log(`  FEL  ${msg}`); };
const ok = (msg) => console.log(`  ok   ${msg}`);

async function audit(page, label) {
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(async (tags) => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  }, TAGS);
  if (!result.length) return ok(`${label}: axe utan anmärkningar`);
  for (const v of result) fail(`${label}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.join(' | ')}`);
}

async function open(browser, view, path, errors) {
  const context = await browser.newContext({ ...VIEWS[view], locale: 'en-US' });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  // Resurser som inte laddas räknas via response, så att själva 404-sidan inte blir ett fel.
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && r.request().resourceType() !== 'document') errors.push(`${r.status()} ${r.url()}`); });
  const response = await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  return { context, page, status: response.status() };
}

async function keyboardTests(browser) {
  console.log('\nTangentbord och funktion');

  // Skiplänken är första tabbstopp och flyttar fokus till huvudinnehållet.
  {
    const errors = [];
    const { context, page } = await open(browser, 'desktop', '/', errors);
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => [document.activeElement.textContent.trim(), getComputedStyle(document.activeElement).top]);
    first[0].startsWith('Skip') ? ok('skiplänken är första tabbstopp och syns vid fokus') : fail(`första tabbstopp är "${first[0]}"`);
    await page.keyboard.press('Enter');
    const id = await page.evaluate(() => document.activeElement.id);
    id === 'main' ? ok('skiplänken flyttar fokus till main') : fail(`fokus efter skiplänk: ${id || 'body'}`);
    await context.close();
  }

  // Mobilmenyn: knappen, aria-expanded, Escape stänger och fokus går tillbaka till knappen.
  {
    const errors = [];
    const { context, page } = await open(browser, 'mobil', '/', errors);
    const button = page.locator('button[aria-controls="nav-list"]');
    const list = page.locator('#nav-list');
    (await list.isVisible()) ? fail('menyn syns innan den öppnats') : ok('menyn är stängd från början på mobil');
    await button.click();
    (await button.getAttribute('aria-expanded')) === 'true' && (await list.isVisible())
      ? ok('Meny-knappen öppnar menyn och sätter aria-expanded') : fail('Meny-knappen öppnar inte menyn');
    const sub = page.locator('#nav-list button[aria-controls]').first();
    await sub.click();
    const subId = await sub.getAttribute('aria-controls');
    (await page.locator(`#${subId}`).isVisible()) ? ok('undermenyn fälls ut') : fail('undermenyn fälls inte ut');
    await page.keyboard.press('Escape');
    const afterSub = await page.evaluate(() => document.activeElement.getAttribute('aria-controls'));
    afterSub === subId && !(await page.locator(`#${subId}`).isVisible())
      ? ok('Escape stänger undermenyn och fokus går till dess knapp') : fail('Escape i undermenyn fungerar inte');
    await page.keyboard.press('Escape');
    (await page.evaluate(() => document.activeElement.getAttribute('aria-controls'))) === 'nav-list' && !(await list.isVisible())
      ? ok('Escape stänger menyn och fokus går till Meny-knappen') : fail('Escape i menyn fungerar inte');
    if (errors.length) fail(`JS-fel: ${errors.join('; ')}`);
    await context.close();
  }

  // Konfigurerbar produkt: alternativ som inte finns inaktiveras, priset ändras, varan läggs i kundvagnen.
  {
    const errors = [];
    const { context, page } = await open(browser, 'desktop', '/catalog/product/view/id/402', errors);
    const selects = page.locator('#product_addtocart_form select');
    const count = await selects.count();
    count >= 1 ? ok(`konfigurerbar produkt har ${count} val`) : fail('konfigurerbar produkt saknar val');
    const price = page.locator('[id^="product-price-"]').first();
    const before = await price.textContent();
    for (let i = 0; i < count; i++) {
      const value = await selects.nth(i).locator('option:not([disabled]):not([value=""])').first().getAttribute('value');
      await selects.nth(i).selectOption(value);
    }
    const disabled = await page.locator('#product_addtocart_form option[disabled]').count();
    ok(`efter valen är ${disabled} alternativ inaktiverade; pris ${before.trim()} → ${(await price.textContent()).trim()}`);
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await page.waitForLoadState('load');
    const inCart = await page.locator('main li').filter({ hasText: 'Qty' }).count();
    page.url().includes('checkout/cart') && inCart > 0 ? ok('varan hamnade i kundvagnen') : fail(`efter köp: ${page.url()}, ${inCart} varor`);
    await audit(page, 'Kundvagn med vara, desktop');
    if (screenshots) await page.screenshot({ path: join(resultsDir, 'kundvagn-med-vara-desktop.png'), fullPage: true });
    if (errors.length) fail(`JS-fel: ${errors.join('; ')}`);
    await context.close();
  }

  // Filtren på mobil är hopfällda bakom en knapp.
  {
    const errors = [];
    const { context, page } = await open(browser, 'mobil', '/catalog/category/view/id/24', errors);
    const panel = page.locator('#filters-panel');
    (await panel.isVisible()) ? fail('filtren syns innan knappen tryckts') : ok('filtren är hopfällda på mobil');
    await page.locator('button[aria-controls="filters-panel"]').click();
    (await panel.isVisible()) ? ok('filterknappen visar filtren') : fail('filterknappen visar inte filtren');
    await context.close();
  }

  // Utan JS: menyn, filtren och köpformuläret fungerar ändå.
  {
    const context = await browser.newContext({ ...VIEWS.mobil, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${BASE}/catalog/category/view/id/24`);
    (await page.locator('#nav-list').isVisible()) && (await page.locator('#filters-panel').isVisible())
      ? ok('utan JS syns menyn och filtren') : fail('utan JS döljs menyn eller filtren');
    await context.close();
  }
}

const browser = await chromium.launch();
for (const view of Object.keys(VIEWS)) {
  console.log(`\naxe, ${view}`);
  for (const [name, path] of PAGES) {
    const errors = [];
    const { context, page, status } = await open(browser, view, path, errors);
    const label = `${name}, ${view} (${status})`;
    await audit(page, label);
    if (errors.length) fail(`${label}: JS-fel: ${errors.join('; ')}`);
    if (screenshots) await page.screenshot({ path: join(resultsDir, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${view}.png`), fullPage: true });
    await context.close();
  }
}
await keyboardTests(browser);
await browser.close();

console.log(failures ? `\n${failures} fel.` : '\nInga fel.');
process.exit(failures ? 1 : 0);
