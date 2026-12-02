<?php

declare(strict_types=1);

/**
 * Reviews of the current product. On the product page only the newest few are shown (setLimit
 * in layout), with a link to the page that lists them all; that page pages them with a toolbar.
 */
class CtrlGuru_Feather_Block_Review_List extends Mage_Review_Block_Product_View_List
{
    /**
     * @return Mage_Review_Model_Resource_Review_Collection
     */
    #[Override]
    public function getReviewsCollection()
    {
        $collection = parent::getReviewsCollection();
        if ($this->getLimit() && !$collection->isLoaded()) {
            $collection->setPageSize((int) $this->getLimit())->setCurPage(1);
        }
        return $collection;
    }

    /**
     * URL of the page with all reviews of the product.
     */
    public function getAllReviewsUrl(): string
    {
        $product = $this->getProduct();
        return Mage::getUrl('review/product/list', [
            'id' => $product->getId(),
            'category' => $product->getCategoryId(),
        ]);
    }
}
