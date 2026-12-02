<?php

declare(strict_types=1);

/**
 * Avgör om en sida kan renderas med Feather eller ska falla tillbaka till reservtemat.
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
     * @param string[] $handles Layouthandtagen för sidan som ska renderas
     */
    public function isSupported(array $handles): bool
    {
        $pageHandles = $this->_configKeys('feather/supported/page_handles');
        $matched = array_intersect($handles, $pageHandles);
        if (!$matched) {
            return false;
        }

        if (in_array('catalog_product_view', $handles, true)) {
            return $this->isProductSupported(Mage::registry('current_product'));
        }

        if (in_array('customer_account_create', $handles, true)) {
            return $this->isRegistrationSupported();
        }

        return true;
    }

    /**
     * Registreringsmallen saknar födelsedatum, kön och skattenummer (core-widgetarna bygger på Prototype).
     */
    public function isRegistrationSupported(): bool
    {
        foreach (['dob_show', 'gender_show', 'taxvat_show'] as $field) {
            if ((string) Mage::getStoreConfig('customer/address/' . $field) !== '') {
                return false;
            }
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
