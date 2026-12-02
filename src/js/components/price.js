/**
 * Price on the product page, as options are chosen. Replaces core's Product.OptionsPrice.
 *
 * Reads the product view block's getJsonConfig() from #product-price-config. Each component
 * (configurable, custom options, bundle, downloadable links) reports its share with set(key, amount):
 *   { excl, incl }  amounts already split by tax (custom options, bundle and links give both), or
 *   { raw }         a catalog price as entered in the admin (configurable options), converted with
 *                   the product's tax rates the way core does it.
 * The shown price follows the store's display setting; with "both", Feather shows excluding tax,
 * as the price template does.
 */
export default {
  config: null,
  parts: {},

  init() {
    const source = document.getElementById('product-price-config');
    if (!source) return;
    this.config = JSON.parse(source.textContent);
    const id = this.config.productId;
    this.priceEl = document.getElementById(`product-price-${id}`);
    this.oldEl = document.getElementById(`old-price-${id}`);
    this.configuredEl = document.getElementById(`configured-price-${id}`);
    this.money = new Intl.NumberFormat(this.config.locale, { style: 'currency', currency: this.config.currency });
  },

  /** Splits a catalog price into excluding and including tax, like Product.OptionsPrice.reload. */
  split(raw) {
    const c = this.config;
    const excl = c.includeTax === 'true' ? raw / (1 + c.defaultTax / 100) : raw;
    return { excl, incl: c.skipCalculate ? excl : excl * (1 + c.currentTax / 100) };
  },

  set(key, amount) {
    if (!this.config) return;
    this.parts[key] = 'raw' in amount ? this.split(amount.raw) : amount;
    this.render();
  },

  total(base) {
    const field = this.config.showIncludeTax ? 'incl' : 'excl';
    return Object.values(this.parts).reduce((sum, part) => sum + part[field], base[field]);
  },

  render() {
    const c = this.config;
    const price = this.total({ excl: +c.priceExclTax, incl: +c.priceInclTax });
    // Bundles show their price range in the price box and the configured price separately.
    const target = this.configuredEl || this.priceEl;
    if (target) target.textContent = this.money.format(price);
    if (this.oldEl && !this.configuredEl) this.oldEl.textContent = this.money.format(this.total(this.split(+c.productOldPrice)));
  },
};
