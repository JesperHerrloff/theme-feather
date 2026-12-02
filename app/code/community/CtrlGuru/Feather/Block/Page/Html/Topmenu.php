<?php

declare(strict_types=1);

/**
 * The top menu as a tree, so the template can draw an accessible menu instead of the core html.
 */
class CtrlGuru_Feather_Block_Page_Html_Topmenu extends Mage_Page_Block_Html_Topmenu
{
    protected bool $_featherTreeReady = false;

    public function getMenuTree(): Varien_Data_Tree_Node
    {
        if (!$this->_featherTreeReady) {
            // Same event core dispatches in getHtml(); the catalog populates the tree here.
            Mage::dispatchEvent('page_block_html_topmenu_gethtml_before', [
                'menu' => $this->_menu,
                'block' => $this,
            ]);
            $this->_featherTreeReady = true;
        }
        return $this->_menu;
    }
}
