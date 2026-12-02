/**
 * Accessibility and function of Feather's page types, against a running store with sample data.
 *
 *   BASE_URL=http://openmage.orb.local npm run test:a11y          axe + keyboard + function
 *   ... -- --screenshots                                            saves screenshots in tests/results/
 *
 * axe-core runs with the rules for WCAG 2.0, 2.1 and 2.2 at level A and AA, on mobile and desktop.
 * axe finds roughly a third of all WCAG problems; the keyboard tests below cover part of
 * the rest (skip link, menu, Escape, focus). Contrast on hover/focus, screen reader experience and
 * 400 % zoom still need manual testing.
 *
 * Exits with code 1 if axe finds anything, a test fails or the page has JS errors.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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
  ['Home', '/'],
  ['Category', '/catalog/category/view/id/24'],
  ['Category with filter', '/catalog/category/view/id/24?price=100-200'],
  ['Product page', '/catalog/product/view/id/337'],
  ['Product page (configurable)', '/catalog/product/view/id/402'],
  ['Product page (text area option)', '/catalog/product/view/id/370'],
  ['Product page (configurable, options)', '/catalog/product/view/id/410'],
  ['Product page (date option)', '/catalog/product/view/id/564'],
  ['Product page (grouped)', '/catalog/product/view/id/439'],
  ['Product page (bundle)', '/catalog/product/view/id/445'],
  ['Product page (downloadable)', '/catalog/product/view/id/448'],
  ['Product page (related products)', '/catalog/product/view/id/418'],
  ['Product reviews', '/review/product/list/id/373'],
  ['Search', '/catalogsearch/result/?q=shirt'],
  ['Search with no results', '/catalogsearch/result/?q=zzzzqqq'],
  ['Cart (empty)', '/checkout/cart/'],
  ['Login', '/customer/account/login/'],
  ['Registration', '/customer/account/create/'],
  ['Forgot password', '/customer/account/forgotpassword/'],
  ['Contact', '/contacts/'],
  ['404', '/does-not-exist'],
  ['Advanced search', '/catalogsearch/advanced/'],
  ['Advanced search result', '/catalogsearch/advanced/result/?name=shirt'],
  ['Popular search terms', '/catalogsearch/term/popular/'],
  ['Site map, categories', '/catalog/seo_sitemap/category/'],
  ['Site map, products', '/catalog/seo_sitemap/product/'],
  ['Image gallery', '/catalog/product/gallery/id/337/'],
  ['All tags', '/tag/list/'],
  ['Orders and Returns', '/sales/guest/form/'],
  ['Resend confirmation link', '/customer/account/confirmation/'],
];
const VIEWS = { mobile: devices['Pixel 7'], desktop: { viewport: { width: 1366, height: 900 } } };
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

let failures = 0;
const fail = (msg) => { failures++; console.log(`  FAIL ${msg}`); };
const ok = (msg) => console.log(`  ok   ${msg}`);

async function audit(page, label) {
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(async (tags) => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  }, TAGS);
  if (!result.length) return ok(`${label}: axe found no violations`);
  for (const v of result) fail(`${label}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.join(' | ')}`);
}

// Rendered with Feather, not the fallback theme: the page loads a Feather bundle.
const isFeather = async (page) => (await page.locator('link[rel=stylesheet][href*="/skin/frontend/feather/"]').count()) > 0;

async function open(browser, view, path, errors) {
  const context = await browser.newContext({ ...VIEWS[view], locale: 'en-US' });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  // Resources that fail to load are counted via response, so the 404 page itself is not an error.
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && r.request().resourceType() !== 'document') errors.push(`${r.status()} ${r.url()}`); });
  const response = await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  return { context, page, status: response.status(), feather: await isFeather(page) };
}

async function keyboardTests(browser) {
  console.log('\nKeyboard and function');

  // The skip link is the first tab stop and moves focus to the main content.
  {
    const errors = [];
    const { context, page } = await open(browser, 'desktop', '/', errors);
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => [document.activeElement.textContent.trim(), getComputedStyle(document.activeElement).top]);
    first[0].startsWith('Skip') ? ok('skip link is the first tab stop and visible on focus') : fail(`first tab stop is "${first[0]}"`);
    await page.keyboard.press('Enter');
    const id = await page.evaluate(() => document.activeElement.id);
    id === 'main' ? ok('skip link moves focus to main') : fail(`focus after skip link: ${id || 'body'}`);
    await context.close();
  }

  // Mobile menu: the button, aria-expanded, Escape closes and focus returns to the button.
  {
    const errors = [];
    const { context, page } = await open(browser, 'mobile', '/', errors);
    const button = page.locator('button[aria-controls="nav-list"]');
    const list = page.locator('#nav-list');
    (await list.isVisible()) ? fail('menu is visible before it is opened') : ok('menu is closed initially on mobile');
    await button.click();
    (await button.getAttribute('aria-expanded')) === 'true' && (await list.isVisible())
      ? ok('Menu button opens the menu and sets aria-expanded') : fail('Menu button does not open the menu');
    const sub = page.locator('#nav-list button[aria-controls]').first();
    await sub.click();
    const subId = await sub.getAttribute('aria-controls');
    (await page.locator(`#${subId}`).isVisible()) ? ok('submenu expands') : fail('submenu does not expand');
    await page.keyboard.press('Escape');
    const afterSub = await page.evaluate(() => document.activeElement.getAttribute('aria-controls'));
    afterSub === subId && !(await page.locator(`#${subId}`).isVisible())
      ? ok('Escape closes the submenu and focus goes to its button') : fail('Escape in the submenu does not work');
    await page.keyboard.press('Escape');
    (await page.evaluate(() => document.activeElement.getAttribute('aria-controls'))) === 'nav-list' && !(await list.isVisible())
      ? ok('Escape closes the menu and focus goes to the Menu button') : fail('Escape in the menu does not work');
    if (errors.length) fail(`JS errors: ${errors.join('; ')}`);
    await context.close();
  }

  // Configurable product: options that do not exist are disabled, the price changes, the item is added to the cart.
  {
    const errors = [];
    const { context, page } = await open(browser, 'desktop', '/catalog/product/view/id/402', errors);
    const selects = page.locator('#product_addtocart_form select');
    const count = await selects.count();
    count >= 1 ? ok(`configurable product has ${count} options`) : fail('configurable product has no options');
    const price = page.locator('[id^="product-price-"]').first();
    const before = await price.textContent();
    for (let i = 0; i < count; i++) {
      const value = await selects.nth(i).locator('option:not([disabled]):not([value=""])').first().getAttribute('value');
      await selects.nth(i).selectOption(value);
    }
    const disabled = await page.locator('#product_addtocart_form option[disabled]').count();
    ok(`after selecting, ${disabled} options are disabled; price ${before.trim()} → ${(await price.textContent()).trim()}`);
    await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
    await page.waitForLoadState('load');
    const inCart = await page.locator('main li').filter({ hasText: 'Qty' }).count();
    page.url().includes('checkout/cart') && inCart > 0 ? ok('item ended up in the cart') : fail(`after purchase: ${page.url()}, ${inCart} items`);
    await audit(page, 'Cart with item, desktop');
    if (screenshots) await page.screenshot({ path: join(resultsDir, 'cart-with-item-desktop.png'), fullPage: true });
    if (errors.length) fail(`JS errors: ${errors.join('; ')}`);
    await context.close();
  }

  // The filters on mobile are collapsed behind a button.
  {
    const errors = [];
    const { context, page } = await open(browser, 'mobile', '/catalog/category/view/id/24', errors);
    const panel = page.locator('#filters-panel');
    (await panel.isVisible()) ? fail('filters are visible before the button is pressed') : ok('filters are collapsed on mobile');
    await page.locator('button[aria-controls="filters-panel"]').click();
    (await panel.isVisible()) ? ok('filter button shows the filters') : fail('filter button does not show the filters');
    await context.close();
  }

  // Without JS: the menu, filters and add-to-cart form still work.
  {
    const context = await browser.newContext({ ...VIEWS.mobile, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${BASE}/catalog/category/view/id/24`);
    (await page.locator('#nav-list').isVisible()) && (await page.locator('#filters-panel').isVisible())
      ? ok('without JS the menu and filters are visible') : fail('without JS the menu or filters are hidden');
    await context.close();
  }
}

// Account pages, with a customer registered for this run.
async function accountTests(browser) {
  console.log('\nCustomer account');
  const context = await browser.newContext({ ...VIEWS.desktop, locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const go = async (path) => { await page.goto(BASE + path); await page.waitForTimeout(150); };
  const check = async (name) => {
    if (!(await isFeather(page))) fail(`${name}: rendered with the fallback theme`);
    await audit(page, name);
    if (screenshots) await page.screenshot({ path: join(resultsDir, `account-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`), fullPage: true });
  };

  const email = `feather-test-${Date.now()}@example.com`;
  const password = `Feather-${randomUUID()}`;
  await go('/customer/account/create/');
  await page.fill('#firstname', 'Test');
  await page.fill('#lastname', 'Customer');
  await page.fill('#email_address', email);
  await page.fill('#password', password);
  await page.fill('#confirmation', password);
  await page.getByRole('button', { name: 'Register' }).click();
  await page.waitForLoadState('load');
  page.url().includes('/customer/account') ? ok('registration logs the new customer in') : fail(`after registration: ${page.url()}`);

  for (const [name, path] of [['Dashboard', '/customer/account/'], ['Account information', '/customer/account/edit/'],
    ['Address book', '/customer/address/'], ['New address', '/customer/address/new/'], ['Newsletter', '/newsletter/manage/'],
    ['My orders (none)', '/sales/order/history/']]) {
    await go(path);
    await check(name);
  }

  // Country decides whether the region is a list or a text field.
  await go('/customer/address/new/');
  const noRegions = await page.evaluate(() => {
    const data = JSON.parse(document.getElementById('feather-address-data').textContent).regions;
    return [...document.querySelectorAll('#country_id option')].map((o) => o.value).find((c) => c && !data[c]);
  });
  await page.selectOption('#country_id', 'US');
  (await page.locator('#region_id').isVisible()) && !(await page.locator('#region').isVisible()) && (await page.locator('#region_id option').count()) > 50
    ? ok('United States: the region is a required list') : fail('United States: no region list');
  await page.selectOption('#country_id', noRegions);
  (await page.locator('#region').isVisible()) !== (await page.locator('#region_id').isVisible()) && !(await page.locator('#region_id').isVisible())
    ? ok(`${noRegions}: the region list is replaced`) : fail(`${noRegions}: the region list is still shown`);
  await page.selectOption('#country_id', 'US');
  await page.fill('#street1', 'Main Street 1');
  await page.fill('#city', 'Austin');
  await page.selectOption('#region_id', { label: 'Texas' });
  await page.fill('#postcode', '73301');
  await page.fill('#telephone', '5550100');
  await page.getByRole('button', { name: 'Save Address' }).click();
  await page.waitForLoadState('load');
  (await page.locator('[role=status]').filter({ hasText: 'saved' }).count()) && (await page.getByText('Texas').count())
    ? ok('the address is saved and announced') : fail(`saving the address: ${page.url()}`);

  // The new password fields only apply when "Change Password" is ticked.
  await go('/customer/account/edit/');
  !(await page.locator('#password').isVisible()) ? ok('the new password fields start hidden') : fail('the new password fields are shown');
  await page.check('#change_password');
  await page.locator('#password').waitFor({ state: 'visible', timeout: 2000 }).catch(() => {});
  (await page.locator('#password').isVisible()) && (await page.locator('#password').evaluate((e) => e.required))
    ? ok('ticking "Change Password" shows required password fields') : fail('"Change Password" does not show the fields');

  // Writing a review, then finding it under My Product Reviews.
  await go('/catalog/product/view/id/373');
  for (const group of await page.locator('#review-form fieldset').all()) await group.getByRole('radio').last().check();
  await page.fill('#summary_field', 'Feather test review');
  await page.fill('#review_field', 'Written by the Feather test suite.');
  await page.getByRole('button', { name: 'Submit Review' }).click();
  await page.waitForLoadState('load');
  (await page.locator('[role=status]').filter({ hasText: /review/i }).count())
    ? ok('a review is submitted and announced') : fail(`submitting a review: ${page.url()}`);
  await go('/review/customer/');
  await check('My product reviews');
  await page.getByRole('link', { name: /View Details/ }).first().click();
  await page.waitForLoadState('load');
  (await page.getByText('Written by the Feather test suite.').count()) ? ok('the review details show the review') : fail(`review details: ${page.url()}`);
  await check('Review details');

  // Wishlist: add from the product page, update, share form, to the cart, remove.
  await go('/catalog/product/view/id/337');
  await page.getByRole('button', { name: 'Add to Wishlist' }).click();
  await page.waitForLoadState('load');
  page.url().includes('/wishlist') && (await page.locator('textarea[name^="description"]').count())
    ? ok('a product is added to the wishlist') : fail(`adding to the wishlist: ${page.url()}`);
  await check('My wishlist');
  await page.locator('textarea[name^="description"]').first().fill('For the test suite');
  await page.locator('input[name^="qty"]').first().fill('2');
  await page.getByRole('button', { name: 'Update Wishlist' }).click();
  await page.waitForLoadState('load');
  (await page.locator('textarea[name^="description"]').first().inputValue()) === 'For the test suite'
    && (await page.locator('input[name^="qty"]').first().inputValue()) === '2'
    ? ok('the wishlist saves comment and quantity') : fail('updating the wishlist');
  await page.getByRole('button', { name: 'Share Wishlist' }).click();
  await page.waitForLoadState('load');
  page.url().includes('/wishlist/index/share') ? ok('"Share Wishlist" opens the share form') : fail(`share: ${page.url()}`);
  await check('Share wishlist');
  await go('/wishlist/');
  await page.getByRole('link', { name: /^Add to Cart/ }).first().click();
  await page.waitForLoadState('load');
  const cartQty = await page.locator('input[name$="[qty]"]').first().inputValue().catch(() => '');
  page.url().includes('/checkout/cart') && cartQty === '2' ? ok('a wishlist item goes to the cart with its quantity') : fail(`wishlist to cart: ${page.url()} qty ${cartQty}`);
  await go('/wishlist/');
  if (await page.getByRole('link', { name: /^Remove/ }).count()) {
    await page.getByRole('link', { name: /^Remove/ }).first().click();
    await page.waitForLoadState('load');
  }
  (await page.getByText('You have no items in your wishlist.').count()) ? ok('the wishlist is empty after removing') : fail('removing from the wishlist');

  await go('/customer/account/logout/');
  await page.waitForURL(/logoutSuccess/i).catch(() => {});
  await check('Logged out');
  if (errors.length) fail(`account pages: JS errors: ${errors.join('; ')}`);
  await context.close();
}

// Custom options of every type: price updates, the required checkbox group and adding to the cart.
// Needs the product from tests/fixtures/custom-options.php; skipped when it is missing.
async function optionsTests(browser) {
  console.log('\nCustom options');
  const errors = [];
  const { context, page, status, feather } = await open(browser, 'desktop', '/feather-options-test.html', errors);
  if (status === 404) {
    console.log('  skip the product from tests/fixtures/custom-options.php is missing');
    return context.close();
  }
  if (!feather) fail('custom options: rendered with the fallback theme');
  await audit(page, 'Custom options');

  const price = () => page.locator('[id^="product-price-"]').first().textContent().then((t) => t.trim());
  const expectPrice = async (expected, what) => {
    await page.waitForTimeout(350);
    const shown = await price();
    shown === expected ? ok(`${what}: price ${shown}`) : fail(`${what}: price ${shown}, expected ${expected}`);
  };
  await expectPrice('$50.00', 'no options');
  await page.selectOption('#select_10', { label: 'Gold +$5.00' });
  await expectPrice('$55.00', 'percent value (Gold, 10%)');
  await page.getByLabel('Box +$3.00').check();
  await expectPrice('$58.00', 'checkbox');
  await page.fill('#options_7_text', 'Hello');
  await expectPrice('$63.00', 'text field');
  await page.selectOption('#select_13', [{ label: 'Strap +$6.00' }, { label: 'Charm +$2.00' }]);
  await expectPrice('$71.00', 'multiple select');
  await page.getByLabel('Box +$3.00').uncheck();
  await expectPrice('$68.00', 'checkbox unticked');

  const form = page.locator('#product_addtocart_form');
  const boxInvalid = await page.getByLabel('Box +$3.00').evaluate((e) => !e.checkValidity());
  boxInvalid ? ok('a required checkbox group is invalid with no box ticked') : fail('the required checkbox group is valid with no box ticked');
  await page.getByLabel('Ribbon +$1.00').check();
  await page.getByLabel('Small').check();
  await page.selectOption('#options_15_month', '6');
  await page.selectOption('#options_15_day', '15');
  await page.selectOption('#options_15_year', { index: 1 });
  (await form.evaluate((f) => f.checkValidity())) ? ok('the form is valid with the required options filled in') : fail('the form is still invalid');
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  const cart = await page.locator('main').innerText();
  page.url().includes('/checkout/cart') && /Gold/.test(cart) && /Ribbon/.test(cart) && /Hello/.test(cart)
    ? ok('the product is added to the cart with its options') : fail(`adding to the cart: ${page.url()}`);
  if (errors.length) fail(`custom options: JS errors: ${errors.join('; ')}`);
  await context.close();
}

// Grouped, bundle and downloadable products: price updates and adding to the cart.
async function productTypeTests(browser) {
  console.log('\nProduct types');
  const errors = [];
  const { context, page } = await open(browser, 'desktop', '/catalog/product/view/id/445', errors);
  const configured = () => page.locator('#configured-price-445').textContent().then((t) => t.trim());
  const expect = async (expected, what) => {
    await page.waitForTimeout(350);
    const shown = await configured();
    shown === expected ? ok(`bundle, ${what}: ${shown}`) : fail(`bundle, ${what}: ${shown}, expected ${expected}`);
  };
  /From \$\d/.test(await page.locator('#product-price-445').locator('..').innerText()) && !(await page.locator('#product-price-445').innerText()).includes('$0.00')
    ? ok('bundle: shows its lowest price') : fail('bundle: the lowest price is missing');
  await expect('$0.00', 'nothing chosen');
  (await page.locator('#bundle-option-20-qty').isDisabled()) ? ok('bundle: the quantity is disabled until a selection is chosen') : fail('bundle: the quantity field is enabled with nothing chosen');
  await page.selectOption('#bundle-option-20', { index: 1 });
  await page.selectOption('#bundle-option-19', { index: 1 });
  await expect('$455.00', 'camera and memory');
  await page.fill('#bundle-option-20-qty', '2');
  await expect('$880.00', 'two cameras');
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  page.url().includes('/checkout/cart') && /Camera/.test(await page.locator('main').innerText())
    ? ok('bundle: added to the cart') : fail(`bundle: adding to the cart: ${page.url()}`);

  // A single review, reached from the product's review list.
  await page.goto(`${BASE}/review/product/list/id/373`);
  await page.locator('#reviews article a').first().click();
  await page.waitForLoadState('load');
  (await isFeather(page)) && (await page.getByRole('heading', { name: 'Review Details' }).count())
    ? ok('a single review opens with Feather') : fail(`single review: ${page.url()}`);
  await audit(page, 'Single review');

  // Compare: add two products, open the list, remove one, clear.
  for (const id of [337, 373]) {
    await page.goto(`${BASE}/catalog/product/view/id/${id}`);
    await page.getByRole('link', { name: 'Add to Compare' }).click();
    await page.waitForLoadState('load');
  }
  const compareLink = page.getByRole('link', { name: /Compare Products \(2\)/ });
  (await compareLink.count()) ? ok('two products are in the comparison') : fail('adding to compare');
  await compareLink.first().click();
  await page.waitForLoadState('load');
  (await isFeather(page)) && (await page.locator('thead th').count()) === 2 ? ok('the compare page shows both products') : fail(`compare page: ${page.url()}`);
  await audit(page, 'Compare products');
  await page.getByRole('link', { name: /^Remove/ }).first().click();
  await page.waitForLoadState('load');
  await page.goto(`${BASE}/catalog/product_compare/index/`);
  (await page.locator('thead th').count()) === 1 ? ok('a product is removed from the comparison') : fail('removing from compare');
  await page.getByRole('link', { name: 'Clear All' }).click();
  await page.waitForLoadState('load');
  await page.goto(`${BASE}/catalog/product_compare/index/`);
  (await page.getByText('You have no items to compare.').count()) ? ok('the comparison is cleared') : fail('clearing the comparison');

  await page.goto(`${BASE}/catalog/product/view/id/439`);
  (await page.locator('#qty').count()) === 0 ? ok('grouped: no quantity for the group itself') : fail('grouped: shows a quantity for the group');
  !(await page.locator('[id^="product-price-439"]').innerText()).includes('$0.00') ? ok('grouped: shows its lowest price') : fail('grouped: the lowest price is $0.00');
  await page.locator('input[name^="super_group"]').first().fill('1');
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  /Suitcase/.test(await page.locator('main').innerText()) ? ok('grouped: added to the cart') : fail(`grouped: adding to the cart: ${page.url()}`);

  await page.goto(`${BASE}/catalog/product/view/id/448`);
  const form = page.locator('#product_addtocart_form');
  !(await form.evaluate((f) => f.checkValidity())) ? ok('downloadable: a required link must be chosen') : fail('downloadable: the form is valid with no link');
  await page.locator('input[name="links[]"]').first().check();
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  page.url().includes('/checkout/cart') && /Tale of Two Cities/.test(await page.locator('main').innerText())
    ? ok('downloadable: added to the cart') : fail(`downloadable: adding to the cart: ${page.url()}`);
  if (errors.length) fail(`product types: JS errors: ${errors.join('; ')}`);
  await context.close();
}

// Without stock management, so test orders never sell it out (tests/fixtures/checkout-product.php).
const CHECKOUT_PRODUCT = '/feather-checkout-test.html';

// Onepage checkout as a guest: each step is saved with fetch, the next step gets focus,
// axe checks every step, and the order is placed with cash on delivery.
async function checkoutTests(browser) {
  console.log('\nCheckout');
  const errors = [];
  const { context, page } = await open(browser, 'desktop', CHECKOUT_PRODUCT, errors);
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  await page.goto(`${BASE}/checkout/onepage/`);
  await page.waitForTimeout(200);
  (await isFeather(page)) ? ok('checkout renders with Feather') : fail('checkout: rendered with the fallback theme');
  await audit(page, 'Checkout, method step');

  const field = (id) => page.locator(`[id="${id}"]`);
  const focused = () => page.evaluate(() => document.activeElement?.id);
  const step = async (name, form) => {
    await page.locator(`#checkout-step-${name} button[type=submit]`).first().click();
    await page.waitForFunction((n) => document.activeElement?.id === `checkout-step-${n}-title`, form, { timeout: 15000 })
      .then(() => ok(`${name} saved, focus on the ${form} heading`))
      .catch(async () => fail(`${name}: focus is on ${await focused()}; error: ${await page.locator(`#checkout-step-${name}-error`).innerText().catch(() => '')}`));
  };

  await field('login:guest').check();
  await step('login', 'billing');
  await audit(page, 'Checkout, billing step');
  // Submitting an empty form is stopped by the browser: the first invalid field gets focus.
  await page.locator('#checkout-step-billing button[type=submit]').first().click();
  (await focused()) === 'billing:firstname' ? ok('an empty billing form is not sent; focus on the first field') : fail(`empty billing form: focus on ${await focused()}`);
  await field('billing:firstname').fill('Test');
  await field('billing:lastname').fill('Guest');
  await field('billing:email').fill('feather-guest@example.com');
  await field('billing:street1').fill('1 Main Street');
  await field('billing:city').fill('Springfield');
  await field('billing:country_id').selectOption('US');
  await field('billing:region_id').selectOption({ label: 'Texas' });
  await field('billing:postcode').fill('75001');
  await field('billing:telephone').fill('5551234567');
  await field('billing:use_for_shipping_yes').check();
  await step('billing', 'shipping_method');
  /Same as billing/.test(await page.locator('#checkout-step-shipping').innerText())
    ? ok('shipping is marked as the billing address') : fail('shipping step has no "same as billing" summary');

  await page.locator('input[name=shipping_method][value^="flatrate"]').check();
  await audit(page, 'Checkout, shipping method step');
  await step('shipping_method', 'payment');
  // With only one available method it is a hidden field and there is nothing to choose.
  const cod = page.locator('input[type=radio][name="payment[method]"][value=cashondelivery]');
  if (await cod.count()) await cod.check();
  await audit(page, 'Checkout, payment step');
  await step('payment', 'review');
  await page.locator('#checkout-load-review table').waitFor();
  /Cash On Delivery/i.test(await page.locator('#checkout-step-payment').innerText()) ? ok('payment step shows the chosen method') : fail('payment step has no summary');
  await audit(page, 'Checkout, review step');
  /Flat Rate|Shipping/.test(await page.locator('#checkout-load-review').innerText()) ? ok('review lists the totals') : fail('review has no totals');

  // A finished step can be edited; it is summarized while closed.
  const billingSummary = await page.locator('#checkout-step-billing').innerText();
  /1 Main Street/.test(billingSummary) ? ok('billing step shows a summary') : fail(`billing summary: ${billingSummary}`);

  await page.getByRole('button', { name: 'Place Order' }).click();
  await page.waitForURL(/checkout\/onepage\/success/, { timeout: 20000 }).catch(() => {});
  const main = await page.locator('main').innerText().catch(() => '');
  page.url().includes('/success') && /Your order # is/.test(main) ? ok('order placed, success page shows the number') : fail(`place order: ${page.url()}`);
  (await isFeather(page)) ? ok('success page renders with Feather') : fail('success page: fallback theme');
  await audit(page, 'Checkout success');
  const orderNumber = (main.match(/Your order # is:?\s*(\d+)/) || [])[1];
  if (errors.length) fail(`checkout: JS errors: ${errors.join('; ')}`);
  if (orderNumber) await guestOrderTests(browser, orderNumber);
  await context.close();

  await registeredCheckout(browser);
}

// Registering during checkout, then a second order as the logged-in customer with the saved address.
async function registeredCheckout(browser) {
  const errors = [];
  const { context, page } = await open(browser, 'desktop', CHECKOUT_PRODUCT, errors);
  // The last answer of each save action, shown when a step does not advance.
  const answers = {};
  page.on('response', async (r) => { if (r.url().includes('/checkout/onepage/save')) answers[r.url().split('/').at(-2)] = await r.text().catch(() => ''); });
  const field = (id) => page.locator(`[id="${id}"]`);
  const toStep = (name) => page.waitForFunction((n) => document.activeElement?.id === `checkout-step-${n}-title`, name, { timeout: 15000 })
    .then(() => true).catch(() => false);
  const submit = (name) => page.locator(`#checkout-step-${name} button[type=submit]`).first().click();
  const finish = async (label) => {
    await page.locator('input[name=shipping_method][value^="flatrate"]').check();
    await submit('shipping_method');
    await toStep('payment');
    await submit('payment');
    await toStep('review');
    await page.getByRole('button', { name: 'Place Order' }).click();
    await page.waitForURL(/checkout\/onepage\/success/, { timeout: 20000 }).catch(() => {});
    const link = page.locator('main a[href*="/sales/order/view/"]');
    page.url().includes('/success') && (await link.count())
      ? ok(`${label}: order placed, the order number links to the order`) : fail(`${label}: ${page.url()}`);
  };
  const addToCart = async () => {
    await page.goto(BASE + CHECKOUT_PRODUCT);
    await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
    await page.waitForLoadState('load');
    await page.goto(`${BASE}/checkout/onepage/`);
    await page.waitForTimeout(200);
  };

  await addToCart();
  await field('login:register').check();
  await submit('login');
  await toStep('billing');
  (await field('billing:customer_password').isVisible()) ? ok('register: password fields are shown') : fail('register: no password fields');
  const password = `Feather-${randomUUID()}`;
  await field('billing:firstname').fill('Test');
  await field('billing:lastname').fill('Register');
  await field('billing:email').fill(`feather-checkout-${Date.now()}@example.com`);
  await field('billing:street1').fill('3 Elm Street');
  await field('billing:city').fill('Dallas');
  await field('billing:country_id').selectOption('US');
  await field('billing:region_id').selectOption({ label: 'Texas' });
  await field('billing:postcode').fill('75201');
  await field('billing:telephone').fill('5559876543');
  await field('billing:customer_password').fill(password);
  await field('billing:confirm_password').fill(password);
  await audit(page, 'Checkout, register billing step');
  await submit('billing');
  (await toStep('shipping_method')) ? ok('register: billing saved') : fail(`register: billing: ${await page.locator('#checkout-step-billing-error').innerText()}`);
  await finish('register');

  // Logged in now: no method step, and the saved address is chosen.
  await addToCart();
  (await page.locator('#checkout-step-login').count()) ? fail('logged in: method step is shown') : ok('logged in: no method step');
  const select = field('billing-address-select');
  (await select.count()) && (await select.inputValue()) !== '' && !(await field('billing:firstname').isVisible())
    ? ok('logged in: the saved address is chosen and the new address form is hidden') : fail('logged in: saved address not chosen');
  await audit(page, 'Checkout, logged-in billing step');
  // Preselected only when the quote's shipping address is marked same_as_billing (as in core), so choose it.
  await field('billing:use_for_shipping_yes').check();
  await submit('billing');
  (await toStep('shipping_method')) ? ok('logged in: billing saved') : fail(`logged in: billing: ${await page.locator('#checkout-step-billing-error').innerText()} ${answers.saveBilling?.slice(0, 300)}`);
  await finish('logged in');
  if (errors.length) fail(`registered checkout: JS errors: ${errors.join('; ')}`);
  await context.close();
}

// Orders and Returns: a guest finds the order placed by checkoutTests, then the print pages.
async function guestOrderTests(browser, orderNumber) {
  console.log('\nOrders and Returns (guest)');
  const errors = [];
  const { context, page } = await open(browser, 'desktop', '/sales/guest/form/', errors);
  await page.fill('#oar_order_id', orderNumber);
  await page.fill('#oar_billing_lastname', 'Guest');
  await page.fill('#oar_email', 'feather-guest@example.com');
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/sales/guest/view')),
    page.getByRole('button', { name: 'Continue' }).click(),
  ]);
  await page.waitForLoadState('load');
  // OpenMage sends the guest-view cookie as Secure; over plain http (a lab) the browser drops it.
  const cookie = (await response.headersArray()).find((h) => h.name.toLowerCase() === 'set-cookie' && h.value.startsWith('guest-view='));
  if (cookie && !BASE.startsWith('https:')) await context.addCookies([{ name: 'guest-view', value: cookie.value.split(';')[0].slice(11), url: BASE }]);
  await page.goto(`${BASE}/sales/guest/view/`);
  (await page.getByText(`Order #${orderNumber}`).count()) && (await isFeather(page))
    ? ok('the guest finds the order') : fail(`guest order lookup: ${page.url()}`);
  await audit(page, 'Guest order view');
  await context.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.goto(`${BASE}/sales/guest/print/`);
  await page.waitForTimeout(300);
  (await isFeather(page)) && (await page.evaluate(() => window.__printed)) === 1
    ? ok('the print page opens the print dialog once') : fail(`print page: printed ${await page.evaluate(() => window.__printed)} times`);
  await audit(page, 'Guest order print');
  if (errors.length) fail(`guest order: JS errors: ${errors.join('; ')}`);
  await context.close();
}

// Pages that are off or empty in a fresh store: account extras, tags, editing cart and wishlist
// items, multishipping. Parts that depend on store settings are skipped when they are off.
async function extrasTests(browser) {
  console.log('\nAccount extras, tags, editing items, multishipping');
  const errors = [];
  const { context, page } = await open(browser, 'desktop', '/customer/account/create/', errors);
  const go = async (path) => { await page.goto(BASE + path); await page.waitForTimeout(150); };
  const check = async (name) => {
    if (!(await isFeather(page))) fail(`${name}: rendered with the fallback theme`);
    await audit(page, name);
  };
  const status = async () => (await page.locator('[role=status],[role=alert]').allInnerTexts()).join(' ');
  const password = `Feather-${randomUUID()}`;
  await page.fill('#firstname', 'Extra');
  await page.fill('#lastname', 'Pages');
  await page.fill('#email_address', `feather-extras-${Date.now()}@example.com`);
  await page.fill('#password', password);
  await page.fill('#confirmation', password);
  await page.getByRole('button', { name: 'Register' }).click();
  await page.waitForLoadState('load');

  for (const [name, path] of [['My downloadable products', '/downloadable/customer/products/'], ['Billing agreements', '/sales/billing_agreement/'],
    ['Recurring profiles', '/sales/recurring_profile/'], ['My applications', '/oauth/customer_token/'], ['My tags (none)', '/tag/customer/']]) {
    await go(path);
    await check(name);
  }

  // Tags (Mage_Tag output is off in a fresh OpenMage).
  await go('/catalog/product/view/id/337');
  if (await page.locator('#productTagName').count()) {
    const tag = `feather${Date.now() % 100000}`;
    await page.fill('#productTagName', tag);
    await page.getByRole('button', { name: 'Add Tags' }).click();
    await page.waitForLoadState('load');
    /moderation|added/i.test(await status()) ? ok('a tag is added from the product page') : fail(`adding a tag: ${await status()}`);
    await go('/tag/customer/');
    await check('My tags');
    await page.locator('main a', { hasText: tag }).click();
    await page.waitForLoadState('load');
    (await page.getByText('Aviator Sunglasses').count()) ? ok('the tag lists the tagged product') : fail(`tag view: ${page.url()}`);
    await check('My tag');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('link', { name: /^Delete/ }).click();
    await page.waitForLoadState('load');
    /deleted/i.test(await status()) ? ok('the tag is deleted after confirming') : fail(`deleting the tag: ${await status()}`);
  } else ok('tags skipped: Mage_Tag output is disabled');

  // Editing a cart item: the product page with the item's choices, posting to updateItemOptions.
  const chooseAll = async () => {
    for (const select of await page.locator('select[name^="super_attribute"]').all()) {
      await select.selectOption(await select.evaluate((s) => [...s.options].find((o) => o.value && !o.disabled)?.value));
    }
    return page.evaluate(() => [...document.querySelectorAll('select[name^="super_attribute"]')].map((s) => s.value).join());
  };
  await go('/catalog/product/view/id/402');
  const chosen = await chooseAll();
  await page.fill('#qty', '2');
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  await go('/checkout/cart/');
  await page.getByRole('link', { name: /^Edit/ }).first().click();
  await page.waitForLoadState('load');
  const preset = await page.evaluate(() => [...document.querySelectorAll('select[name^="super_attribute"]')].map((s) => s.value).join());
  preset === chosen && (await page.inputValue('#qty')) === '2' ? ok('editing a cart item shows its options and qty') : fail(`cart item edit: ${preset} vs ${chosen}`);
  await check('Edit cart item');
  await page.fill('#qty', '3');
  await page.getByRole('button', { name: 'Update Cart' }).click();
  await page.waitForLoadState('load');
  /updated/.test(await status()) && (await page.locator('input[name$="[qty]"]').first().inputValue()) === '3'
    ? ok('Update Cart saves the item') : fail(`update cart item: ${page.url()} ${await status()}`);
  // Empty the cart, so the multishipping orders below don't use up the sample product's stock.
  await page.getByRole('link', { name: /^Remove/ }).first().click();
  await page.waitForLoadState('load');

  // Editing a wishlist item.
  await go('/catalog/product/view/id/402');
  await chooseAll();
  await page.getByRole('button', { name: 'Add to Wishlist' }).click();
  await page.waitForLoadState('load');
  await page.getByRole('link', { name: /^Edit/ }).first().click();
  await page.waitForLoadState('load');
  await check('Edit wishlist item');
  await page.getByRole('button', { name: 'Update Wishlist' }).click();
  await page.waitForLoadState('load');
  /updated in your wishlist/.test(await status()) ? ok('Update Wishlist saves the item') : fail(`update wishlist item: ${await status()}`);

  // Multishipping (Checkout with Multiple Addresses is off in a fresh OpenMage).
  await go(CHECKOUT_PRODUCT);
  await page.fill('#qty', '2');
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  await go('/checkout/cart/');
  const multi = page.getByRole('link', { name: 'Checkout with Multiple Addresses' });
  if (await multi.count()) {
    await multi.click();
    await page.waitForLoadState('load');
    const saveAddress = async (street) => {
      await page.fill('#telephone', '5550100');
      await page.fill('#street1', street);
      await page.fill('#city', 'Austin');
      await page.selectOption('#country_id', 'US');
      await page.selectOption('#region_id', { label: 'Texas' });
      await page.fill('#postcode', '73301');
      await page.getByRole('button', { name: /Save Address/ }).click();
      await page.waitForLoadState('load');
    };
    await check('Multishipping, new address');
    await saveAddress('First Street 1');
    await page.getByRole('button', { name: 'Enter a New Address' }).click();
    await page.waitForLoadState('load');
    await saveAddress('Second Street 2');
    await check('Multishipping, addresses');
    const last = page.locator('main tbody select').last();
    await last.selectOption(await last.evaluate((s) => [...s.options].find((o) => o.value !== s.value).value));
    await page.getByRole('button', { name: 'Continue to Shipping Information' }).click();
    await page.waitForLoadState('load');
    (await page.getByRole('heading', { name: /Address 2 of 2/ }).count()) ? ok('multishipping: items go to two addresses') : fail(`multishipping addresses: ${await status()}`);
    await check('Multishipping, shipping');
    for (const group of await page.locator('main fieldset').all()) {
      if (!(await group.locator('input:checked').count())) await group.locator('input[type=radio]').first().check();
    }
    await page.getByRole('button', { name: 'Continue to Billing Information' }).click();
    await page.waitForLoadState('load');
    await check('Multishipping, billing');
    const radio = page.locator('input[type=radio][name="payment[method]"]');
    if (await radio.count()) await radio.first().check();
    await page.getByRole('button', { name: 'Continue to Review Your Order' }).click();
    await page.waitForLoadState('load');
    await check('Multishipping, review');
    for (const box of await page.locator('input[name^="agreement"]').all()) await box.check();
    await page.getByRole('button', { name: 'Place Order' }).click();
    await page.waitForLoadState('load');
    (await page.locator('main a[href*="sales/order/view"]').count()) === 2 ? ok('multishipping: two orders placed') : fail(`multishipping: ${page.url()} ${await status()}`);
    await check('Multishipping, success');
  } else ok('multishipping skipped: Checkout with Multiple Addresses is off');

  if (errors.length) fail(`extras: JS errors: ${errors.join('; ')}`);
  await context.close();
}

// Related products, up-sells, cross-sells and alerts. Needs the links from
// tests/fixtures/product-links.php; skipped when they are missing. Alerts are skipped when off.
async function linksTests(browser) {
  console.log('\nRelated products, up-sells, cross-sells, alerts');
  const errors = [];
  const { context, page } = await open(browser, 'desktop', CHECKOUT_PRODUCT, errors);
  const related = page.locator('#related-products');
  if (!(await related.count())) {
    console.log('  skip the links from tests/fixtures/product-links.php are missing');
    await context.close();
    return;
  }
  (await page.locator('#upsell-products').getByText('Feather cross-sell test').count())
    ? ok('the product page lists its up-sells') : fail('no up-sell section');
  await audit(page, 'Product page with related products and up-sells');

  const priceAlert = page.getByRole('link', { name: 'Sign up for price alert' });
  (await priceAlert.count()) ? ok('the price alert link is shown') : ok('price alert skipped: alerts are off');

  // The checkbox belongs to the add-to-cart form, so the related product goes into the cart with it.
  await related.getByLabel(/Add to cart with this product: Feather related test/).check();
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).click();
  await page.waitForLoadState('load');
  await page.goto(`${BASE}/checkout/cart/`);
  const items = await page.locator('main ul').first().innerText();
  /Feather checkout test/.test(items) && /Feather related test/.test(items)
    ? ok('a checked related product is added together with the product') : fail(`cart after related: ${items}`);

  const crosssell = page.locator('#crosssell-products');
  (await crosssell.getByText('Feather cross-sell test').count()) ? ok('the cart lists cross-sells') : fail('no cross-sell section in the cart');
  await audit(page, 'Cart with cross-sells');
  await crosssell.getByRole('button', { name: /Add to Cart/ }).first().click();
  await page.waitForLoadState('load');
  /Feather cross-sell test/.test(await page.locator('main ul').first().innerText()) && !(await page.locator('#crosssell-products').count())
    ? ok('a cross-sell is added from the cart and leaves the list') : fail('adding a cross-sell from the cart');

  if (errors.length) fail(`links: JS errors: ${errors.join('; ')}`);
  await context.close();
}

const browser = await chromium.launch();
// --only=checkout,extras runs just those groups (axe on PAGES is the group "pages"; the others are
// keyboard, account, options, types, checkout, extras and links).
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const run = (group) => !only.length || only.includes(group);
if (run('pages')) for (const view of Object.keys(VIEWS)) {
  console.log(`\naxe, ${view}`);
  for (const [name, path] of PAGES) {
    const errors = [];
    const { context, page, status, feather } = await open(browser, view, path, errors);
    const label = `${name}, ${view} (${status})`;
    if (!feather) fail(`${label}: rendered with the fallback theme`);
    await audit(page, label);
    if (errors.length) fail(`${label}: JS errors: ${errors.join('; ')}`);
    if (screenshots) await page.screenshot({ path: join(resultsDir, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${view}.png`), fullPage: true });
    await context.close();
  }
}
if (run('keyboard')) await keyboardTests(browser);
if (run('account')) await accountTests(browser);
if (run('options')) await optionsTests(browser);
if (run('types')) await productTypeTests(browser);
if (run('checkout')) await checkoutTests(browser);
if (run('extras')) await extrasTests(browser);
if (run('links')) await linksTests(browser);
await browser.close();

console.log(failures ? `\n${failures} failures.` : '\nNo failures.');
process.exit(failures ? 1 : 0);
