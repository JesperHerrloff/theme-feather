<?php

declare(strict_types=1);

class CtrlGuru_Feather_Helper_Html extends Mage_Core_Helper_Abstract
{
    protected $_moduleName = 'CtrlGuru_Feather';

    /**
     * Lägger till loading="lazy" och decoding="async" på bilder som saknar loading-attribut.
     * De första $eager bilderna lämnas, eftersom de oftast syns direkt (LCP).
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
     * Unikt id för formulärfält och aria-kopplingar.
     */
    public function uid(string $prefix): string
    {
        static $n = 0;
        return $prefix . '-' . (++$n);
    }
}
