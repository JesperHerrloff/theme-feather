<?php

declare(strict_types=1);

/**
 * Prices for order, invoice and credit memo items. Gathers what the core item renderers spread over
 * three nearly identical 120-line blocks: tax display (excl., incl. or both) and fixed product
 * tax (WEEE) display types 0-4. Core hides the WEEE details behind a click (taxToggle);
 * Feather always lists them under the price.
 */
class CtrlGuru_Feather_Helper_Sales extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    /**
     * @param Mage_Sales_Model_Order_Item|Mage_Sales_Model_Order_Invoice_Item|Mage_Sales_Model_Order_Creditmemo_Item $item
     * @param bool $row Row total instead of unit price
     * @return array<int, array{label: ?string, price: string, details: string[], total: ?string}>
     */
    public function priceLines($item, Mage_Sales_Model_Order $order, bool $row): array
    {
        /** @var Mage_Tax_Helper_Data $tax */
        $tax = Mage::helper('tax');
        /** @var Mage_Weee_Helper_Data $weee */
        $weee = Mage::helper('weee');
        /** @var Mage_Checkout_Helper_Data $checkout */
        $checkout = Mage::helper('checkout');

        $both = $tax->displaySalesBothPrices();
        $hasWeee = (bool) (float) $item->getWeeeTaxAppliedAmount();
        $weeeIncluded = $hasWeee && $weee->typeOfDisplay($item, [0, 1, 4], 'sales');
        $listWeee = $hasWeee && $weee->typeOfDisplay($item, [1, 2, 4], 'sales');
        $weeeTotal = $hasWeee && $weee->typeOfDisplay($item, 2, 'sales');
        $applied = $listWeee ? (array) $weee->getApplied($item) : [];
        $lines = [];

        if ($both || $tax->displaySalesPriceExclTax()) {
            $base = $row ? (float) $item->getRowTotal() : (float) $item->getPrice();
            $withWeee = $base + ($row
                ? $item->getWeeeTaxAppliedRowAmount() + $item->getWeeeTaxRowDisposition()
                : $item->getWeeeTaxAppliedAmount() + $item->getWeeeTaxDisposition());
            $lines[] = [
                'label' => $both ? $this->__('Excl. Tax') : null,
                'price' => $order->formatPrice($weeeIncluded ? $withWeee : $base),
                'details' => $this->_weeeDetails($applied, $order, $row ? 'row_amount' : 'amount'),
                'total' => $weeeTotal ? $weee->__('Total') . ': ' . $order->formatPrice($withWeee) : null,
            ];
        }

        if ($both || $tax->displaySalesPriceInclTax()) {
            $incl = $row ? (float) $checkout->getSubtotalInclTax($item) : (float) $checkout->getPriceInclTax($item);
            $weeeInclTax = $row ? $weee->getRowWeeeTaxInclTax($item) : $weee->getWeeeTaxInclTax($item);
            $disposition = $row ? $item->getWeeeTaxRowDisposition() : $item->getWeeeTaxDisposition();
            $lines[] = [
                'label' => $both ? $this->__('Incl. Tax') : null,
                'price' => $order->formatPrice($weeeIncluded ? $incl + $weeeInclTax : $incl - $disposition),
                'details' => $this->_weeeDetails($applied, $order, $row ? 'row_amount_incl_tax' : 'amount_incl_tax'),
                'total' => $weeeTotal ? $weee->__('Total incl. tax') . ': ' . $order->formatPrice($incl + $weeeInclTax) : null,
            ];
        }

        return $lines;
    }

    /**
     * Column count from a totals block's label properties ('colspan="4" class="a-right"').
     */
    public function colspan(?string $labelProperties, int $default): int
    {
        return preg_match('/colspan="(\d+)"/', (string) $labelProperties, $m) ? (int) $m[1] : $default;
    }

    /**
     * @return string[] "Title: amount" per applied fixed product tax
     */
    protected function _weeeDetails(array $applied, Mage_Sales_Model_Order $order, string $key): array
    {
        $details = [];
        foreach ($applied as $tax) {
            $details[] = $this->escapeHtml($tax['title']) . ': ' . $order->formatPrice($tax[$key] ?? 0);
        }
        return $details;
    }
}
