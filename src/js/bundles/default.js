/** Pages without their own bundle: the menu. Alpine itself is in alpine.js. */
import nav from '../components/nav.js';

document.addEventListener('alpine:init', () => {
  window.Alpine.data('featherNav', nav);
});
