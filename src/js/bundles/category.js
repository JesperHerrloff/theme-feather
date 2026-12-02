import Alpine from 'alpinejs';
import nav from '../components/nav.js';
import disclosure from '../components/disclosure.js';

Alpine.data('featherNav', nav);
Alpine.data('featherDisclosure', disclosure);
Alpine.start();
