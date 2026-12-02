<?php
/**
 * Creates (or recreates) two simple products, SKUs feather-related and feather-crosssell, without
 * stock management, and links them to feather-checkout: feather-related as a related product,
 * feather-crosssell as an up-sell and a cross-sell. Run after checkout-product.php (which recreates
 * feather-checkout without links), from the OpenMage root: php path/to/tests/fixtures/product-links.php
 */
require getcwd() . '/app/Mage.php';
Mage::app('admin');
Mage::app()->setCurrentStore(Mage_Core_Model_App::ADMIN_STORE_ID);

$main = Mage::getModel('catalog/product')->loadByAttribute('sku', 'feather-checkout');
if (!$main) {
    fwrite(STDERR, "feather-checkout is missing: run checkout-product.php first\n");
    exit(1);
}

$create = static function (string $sku, string $name, float $price): int {
    $old = Mage::getModel('catalog/product')->loadByAttribute('sku', $sku);
    if ($old) { $old->delete(); }
    $product = Mage::getModel('catalog/product');
    $product->setTypeId('simple')->setAttributeSetId($product->getDefaultAttributeSetId())->setSku($sku)
        ->setName($name)->setUrlKey($sku . '-test')->setPrice($price)->setTaxClassId(2)
        ->setWeight(1)->setStatus(1)->setVisibility(4)->setWebsiteIds([1])
        ->setDescription('Linked to the checkout test product.')->setShortDescription('Linked to the checkout test product.')
        ->setStockData(['use_config_manage_stock' => 0, 'manage_stock' => 0, 'is_in_stock' => 1]);
    $product->save();
    return (int) $product->getId();
};
$related = $create('feather-related', 'Feather related test', 10);
$crosssell = $create('feather-crosssell', 'Feather cross-sell test', 15);

$main = Mage::getModel('catalog/product')->load($main->getId());
$main->setRelatedLinkData([$related => ['position' => 1]])
    ->setUpSellLinkData([$crosssell => ['position' => 1]])
    ->setCrossSellLinkData([$crosssell => ['position' => 1]])
    ->save();
echo $related, ' ', $crosssell, PHP_EOL;
