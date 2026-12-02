<?php

declare(strict_types=1);

/**
 * CMS-sida där alla bilder utom den första laddas lat. Innehållet skrivs i admin och har sällan
 * loading-attribut, så dolda bildspelsbilder och bilder längre ner hämtas annars direkt.
 * Innehållet läggs i cms-content (src/css/cms.css), som ger typografi och exempeldatans rutnät.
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
