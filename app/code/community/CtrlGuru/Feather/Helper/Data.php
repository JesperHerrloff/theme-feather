<?php

declare(strict_types=1);

/**
 * Decides whether a page can be rendered with Feather or must fall back to the fallback theme.
 */
class CtrlGuru_Feather_Helper_Data extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    protected const ONEPAGE_CHECKOUT = 'checkout_onepage_index';

    public function isFeatherPackage(?Mage_Core_Model_Design_Package $design = null): bool
    {
        $design = $design ?: Mage::getDesign();
        return $design->getPackageName() === (string) Mage::getStoreConfig('feather/general/package');
    }

    /**
     * Whether a controller action (full action name, lower case) keeps Feather: the pages in
     * feather/supported/page_handles plus the actions in feather/supported/actions, which
     * return partial HTML or JSON to Feather pages. Entries set to 0 don't count (getEnabledKeys).
     */
    public function isActionSupported(string $fullActionName): bool
    {
        $pageHandles = $this->getEnabledKeys('feather/supported/page_handles');
        $listed = in_array($fullActionName, $pageHandles, true)
            || in_array($fullActionName, $this->getEnabledKeys('feather/supported/actions'), true);
        if (!$listed) {
            return false;
        }
        // The onepage checkout's steps answer the checkout page with HTML for its own theme: they
        // follow checkout_onepage_index, so turning that page off sends the steps to the fallback too.
        if ($this->_isOnepageStep($fullActionName) && !in_array(self::ONEPAGE_CHECKOUT, $pageHandles, true)) {
            return false;
        }
        if ($this->_isCheckoutPage($fullActionName)) {
            return $this->isCheckoutSupported();
        }
        return true;
    }

    /**
     * Requests of the onepage checkout that answer checkout_onepage_index (AJAX steps and the
     * review), not pages of their own.
     */
    protected function _isOnepageStep(string $name): bool
    {
        return str_starts_with($name, 'checkout_onepage_')
            && !in_array($name, [self::ONEPAGE_CHECKOUT, 'checkout_onepage_success', 'checkout_onepage_failure'], true);
    }

    /**
     * Onepage and multishipping checkout: both render the forms of the active payment methods.
     */
    protected function _isCheckoutPage(string $handle): bool
    {
        return str_starts_with($handle, 'checkout_onepage_') || str_starts_with($handle, 'checkout_multishipping_');
    }

    /**
     * Checkout (onepage and multishipping) keeps Feather when every active payment method is in
     * feather/supported/payment_methods (their forms are plain HTML; other methods may depend on
     * Prototype). The result depends only on configuration, so every request of one checkout gets
     * the same answer.
     */
    public function isCheckoutSupported(): bool
    {
        $supported = $this->getEnabledKeys('feather/supported/payment_methods');
        $active = array_keys(Mage::getSingleton('payment/config')->getActiveMethods(Mage::app()->getStore()));
        return !array_diff(array_map('strval', $active), $supported);
    }

    /**
     * @param string[] $handles Layout handles of the page to render
     */
    public function isSupported(array $handles): bool
    {
        $pageHandles = $this->getEnabledKeys('feather/supported/page_handles');
        $matched = array_intersect($handles, $pageHandles);
        if (!$matched) {
            return false;
        }

        // The product page, also when it edits a cart or wishlist item.
        if (array_intersect(['catalog_product_view', 'checkout_cart_configure', 'wishlist_index_configure'], $handles)) {
            return $this->isProductSupported(Mage::registry('current_product'));
        }

        if (array_filter($matched, fn(string $handle): bool => $this->_isCheckoutPage($handle))) {
            return $this->isCheckoutSupported();
        }

        return true;
    }

    public function isProductSupported($product): bool
    {
        if (!$product instanceof Mage_Catalog_Model_Product) {
            return false;
        }

        if (!in_array($product->getTypeId(), $this->getEnabledKeys('feather/supported/product_types'), true)) {
            return false;
        }

        if (!Mage::getStoreConfigFlag('feather/supported/product_custom_options')
            && $product->getProductOptionsCollection()->getSize() > 0
        ) {
            return false;
        }

        return true;
    }

    public function getFallbackPackage(): string
    {
        return (string) Mage::getStoreConfig('feather/general/fallback_package') ?: 'rwd';
    }

    public function getFallbackTheme(): string
    {
        return (string) Mage::getStoreConfig('feather/general/fallback_theme') ?: 'default';
    }

    /**
     * The entries that are on in a list under feather/supported (page_handles, actions,
     * payment_methods, product_types). Lists are merged from every module's config.xml and
     * core_config_data, so an entry can't be removed, only turned off: the value "0" is off,
     * anything else (an empty node or "1") is on. core_config_data can set it per website or
     * store view, e.g. feather/supported/page_handles/cms_page_view = 0.
     *
     * @return string[]
     */
    public function getEnabledKeys(string $path): array
    {
        $value = Mage::getStoreConfig($path);
        if (!is_array($value)) {
            return [];
        }
        $keys = [];
        foreach ($value as $key => $flag) {
            if (is_array($flag) || trim((string) $flag) !== '0') {
                $keys[] = (string) $key;
            }
        }
        return $keys;
    }
}
