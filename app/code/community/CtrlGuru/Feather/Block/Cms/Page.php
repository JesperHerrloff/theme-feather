<?php

declare(strict_types=1);

/**
 * CMS page where all images except the first are lazy-loaded. Content is written in admin and rarely has
 * loading attributes, so slideshow images that are not shown and images further down would otherwise load immediately.
 * Content goes in cms-content (src/css/cms.css), which provides typography and the sample data's grid.
 */
class CtrlGuru_Feather_Block_Cms_Page extends Mage_Cms_Block_Page
{
    protected function _toHtml()
    {
        $html = Mage::helper('feather/html')->lazyImages(parent::_toHtml());
        return $html === '' ? '' : '<div class="cms-content">' . $html . '</div>';
    }

    public function contentHasH1(): bool
    {
        return stripos((string) $this->getPage()->getContent(), '<h1') !== false;
    }
}
