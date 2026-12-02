<?php

declare(strict_types=1);

/**
 * Select-type custom option (drop-down, radio, checkbox, multiple select). The core block builds
 * its HTML with Prototype handlers (getValuesHtml); Feather's template builds the fields itself and
 * only needs the price label per value, which core keeps in a protected method.
 */
class CtrlGuru_Feather_Block_Product_View_Options_Type_Select extends Mage_Catalog_Block_Product_View_Options_Type_Select
{
    /**
     * "+$10.00" (with tax as the store displays prices), or '' when the value costs nothing extra.
     */
    public function getValuePriceText(Mage_Catalog_Model_Product_Option_Value $value): string
    {
        $isPercent = $value->getPriceType() === 'percent';
        return (string) $this->_formatPrice([
            'is_percent' => $isPercent,
            'pricing_value' => $value->getPrice($isPercent),
        ], false);
    }

    /**
     * Value ids chosen before (when editing a cart item).
     *
     * @return string[]
     */
    public function getPreconfiguredValueIds(): array
    {
        $value = $this->getProduct()->getPreconfiguredValues()->getData('options/' . $this->getOption()->getId());
        return array_map('strval', (array) $value);
    }
}
