<?php

declare(strict_types=1);

/**
 * Renders a template partial for a block: a piece of markup shared by several templates, such as
 * the product card or the head of an item table.
 *
 *     $partial = $this->helper('feather/partial');
 *     echo $partial->render($this, 'feather/product/card.phtml', ['product' => $product, 'position' => $i]);
 *
 * The partial runs with $this bound to the given block, as if it were that block's template, but in
 * a scope of its own: it sees only the variables passed in $vars and can't change the caller's. The
 * file is found with the design fallback, so a child theme overrides a partial by putting a file at
 * the same path. Template path hints show the partial's own file. Like
 * Mage_Core_Block_Template::fetchView(), it refuses files outside app/design.
 *
 * Design > Feather > Render partials as chooses how:
 *
 * - partial (default): the file is included directly. No events, no layout, no block cache: the
 *   cheapest way, for markup repeated in a loop.
 * - block: each partial is rendered through a block of type feather/partial named after the
 *   template (getBlockName(): feather/product/card.phtml is feather.partial.feather.product.card),
 *   so extensions get core's block events and layout XML can reach it. See
 *   CtrlGuru_Feather_Block_Partial. The HTML is the same; it costs some µs more per partial.
 */
class CtrlGuru_Feather_Helper_Partial extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    /**
     * @var array<string, string|false> Resolved file per design and template; false when refused
     */
    protected array $_files = [];

    public const XML_PATH_RENDER = 'feather/general/partial_render';
    public const RENDER_PARTIAL = 'partial';
    public const RENDER_BLOCK = 'block';
    public const BLOCK_NAME_PREFIX = 'feather.partial.';

    /**
     * @var array<int, array<string, bool>> Per layout: whether its XML removes a partial's block
     */
    protected array $_removed = [];

    /**
     * Renders a partial in the way the store's configuration chooses (see the class comment).
     *
     * @param string $template Path below the theme's template folder, e.g. 'feather/product/card.phtml'
     * @param array<string, mixed> $vars Variables for the partial (a key 'this' is ignored)
     */
    public function render(Mage_Core_Block_Template $block, string $template, array $vars = []): string
    {
        return $this->isBlockMode()
            ? $this->_renderBlock($block, $template, $vars)
            : $this->fetch($block, $template, $vars);
    }

    public function isBlockMode(): bool
    {
        return Mage::getStoreConfig(self::XML_PATH_RENDER) === self::RENDER_BLOCK;
    }

    /**
     * Name of the block a partial is rendered through in block mode.
     */
    public function getBlockName(string $template): string
    {
        return self::BLOCK_NAME_PREFIX . str_replace('/', '.', (string) preg_replace('/\.phtml$/', '', $template));
    }

    /**
     * Includes the partial's file for the block, in a scope of its own. Both modes end here.
     *
     * @param array<string, mixed> $vars
     */
    public function fetch(Mage_Core_Block_Template $block, string $template, array $vars = []): string
    {
        $relative = $this->_resolve($template, $block->getArea());
        if ($relative === false) {
            return '';
        }

        $hints = Mage::app()->getStore()->isAdmin() ? $block->getShowTemplateHintsAdmin() : $block->getShowTemplateHints();

        Varien_Profiler::start($relative);
        $level = ob_get_level();
        ob_start();
        try {
            if ($hints) {
                echo $this->_hintStart($block, $relative);
            }
            // Same class scope as fetchView(). func_get_arg() keeps the partial's scope free of helper
            // variables, and EXTR_SKIP keeps $this.
            Closure::bind(function (): void {
                extract(func_get_arg(1), EXTR_SKIP);
                include func_get_arg(0);
            }, $block, Mage_Core_Block_Template::class)(Mage::getBaseDir('design') . DS . $relative, $vars);
            if ($hints) {
                echo '</div>';
            }
            return (string) ob_get_clean();
        } finally {
            // An exception leaves the partial's buffer (and any it opened) to be dropped here; the
            // enclosing fetchView() handles the exception as it would for its own template.
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
            Varien_Profiler::stop($relative);
        }
    }

    /**
     * Block mode: a block declared in the layout under the partial's name is used as it is (its
     * template, or any other change layout XML made). Otherwise one is created and reused for every
     * call on the page. <remove name="..."/> in the layout leaves the partial out.
     *
     * @param array<string, mixed> $vars
     */
    protected function _renderBlock(Mage_Core_Block_Template $block, string $template, array $vars): string
    {
        $layout = $block->getLayout() ?: Mage::app()->getLayout();
        $name = $this->getBlockName($template);
        $partial = $layout->getBlock($name);
        if (!$partial) {
            if ($this->_isRemoved($layout, $name)) {
                return '';
            }
            $partial = $layout->createBlock('feather/partial', $name)->setTemplate($template);
        }
        if (!$partial instanceof CtrlGuru_Feather_Block_Partial) {
            // A block of another type under this name replaces the partial: it gets the variables as
            // a template's, but $this is that block.
            return $partial instanceof Mage_Core_Block_Template ? $partial->assign($vars)->toHtml() : $partial->toHtml();
        }
        // The cache key belongs to one call: an observer sets it again for each (see the block).
        return $partial->unsetData('cache_key')->setPartialBlock($block)->setPartialVars($vars)->toHtml();
    }

    protected function _isRemoved(Mage_Core_Model_Layout $layout, string $name): bool
    {
        $id = spl_object_id($layout);
        if (!isset($this->_removed[$id][$name])) {
            $xml = $layout->getNode();
            $this->_removed[$id][$name] = $xml instanceof SimpleXMLElement
                && (bool) $xml->xpath('//remove[@name="' . $name . '"]');
        }
        return $this->_removed[$id][$name];
    }

    /**
     * The template's path relative to app/design (as fetchView() gets it), or false when the file
     * is missing or outside app/design.
     */
    protected function _resolve(string $template, ?string $area): string|false
    {
        $design = Mage::getDesign();
        $params = ['_relative' => true];
        if ($area) {
            $params['_area'] = $area;
        }
        $key = implode('|', [$area, $design->getPackageName(), $design->getTheme('template'), $template]);
        if (isset($this->_files[$key])) {
            return $this->_files[$key];
        }

        // Core's getFilename() throws on '..' itself, so it is checked first.
        $relative = str_contains($template, '..') ? '' : $design->getTemplateFilename($template, $params);
        $real = $relative === '' ? false : realpath(Mage::getBaseDir('design') . DS . $relative);
        if ($real === false || !str_starts_with($real, realpath(Mage::getBaseDir('design')) . DS)) {
            $message = sprintf('Not valid template partial: %s (%s)', $template, $relative);
            if (Mage::getIsDeveloperMode()) {
                Mage::throwException($message);
            }
            Mage::log($message, Zend_Log::CRIT, null, true);
            $relative = false;
        }

        return $this->_files[$key] = $relative;
    }

    /**
     * Opening markup of the template path hint, as core prints it for block templates.
     */
    protected function _hintStart(Mage_Core_Block_Template $block, string $relative): string
    {
        // Core's colour for the block's cache status (private, and not in every OpenMage 20.x).
        $color = method_exists(Mage_Core_Block_Template::class, '_getCacheHintStatusColor')
            ? Closure::bind(fn(): string => $this->_getCacheHintStatusColor(), $block, Mage_Core_Block_Template::class)()
            : 'red';
        $file = htmlspecialchars($relative, ENT_QUOTES);
        return <<<HTML
<div style="position:relative; border:1px dotted {$color}; margin:6px 2px; padding:18px 2px 2px 2px; zoom:1;">
<div style="position:absolute; left:0; top:0; padding:2px 5px; background:{$color}; color:white; font:normal 11px Arial;
text-align:left !important; z-index:998;text-transform: none;" onmouseover="this.style.zIndex='999'"
onmouseout="this.style.zIndex='998'" title="{$file}">{$file}</div>
HTML;
    }
}
