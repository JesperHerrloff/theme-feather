# Feather

Feather is a frontend theme for OpenMage 20.x that doesn't use Prototype, Scriptaculous or jQuery. Each page gets one CSS file and one small JS file built for its page type, plus Alpine.js in a file shared by all page types. Tailwind provides the CSS and Alpine.js handles what needs JS. The markup is written to WCAG 2.2 AA. Pages that Feather doesn't have templates for render with rwd as before, so the theme can be switched on in a running store and extended one page type at a time.

Composer: `ctrlguru/feather`. Design package: `feather/default`. Module: `CtrlGuru_Feather`.

## Results

Measured against a clean OpenMage 20.18.4 install with sample data. Each row compares rwd with Feather.

| Page | Requests | JS KB (gzip) | CSS KB (gzip) | CSS used |
|---|--:|--:|--:|--:|
| Home | 42 → 13 | 159 → 20 | 36 → 4 | 9 % → 84 % |
| Category | 47 → 16 | 162 → 20 | 36 → 4 | 11 % → 81 % |
| Product (configurable) | 48 → 8 | 200 → 21 | 38 → 4 | 11 % → 88 % |
| Cart (empty) | 32 → 4 | 159 → 20 | 36 → 4 | 6 % → 85 % |
| Login | 31 → 4 | 159 → 20 | 36 → 4 | 7 % → 85 % |

The figures are for mobile (Pixel 7) with an empty cache. Each page loads its CSS, its page type's JS and `alpine.js`; the remaining requests are images. Nearly all of the JS is Alpine itself (about 19 KB gzip), and only a part of it runs on any one page. Alpine is a file of its own, shared by all page types, so it stays cached: moving from the home page to a category, a product or the checkout downloads only that page type's JS, 0.2 to 1.9 KB gzip.

Product cards come in 300, 450, 520 and 600 px, and each grid tells the browser how wide its cards really are (`sizes`). A desktop gets the 300 px image. A phone gets 450 px at density 2, and 520 px at density 2.6 to 3 (a Pixel 7 or an iPhone 13). Phones still load more image KB than desktops: on a Pixel 7 the category page loads 319 KB of images, against 134 KB on a desktop. If smaller images are sharp enough for the store, take the larger sizes out of `srcset` in `feather/product/card.phtml`.

Measured with Playwright: transferred bytes per resource type, and CSS/JS coverage after load, with third-party requests blocked and nginx gzip at level 5.

## Installation

Feather requires `magento-hackathon/magento-composer-installer`, which OpenMage already uses.

1. Add the repository and the package to the store's `composer.json`:

   ```json
   {
       "repositories": [
           { "type": "vcs", "url": "https://github.com/JesperHerrloff/theme-feather" }
       ],
       "require": {
           "ctrlguru/feather": "^0.3"
       },
       "extra": {
           "magento-deploystrategy-overwrite": {
               "ctrlguru/feather": "copy"
           }
       }
   }
   ```

   To develop locally, use a path repository instead: `{ "type": "path", "url": "../feather", "options": { "symlink": true } }` with `"ctrlguru/feather": "@dev"`.

   The `copy` deploy strategy is required, because OpenMage refuses templates that resolve to a path outside `app/design` (symlinks). The installer remembers deployed packages in `vendor/installed.json`. So when you change `magento-deploystrategy-overwrite` after Feather is already installed, `composer reinstall` isn't enough: run `composer remove ctrlguru/feather` and then `composer require` again.

2. Run `composer install` and clear the cache.

3. In the admin, go to System > Configuration > Design > Package and set Current Package Name to `feather`. Leave the themes empty, which means `default`. Set it for one store view first if you want to try it on a live store.

4. Clear the cache again.

## Which pages use Feather

The pages are listed in `config.xml` under `default/feather/supported`.

