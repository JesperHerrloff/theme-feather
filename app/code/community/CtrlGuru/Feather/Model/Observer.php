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

        try {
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
        } finally {
            // Once, after any restore and fallback: a forward between two unsupported actions changes nothing.
            $this->_syncTranslations();
        }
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
        $this->_syncTranslations();
    }

    /**
     * Loads the translations again if the design changed after they were loaded. Core's
     * preDispatch() loads them, with the theme's translate.csv, before controller_action_predispatch,
     * so after a switch they would still be the previous theme's.
     */
    protected function _syncTranslations(): void
    {
        $design = Mage::getDesign();
        $translator = Mage::app()->getTranslator();
        if ($translator->getConfig(Mage_Core_Model_Translate::CONFIG_KEY_DESIGN_PACKAGE) === $design->getPackageName()
            && $translator->getConfig(Mage_Core_Model_Translate::CONFIG_KEY_DESIGN_THEME) === $design->getTheme('locale')
        ) {
            return;
        }

        // The translator computes its cache id once and keeps it: without the reset, init() would load
        // the previous theme's translations from the cache. The new id has the new package and theme.
        (function (): void {
            $this->_cacheId = null;
        })->call($translator);
        $translator->init($design->getArea());
    }

    /**
     * Logs templates fetched from base/default on Feather pages. They are written for
     * Prototype and usually need their own Feather template. Off by default.
     */
    public function logLegacyTemplate(Varien_Event_Observer $observer): void
    {
        if (!$this->_isLoggingLegacy()) {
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

    /**
     * Logs <reference name="..."> in the layout that points to a block the Feather page doesn't
     * have, like left, right or after_body_start from other modules. Magento skips them without a
     * word, and they are what a child theme has to move to Feather's containers. Only for whole
     * pages (with a head block), not the partial layouts of AJAX actions. Off with Log legacy templates.
     */
    public function logUnattachedReferences(Varien_Event_Observer $observer): void
    {
        if (!$this->_isLoggingLegacy() || !Mage::helper('feather')->isFeatherPackage(Mage::getDesign())) {
            return;
        }

        /** @var Mage_Core_Model_Layout $layout */
        $layout = $observer->getEvent()->getLayout();
        if (!$layout->getBlock('head')) {
            return;
        }

        $missing = [];
        foreach ($layout->getNode()->xpath('//reference[@name]') ?: [] as $reference) {
            $name = (string) $reference['name'];
            // Removed with <remove>, or empty (does nothing either way).
            if (isset($reference['ignore']) || !$reference->children()->count() || $layout->getBlock($name)) {
                continue;
            }
            $missing[$name] = true;
        }

        $page = strtolower((string) $observer->getEvent()->getAction()?->getFullActionName());
        foreach (array_keys($missing) as $name) {
            Mage::log(sprintf('unattached reference %s (page %s)', $name, $page), Zend_Log::NOTICE, 'feather.log');
        }
    }

    protected function _isLoggingLegacy(): bool
    {
        return $this->_logLegacy ??= Mage::getStoreConfigFlag('feather/general/log_legacy_templates');
    }

    /**
     * Feather's date of birth widget posts day, month and year (or billing[day] ...) instead of the
     * dob field core's widget fills with JS. Joins them into dob in the locale's short date format,
     * which the customer form's date filter expects. Runs before the save actions of registration,
     * account information and the checkout's billing step; does nothing when dob is already posted.
     */
    public function composeDateOfBirth(Varien_Event_Observer $observer): void
    {
        $request = $observer->getEvent()->getControllerAction()->getRequest();
        if (!$request->isPost()) {
            return;
        }

        $billing = $request->getPost('billing');
        if (is_array($billing)) {
            $dob = $this->_dateOfBirth($billing);
            if ($dob !== null) {
                $billing['dob'] = $dob;
                $request->setPost('billing', $billing);
            }
            return;
        }

        $dob = $this->_dateOfBirth($request->getPost());
        if ($dob !== null) {
            $request->setPost('dob', $dob);
        }
    }

    /**
     * Feather's related product checkboxes post related_products[] (core fills the comma-separated
     * related_product field with JS). Joins them into related_product before the cart's add and
     * updateItemOptions actions, which add those products too. Runs on every request of the
     * checkout route; does nothing when related_product is already posted.
     */
    public function composeRelatedProducts(Varien_Event_Observer $observer): void
    {
        $request = $observer->getEvent()->getControllerAction()->getRequest();
        if (!$request->isPost()
            || $request->getControllerName() !== 'cart'
            || !in_array(strtolower((string) $request->getActionName()), ['add', 'updateitemoptions'], true)
            || (string) $request->getPost('related_product', '') !== ''
        ) {
            return;
        }

        $ids = $request->getPost('related_products');
        if (!is_array($ids)) {
            return;
        }
        $ids = array_unique(array_filter(array_map('intval', $ids), static fn(int $id): bool => $id > 0));
        if ($ids) {
            $request->setPost('related_product', implode(',', $ids));
        }
    }

    /**
     * @param array<string, mixed> $data
     * @return string|null The date in the locale's short format, or null to leave the post as it is
     */
    protected function _dateOfBirth(array $data): ?string
    {
        if (!empty($data['dob']) || !isset($data['day'], $data['month'], $data['year'])) {
            return null;
        }
        $day = (int) $data['day'];
        $month = (int) $data['month'];
        $year = (int) $data['year'];
        if (!checkdate($month, $day, $year)) {
            // Empty or impossible: core reports a required date of birth as missing.
            return null;
        }

        $format = Mage::app()->getLocale()->getDateFormatWithLongYear();
        return preg_replace_callback('/d+|M+|y+/', static function (array $m) use ($day, $month, $year): string {
            return match ($m[0][0]) {
                'd' => str_pad((string) $day, strlen($m[0]), '0', STR_PAD_LEFT),
                'M' => str_pad((string) $month, min(2, strlen($m[0])), '0', STR_PAD_LEFT),
                default => (string) $year,
            };
        }, $format);
    }
}
