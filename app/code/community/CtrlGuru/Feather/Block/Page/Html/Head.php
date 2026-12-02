<?php

declare(strict_types=1);

/**
 * Head-block för Feather.
 *
 * Layoutfiler från core och tillägg lägger till JS och css med addJs/addItem/addCss. De filerna
 * förutsätter Prototype och skrivs inte ut här. Sidan får i stället ett css-paket och ett JS-paket
 * för sin sidtyp (setFeatherBundle i layouten). Övriga head-poster (rss, link rel=canonical) och
 * barnblock (Google Analytics, CSP-meta) skrivs ut som vanligt.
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

    public function getFeatherBundle(): string
    {
        return $this->_featherBundle;
    }

    /**
     * Som i core, men utan JS- och css-filer från layouten.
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
     * Legacy-filer som layouten bad om men som inte skrivs ut. Används i utvecklarläge.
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
     * Barnblock som får skrivas ut i head (feather/head/children). Layoutfiler lägger också in
     * block med legacy-JS här, till exempel optional_zip_countries från directory.xml.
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
     * Skin-adress för sidtypens paket, med default som reserv. Filens ändringstid läggs till
     * som version, så att paketen kan cachas länge av webbläsaren.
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