- **Catalog:** home, CMS page, 404 (also the built-in home and 404 when no CMS page is set), category, search, advanced search, popular search terms, site map (list or tree), product page with related products, up-sells, price and stock alerts and tags, image gallery window, product reviews, compare, all tags and the products with a tag, RSS feed list.
- **Product types:** simple, virtual, configurable, grouped, bundle and downloadable, with all custom option types. The product page also edits cart items (`checkout/cart/configure`) and wishlist items (`wishlist/index/configure`).
- **Customer:** login, registration, password reset, resend confirmation link, dashboard, account information, address book, newsletter, orders (with invoices, shipments and credit memos), my reviews, my tags, wishlist (also shared), downloadable products, billing agreements, recurring profiles, my applications (OAuth tokens). Date of birth, gender and tax/VAT number are shown when they're turned on, and captchas when required.
- **Orders and Returns:** the guest order lookup and the guest's order, invoices, shipments and credit memos.
- **Print and popups:** print pages for orders, invoices, shipments and credit memos (customer and guest), shipment tracking.
- **Checkout:** cart with cross-sells, onepage checkout (guest, register and logged in), multishipping (Checkout with Multiple Addresses), success and failure.
- **Contact.**

All other pages fall back to the package set under System > Configuration > Design > Feather, which is rwd/default by default. Pages that fall back include:

- The PayPal Express review page, PayPal's hosted payment frames and 3-D Secure.
- The OAuth authorize pages a third-party application sends the customer to.
- Onepage and multishipping checkout when a payment method outside `feather/supported/payment_methods` is active. Feather has forms for check/money order, purchase order, bank transfer, cash on delivery, zero subtotal and PayPal Website Payments Standard. Any other method's form is written for Prototype, so the whole checkout uses the fallback theme instead of a broken step.

The fallback is decided in two places, before any layout file or template is looked up:

1. `controller_action_predispatch` handles actions that answer a Feather page without a layout handle of their own, like the checkout's AJAX save actions. They're listed under `feather/supported/actions`, and every request in a checkout gets the same answer, since the decision only reads config.
2. `controller_action_layout_load_before` checks the page's handles against `feather/supported/page_handles`, the product type and custom options. A fallback page gets the extra handle `feather_fallback`, so its layout cache doesn't mix with Feather's.

### Adding a page type

1. Write the layout in `app/design/frontend/feather/default/layout/` with `<action method="setFeatherBundle">` on the `head` block.
2. Write the templates under `template/`.
3. Add the page's source paths to a bundle in `src/css/bundles/` and build.
4. Add the handle in the config, either in Feather's `config.xml` or in your own module's:

   ```xml
   <default><feather><supported><page_handles><wishlist_index_index/></page_handles></supported></feather></default>
   ```

To find what's left to port, turn on System > Configuration > Design > Feather > Log legacy templates and scripts. It writes to `var/log/feather.log`, which requires logging to be on (Developer > Log Settings):

- base/default templates rendered on Feather pages, which are usually written for Prototype;
- JS and CSS files that layout files add with `addJs`, `addItem` or `addCss`, which Feather leaves out, one line per file and page (`left out skin_js:js/foo.js (page catalog_product_view)`). A store's own scripts, added in its layout, would otherwise disappear without anyone noticing. On a clean OpenMage they're `varien/weee.js` (fixed product taxes, on most pages) and `mage/centinel.js` in the checkout (3-D Secure).

## How it works

- **One CSS file and two JS files per page.**
  - `CtrlGuru_Feather_Block_Page_Html_Head` doesn't output any `addJs`, `addItem` or `addCss` from layout files. These are all written for Prototype.
  - Instead, the page gets `skin/frontend/feather/default/css/<bundle>.css`, `js/<bundle>.js` and `js/alpine.js`. The layout picks the bundle with `setFeatherBundle`, and `default` is used if the bundle is missing. JS bundles that don't use Alpine (`print`) are listed under `feather/head/bundles_without_alpine` and don't get `alpine.js`.
  - The URL carries the file's modification time as `?v=`, so the files can be cached for a long time.
  - In developer mode, the head prints a comment listing the files that were left out, and Log legacy templates and scripts writes them to `feather.log` (see above).
