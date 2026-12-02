/**
 * Huvudmenyn: Meny-knappen på mobil och undermenyer (disclosure-mönstret).
 * Escape stänger den öppna undermenyn eller menyn och flyttar fokus tillbaka till knappen.
 */
export default () => ({
  open: false,
  sub: null,

  close() {
    if (this.sub) {
      const id = this.sub;
      this.sub = null;
      this.$root.querySelector(`[aria-controls="${id}"]`)?.focus();
    } else if (this.open) {
      this.open = false;
      this.$root.querySelector('[aria-controls="nav-list"]')?.focus();
    }
  },
});
