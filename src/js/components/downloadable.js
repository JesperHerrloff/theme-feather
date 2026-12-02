/**
 * Links of a downloadable product sold separately (downloadable/catalog/product/links.phtml).
 * The chosen links' prices (core's links JSON, catalog prices) go to the featherPrice store. When a
 * link is required and data-message is set, the first box is invalid until one is ticked.
 */
export default (productId) => ({
  prices: {},

  init() {
    const source = document.getElementById(`downloadable-config-${productId}`);
    if (source) this.prices = JSON.parse(source.textContent);
    this.update();
    this.$el.addEventListener('change', () => this.update());
  },

  update() {
    const boxes = [...this.$el.querySelectorAll('input[name="links[]"]')];
    const raw = boxes.filter((box) => box.checked).reduce((sum, box) => sum + Number(this.prices[box.value] ?? 0), 0);
    this.$store.featherPrice?.set('downloadable', { raw });
    if (this.$el.dataset.message) {
      boxes[0]?.setCustomValidity(boxes.some((box) => box.checked) ? '' : this.$el.dataset.message);
    }
  },
});
