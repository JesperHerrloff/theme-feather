# Feather

Feather is a frontend theme for OpenMage 20.x that doesn't use Prototype, Scriptaculous or jQuery. Each page gets one CSS file and one JS file built for its page type. Tailwind provides the CSS and Alpine.js handles what needs JS. The markup is written to WCAG 2.2 AA. Pages that Feather doesn't have templates for render with rwd as before, so the theme can be switched on in a running store and extended one page type at a time.

Composer: `ctrlguru/feather`. Design package: `feather/default`. Module: `CtrlGuru_Feather`.

## Results

Measured against a clean OpenMage 20.18.4 install with sample data. Each row compares rwd with Feather.

| Page | Requests | JS KB (gzip) | CSS KB (gzip) | CSS used |
|---|--:|--:|--:|--:|
| Home | 42 → 12 | 159 → 20 | 36 → 4 | 9 % → 84 % |
| Category | 47 → 15 | 162 → 20 | 36 → 4 | 11 % → 81 % |
| Product (configurable) | 48 → 7 | 200 → 20 | 38 → 4 | 11 % → 86 % |
| Cart (empty) | 32 → 3 | 159 → 20 | 36 → 4 | 6 % → 85 % |
| Login | 31 → 3 | 159 → 20 | 36 → 3 | 7 % → 85 % |

The figures are for mobile (Pixel 7). The remaining requests are images. About 28 % of the JS is used. The JS is Alpine itself (about 19 KB gzip), and only a part of it runs on any one page.

On mobile, the category and search pages load more image KB than rwd. That's because product cards there use 600w images for high-resolution screens. If 300w is sharp enough for the store, change `sizes` in `feather/product/card.phtml`.

The full measurement is in the playground repo (`openmage-docker/reports/frontend-20261202-feather/`).

## Installation

Feather requires `magento-hackathon/magento-composer-installer`, which OpenMage already uses.

1. Add the repository and the package to the store's `composer.json`:

   ```json
   {
       "repositories": [
           { "type": "vcs", "url": "<git-adressen till feather>" }
       ],
       "require": {
           "ctrlguru/feather": "^0.1"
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

- **Page types:** home, CMS page, 404, category, search, product page, cart, login, registration, contact.
- **Product types:** simple, virtual, configurable.

All other pages fall back to the package set under System > Configuration > Design > Feather, which is rwd/default by default. Pages that fall back include:

- Checkout, customer account (except login and registration) and password reset.
- Wishlist, compare and reviews.
- Product pages for bundle, grouped and downloadable products, and for products with custom options.
- Registration when date of birth, gender or tax/VAT number is shown.

The fallback is decided in `controller_action_layout_load_before`, before any layout file or template is looked up. A fallback page gets the extra handle `feather_fallback`, so its layout cache doesn't mix with Feather's.

### Adding a page type

1. Write the layout in `app/design/frontend/feather/default/layout/` with `<action method="setFeatherBundle">` on the `head` block.
2. Write the templates under `template/`.
3. Add the page's source paths to a bundle in `src/css/bundles/` and build.
4. Add the handle in the config, either in Feather's `config.xml` or in your own module's:

   ```xml
   <default><feather><supported><page_handles><wishlist_index_index/></page_handles></supported></feather></default>
   ```

To find base/default templates rendered on Feather pages, which are usually written for Prototype, turn on System > Configuration > Design > Feather > Log legacy templates. They're written to `var/log/feather.log`, which requires logging to be on (Developer > Log Settings).

## How it works

- **One CSS and one JS per page.**
  - `CtrlGuru_Feather_Block_Page_Html_Head` doesn't output any `addJs`, `addItem` or `addCss` from layout files. These are all written for Prototype.
  - Instead, the page gets `skin/frontend/feather/default/css/<bundle>.css` and `js/<bundle>.js`. The layout picks the bundle with `setFeatherBundle`, and `default` is used if the bundle is missing.
  - The URL carries the file's modification time as `?v=`, so the files can be cached for a long time.
  - In developer mode, the head prints a comment listing the files that were skipped.
- **Head children.** Only head children listed in `feather/head/children` are rendered: Google Analytics, GTM and CSP meta. Other modules' head blocks, such as `optional_zip_countries`, are skipped.
- **Own block names.** Containers are named `feather.*`, so references from other modules to `left`, `right` or `product.info.*` hit nothing. Feather's layout files replace base files with the same name. Templates only use named `getChildHtml('x')`, so blocks other modules add aren't rendered by accident.
- **CSS.**
  - Tailwind v4 is used without preflight. A minimal reset is in `src/css/base.css`.
  - Each bundle scans only the templates of its own page type (`@source`), so unused classes aren't included.
  - Shared component classes (`btn`, `field`, `tap-target`, ...) are `@utility` and only emitted in bundles that use them.
  - The layer order is set explicitly (`@layer theme, base, utilities`), so classes win over the reset.
- **JS.**
  - Alpine 3 is bundled per page type by esbuild: `default` (menu), `category` (plus filters) and `product` (plus gallery and configurable options).
  - The components are in `src/js/components/`.
  - An inline script in the head swaps `no-js` for `js` on `<html>`, and the `js:`/`no-js:` variants hide things only when JS is running. Without JS, the menu and filters are visible and the forms still post as usual.
- **Forms.** All forms post the same way as in core, with form key, so the controllers don't need changes. The toolbar is a GET form with an Apply button, not auto-submit on change.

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

`npm run test:a11y` runs axe-core (WCAG 2.0, 2.1 and 2.2, A and AA) on all page types, on mobile and desktop and on the cart with an item. It also runs keyboard and function tests: skip link, menu with Escape, filters, configurable product to cart, and the page without JS. axe finds only part of what WCAG covers. Test these by hand before production:

- Screen reader (VoiceOver, NVDA).
- 400 % zoom (1.4.10).
- Contrast of the store's own colours and images.
- The CMS content written in the admin.

## Development

```bash
npm ci
npm run build                 # CSS and JS for all bundles to skin/frontend/feather/default/
npm run watch                 # rebuild on changes
BASE_URL=http://openmage.orb.local npm run test:a11y -- --screenshots
```

The built files in `skin/` are checked in, so the store doesn't need Node. `node_modules`, `src`, `build` and `tests` are left out of the Composer archive.

A new template has to be covered by an `@source` in the bundle that renders it. Otherwise its classes are missing from the CSS. The shared sources (page shell, header, menu, footer, blocks) are in `src/css/base.css`, and the page-type ones in `src/css/bundles/*.css`.

## Not done yet

- Checkout, customer account, wishlist, compare and reviews: these fall back to rwd.
- Custom options, bundle, grouped and downloadable products: these fall back to rwd.
- Colour swatches are shown as plain options.
- The translation files (`app/locale/*/CtrlGuru_Feather.csv`) are empty. The texts mostly use core translations.

## Licence

Proprietary, CtrlGuru. The JS bundles contain Alpine.js (MIT, Caleb Porzio and contributors), and the licence notice is kept at the top of each file.