- **Head children.** Only head children listed in `feather/head/children` are rendered: Google Analytics, GTM and CSP meta. Other modules' head blocks, such as `optional_zip_countries`, are skipped.
- **Own block names.** Containers are named `feather.*`, so references from other modules to `left`, `right` or `product.info.*` hit nothing. Feather's layout files replace base files with the same name. One exception: the product page has a `core/text_list` named `alert.urls`, so base `productalert.xml` puts the price and stock alert links in it. Templates only use named `getChildHtml('x')`, so blocks other modules add aren't rendered by accident.
- **CSS.**
  - Tailwind v4 is used without preflight. A minimal reset is in `src/css/base.css`.
  - Each bundle scans only the templates of its own page type (`@source`), so unused classes aren't included.
  - Shared component classes (`btn`, `field`, `tap-target`, ...) are `@utility` and only emitted in bundles that use them.
  - The layer order is set explicitly (`@layer theme, base, utilities`), so classes win over the reset.
- **JS.**
  - esbuild builds Alpine 3 into `js/alpine.js` (about 19 KB gzip), shared by all page types, and one bundle per page type with only its components: `default` (menu), `category` (plus filters), `product` (plus gallery, price and the product type components), `customer` (address forms), `checkout` (steps and address forms) and `print` (print and close buttons, without Alpine). The largest, `product` and `checkout`, are under 2 KB gzip.
  - The head prints the page type's bundle before `alpine.js`, both with `defer`, so they run in that order. A bundle registers its components on `alpine:init`, which Alpine dispatches when it starts. A bundle must not import Alpine itself: the build stops if one does.
  - The components are in `src/js/components/`.
  - An inline script in the head swaps `no-js` for `js` on `<html>`, and the `js:`/`no-js:` variants hide things only when JS is running. Without JS, the menu and filters are visible and the forms still post as usual.
