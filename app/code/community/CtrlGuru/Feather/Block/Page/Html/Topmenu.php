<?php

declare(strict_types=1);

/**
 * Toppmenyn som träd, så att mallen kan rita en tillgänglig meny i stället för core-html:en.
 */
class CtrlGuru_Feather_Block_Page_Html_Topmenu extends Mage_Page_Block_Html_Topmenu
{
    protected bool $_featherTreeReady = false;

    public function getMenuTree(): Varien_Data_Tree_Node
    {
        if (!$this->_featherTreeReady) {
            // Samma händelse som core skickar i getHtml(); katalogen fyller trädet här.
            Mage::dispatchEvent('page_block_html_topmenu_gethtml_before', [
                'menu' => $this->_menu,
                'block' => $this,
            ]);
            $this->_featherTreeReady = true;
        }
        return $this->_menu;
    }
}
