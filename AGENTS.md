# Feather: notes for coding agents

Feather (`ctrlguru/feather`) is an OpenMage 20.x frontend theme without Prototype or jQuery: Tailwind v4 for CSS and Alpine.js for JS, with one CSS file and one small JS file per page type. Pages it has no templates for render with a fallback theme (rwd by default). The markup must meet WCAG 2.2 AA, and that is not negotiable. [README.md](README.md) covers all of it in detail. This file is the map and the rules.

## Where you are

- **In this repository** you are working on Feather itself. Paths below are relative to its root.
- **In a store** Feather is in `vendor/ctrlguru/feather/`, and Composer *copies* its `app/` and `skin/` files into the store (copy deploy strategy). Never edit those copies, because the next `composer install` overwrites them. Change the store's child theme instead: a design package whose `etc/theme.xml` has `<parent>feather/default</parent>`. A file at the same path in the child theme replaces Feather's (templates, partials, layout files, skin). See "Child themes" in the README.

## Map

| Path | What it is |
|---|---|
| `app/code/community/CtrlGuru/Feather/etc/config.xml` | Module config. `default/feather/supported` lists the page handles, AJAX actions, payment methods and product types that render with Feather. Everything else falls back. |
| `app/code/community/CtrlGuru/Feather/Helper/Data.php` | Decides whether a request keeps Feather or falls back. |
| `app/code/community/CtrlGuru/Feather/Model/Observer.php` | The fallback switch (`controller_action_predispatch`, `controller_action_layout_load_before`), translations reloaded for fallback pages, `dob` and related-product form glue, and the `feather.log` checks. |
| `app/code/community/CtrlGuru/Feather/Helper/Partial.php`, `Block/Partial.php` | Render template partials, directly or through a block per partial (see below). |
| `app/code/community/CtrlGuru/Feather/Block/` | Blocks that replace core's: the head (bundles instead of `addJs`/`addCss`), messages, top menu, review list, CMS page, select options. |
| `app/design/frontend/feather/default/layout/` | Layout. These files replace base files with the same name. Containers are named `feather.*`. |
| `app/design/frontend/feather/default/template/<core path>` | Templates at core's paths, used by core's blocks. |
| `app/design/frontend/feather/default/template/feather/` | Feather's own templates: partials shared by several templates (product card, item tables, review rating, address step…) and templates of blocks Feather creates. |
| `src/css/base.css`, `src/css/bundles/<name>.css` | Tailwind sources. Each bundle lists the templates it scans with `@source`. |
| `src/js/components/`, `src/js/bundles/<name>.js` | Alpine components, and one bundle per page type that registers the ones it needs. |
| `skin/frontend/feather/default/` | Build output. Checked in, so stores don't need Node. Never edit it by hand. |
| `build/build.mjs` | The build. `--theme <package>/<theme>` builds a child theme's bundles. |
| `tests/` | `a11y.mjs` (axe, keyboard and function tests against a store), PHP tests run from the OpenMage root, and `fixtures/`. |

## Rules

**Templates**

- **Reuse markup through partials.** Never use `include` or `require` with `getTemplateFilename()`. Render a partial with the helper and pass the variables it needs:

  ```php
  <?php $partial = $this->helper('feather/partial') ?>
  <?= $partial->render($this, 'feather/product/card.phtml', ['product' => $product, 'position' => $i]) ?>
  ```

  A partial runs with `$this` bound to the block, but in a scope of its own: it sees only what you pass it. It is found through the design fallback, shows up in template path hints, and must be under `app/design`. Each partial's docblock lists its inputs (`@var`). Keep that list in step when you change what a partial reads. The setting Design > Feather > Render partials as can render every partial through a block named `feather.partial.<template path with dots>` (type `feather/partial`) instead. That gives extensions core's block events, layout `<remove>` and the block cache per call. A partial must therefore render the same either way: don't rely on anything but `$this` and the variables passed. `tests/partial.php` covers both modes.
- **Children by name.** Templates render children with `getChildHtml('name')`. The no-argument form renders every child that any module adds. Use it only where core means exactly that, as in the checkout success page and payment info.
- **Variable names.** A template runs inside `fetchView()`, so don't name a variable `$hints` or `$directOutput`. Partials don't have this problem.
- **URLs in Alpine attributes.** A URL inside JSON in an Alpine attribute needs `'_nosid' => true`. Otherwise core's `___SID` handling cuts the attribute apart.
- **Forms.** Forms post to core's controllers as core's do: same field names and a form key. Feather doesn't change controllers.

**CSS and JS**

- **New templates need a source.** A new template needs an `@source` in the bundle of the page type that renders it, or its classes are missing from the CSS. Then run `npm run build` and commit `skin/` together with the source.
- **Layer order.** Keep the layer order `@layer theme, base, utilities`. CSS outside a layer beats every utility.
- **Bundles and Alpine.** Bundles register components on `alpine:init` and never import Alpine. The build stops if they do.
- **Works without JS.** Pages work without JS except the checkout: the menu, filters and forms post as usual.

**New page types and fallback**

- **Adding a page type:**
  1. Write the layout, with `setFeatherBundle` on `head`.
  2. Write the templates.
  3. Add an `@source` for them.
  4. Add the page handle under `feather/supported/page_handles`.

  Turn on "Log legacy templates and scripts" and read `var/log/feather.log` for base templates, left-out scripts and unattached `<reference>`s on the new page.
- **Turning a page type off.** Set its entry to `0`. Entries can't be removed, because config lists are merged.

**Accessibility** (WCAG 2.2 AA)

- Labels on all fields.
- Tap targets of at least 44 px (24 px for text links).
- Visual order follows DOM order.
- Headings in order.
- Live regions for changes that happen without a page load.
- One link per product card.

Run the a11y tests after every template change. axe doesn't catch everything, so reason about keyboard and screen reader use too.

**Language.** Code, comments, tests and commit messages are in English.

## Checks

From this repository, against a store with Feather, sample data and the fixtures in `tests/fixtures/`:

```bash
npm run build
BASE_URL=http://your-store.test npm run test:a11y      # --only=pages,checkout,… for single groups
npm run test:child
```

From the OpenMage root:

```bash
php path/to/feather/tests/partial.php
php path/to/feather/tests/config.php
php path/to/feather/tests/translate.php
```

Also run `php -l` on every PHP file and template you change.
