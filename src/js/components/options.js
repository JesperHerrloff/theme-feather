/**
 * Custom options (catalog/product/view/options.phtml). Sums the price of the filled-in or chosen
 * options from core's options JSON and hands it to the featherPrice store.
 *
 * The JSON has one entry per option: { price, excludeTax, includeTax, ... } for text, file and
 * date options, or { valueId: { ... } } per value for select-type options.
 */
export default () => ({
  config: {},

  init() {
    const source = document.getElementById('product-options-config');
    if (source) this.config = JSON.parse(source.textContent);
    this.recalc();
  },

  fields(optionId) {
    return [...this.$root.querySelectorAll(`[data-option="${optionId}"]`)];
  },

  chosenValues(fields) {
    return fields.flatMap((field) => {
      if (field.type === 'checkbox' || field.type === 'radio') return field.checked && field.value ? [field.value] : [];
      if (field.multiple) return [...field.selectedOptions].map((option) => option.value);
      return field.value ? [field.value] : [];
    });
  },

  isFilled(fields) {
    return fields.some((field) => (field.type === 'file' ? field.files.length > 0 : field.value !== ''));
  },

  recalc() {
    let excl = 0;
    let incl = 0;
    for (const [optionId, option] of Object.entries(this.config)) {
      const fields = this.fields(optionId);
      const prices = 'price' in option
        ? (this.isFilled(fields) ? [option] : [])
        : this.chosenValues(fields).map((valueId) => option[valueId]).filter(Boolean);
      for (const price of prices) {
        excl += Number(price.excludeTax);
        incl += Number(price.includeTax);
      }
    }
    this.$store.featherPrice?.set('options', { excl, incl });
  },
});
