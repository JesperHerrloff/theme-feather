<?php
/**
 * Creates (or recreates) the product the checkout tests order: a simple product, SKU
 * feather-checkout, without stock management, so repeated test orders never sell it out.
 * Run from the OpenMage root: php path/to/tests/fixtures/checkout-product.php
 */
require getcwd() . '/app/Mage.php';
Mage::app('admin');
Mage::app()->setCurrentStore(Mage_Core_Model_App::ADMIN_STORE_ID);
$sku = 'feather-checkout';
$old = Mage::getModel('catalog/product')->loadByAttribute('sku', $sku);
if ($old) { $old->delete(); }
$product = Mage::getModel('catalog/product');
$product->setTypeId('simple')->setAttributeSetId($product->getDefaultAttributeSetId())->setSku($sku)
    ->setName('Feather checkout test')->setUrlKey('feather-checkout-test')->setPrice(40)->setTaxClassId(2)
    ->setWeight(1)->setStatus(1)->setVisibility(4)->setWebsiteIds([1])
    ->setDescription('Ordered by the checkout tests.')->setShortDescription('Ordered by the checkout tests.')
    ->setStockData(['use_config_manage_stock' => 0, 'manage_stock' => 0, 'is_in_stock' => 1]);
$product->save();
echo $product->getId(), PHP_EOL;
