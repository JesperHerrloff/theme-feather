<?php
/**
 * Template partials (helper feather/partial): own scope, $this, design fallback, refused paths,
 * template hints and exceptions. Run from the OpenMage root, against a store with Feather:
 *
 *   php path/to/tests/partial.php
 *
 * Writes small templates to app/design/frontend/feather/default/template/feather/_partial-test/
 * and to a theme feather/partial-test, and deletes both again. It stops if either already exists.
 *
 * Exits with code 1 if a test fails.
 */
require getcwd() . '/app/Mage.php';
Mage::app('admin');

$failures = 0;
function check(string $label, bool $ok, string $detail = ''): void
{
    global $failures;
    if (!$ok) {
        $failures++;
    }
    fwrite(STDOUT, ($ok ? '  ok   ' : '  FAIL ') . $label . ($ok || $detail === '' ? '' : " ($detail)") . PHP_EOL);
}

$frontend = Mage::getBaseDir('design') . '/frontend/feather';
$dirs = [
    'default' => "$frontend/default/template/feather/_partial-test",
    'child' => "$frontend/partial-test",
];
foreach ($dirs as $dir) {
    if (file_exists($dir)) {
        fwrite(STDERR, "$dir already exists: not touching it.\n");
        exit(1);
    }
}

$templates = [
    // Lists what the partial can see, and changes a variable that the caller also has.
    "{$dirs['default']}/scope.phtml" => '<?php $outer = "changed"; echo json_encode(["vars" => array_keys(get_defined_vars()), "a" => $a ?? null, "this" => $this::class, "protected" => $this->_beforeToHtml() === $this]);',
    "{$dirs['default']}/override.phtml" => 'default',
    "{$dirs['child']}/template/feather/_partial-test/override.phtml" => 'child',
    "{$dirs['default']}/throws.phtml" => '<?php echo "partial output"; ob_start(); echo "nested"; throw new RuntimeException("from the partial");',
];

$cleanUp = function () use ($dirs): void {
    foreach ($dirs as $dir) {
        if (is_dir($dir)) {
            $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
            foreach ($files as $file) {
                $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
            }
            rmdir($dir);
        }
    }
};
register_shutdown_function($cleanUp);

foreach ($templates as $file => $content) {
    if (!is_dir(dirname($file))) {
        mkdir(dirname($file), 0775, true);
    }
    file_put_contents($file, $content);
}

Mage::app()->setCurrentStore(Mage::app()->getWebsite(true)->getDefaultStore());
$design = Mage::getDesign()->setArea('frontend')->setPackageName('feather')->setTheme('default');
/** @var Mage_Core_Block_Template $block */
$block = Mage::app()->getLayout()->createBlock('core/template');
/** @var CtrlGuru_Feather_Helper_Partial $partial */
$partial = Mage::helper('feather/partial');

echo "Scope\n";
$outer = 'caller';
$seen = json_decode($partial->render($block, 'feather/_partial-test/scope.phtml', ['a' => 'A', 'this' => 'not a block']), true);
check('the partial sees only the variables passed to it', ($seen['vars'] ?? null) === ['a', 'outer'], json_encode($seen['vars'] ?? null));
check('the partial gets the values passed', ($seen['a'] ?? null) === 'A');
check('$this is the block, and a "this" key is ignored', ($seen['this'] ?? null) === Mage_Core_Block_Template::class);
check('the partial can call protected block methods, as a template can', ($seen['protected'] ?? null) === true);
check("the partial doesn't change the caller's variables", $outer === 'caller');

echo "Design fallback\n";
check('a partial comes from the theme', $partial->render($block, 'feather/_partial-test/override.phtml') === 'default');
$design->setTheme('partial-test');
check("a child theme's file overrides the partial", $partial->render($block, 'feather/_partial-test/override.phtml') === 'child');
check('a partial the child theme lacks falls back', str_contains($partial->render($block, 'feather/_partial-test/scope.phtml'), '"vars"'));
$design->setTheme('default');
check('the resolved file is kept per theme', $partial->render($block, 'feather/_partial-test/override.phtml') === 'default');

echo "Refused files\n";
$developerMode = Mage::getIsDeveloperMode();
Mage::setIsDeveloperMode(false);
check('a path with .. renders nothing', $partial->render($block, 'feather/../../../../../../../app/etc/local.xml') === '');
check('a missing file renders nothing', $partial->render($block, 'feather/_partial-test/missing.phtml') === '');
Mage::setIsDeveloperMode(true);
try {
    $partial->render($block, 'feather/_partial-test/missing-too.phtml');
    check('in developer mode, a missing file throws', false);
} catch (Mage_Core_Exception $e) {
    check('in developer mode, a missing file throws', str_contains($e->getMessage(), 'missing-too.phtml'));
}
Mage::setIsDeveloperMode($developerMode);

echo "Exceptions\n";
$level = ob_get_level();
ob_start();
try {
    $partial->render($block, 'feather/_partial-test/throws.phtml');
    $caught = null;
} catch (RuntimeException $e) {
    $caught = $e->getMessage();
}
$printed = ob_get_clean();
check("the partial's exception reaches the caller", $caught === 'from the partial');
check("the partial's output buffers are closed", ob_get_level() === $level);
check('nothing of the failed partial is printed', $printed === '', $printed);

echo "Template hints\n";
$hints = new ReflectionProperty(Mage_Core_Block_Template::class, '_showTemplateHints');
$hints->setValue(null, true);
$html = $partial->render($block, 'feather/_partial-test/override.phtml');
$hints->setValue(null, null);
check('the hint names the partial\'s file', str_contains($html, 'title="frontend/feather/default/template/feather/_partial-test/override.phtml"'), substr($html, 0, 120));
check('the hint wraps the output', str_ends_with($html, "default</div>"));

$cleanUp();
check('the test files are deleted', !file_exists($dirs['default']) && !file_exists($dirs['child']));

echo $failures ? "\n$failures failure(s).\n" : "\nNo failures.\n";
exit($failures ? 1 : 0);
