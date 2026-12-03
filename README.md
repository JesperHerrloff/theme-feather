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
           "ctrlguru/feather": "^0.6"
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

Core loads the translations, with the theme's `translate.csv`, before either event. When the design changes, Feather loads them again, so a fallback page gets the fallback theme's `translate.csv` and not Feather's (or a child theme's). The translation cache has one entry per package and theme.

### Turning a page type off

The lists under `feather/supported` (`page_handles`, `actions`, `payment_methods` and `product_types`) are merged from every module's `config.xml` and from `core_config_data`, so an entry can't be removed. Instead, set it to `0`, and the page renders with the fallback theme. An empty node (`<cms_page_view/>`) or `1` is on. This lets a store that migrates page type by page type leave a page on its old theme while it's rebuilt.

- In the `config.xml` of the module that ships your child theme. The module must depend on Feather (`<depends><CtrlGuru_Feather/></depends>`), so its config is merged after Feather's:

  ```xml
  <default><feather><supported><page_handles><cms_page_view>0</cms_page_view></page_handles></supported></feather></default>
  ```

- Per website or store view, in `core_config_data`, to try a page type on one store view at a time. Clear the config cache afterwards.

  ```bash
  php -r 'require "app/Mage.php"; Mage::app("admin"); Mage::getConfig()->saveConfig("feather/supported/page_handles/cms_page_view", "0", "stores", 2);'
  ```

  `1` in a store view turns the page back on there when the default or website scope has `0`.

The onepage checkout's steps (the `actions` and `checkout_onepage_review`) follow `checkout_onepage_index`: turning the checkout page off sends them to the fallback too. Turning a single step off while the checkout page is on breaks the checkout, since that step then answers with the fallback theme's HTML. The product page's cart and wishlist editing (`checkout_cart_configure`, `wishlist_index_configure`) are entries of their own and don't follow `catalog_product_view`.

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
- `<reference name="...">` in the layout that points to a block the Feather page doesn't have, one line per name and page (`unattached reference left (page catalog_category_view)`). Magento skips them without a word, so what other modules add to `left`, `right`, `after_body_start` and the like never shows. A child theme moves what it needs to Feather's containers. On a clean OpenMage, core's own layout files leave about ten per page (`left`, `right`, `footer_links`, `cart_sidebar`, `wishlist_sidebar`, `product.info.*` and more), which Feather replaces with its own blocks. Only whole pages are checked, not the partial layouts of AJAX actions.

## How it works

- **One CSS file and two JS files per page.**
  - `CtrlGuru_Feather_Block_Page_Html_Head` doesn't output any `addJs`, `addItem` or `addCss` from layout files. These are all written for Prototype.
  - Instead, the page gets `skin/frontend/feather/default/css/<bundle>.css`, `js/<bundle>.js` and `js/alpine.js`. The layout picks the bundle with `setFeatherBundle`, and `default` is used if the bundle is missing. JS bundles that don't use Alpine (`print`) are listed under `feather/head/bundles_without_alpine` and don't get `alpine.js`.
  - The URL carries the file's modification time as `?v=`, so the files can be cached for a long time.
  - In developer mode, the head prints a comment listing the files that were left out, and Log legacy templates and scripts writes them to `feather.log` (see above).
