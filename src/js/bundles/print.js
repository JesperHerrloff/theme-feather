/**
 * Print pages (page/print.phtml): no Alpine. Opens the print dialog when the page has loaded, as
 * core does, and wires the Print and Close Window buttons.
 */
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-print-action]');
  if (!button) return;
  if (button.dataset.printAction === 'close') window.close();
  else window.print();
});
if (document.body.hasAttribute('data-auto-print')) window.addEventListener('load', () => window.print());
