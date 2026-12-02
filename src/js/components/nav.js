/**
 * The main menu: the Menu button on mobile and submenus (the disclosure pattern).
 * Escape closes the open submenu or menu and moves focus back to its button.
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
