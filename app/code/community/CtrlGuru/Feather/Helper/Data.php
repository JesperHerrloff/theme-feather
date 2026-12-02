<?php

declare(strict_types=1);

/**
 * Decides whether a page can be rendered with Feather or must fall back to the fallback theme.
 */
class CtrlGuru_Feather_Helper_Data extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    public function isFeatherPackage(?Mage_Core_Model_Design_Package $design = null): bool
    {
        $design = $design ?: Mage::getDesign();
        return $design->getPackageName() === (string) Mage::getStoreConfig('feather/general/package');
    }

    /**
     * Whether a controller action (full action name, lower case) keeps Feather: the pages in
     * feather/supported/page_handles plus the actions in feather/supported/actions, which
     * return partial HTML or JSON to Feather pages.
     */
    public function isActionSupported(string $fullActionName): bool
    {
        $listed = in_array($fullActionName, $this->_configKeys('feather/supported/page_handles'), true)
            || in_array($fullActionName, $this->_configKeys('feather/supported/actions'), true);
        if ($listed && $this->_isCheckoutPage($fullActionName)) {
            return $this->isCheckoutSupported();
        }
        return $listed;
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
        $supported = $this->_configKeys('feather/supported/payment_methods');
        $active = array_keys(Mage::getSingleton('payment/config')->getActiveMethods(Mage::app()->getStore()));
        return !array_diff(array_map('strval', $active), $supported);
    }

    /**
     * @param string[] $handles Layout handles of the page to render
     */
    public function isSupported(array $handles): bool
    {
        $pageHandles = $this->_configKeys('feather/supported/page_handles');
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

        if (!in_array($product->getTypeId(), $this->_configKeys('feather/supported/product_types'), true)) {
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
     * @return string[]
     */
    protected function _configKeys(string $path): array
    {
        $value = Mage::getStoreConfig($path);
        return is_array($value) ? array_map('strval', array_keys($value)) : [];
    }
}
