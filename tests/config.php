<?php
/**
 * Turning page types and other entries under feather/supported off, and the after_body_start container.
 * Run from the OpenMage root, against a store with sample data and Feather as its package:
 *
 *   php path/to/tests/config.php            the helper's decisions with config set in memory, the
 *                                           after_body_start container, and pages over HTTP
 *   php path/to/tests/config.php --no-http  without the HTTP part
 *
 * The HTTP part saves rows under feather/supported in core_config_data for the first two store
 * views of the default website, requests pages with ___store and deletes the rows again. It stops
 * if such rows already exist. BASE_URL overrides the store's base URL.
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
    // Straight to STDOUT, not echo: output would stop the session the rendered blocks start.
    fwrite(STDOUT, ($ok ? '  ok   ' : '  FAIL ') . $label . PHP_EOL);
}

$stores = array_values(array_filter(
    Mage::app()->getWebsite(true)->getStores(),
    static fn(Mage_Core_Model_Store $s): bool => (bool) $s->getIsActive(),
));
if (count($stores) < 2) {
    fwrite(STDERR, "Needs two active store views on the default website.\n");
    exit(1);
}
[$a, $b] = [$stores[0]->getCode(), $stores[1]->getCode()];

/** @var CtrlGuru_Feather_Helper_Data $helper */
$helper = Mage::helper('feather');
$config = Mage::getConfig();

/** Empties the store's cache of config values (resetConfig() would reload the config and lose the test's values). */
function clearStoreCache(string $store): void
{
    $cache = new ReflectionProperty(Mage_Core_Model_Store::class, '_configCache');
    $cache->setValue(Mage::app()->getStore($store), []);
}

/**
 * Runs $test with $full (a config path such as google/gtm/active) set to $value in store $store's
 * config (in memory), then puts the old value back. Writes to the store's section node, which
 * getNode() reads from.
 */
function withConfig(string $store, string $full, string $value, callable $test): void
{
    $section = Mage::getConfig()->getNode("stores/$store");
    $old = $section->descend($full);
    $old = $old === false ? null : (string) $old;
    $section->setNode($full, $value);
    clearStoreCache($store);
    try {
        $test();
    } finally {
        if ($old === null) {
            $parent = $section->descend(dirname($full));
            unset($parent->{basename($full)});
        } else {
            $section->setNode($full, $old);
        }
        clearStoreCache($store);
    }
}

/** withConfig() for an entry under feather/supported. */
function withValue(string $store, string $path, string $value, callable $test): void
{
    withConfig($store, "feather/supported/$path", $value, $test);
}

function inStore(string $store, callable $test)
{
    $previous = Mage::app()->getStore()->getCode();
    Mage::app()->setCurrentStore($store);
    try {
        return $test();
    } finally {
        Mage::app()->setCurrentStore($previous);
    }
}

fwrite(STDOUT, "Helper, config in memory (store views $a and $b)" . PHP_EOL);

$cms = fn(string $store): bool => inStore($store, fn() => $helper->isActionSupported('cms_page_view'));
check('cms_page_view is on by default', $cms($a) && $cms($b));
foreach (['0' => false, ' 0 ' => false, '' => true, '1' => true] as $value => $expected) {
    withValue($a, 'page_handles/cms_page_view', (string) $value, function () use ($a, $cms, $expected, $value) {
        check(sprintf('page_handles/cms_page_view = "%s" is %s (predispatch)', $value, $expected ? 'on' : 'off'), $cms($a) === $expected);
        $handles = inStore($a, fn() => Mage::helper('feather')->isSupported(['default', 'cms_page', 'cms_page_view']));
        check(sprintf('page_handles/cms_page_view = "%s" is %s (layout handles)', $value, $expected ? 'on' : 'off'), $handles === $expected);
    });
}
withValue($a, 'page_handles/cms_page_view', '0', function () use ($a, $b, $cms) {
    check("off in $a, still on in $b", !$cms($a) && $cms($b));
});
withValue($a, 'page_handles/feather_test_page', '1', function () use ($a, $helper) {
    check('a new entry set to 1 is on', inStore($a, fn() => $helper->isActionSupported('feather_test_page')));
});

