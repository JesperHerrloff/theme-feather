/** Category and search: the menu and the filters. Alpine itself is in alpine.js. */
import nav from '../components/nav.js';
import disclosure from '../components/disclosure.js';

document.addEventListener('alpine:init', () => {
  const { Alpine } = window;
  Alpine.data('featherNav', nav);
  Alpine.data('featherDisclosure', disclosure);
});