- **Forms.** All forms post the same way as in core, with form key, so the controllers don't need changes. The toolbar is a GET form with an Apply button, not auto-submit on change.
- **Prices.** The `featherPrice` store (`src/js/components/price.js`) adds up the parts a product page sets: configurable options, custom options, downloadable links and bundle selections. Tier prices are shown but not used in the live total, as in core's bundle price.
- **Date of birth.** Core reads `dob` as one field in the locale's date format. Feather shows day, month and year fields in the locale's order, and an observer (`controller_action_predispatch` of registration, account edit and the checkout's billing step) puts them together into `dob` in that format before core reads it.
- **Related products.** Each related product that needs no choices has a checkbox that belongs to the add-to-cart form (`form` attribute) and posts `related_products[]`. Core fills its comma-separated `related_product` field with JS, so an observer (`controller_action_predispatch_checkout`, for the cart's add and updateItemOptions actions) joins the checkboxes into it before core reads it. The checkboxes work without JS.
- **Captcha.** The captcha template reloads the image with `fetch` to core's refresh action. In the checkout, the billing step has the guest and the register captcha, and only the one for the chosen method is shown and sent; a failed order reloads it.
- **Print pages** use the `print` bundle: no header or footer, Print and Close buttons, and the print dialog opens once on load.
- **Checkout.** `featherCheckout` posts each step's form with `fetch` to core's `OnepageController` save actions and puts the HTML they answer with (shipping methods, payment methods, review) into the next step. Checkout needs JS, as in core. The checkout's blocks have their own names (`feather.checkout.*`), so extensions that add to core's checkout blocks add nothing to it. Gift messages are supported.

### CSP

Standard Alpine evaluates expressions with `new Function` and needs `unsafe-eval`. The CSP module in OpenMage 20.x allows that by default (report-only). With a strict CSP, change the bundles to `@alpinejs/csp` and move the expressions into the components.

## Accessibility

- Skip link to `main`, and landmarks (header, nav, main, footer). Breadcrumbs are an `ol` with `aria-current`.
- The menu is a disclosure: buttons with `aria-expanded` and `aria-controls`. Escape closes and returns focus to the button.
- Filters are hidden behind a button on mobile, and visible without JS.
- All fields have a `label`. Required fields use `required`, and the personal fields have `autocomplete` tokens (1.3.5). The password hint is linked with `aria-describedby`.
- Tap targets are at least 44 px for buttons and fields, and 24 px for text links (2.5.8).
- Messages use `role="alert"` for errors and warnings and `role="status"` for the rest. The price on configurable products is updated in an `aria-live` region.
- Product cards have one link per product. The image link is hidden from screen readers and from the tab order.
- Visual order follows DOM order: the sidebar comes before the content.
- A CMS page without an `h1` gets a hidden one with the page title.
- `prefers-reduced-motion` turns off transitions.
- Groups of radio buttons and checkboxes (custom options, bundle options, downloadable links, payment and shipping methods, ratings) are `fieldset`s with a `legend`. A required checkbox group gets its validity message on the first box.
- Checkout: each step is a `section` with an `h2`. The new step's heading gets focus, so screen reader users hear where they are. Errors are shown in the step's alert region and get focus. Finished steps show a summary and an Edit button that names the step.
- Tables (compare, grouped products, order items, checkout review) have a caption or header cells with `scope`. Wide tables are in a focusable scroll region.

`npm run test:a11y` runs axe-core (WCAG 2.0, 2.1 and 2.2, A and AA) on all page types, on mobile and desktop and on the cart with an item. It also runs keyboard and function tests: skip link, menu with Escape, filters, configurable product to cart, the page without JS, the customer account, reviews, wishlist, compare, custom options and the price, all product types to the cart, three orders through the checkout (guest, registering, logged in) with axe on every step, the guest finding that order and printing it, the account extras (downloads, agreements, profiles, applications), tags, editing a cart and a wishlist item, two orders through multishipping, related products and up-sells on the product page, a related product added together with the product, and cross-sells in the cart. Tags, multishipping and the price alert link are skipped when they're off (Mage_Tag output is disabled, and multishipping and product alerts are off, in a fresh OpenMage).

The tests need products and links the sample data doesn't have. Create them from the OpenMage root, in this order:

```bash
php path/to/feather/tests/fixtures/custom-options.php     # SKU feather-options, every custom option type
php path/to/feather/tests/fixtures/checkout-product.php   # SKU feather-checkout, without stock management
php path/to/feather/tests/fixtures/product-links.php      # feather-related and feather-crosssell, linked to feather-checkout
```

`node tests/a11y.mjs --only=checkout,account` runs only those groups (`pages`, `keyboard`, `account`, `options`, `types`, `checkout`, `extras`, `links`). axe finds only part of what WCAG covers. Test these by hand before production:

- Screen reader (VoiceOver, NVDA).
- 400 % zoom (1.4.10).
- Contrast of the store's own colours and images.
- The CMS content written in the admin.

## Development

```bash
npm ci
npm run build                 # CSS and JS for all bundles to skin/frontend/feather/default/
npm run watch                 # rebuild on changes
BASE_URL=http://your-store.test npm run test:a11y -- --screenshots
```

The built files in `skin/` are checked in, so the store doesn't need Node. `node_modules`, `src`, `build` and `tests` are left out of the Composer archive.

A new template has to be covered by an `@source` in the bundle that renders it. Otherwise its classes are missing from the CSS. The shared sources (page shell, header, menu, footer, blocks) are in `src/css/base.css`, and the page-type ones in `src/css/bundles/*.css`.

A new JS bundle in `src/js/bundles/` registers its components inside `document.addEventListener('alpine:init', ...)` with `window.Alpine`, and doesn't import Alpine. A bundle that doesn't use Alpine at all belongs under `feather/head/bundles_without_alpine`.

Pitfalls:

- Templates run inside `Mage_Core_Block_Template::fetchView()`, so their variables share its scope. A template variable named `$hints` makes core print an extra `</div>` after the block (it's core's template-hints flag), and `$directOutput` is also taken.
- Over plain http, Orders and Returns doesn't get past the lookup: OpenMage sends the `guest-view` cookie as `Secure`, so the browser drops it. Test it over https (the test suite sets the cookie by hand).
- JSON in an Alpine attribute must not contain a URL with `___SID`: core's `sessionUrlVar` cuts it out together with the `&quot;` that follows it. Build such URLs with `'_nosid' => true`, or put the JSON in a `<script type="application/json">`.

## Not done yet

- The pages listed under "Which pages use Feather" as falling back.
- Colour swatches are shown as plain options.
- Email templates use base/default. They're rendered in the frontend design but aren't pages, so `feather.log` doesn't list them.
- The translation files (`app/locale/*/CtrlGuru_Feather.csv`) are empty. The texts mostly use core translations.

## Licence

MIT, see [LICENSE](LICENSE). The JS bundles contain Alpine.js (MIT, Caleb Porzio and contributors), and its licence notice is kept at the top of each file.
