<?php

declare(strict_types=1);

class CtrlGuru_Feather_Model_Observer
{
    /** Templates from base/default known to work without Prototype. */
    protected const SAFE_BASE_TEMPLATES = [
        'core/formkey.phtml',
        'googleanalytics/ga.phtml',
        'googleanalytics/gtm.phtml',
    ];

    /** Email templates are rendered in the frontend design but are not pages: they need no Feather version. */
    protected const EMAIL_TEMPLATE_PREFIX = 'email/';

    protected ?bool $_logLegacy = null;

    /** Package and per-type themes before the fallback, restored if the request is forwarded. */
    protected ?array $_original = null;

    protected bool $_fellBack = false;

    /**
     * Falls back for every controller action Feather does not support, before the action runs.
     * Actions that render without loadLayout() (the onepage checkout steps load
     * checkout_onepage_* handles directly) never reach applyFallback(), so this is the only
     * place that covers them. Runs again for each _forward(), so a forward from an unsupported
     * action to a supported one (for example to cms_index_noroute) gets Feather back.
     */
    public function applyActionFallback(Varien_Event_Observer $observer): void
    {
        $design = Mage::getDesign();
        if ($design->getArea() !== Mage_Core_Model_Design_Package::DEFAULT_AREA) {
            return;
        }

        if ($this->_fellBack) {
            $design->setPackageName($this->_original['package']);
            foreach ($this->_original['themes'] as $type => $theme) {
                $design->setTheme($type, $theme);
            }
            $this->_fellBack = false;
        }

        /** @var CtrlGuru_Feather_Helper_Data $helper */
        $helper = Mage::helper('feather');
        if (!$helper->isFeatherPackage($design)) {
            return;
        }

        /** @var Mage_Core_Controller_Varien_Action $action */
        $action = $observer->getEvent()->getControllerAction();
        if ($helper->isActionSupported(strtolower($action->getFullActionName()))) {
            return;
        }

        $themes = [];
        foreach (['layout', 'template', 'skin', 'locale'] as $type) {
            $themes[$type] = $design->getTheme($type);
        }
        $this->_original = ['package' => $design->getPackageName(), 'themes' => $themes];
        $this->_fellBack = true;
        $design->setPackageName($helper->getFallbackPackage())
            ->setTheme($helper->getFallbackTheme());
    }

    /**
     * Second check, when all handles are known but no layout file, template or skin file has
     * been looked up: product type, custom options and registration fields are only known here.
     */
    public function applyFallback(Varien_Event_Observer $observer): void
    {
        /** @var Mage_Core_Model_Layout $layout */
        $layout = $observer->getEvent()->getLayout();
        $update = $layout->getUpdate();

        // The layout cache key is store + handles, without the package: the fallback needs its own handle.
        if ($this->_fellBack) {
            $update->addHandle('feather_fallback');
            return;
        }

        $design = Mage::getDesign();
        if ($design->getArea() !== Mage_Core_Model_Design_Package::DEFAULT_AREA) {
            return;
        }

        /** @var CtrlGuru_Feather_Helper_Data $helper */
        $helper = Mage::helper('feather');
        if (!$helper->isFeatherPackage($design) || $helper->isSupported($update->getHandles())) {
            return;
        }

        $design->setPackageName($helper->getFallbackPackage())
            ->setTheme($helper->getFallbackTheme());
        $update->addHandle('feather_fallback');
    }

    /**
     * Logs templates fetched from base/default on Feather pages. They are written for
     * Prototype and usually need their own Feather template. Off by default.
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
            && !str_starts_with($block->getTemplate(), self::EMAIL_TEMPLATE_PREFIX)
        ) {
            Mage::log(
                sprintf('%s (block %s, %s)', $file, $block->getNameInLayout(), get_class($block)),
                Zend_Log::NOTICE,
                'feather.log',
            );
        }
    }
}
