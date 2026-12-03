/**
 * Alpine.js, shared by every page type, so it stays cached when the visitor moves from one page type
 * to another. The head prints it after the page type's bundle, both deferred: the bundle runs first
 * and registers its components on alpine:init, which Alpine.start() dispatches.
 */
import Alpine from 'alpinejs';

window.Alpine = Alpine;
Alpine.start();
