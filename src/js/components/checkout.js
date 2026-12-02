/**
 * Onepage checkout (checkout/onepage.phtml), against core's OnepageController: each step's form is
 * posted with fetch to its save action, which answers with JSON. The answer names the next step
 * (goto_section) and may carry the HTML for it (update_section: shipping methods, payment methods
 * or the order review), which is put into the step. Errors are shown in the step's alert region
 * and get focus; a new step's heading gets focus, so screen reader users hear where they are.
 *
 * config: { steps: ['login', 'billing', ...], urls: { login, billing, ..., cart, success },
 *           formKey, method, messages: { failed } }
 */
export default (config) => ({
  steps: config.steps,
  active: config.steps[0],
  done: [],
  busy: false,
  errors: {},
  summaries: {},
  method: config.method || 'guest',

  isActive(step) {
    return this.active === step;
  },
  isDone(step) {
    return this.done.includes(step);
  },
  canEdit(step) {
    return this.isDone(step) && !this.isActive(step) && !this.busy;
  },
  stepNumber(step) {
    return this.steps.indexOf(step) + 1;
  },

  go(step) {
    this.active = step;
    this.$nextTick(() => document.getElementById(`checkout-step-${step}-title`)?.focus());
  },

  next(step) {
    return this.steps[this.steps.indexOf(step) + 1];
  },

  async post(url, data) {
    if (!data.has('form_key')) data.append('form_key', config.formKey);
    const response = await fetch(url, {
      method: 'POST',
      body: data,
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    // The quote expired or changed in another tab: core answers 403 with Login-Required.
    if (response.status === 403 || response.headers.get('Login-Required')) {
      window.location.href = config.urls.cart;
      return null;
    }
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  },

  async submit(step, form) {
    if (this.busy || !form.reportValidity()) return;
    await this.send(step, new FormData(form), form);
  },

  async send(step, data, form = null) {
    this.busy = true;
    this.errors[step] = '';
    try {
      const result = await this.post(config.urls[step], data);
      if (result) this.handle(step, result, form);
    } catch {
      this.fail(step, config.messages.failed);
    } finally {
      this.busy = false;
    }
  },

  fail(step, message) {
    this.errors[step] = Array.isArray(message) ? message.join(' ') : String(message);
    // Core clears a captcha's word after every check: show a new image (captcha/zend.phtml).
    window.dispatchEvent(new CustomEvent('feather-captcha-reload'));
    this.$nextTick(() => document.getElementById(`checkout-step-${step}-error`)?.focus());
  },

  handle(step, result, form) {
    if (result.update_section) {
      const target = document.getElementById(`checkout-load-${result.update_section.name}`);
      if (target) target.innerHTML = result.update_section.html;
    }
    if (result.redirect) {
      window.location.href = result.redirect;
      return;
    }
    const message = result.error_messages || (result.error ? result.message || result.error : '');
    if (message && message !== true) {
      if (result.goto_section && result.goto_section !== step) this.go(result.goto_section);
      this.fail(result.goto_section || step, message);
      return;
    }
    if (result.success) {
      window.location.href = config.urls.success;
      return;
    }

    // Saving a step makes the later ones stale.
    const index = this.steps.indexOf(step);
    this.done = this.done.filter((s) => this.steps.indexOf(s) < index).concat(step);
    this.summaries[step] = this.summarize(step, form);
    if (result.duplicateBillingInfo) {
      this.done.push('shipping');
      this.summaries.shipping = config.messages.sameAsBilling;
    }
    this.go(result.goto_section || this.next(step));
  },

  /** A short text for a finished step, from what was chosen in its form. */
  summarize(step, form) {
    if (!form) return '';
    const checked = form.querySelector('input[type="radio"]:checked');
    if (step === 'login' || step === 'shipping_method' || step === 'payment') {
      // A single method has no radio button; its title is marked with data-checkout-summary.
      const label = checked ? form.querySelector(`label[for="${checked.id}"]`) : form.querySelector('[data-checkout-summary]');
      return label?.textContent.trim() ?? '';
    }
    const select = form.querySelector('select[name$="_address_id"]');
    if (select && select.value) return select.selectedOptions[0].textContent.trim();
    const value = (name) => form.querySelector(`[name="${step}[${name}]"]`)?.value.trim() ?? '';
    const country = form.querySelector(`[name="${step}[country_id]"]`);
    return [
      [value('firstname'), value('lastname')].join(' '),
      form.querySelector(`[name="${step}[street][]"]`)?.value.trim(),
      [value('postcode'), value('city')].join(' '),
      country?.selectedOptions[0]?.textContent.trim(),
    ].filter((part) => part && part.trim()).join(', ');
  },

  /** Place order: the payment form and the agreements go to saveOrder. */
  async placeOrder() {
    const agreements = document.getElementById('checkout-agreements');
    if (this.busy || (agreements && !agreements.reportValidity())) return;
    const data = new FormData(document.getElementById('checkout-payment-form'));
    if (agreements) for (const [key, value] of new FormData(agreements)) data.append(key, value);
    await this.send('review', data);
  },
});
