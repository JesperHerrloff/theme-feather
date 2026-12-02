import Alpine from 'alpinejs';
import nav from '../components/nav.js';
import address from '../components/address.js';

Alpine.data('featherNav', nav);
Alpine.data('featherAddress', address);
Alpine.start();