- **Head children.** Only head children listed in `feather/head/children` are rendered: Google Analytics, GTM and CSP meta. Other modules' head blocks, such as `optional_zip_countries`, are skipped.
- **Google Tag Manager.** Feather has its own `googleanalytics.xml` and GTM templates. The script is in the head, and the `noscript` part is in `feather.after_body_start`, right after `<body>`, as Google asks. Core's `gtm.phtml` prints both in the head, where an `iframe` is invalid HTML: without JS, the browser ends the head there and puts the rest of it in the body. Both parts print nothing unless GTM is on (Sales > Google API) with a container ID, and nothing when the cookie restriction notice is on and the customer hasn't accepted.
- **Own block names.** Containers are named `feather.*`, so references from other modules to `left`, `right`, `after_body_start` or `product.info.*` hit nothing. A child theme adds to a container by its name, for example `<reference name="feather.after_body_start">`. Every page built on `page/html/document.phtml` (all root templates except print and popup) has `feather.after_body_start`, printed right after `<body>` (also with the `empty` page layout, as in core), and `feather.before_body_end`, printed before `</body>`. The print and popup windows print neither. Feather's layout files replace base files with the same name. One exception: the product page has a `core/text_list` named `alert.urls`, so base `productalert.xml` puts the price and stock alert links in it. Templates only use named `getChildHtml('x')`, so blocks other modules add aren't rendered by accident.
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
- **Partials.** Markup shared by several templates is in partials under `template/feather/`: the product card, the item tables of orders, invoices, shipments and credit memos, the review rating, the checkout's address step and more. A template renders one with the `feather/partial` helper and passes the variables it needs:

  ```php
  <?php $partial = $this->helper('feather/partial') ?>
  <?= $partial->render($this, 'feather/product/card.phtml', ['product' => $product, 'position' => $i]) ?>
  ```

  The partial runs with `$this` bound to the block, as its template would, but in a scope of its own. It sees only the variables passed to it, and it can't change the caller's. Each partial lists its variables in its docblock. Partials are found through the design fallback, so a child theme overrides one by putting a file at the same path, as with any template. Template path hints show the partial's own file, and files outside `app/design` are refused, as `fetchView()` does. A partial costs a few µs, against the card's own 0.15 ms. That makes it cheap enough for markup repeated in a loop.

  **Partials or blocks.** System > Configuration > Design > Feather > Render partials as chooses how partials are rendered, per store view:
  - **Partials (default).** The file is included directly. No block events fire for it, and layout XML can't reach it.
  - **Blocks.** Each partial is rendered through a block of type `feather/partial`. The block is named after the template, with slashes as dots: `feather/product/card.phtml` becomes `feather.partial.feather.product.card`. The template and the HTML are the same in both modes: `$this` in the partial is still the calling block.

  Turn Blocks on for extensions that need the standard ways in:
  - `core_block_abstract_to_html_before` and `_after` fire for every partial. `getPartialBlock()` is the calling block, `getPartialVars()` the variables (`_before` may change them with `setPartialVars()`), and the transport of `_after` changes the HTML.
  - In layout XML, `<remove name="feather.partial.…"/>` leaves a partial out. A block of type `feather/partial` declared under that name with another template replaces it.
  - Core's block cache works per call: an observer of `_before` sets `cache_key`, `cache_lifetime` and `cache_tags` on the block. Without a `cache_key` the block is never cached, since one block renders different content on every call. The key has to cover everything the HTML depends on (for the product card: store, currency, customer group, date, the page URL in the add-to-cart link, and the product). A form key in cached HTML has to be swapped.

  Measured on a page with 36 product cards, Blocks costs about 10 µs more per card (0.3 ms per page). Page times are the same within the noise, with both the file and the Redis cache. Template path hints show the partial's file in both modes. With Blocks, disabling the module output of `CtrlGuru_Feather` (Advanced > Disable Modules Output) also removes the partials, as it does for any of Feather's blocks.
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
- The skip link is the first thing that takes focus. `feather.after_body_start` comes before it, so it's for content that takes no focus: GTM's `noscript`, tracking pixels, an SVG sprite. Put a cookie banner or anything else with links or buttons in `feather.before_body_end` and place it with CSS. A banner that is a modal dialog moves focus into itself when it opens.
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

`php path/to/feather/tests/config.php`, from the OpenMage root, tests turning entries off with `0` (in memory, and over HTTP with `core_config_data` rows on two store views, which it deletes afterwards) the `feather.after_body_start` container and where the GTM parts are printed. `--no-http` skips the HTTP part.

`php path/to/feather/tests/partial.php`, from the OpenMage root, tests partials:

- the scope and `$this`;
- a child theme's override, and the fallback when it has none;
- refused and missing files;
- exceptions;
- template hints;
- with Blocks: the same HTML, block events, `<remove>` and a block declared in the layout, and the block cache per call.

It writes a few templates to Feather's theme and to a test theme, and deletes them afterwards.

`php path/to/feather/tests/translate.php`, from the OpenMage root, tests that pages falling back in either place get the fallback theme's `translate.csv` and Feather pages keep Feather's, with a cold and a warm translation cache. It writes a `translate.csv` to both themes for the default store view's locale and saves `core_config_data` rows, and deletes both afterwards.

`node tests/a11y.mjs --only=checkout,account` runs only those groups (`pages`, `keyboard`, `account`, `options`, `types`, `checkout`, `extras`, `links`). axe finds only part of what WCAG covers. Test these by hand before production:

- Screen reader (VoiceOver, NVDA).
- 400 % zoom (1.4.10).
- Contrast of the store's own colours and images.
- The CMS content written in the admin.

## Child themes

A child theme is a design package of its own. Its `etc/theme.xml` has `<parent>feather/default</parent>`, and `feather/general/package` is set to its package. Templates, layout and skin files are looked up in the child theme first and then in Feather.

### CSS and JS

Feather's CSS bundles only contain classes that Feather's templates use. A child theme with templates of its own therefore builds its own bundles with Feather's build. The Composer package includes `src/`, `build/` and `package.json` for this. They stay in `vendor/ctrlguru/feather`, since `extra.map` doesn't place them.

In the child theme's repository, add Feather's build tools as devDependencies, at the versions in Feather's `package.json`: `@tailwindcss/cli`, `tailwindcss` and `esbuild`. Then build from the child theme's root:

```bash
node vendor/ctrlguru/feather/build/build.mjs --theme nmc/default
node vendor/ctrlguru/feather/build/build.mjs --theme nmc/default --watch
```