$checkout = inStore($a, fn() => $helper->isCheckoutSupported());
check('checkout is supported with the active payment methods (precondition)', $checkout);
$step = fn(string $action): bool => inStore($a, fn() => Mage::helper('feather')->isActionSupported($action));
withValue($a, 'actions/checkout_onepage_savebilling', '0', function () use ($step) {
    check('actions/checkout_onepage_savebilling = "0" is off', !$step('checkout_onepage_savebilling'));
    check('... and the other steps stay on', $step('checkout_onepage_saveshipping'));
});
withValue($a, 'page_handles/checkout_onepage_index', '0', function () use ($step) {
    check('page_handles/checkout_onepage_index = "0" turns off the checkout page', !$step('checkout_onepage_index'));
    check('... and its steps (actions)', !$step('checkout_onepage_savebilling') && !$step('checkout_onepage_progress'));
    check('... and its review', !$step('checkout_onepage_review'));
    check('... but not the success page', $step('checkout_onepage_success'));
});

$active = inStore($a, fn() => array_keys(Mage::getSingleton('payment/config')->getActiveMethods(Mage::app()->getStore())));
$method = (string) reset($active);
withValue($a, "payment_methods/$method", '0', function () use ($a, $helper, $method) {
    check("payment_methods/$method = \"0\" sends the checkout to the fallback", !inStore($a, fn() => $helper->isCheckoutSupported()));
});

$simple = Mage::getModel('catalog/product')->setTypeId('simple');
$configurable = Mage::getModel('catalog/product')->setTypeId('configurable');
// isProductSupported counts custom options; the products above are new and have none.
$product = fn(string $store, Mage_Catalog_Model_Product $p): bool => inStore($store, fn() => Mage::helper('feather')->isProductSupported($p));
withValue($a, 'product_types/simple', '0', function () use ($a, $b, $product, $simple, $configurable) {
    check('product_types/simple = "0" is off', !$product($a, $simple));
    check('... the other types stay on', $product($a, $configurable));
    check("... and simple is still on in $b", $product($b, $simple));
});
withValue($a, 'product_types/simple', '', function () use ($a, $product, $simple) {
    check('product_types/simple = "" is on', $product($a, $simple));
});

fwrite(STDOUT, PHP_EOL . 'after_body_start' . PHP_EOL);

/** Renders the root block of a Feather page with $handles and a marker in feather.after_body_start. */
function renderWithMarker(string $store, array $handles): string
{
    return inStore($store, function () use ($handles): string {
        Mage::getDesign()->setArea('frontend')->setStore(Mage::app()->getStore())->setPackageName('feather')->setTheme('default');
        $layout = Mage::getModel('core/layout');
        $layout->setArea('frontend');
        $update = $layout->getUpdate();
        $update->setCacheId('FEATHER_TEST_' . implode('_', $handles));
        foreach ($handles as $handle) {
            $update->addHandle($handle);
        }
        $update->load();
        $layout->generateXml()->generateBlocks();
        $container = $layout->getBlock('feather.after_body_start');
        if (!$container) {
            return '';
        }
        $container->append($layout->createBlock('core/text', 'feather.test.marker')->setText('<!--feather-test-marker-->'));
        $html = $layout->getBlock('root')->toHtml();
        Mage::app()->getCacheInstance()->remove($update->getCacheId());
        return $html;
    });
}

$html = renderWithMarker($a, ['default', 'cms_page']);
check('the block feather.after_body_start exists, as after_body_start in root', $html !== '' && str_contains($html, 'feather-test-marker'));
check('it is printed right after <body>', (bool) preg_match('/<body[^>]*>\s*<!--feather-test-marker-->/', $html));
$skip = strpos($html, 'class="skip-link"');
check('the skip link follows it', $skip !== false && $skip > strpos($html, 'feather-test-marker'));
$html = renderWithMarker($a, ['default', 'page_empty']);
check('it is printed on page_empty too', (bool) preg_match('/<body[^>]*>\s*<!--feather-test-marker-->/', $html));

fwrite(STDOUT, PHP_EOL . 'Google Tag Manager' . PHP_EOL);

$noscript = '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=';
withConfig($a, 'google/gtm/active', '0', function () use ($a) {
    $html = renderWithMarker($a, ['default', 'cms_page']);
    check('GTM off: no GTM script or noscript', !str_contains($html, 'googletagmanager.com'));
});
withConfig($a, 'google/gtm/active', '1', function () use ($a, $noscript) {
    withConfig($a, 'google/gtm/container_id', 'GTM-TEST1', function () use ($a, $noscript) {
        foreach (['cms_page' => '', 'page_empty' => ' (page_empty)'] as $handle => $label) {
            $html = renderWithMarker($a, ['default', $handle]);
            $head = (string) strstr((string) strstr($html, '<head>'), '</head>', true);
            check("GTM on: the script is in head$label", str_contains($head, "'dataLayer',\"GTM-TEST1\")"));
            check("GTM on: head has no noscript$label", !str_contains($head, '<noscript'));
            check("GTM on: the noscript iframe comes right after <body>$label", (bool) preg_match(
                '#<body[^>]*>\s*' . preg_quote($noscript, '#') . 'GTM-TEST1" height="0" width="0" hidden></iframe></noscript>#',
                $html,
            ));
        }
        $html = renderWithMarker($a, ['default', 'cms_page']);
        $skip = strpos($html, 'class="skip-link"');
        check('GTM on: the skip link comes after the noscript', $skip !== false && $skip > strpos($html, '<noscript'));
    });
});

