/**
 * Options for configurable products.
 *
 * The configuration is the core block's getJsonConfig() (which Product.Config in core uses), printed
 * as JSON in the template. An option is disabled if no product has it together with the earlier
 * choices. The choices' price increments go to the featherPrice store. When a cart or wishlist item
 * is edited, core puts its choices in defaultValues.
 */
export default (productId) => ({
  config: null,
  selected: {},

  init() {
    const el = document.getElementById(`configurable-config-${productId}`);
    if (!el) return;
    this.config = JSON.parse(el.textContent);
    const defaults = this.config.defaultValues ?? {};
    for (const id of this.config.order) this.selected[id] = defaults[id] != null ? String(defaults[id]) : '';
    if (Object.keys(defaults).length) this.updatePrice();
  },

  option(attributeId, optionId) {
    return this.config.attributes[attributeId].options.find((o) => String(o.id) === String(optionId));
  },

  /** Products matching the choices before position, or null if nothing is selected. */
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
    let raw = 0;
    for (const attributeId of this.config.order) {
      const value = this.selected[attributeId];
      if (value) raw += parseFloat(this.option(attributeId, value)?.price ?? 0);
    }
    this.$store.featherPrice.set('configurable', { raw });
  },
});
