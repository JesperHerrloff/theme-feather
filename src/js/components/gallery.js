/** Product images: the thumbnail buttons switch the main image. */
export default (images) => ({
  images,
  index: 0,

  get current() {
    return this.images[this.index];
  },
});
