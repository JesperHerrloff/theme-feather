/** Checkout: the menu, the steps and the address forms. Alpine itself is in alpine.js. */
import nav from '../components/nav.js';
import address from '../components/address.js';
import checkout from '../components/checkout.js';

document.addEventListener('alpine:init', () => {
  const { Alpine } = window;
  Alpine.data('featherNav', nav);
  Alpine.data('featherAddress', address);
  Alpine.data('featherCheckout', checkout);
});
