/**
 * Country, region and postcode in an address form (feather/address/fields.phtml), replacing core's
 * RegionUpdater. The region is a list for countries with known regions, otherwise a text field
 * (or nothing, if the store hides non-required regions). The postcode is optional for the
 * countries in general/country/optional_zip_countries.
 *
 * The page renders the state for the saved country, so the form works before and without JS;
 * this component only takes over when the country changes.
 */
export default (sourceId) => ({
  country: '',
  data: {},
  optionalZip: [],

  init() {
    const source = JSON.parse(document.getElementById(sourceId).textContent);
    this.data = source.regions || {};
    this.optionalZip = source.optionalZip || [];
    this.country = this.$refs.country.value;
    this.$watch('country', () => this.fillRegions());
  },

  get regions() {
    return this.country === 'config' ? null : this.data[this.country] || null;
  },
  get hasRegions() {
    return this.regions !== null;
  },
  get regionRequired() {
    return (this.data.config?.regions_required || []).includes(this.country);
  },
  get showRegionInput() {
    return this.data.config?.show_all_regions !== false || this.regionRequired;
  },
  get zipRequired() {
    return !this.optionalZip.includes(this.country);
  },

  fillRegions() {
    const select = this.$refs.region;
    select.replaceChildren(select.options[0]);
    Object.entries(this.regions || {})
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .forEach(([id, region]) => select.add(new Option(region.name, id)));
    select.value = '';
  },
});
