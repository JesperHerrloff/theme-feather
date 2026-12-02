<?php

declare(strict_types=1);

class CtrlGuru_Feather_Model_Observer
{
    /** Mallar från base/default som är kända att fungera utan Prototype. */
    protected const SAFE_BASE_TEMPLATES = [
        'core/formkey.phtml',
        'googleanalytics/ga.phtml',
        'googleanalytics/gtm.phtml',
    ];

    protected ?bool $_logLegacy = null;

    /**
     * Byter till reservtemat innan layouten laddas om Feather saknar mallar för sidan.
     * Körs på controller_action_layout_load_before, när alla handtag är kända men inga
     * layoutfiler, mallar eller skin-filer har slagits upp.
     */
    public function applyFallback(Varien_Event_Observer $observer): void
    {
        $design = Mage::getDesign();
        if ($design->getArea() !== Mage_Core_Model_Design_Package::DEFAULT_AREA) {
            return;
        }

        /** @var CtrlGuru_Feather_Helper_Data $helper */
        $helper = Mage::helper('feather');
        if (!$helper->isFeatherPackage($design)) {
            return;
        }

        /** @var Mage_Core_Model_Layout $layout */
        $layout = $observer->getEvent()->getLayout();
        $update = $layout->getUpdate();
        if ($helper->isSupported($update->getHandles())) {
            return;
        }

        $design->setPackageName($helper->getFallbackPackage())
            ->setTheme($helper->getFallbackTheme());
        // Eget handtag ger egen layoutcache för reservrenderingen.
        $update->addHandle('feather_fallback');
    }

    /**
     * Loggar mallar som hämtas från base/default på Feather-sidor. De är skrivna för
     * Prototype och behöver oftast en egen Feather-mall. Avstängt som standard.
     */
    public function logLegacyTemplate(Varien_Event_Observer $observer): void
    {
        if ($this->_logLegacy === null) {
            $this->_logLegacy = Mage::getStoreConfigFlag('feather/general/log_legacy_templates');
        }
        if (!$this->_logLegacy) {
            return;
        }

        $block = $observer->getEvent()->getBlock();
        if (!$block instanceof Mage_Core_Block_Template || !$block->getTemplate()) {
            return;
        }

        $design = Mage::getDesign();
        if (!Mage::helper('feather')->isFeatherPackage($design)) {
            return;
        }

        $file = $block->getTemplateFile();
        if (str_starts_with($file, 'frontend/base/default/')
            && !in_array($block->getTemplate(), self::SAFE_BASE_TEMPLATES, true)
        ) {
            Mage::log(
                sprintf('%s (block %s, %s)', $file, $block->getNameInLayout(), get_class($block)),
                Zend_Log::NOTICE,
                'feather.log',
            );
        }
    }
}
