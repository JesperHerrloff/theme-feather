<?php

declare(strict_types=1);

/**
 * A template partial rendered as a block, when Design > Feather > Render partials as is "Blocks".
 * The helper feather/partial creates one per partial template, named after it (e.g.
 * feather.partial.feather.product.card), and reuses it for every call on the page.
 *
 * What extensions get, compared with the default partial mode:
 *
 * - core_block_abstract_to_html_before and _after for every call. getPartialBlock() is the block the
 *   partial renders for (its $this), getPartialVars() its variables (an observer of _before may
 *   change them with setPartialVars()), getTemplate() the file. _after's transport changes the HTML.
 * - Layout XML: declare a block of this type under the partial's name to change its template
 *   (<action method="setTemplate">), or <remove name="..."/> it.
 * - Block cache, per call: an observer of _before sets cache_key (and cache_lifetime, cache_tags)
 *   for the call. The key must cover everything the HTML depends on, and a cached partial that
 *   contains a form key must swap it. Without a cache_key the block is never cached, since one
 *   block renders different content on every call.
 *
 * The partial's file runs as in partial mode (CtrlGuru_Feather_Helper_Partial::fetch()): $this is
 * the calling block, not this one, so the templates are the same in both modes.
 */
class CtrlGuru_Feather_Block_Partial extends Mage_Core_Block_Template
{
    public function getCacheLifetime()
    {
        return $this->hasData('cache_key') ? parent::getCacheLifetime() : null;
    }

    protected function _toHtml()
    {
        $block = $this->getPartialBlock();
        $template = (string) $this->getTemplate();
        if (!$block instanceof Mage_Core_Block_Template || $template === '') {
            return '';
        }
        /** @var CtrlGuru_Feather_Helper_Partial $helper */
        $helper = Mage::helper('feather/partial');
        return $helper->fetch($block, $template, (array) $this->getPartialVars());
    }
}
