/** Produktbilder: miniatyrknapparna byter huvudbild. */
export default (images) => ({
  images,
  index: 0,

  get current() {
    return this.images[this.index];
  },
});
