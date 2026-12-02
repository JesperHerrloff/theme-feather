import Alpine from 'alpinejs';
import nav from '../components/nav.js';
import gallery from '../components/gallery.js';
import configurable from '../components/configurable.js';

Alpine.data('featherNav', nav);
Alpine.data('featherGallery', gallery);
Alpine.data('featherConfigurable', configurable);
Alpine.start();
