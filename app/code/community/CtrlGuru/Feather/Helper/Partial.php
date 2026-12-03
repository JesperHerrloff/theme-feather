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
 * A partial costs much less than a block (no events, no block cache lookup, no layout), so it suits
 * markup repeated in a loop. Use a block in the layout instead when other modules or layout XML
 * should be able to move, remove or replace the markup.
 */
class CtrlGuru_Feather_Helper_Partial extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    /**
     * @var array<string, string|false> Resolved file per design and template; false when refused
     */
    protected array $_files = [];

    /**
     * @param string $template Path below the theme's template folder, e.g. 'feather/product/card.phtml'
     * @param array<string, mixed> $vars Variables for the partial (a key 'this' is ignored)
     */
    public function render(Mage_Core_Block_Template $block, string $template, array $vars = []): string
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
