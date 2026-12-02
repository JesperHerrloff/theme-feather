/**
 * Val för konfigurerbara produkter.
 *
 * Konfigurationen är core-blockets getJsonConfig() (som Product.Config i core använder), utskriven
 * som JSON i mallen. Ett alternativ inaktiveras om ingen produkt har det tillsammans med de tidigare
 * valen. Priset blir grundpriset plus valens pristillägg. Moms per alternativ räknas inte om.
 */
export default (productId) => ({
  config: null,
  selected: {},

  init() {
    const el = document.getElementById(`configurable-config-${productId}`);
    if (!el) return;
    this.config = JSON.parse(el.textContent);
    for (const id of this.config.order) this.selected[id] = '';
    this.priceEl = document.getElementById(`product-price-${productId}`);
    this.money = new Intl.NumberFormat(this.config.locale, { style: 'currency', currency: this.config.currency });
  },

  option(attributeId, optionId) {
    return this.config.attributes[attributeId].options.find((o) => String(o.id) === String(optionId));
  },

  /** Produkter som stämmer med valen före position, eller null om inget är valt. */
  allowedBefore(position) {
    let allowed = null;
    for (const attributeId of this.config.order.slice(0, position)) {
      const value = this.selected[attributeId];
      if (!value) continue;
      const products = this.option(attributeId, value)?.products ?? [];
      allowed = new Set(allowed === null ? products : products.filter((p) => allowed.has(p)));
    }
    return allowed;
  },

  available(position, optionId) {
    if (!this.config) return true;
    const allowed = this.allowedBefore(position);
    if (allowed === null) return true;
    const products = this.option(this.config.order[position], optionId)?.products ?? [];
    return products.some((p) => allowed.has(p));
  },

  changed(position) {
    this.config.order.slice(position + 1).forEach((attributeId, i) => {
      const value = this.selected[attributeId];
      if (value && !this.available(position + 1 + i, value)) this.selected[attributeId] = '';
    });
    this.updatePrice();
  },

  updatePrice() {
    if (!this.priceEl) return;
    let price = parseFloat(this.config.basePrice);
    for (const attributeId of this.config.order) {
      const value = this.selected[attributeId];
      if (value) price += parseFloat(this.option(attributeId, value)?.price ?? 0);
    }
    this.priceEl.textContent = this.money.format(price);
  },
});
