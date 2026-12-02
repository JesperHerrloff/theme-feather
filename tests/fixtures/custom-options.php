<?php
/**
 * Creates (or recreates) the product the tests use for custom options: a simple product, SKU
 * feather-options, with one option of every type. The sample data only has text area, drop-down
 * and date options. Run from the OpenMage root: php path/to/tests/fixtures/custom-options.php
 */
require getcwd() . '/app/Mage.php';
Mage::app('admin');
Mage::app()->setCurrentStore(Mage_Core_Model_App::ADMIN_STORE_ID);
$sku = 'feather-options';
$old = Mage::getModel('catalog/product')->loadByAttribute('sku', $sku);
if ($old) { $old->delete(); }
$v = static fn($title, $price, $type = 'fixed', $sort = 0) => ['title' => $title, 'price' => $price, 'price_type' => $type, 'sku' => '', 'sort_order' => $sort];
$options = [
    ['title' => 'Engraving', 'type' => 'field', 'is_require' => 0, 'price' => 5, 'price_type' => 'fixed', 'max_characters' => 20, 'sort_order' => 1],
    ['title' => 'Gift note', 'type' => 'area', 'is_require' => 0, 'price' => 0, 'price_type' => 'fixed', 'sort_order' => 2],
    ['title' => 'Logo', 'type' => 'file', 'is_require' => 0, 'price' => 10, 'price_type' => 'fixed', 'file_extension' => 'png, jpg', 'image_size_x' => 800, 'image_size_y' => 600, 'sort_order' => 3],
    ['title' => 'Colour', 'type' => 'drop_down', 'is_require' => 1, 'sort_order' => 4, 'values' => [$v('Red', 0), $v('Blue', 2), $v('Gold', 10, 'percent')]],
    ['title' => 'Size', 'type' => 'radio', 'is_require' => 1, 'sort_order' => 5, 'values' => [$v('Small', 0), $v('Large', 4)]],
    ['title' => 'Extras', 'type' => 'checkbox', 'is_require' => 1, 'sort_order' => 6, 'values' => [$v('Box', 3), $v('Ribbon', 1)]],
    ['title' => 'Accessories', 'type' => 'multiple', 'is_require' => 0, 'sort_order' => 7, 'values' => [$v('Strap', 6), $v('Case', 8), $v('Charm', 2)]],
    ['title' => 'Wrapping', 'type' => 'radio', 'is_require' => 0, 'sort_order' => 8, 'values' => [$v('Paper', 1), $v('Fabric', 3)]],
    ['title' => 'Delivery date', 'type' => 'date', 'is_require' => 1, 'price' => 0, 'price_type' => 'fixed', 'sort_order' => 9],
    ['title' => 'Pickup', 'type' => 'date_time', 'is_require' => 0, 'price' => 7, 'price_type' => 'fixed', 'sort_order' => 10],
    ['title' => 'Call time', 'type' => 'time', 'is_require' => 0, 'price' => 0, 'price_type' => 'fixed', 'sort_order' => 11],
];
$product = Mage::getModel('catalog/product');
$product->setTypeId('simple')->setAttributeSetId($product->getDefaultAttributeSetId())->setSku($sku)
    ->setName('Feather options test')->setUrlKey('feather-options-test')->setPrice(50)->setTaxClassId(2)
    ->setWeight(1)->setStatus(1)->setVisibility(4)->setWebsiteIds([1])
    ->setDescription('All custom option types.')->setShortDescription('All custom option types.')
    ->setStockData(['use_config_manage_stock' => 1, 'is_in_stock' => 1, 'qty' => 100])
    ->setHasOptions(1)->setRequiredOptions(1)->setCanSaveCustomOptions(true)->setProductOptions($options);
$product->save();
echo $product->getId(), PHP_EOL;
