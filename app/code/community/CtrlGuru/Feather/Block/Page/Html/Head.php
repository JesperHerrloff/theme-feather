<?php

declare(strict_types=1);

/**
 * Head block for Feather.
 *
 * Layout files from core and extensions add JS and css with addJs/addItem/addCss. Those files
 * assume Prototype and are not printed here. Instead the page gets a css bundle and a JS bundle
 * for its page type (setFeatherBundle in the layout), plus js/alpine.js, which all page types share. Other head items (rss, link rel=canonical) and
 * child blocks (Google Analytics, CSP meta) are printed as usual.
 */
class CtrlGuru_Feather_Block_Page_Html_Head extends Mage_Page_Block_Html_Head
{
    protected const ASSET_TYPES = ['js', 'skin_js', 'js_css', 'skin_css'];
    protected const DEFAULT_BUNDLE = 'default';
    /** Left-out files Feather has its own code for, so they aren't logged. */
    protected const REPLACED_ASSETS = ['skin_js:js/bundle.js'];

    protected string $_featherBundle = self::DEFAULT_BUNDLE;

    public function setFeatherBundle($name): self
    {
        $name = preg_replace('/[^a-z0-9_-]/', '', strtolower((string) $name));
        $this->_featherBundle = $name !== '' ? $name : self::DEFAULT_BUNDLE;
        return $this;
    }

    /**
     * As in core, but an empty title (a product without a meta title in the image gallery, for
     * example) becomes the store's default title rather than an empty <title>.
     */
    public function setTitle($title)
    {
        if (trim(strip_tags((string) $title)) === '') {
            $title = $this->getDefaultTitle();
        }
        return parent::setTitle($title);
    }

    public function getFeatherBundle(): string
    {
        return $this->_featherBundle;
    }

    /**
     * As in core, but without the JS and css files from the layout. With Log legacy templates on,
     * the files left out are written to feather.log, since a store's own scripts would otherwise
     * disappear without anyone noticing.
     */
    public function getCssJsHtml()
    {
        $this->_logSkippedAssets();
        $items = $this->_data['items'] ?? [];
        $this->_data['items'] = array_filter(
            $items,
            static fn(array $item): bool => !in_array($item['type'], self::ASSET_TYPES, true),
        );
        try {
            return parent::getCssJsHtml();
        } finally {
            $this->_data['items'] = $items;
        }
    }

    /**
     * Legacy files the layout asked for but that are not printed. Used in developer mode.
     *
     * @return string[]
     */
    public function getSkippedAssets(): array
    {
        $skipped = [];
        foreach ($this->_data['items'] ?? [] as $item) {
            if (in_array($item['type'], self::ASSET_TYPES, true)) {
                $skipped[] = $item['type'] . ':' . $item['name'];
            }
        }
        return $skipped;
    }

    protected function _logSkippedAssets(): void
    {
        if (!Mage::getStoreConfigFlag('feather/general/log_legacy_templates')) {
            return;
        }
        $skipped = array_diff($this->getSkippedAssets(), self::REPLACED_ASSETS);
        if (!$skipped) {
            return;
        }
        $action = Mage::app()->getFrontController()->getAction();
        $page = $action ? $action->getFullActionName() : '';
        foreach ($skipped as $asset) {
            Mage::log(sprintf('left out %s (page %s)', $asset, $page), Zend_Log::NOTICE, 'feather.log');
        }
    }

    /**
     * Child blocks allowed in head (feather/head/children). Layout files also put blocks
     * with legacy JS here, for example optional_zip_countries from directory.xml.
     */
    public function getAllowedChildrenHtml(): string
    {
        $allowed = Mage::getStoreConfig('feather/head/children');
        $html = '';
        foreach (is_array($allowed) ? array_keys($allowed) : [] as $name) {
            $block = $this->getLayout()->getBlock((string) $name);
            if ($block && $block->getParentBlock() === $this) {
                $html .= $block->toHtml();
            }
        }
        return $html;
    }

    public function getFeatherCssUrl(): ?string
    {
        return $this->_bundleUrl('css', 'css');
    }

    public function getFeatherJsUrl(): ?string
    {
        return $this->_bundleUrl('js', 'js');
    }

    /**
     * Alpine, printed after the page type's JS bundle (both deferred, so the bundle registers its
     * components first). Null when the page's JS bundle doesn't use Alpine (feather/head/bundles_without_alpine).
     */
    public function getFeatherAlpineUrl(): ?string
    {
        $bundle = $this->_resolveBundle('js', 'js');
        $without = Mage::getStoreConfig('feather/head/bundles_without_alpine');
        if ($bundle === null || (is_array($without) && array_key_exists($bundle, $without))) {
            return null;
        }
        return $this->_skinFileUrl('js/alpine.js');
    }

    /**
     * Skin URL of the page type's bundle, falling back to default.
     */
    protected function _bundleUrl(string $dir, string $extension): ?string
    {
        $bundle = $this->_resolveBundle($dir, $extension);
        return $bundle === null ? null : $this->_skinFileUrl($dir . '/' . $bundle . '.' . $extension);
    }

    /**
     * The bundle the page gets: the page type's, or default when the page type has none.
     */
    protected function _resolveBundle(string $dir, string $extension): ?string
    {
        foreach (array_unique([$this->_featherBundle, self::DEFAULT_BUNDLE]) as $bundle) {
            if ($this->_skinFilePath($dir . '/' . $bundle . '.' . $extension) !== null) {
                return $bundle;
            }
        }
        return null;
    }

    /**
     * Skin URL with the file's modification time as a version, so browsers can cache it for a long time.
     */
    protected function _skinFileUrl(string $file): ?string
    {
        $path = $this->_skinFilePath($file);
        return $path === null ? null : Mage::getDesign()->getSkinUrl($file) . '?v=' . filemtime($path);
    }

    protected function _skinFilePath(string $file): ?string
    {
        $path = Mage::getDesign()->getFilename($file, ['_type' => 'skin']);
        return $path && is_file($path) ? $path : null;
    }
}