`--theme` is the child theme's `<package>/<theme>`. `--root` sets the child theme's root if it isn't the current folder. The build tools are looked up from the root.

| In the child theme's root | What the build does with it |
|---|---|
| `app/design/frontend/<package>/<theme>/template/` | A template at the same path as one of Feather's is read by the same bundles as Feather's. |
| `src/css/theme.css` | Included in every bundle: `@theme` tokens, `@utility`, and `@source` for the child theme's own template folders and blocks. |
| `src/css/bundles/<name>.css` | Included in bundle `<name>` only. A name Feather doesn't have becomes a new bundle on Feather's `base.css`. |
| `src/js/bundles/<name>.js` | The child theme's components, built together with Feather's bundle of the same name. |
| `skin/frontend/<package>/<theme>/css/`, `js/` | The output. Check it in and add it to `extra.map`. |

- **One CSS file per page.** Every CSS bundle is built, and each one has Feather's bundle, the child theme's templates and its own CSS in a single Tailwind run.
- **JS only where needed.** A JS bundle is only built where the child theme has a source file. Other page types and `js/alpine.js` use Feather's files through the design fallback.
- **Alpine.** A child bundle registers its components on `alpine:init` and doesn't import Alpine; the build stops if it does. Feather's components can be imported as `@ctrlguru/feather/components/<name>.js`.
- **Layers.** CSS outside a layer wins over every utility. Put rules in `@layer base` or write them as `@utility`.
- **Rebuild after a Feather update**, since the bundles contain Feather's CSS and JS.
- **New template files.** The build only adds a template path that exists when it starts. A new template at one of Feather's paths needs a new build, or a restart of `--watch`.
- **Where Feather must be.** Feather has to be in a folder below the child theme's root, as `vendor/` is: Tailwind looks up `tailwindcss` from Feather's CSS files.

## Development

[AGENTS.md](AGENTS.md) is a short guide for coding agents: where things are, and the rules for templates, bundles and accessibility. `CLAUDE.md` imports it. In a store, Feather is in `vendor/ctrlguru/feather/`, where agents don't look by themselves. Point to it from the store's own agent instructions. A line in its `CLAUDE.md` imports it:

```
@vendor/ctrlguru/feather/AGENTS.md
```

In an `AGENTS.md`, write it as an instruction: "Before changing the theme or the child theme, read `vendor/ctrlguru/feather/AGENTS.md`".

```bash
npm ci
npm run build                 # CSS and JS for all bundles to skin/frontend/feather/default/
npm run watch                 # rebuild on changes
npm run test:child            # builds a small child theme in tests/results/ and checks its bundles
BASE_URL=http://your-store.test npm run test:a11y -- --screenshots
```

The built files in `skin/` are checked in, so the store doesn't need Node. `node_modules`, `tests` and `package-lock.json` are left out of the Composer archive. `src`, `build` and `package.json` are included for child themes.

A new template has to be covered by an `@source` in the bundle that renders it. Otherwise its classes are missing from the CSS. The shared sources (page shell, header, menu, footer, blocks) are in `src/css/base.css`, and the page-type ones in `src/css/bundles/*.css`.

A new JS bundle in `src/js/bundles/` registers its components inside `document.addEventListener('alpine:init', ...)` with `window.Alpine`, and doesn't import Alpine. A bundle that doesn't use Alpine at all belongs under `feather/head/bundles_without_alpine`.

Pitfalls:

- Templates run inside `Mage_Core_Block_Template::fetchView()`, so their variables share its scope. A template variable named `$hints` makes core print an extra `</div>` after the block (it's core's template-hints flag), and `$directOutput` is also taken. Partials have their own scope and aren't affected.
- Don't share markup with `include Mage::getDesign()->getTemplateFilename(...)`. The included file shares the caller's variables, template hints don't show it, and it skips the check against `app/design`. Use a partial.
- Over plain http, Orders and Returns doesn't get past the lookup: OpenMage sends the `guest-view` cookie as `Secure`, so the browser drops it. Test it over https (the test suite sets the cookie by hand).
- JSON in an Alpine attribute must not contain a URL with `___SID`: core's `sessionUrlVar` cuts it out together with the `&quot;` that follows it. Build such URLs with `'_nosid' => true`, or put the JSON in a `<script type="application/json">`.

## Not done yet

- The pages listed under "Which pages use Feather" as falling back.
- Colour swatches are shown as plain options.
- Email templates use base/default. They're rendered in the frontend design but aren't pages, so `feather.log` doesn't list them.
- The translation files (`app/locale/*/CtrlGuru_Feather.csv`) are empty. The texts mostly use core translations.

## Licence

MIT, see [LICENSE](LICENSE). The JS bundles contain Alpine.js (MIT, Caleb Porzio and contributors), and its licence notice is kept at the top of each file.
