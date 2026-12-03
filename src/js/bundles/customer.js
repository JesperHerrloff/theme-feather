/** Customer account: the menu and the address forms. Alpine itself is in alpine.js. */
import nav from '../components/nav.js';
import address from '../components/address.js';

document.addEventListener('alpine:init', () => {
  const { Alpine } = window;
  Alpine.data('featherNav', nav);
  Alpine.data('featherAddress', address);
});