if (in_array('--no-http', $argv, true)) {
    fwrite(STDOUT, PHP_EOL . ($failures ? "$failures failures." : 'No failures.') . PHP_EOL);
    exit($failures ? 1 : 0);
}

fwrite(STDOUT, PHP_EOL . "Pages over HTTP, with core_config_data (store views $a and $b)" . PHP_EOL);

$db = Mage::getSingleton('core/resource')->getConnection('core_write');
$table = Mage::getSingleton('core/resource')->getTableName('core/config_data');
if ($db->fetchOne("SELECT COUNT(*) FROM $table WHERE path LIKE 'feather/supported/%'")) {
    fwrite(STDERR, "core_config_data already has rows under feather/supported: not touching them.\n");
    exit(1);
}

$base = rtrim(getenv('BASE_URL') ?: Mage::app()->getStore($a)->getBaseUrl(Mage_Core_Model_Store::URL_TYPE_WEB), '/');
$fallback = $helper->getFallbackPackage();
/** The package a page renders with, from its skin URLs: feather, the fallback package, or none. */
$theme = function (string $path, string $store) use ($base, $fallback): string {
    $html = (string) @file_get_contents("$base/$path" . (str_contains($path, '?') ? '&' : '?') . "___store=$store");
    foreach (['feather', $fallback] as $package) {
        if (str_contains($html, "/skin/frontend/$package/")) {
            return $package;
        }
    }
    return 'none';
};
$save = function (array $rows): void {
    foreach ($rows as [$path, $value, $scope, $scopeId]) {
        Mage::getConfig()->saveConfig("feather/supported/$path", $value, $scope, $scopeId);
    }
    Mage::app()->getCacheInstance()->cleanType('config');
};
$idA = (int) Mage::app()->getStore($a)->getId();
$idB = (int) Mage::app()->getStore($b)->getId();
$website = (int) Mage::app()->getStore($a)->getWebsiteId();
$cmsPage = 'about-magento-demo-store';

try {
    check("CMS page renders with Feather in $a and $b before", $theme($cmsPage, $a) === 'feather' && $theme($cmsPage, $b) === 'feather');

    // The layout cache is warm for both store views now: a stale entry would show up below.
    $save([['page_handles/cms_page_view', '0', 'stores', $idA]]);
    check("cms_page_view = 0 in $a: CMS page falls back there", $theme($cmsPage, $a) === $fallback);
    check("... and keeps Feather in $b", $theme($cmsPage, $b) === 'feather');
    check("... the home page (cms_index_index) keeps Feather in $a", $theme('', $a) === 'feather');
    check("... again in $a after $b (no mixing in the layout cache)", $theme($cmsPage, $a) === $fallback);

    $save([['page_handles/cms_page_view', '0', 'websites', $website], ['page_handles/cms_page_view', '1', 'stores', $idB]]);
    $db->delete($table, ['path = ?' => 'feather/supported/page_handles/cms_page_view', 'scope = ?' => 'stores', 'scope_id = ?' => $idA]);
    Mage::app()->getCacheInstance()->cleanType('config');
    check("cms_page_view = 0 for the website and 1 in $b: falls back in $a", $theme($cmsPage, $a) === $fallback);
    check("... and Feather in $b", $theme($cmsPage, $b) === 'feather');

    // Product type: the action is supported, so only the layout check (applyFallback) can catch it.
    $save([['product_types/simple', '0', 'stores', $idA]]);
    check("product_types/simple = 0 in $a: simple product falls back there", $theme('catalog/product/view/id/337', $a) === $fallback);
    check("... keeps Feather in $b", $theme('catalog/product/view/id/337', $b) === 'feather');
    check("... and the configurable product keeps Feather in $a", $theme('catalog/product/view/id/402', $a) === 'feather');
} finally {
    $db->delete($table, ['path LIKE ?' => 'feather/supported/%']);
    Mage::app()->getCacheInstance()->cleanType('config');
}
check('after cleaning up, the CMS page renders with Feather again', $theme($cmsPage, $a) === 'feather' && $theme($cmsPage, $b) === 'feather');

fwrite(STDOUT, PHP_EOL . ($failures ? "$failures failures." : 'No failures.') . PHP_EOL);
exit($failures ? 1 : 0);
