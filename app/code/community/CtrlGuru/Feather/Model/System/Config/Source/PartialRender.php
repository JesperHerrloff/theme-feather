<?php

declare(strict_types=1);

class CtrlGuru_Feather_Model_System_Config_Source_PartialRender
{
    public function toOptionArray(): array
    {
        $helper = Mage::helper('feather');
        return [
            ['value' => CtrlGuru_Feather_Helper_Partial::RENDER_PARTIAL, 'label' => $helper->__('Partials (fastest)')],
            ['value' => CtrlGuru_Feather_Helper_Partial::RENDER_BLOCK, 'label' => $helper->__('Blocks (block events and layout XML, for extensions)')],
        ];
    }
}
