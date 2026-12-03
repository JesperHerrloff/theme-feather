<?php
/**
 * Theme translations (translate.csv) on pages that fall back. Core loads the translations, with
 * the theme's translate.csv, before controller_action_predispatch, so a page that falls back has
 * to load them again or it gets Feather's. Run from the OpenMage root, against a store with
 * sample data and Feather as its package:
 *
 *   php path/to/tests/translate.php
 *
 * Writes a translate.csv to Feather's and to the fallback theme's locale folder for the first
 * store view's locale, saves rows under feather/supported in core_config_data, requests pages over
 * HTTP and deletes it all again. It stops if such files or rows already exist. Each page is
 * requested twice, so both a cold and a warm translation cache are tested. BASE_URL overrides the
 * store's base URL.
 *
 * Exits with code 1 if a test fails.
 */
require getcwd() . '/app/Mage.php';
Mage::app('admin');

$failures = 0;
function check(string $label, bool $ok): void
{
    global $failures;
    if (!$ok) {
        $failures++;
    }
    fwrite(STDOUT, ($ok ? '  ok   ' : '  FAIL ') . $label . PHP_EOL);
}

$store = Mage::app()->getWebsite(true)->getDefaultStore();
$code = $store->getCode();
$locale = (string) Mage::getStoreConfig('general/locale/code', $store);

/** @var CtrlGuru_Feather_Helper_Data $helper */
$helper = Mage::helper('feather');
$fallback = $helper->getFallbackPackage();
$design = Mage::getBaseDir('design') . '/frontend';

// Both themes' search forms are on every page, with a string of their own each. Each file
// translates both strings, so a page shows which theme's file it was given.
$files = [
    'feather' => ["$design/feather/default/locale/$locale/translate.csv", 'FEATHER-T'],
    $fallback => ["$design/$fallback/{$helper->getFallbackTheme()}/locale/$locale/translate.csv", 'FALLBACK-T'],
];
foreach ($files as [$file]) {
    if (file_exists($file)) {
        fwrite(STDERR, "$file already exists: not touching it.\n");
        exit(1);
    }
}

$db = Mage::getSingleton('core/resource')->getConnection('core_write');
$table = Mage::getSingleton('core/resource')->getTableName('core/config_data');
if ($db->fetchOne("SELECT COUNT(*) FROM $table WHERE path LIKE 'feather/supported/%'")) {
    fwrite(STDERR, "core_config_data already has rows under feather/supported: not touching them.\n");
    exit(1);
}

$cache = Mage::app()->getCacheInstance();
if (!$cache->canUse('translate')) {
    fwrite(STDOUT, "Note: the translate cache is off, so a stale cached translation can't show up here.\n");
}

$base = rtrim(getenv('BASE_URL') ?: $store->getBaseUrl(Mage_Core_Model_Store::URL_TYPE_WEB), '/');
/** The package a page renders with (from its skin URLs) and whose translate.csv it got: feather, fallback, both or none. */
$page = function (string $path) use ($base, $code, $fallback): array {
    $html = (string) @file_get_contents("$base/$path" . (str_contains($path, '?') ? '&' : '?') . "___store=$code");
    $theme = 'none';
    foreach (['feather', $fallback] as $package) {
        if (str_contains($html, "/skin/frontend/$package/")) {
            $theme = $package;
            break;
        }
    }
    $feather = str_contains($html, 'FEATHER-T');
    $other = str_contains($html, 'FALLBACK-T');
    return [$theme, $feather && $other ? 'both' : ($feather ? 'feather' : ($other ? $fallback : 'none'))];
};
/** Requests $path twice (cold, then warm translation cache) and checks theme and translations. */
$expect = function (string $label, string $path, string $package) use ($page): void {
    foreach (['cold', 'warm'] as $run) {
        [$theme, $translations] = $page($path);
        check("$label ($run cache): renders with $package (got $theme), translated by $package's translate.csv (got $translations)",
            $theme === $package && $translations === $package);
    }
};
$save = function (string $path, string $value) use ($store, $cache): void {
    Mage::getConfig()->saveConfig("feather/supported/$path", $value, 'stores', (int) $store->getId());
    $cache->cleanType('config');
};

fwrite(STDOUT, "Theme translations on Feather and fallback pages (store view $code, locale $locale)" . PHP_EOL);

try {
    foreach ($files as [$file, $marker]) {
        if (!is_dir(dirname($file))) {
            mkdir(dirname($file), 0777, true);
        }
        file_put_contents($file, "\"Search the store\",\"$marker\"\n\"Search entire store here...\",\"$marker\"\n");
    }
    $cache->cleanType('translate');
    $cmsPage = 'about-magento-demo-store';
    $product = 'catalog/product/view/id/337';

    $expect('CMS page', $cmsPage, 'feather');

    // Turning the page off makes its action unsupported: the switch happens in applyActionFallback().
    $save('page_handles/cms_page_view', '0');
    $expect('cms_page_view = 0: CMS page', $cmsPage, $fallback);
    $expect('... the home page keeps Feather', '', 'feather');

    // The product page's action stays supported: only applyFallback() switches, after the layout handles are known.
    $save('product_types/simple', '0');
    $expect('product_types/simple = 0: simple product', $product, $fallback);
    $expect('... the configurable product keeps Feather', 'catalog/product/view/id/402', 'feather');
} finally {
    $db->delete($table, ['path LIKE ?' => 'feather/supported/%']);
    foreach ($files as [$file]) {
        @unlink($file);
        // Removes the locale folders the test made, and leaves any that have other files.
        foreach ([dirname($file), dirname($file, 2)] as $dir) {
            if (is_dir($dir) && count(scandir($dir)) === 2) {
                rmdir($dir);
            }
        }
    }
    $cache->cleanType('config');
    $cache->cleanType('translate');
}

fwrite(STDOUT, PHP_EOL . ($failures ? "$failures failures." : 'No failures.') . PHP_EOL);
exit($failures ? 1 : 0);
