/**
 * A group of checkboxes where at least one must be ticked (HTML can only require each box).
 * Put x-data="featherRequiredGroup" and data-message on the fieldset: the first box gets the
 * message as its validity until a box is ticked, so the browser stops the form and says why.
 * The server checks it too, so the form still works without JS.
 */
export default () => ({
  init() {
    this.update();
    this.$el.addEventListener('change', () => this.update());
  },

  update() {
    const boxes = [...this.$el.querySelectorAll('input[type="checkbox"]')];
    const anyChecked = boxes.some((box) => box.checked);
    boxes[0]?.setCustomValidity(anyChecked ? '' : this.$el.dataset.message);
  },
});
