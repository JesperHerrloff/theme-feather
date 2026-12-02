<?php

declare(strict_types=1);

/**
 * Head block for Feather.
 *
 * Layout files from core and extensions add JS and css with addJs/addItem/addCss. Those files
 * assume Prototype and are not printed here. Instead the page gets a css bundle and a JS bundle
 * for its page type (setFeatherBundle in the layout). Other head items (rss, link rel=canonical) and
 * child blocks (Google Analytics, CSP meta) are printed as usual.
 */
class CtrlGuru_Feather_Block_Page_Html_Head extends Mage_Page_Block_Html_Head
{
    protected const ASSET_TYPES = ['js', 'skin_js', 'js_css', 'skin_css'];
    protected const DEFAULT_BUNDLE = 'default';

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
     * As in core, but without the JS and css files from the layout.
     */
    public function getCssJsHtml()
    {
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
     * Skin URL of the page type's bundle, falling back to default. The file's modification time is added
     * as a version, so browsers can cache the bundles for a long time.
     */
    protected function _bundleUrl(string $dir, string $extension): ?string
    {
        $design = Mage::getDesign();
        foreach (array_unique([$this->_featherBundle, self::DEFAULT_BUNDLE]) as $bundle) {
            $file = $dir . '/' . $bundle . '.' . $extension;
            $path = $design->getFilename($file, ['_type' => 'skin']);
            if ($path && is_file($path)) {
                return $design->getSkinUrl($file) . '?v=' . filemtime($path);
            }
        }
        return null;
    }
}
