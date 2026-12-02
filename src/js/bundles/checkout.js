import Alpine from 'alpinejs';
import nav from '../components/nav.js';
import address from '../components/address.js';
import checkout from '../components/checkout.js';

Alpine.data('featherNav', nav);
Alpine.data('featherAddress', address);
Alpine.data('featherCheckout', checkout);
Alpine.start();
