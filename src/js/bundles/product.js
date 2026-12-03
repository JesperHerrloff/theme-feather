/** Product page: the menu, gallery, price and the product type components. Alpine itself is in alpine.js. */
import nav from '../components/nav.js';
import gallery from '../components/gallery.js';
import price from '../components/price.js';
import configurable from '../components/configurable.js';
import options from '../components/options.js';
import requiredGroup from '../components/required-group.js';
import downloadable from '../components/downloadable.js';
import bundle from '../components/bundle.js';

document.addEventListener('alpine:init', () => {
  const { Alpine } = window;
  Alpine.store('featherPrice', price);
  Alpine.data('featherNav', nav);
  Alpine.data('featherGallery', gallery);
  Alpine.data('featherConfigurable', configurable);
  Alpine.data('featherOptions', options);
  Alpine.data('featherRequiredGroup', requiredGroup);
  Alpine.data('featherDownloadable', downloadable);
  Alpine.data('featherBundle', bundle);
});
