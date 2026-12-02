<?php

declare(strict_types=1);

class CtrlGuru_Feather_Helper_Html extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    /**
     * Adds loading="lazy" and decoding="async" to images that have no loading attribute.
     * The first $eager images are left alone, since they are usually visible immediately (LCP).
     */
    public function lazyImages(string $html, int $eager = 1): string
    {
        $count = 0;
        return (string) preg_replace_callback('/<img\b(?![^>]*\bloading=)([^>]*)>/i', static function (array $m) use (&$count, $eager): string {
            if (++$count <= $eager) {
                return $m[0];
            }
            return '<img loading="lazy" decoding="async"' . $m[1] . '>';
        }, $html);
    }

    /**
     * Unique id for form fields and aria associations.
     */
    public function uid(string $prefix): string
    {
        static $n = 0;
        return $prefix . '-' . (++$n);
    }
}
