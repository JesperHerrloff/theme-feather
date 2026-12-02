/**
 * Bundle options (bundle/catalog/product/view/type/bundle/options.phtml). Reads core's bundle JSON
 * (getJsonConfig: per option, its selections with priceExclTax, priceInclTax, qty and customQty),
 * sums the chosen selections times their quantity into the featherPrice store, and when a single
 * choice changes, resets its quantity field to the selection's quantity and enables it only if the
 * selection allows another quantity.
 */
export default (productId) => ({
  config: null,

  init() {
    const source = document.getElementById(`bundle-config-${productId}`);
    if (!source) return;
    this.config = JSON.parse(source.textContent);
    this.$el.addEventListener('change', (event) => {
      const optionId = event.target.dataset?.bundleOption;
      if (optionId) this.selectionChanged(optionId);
    });
    this.recalc();
  },

  chosen(optionId) {
    return [...this.$el.querySelectorAll(`[data-bundle-option="${optionId}"]`)].flatMap((field) => {
      if (field.type === 'checkbox' || field.type === 'radio') return field.checked && field.value ? [field.value] : [];
      if (field.multiple) return [...field.selectedOptions].map((o) => o.value);
      return field.value ? [field.value] : [];
    });
  },

  qtyField(optionId) {
    return this.$el.querySelector(`[data-bundle-qty="${optionId}"]`);
  },

  selectionChanged(optionId) {
    const field = this.qtyField(optionId);
    if (!field) return;
    const selection = this.config.options[optionId]?.selections[this.chosen(optionId)[0]];
    field.value = selection ? Number(selection.qty) : 1;
    field.disabled = !selection || !Number(selection.customQty);
  },

  recalc() {
    if (!this.config) return;
    let excl = 0;
    let incl = 0;
    for (const [optionId, option] of Object.entries(this.config.options)) {
      const field = this.qtyField(optionId);
      for (const selectionId of this.chosen(optionId)) {
        const selection = option.selections[selectionId];
        if (!selection) continue;
        const qty = field && !field.disabled ? Math.max(0, Number(field.value) || 0) : Number(selection.qty);
        excl += Number(selection.priceExclTax) * qty;
        incl += Number(selection.priceInclTax) * qty;
      }
    }
    this.$store.featherPrice?.set('bundle', { excl, incl });
  },
});
