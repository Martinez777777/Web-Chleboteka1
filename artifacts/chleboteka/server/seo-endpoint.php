<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/seo.php';

$origin = seoRequestOrigin();
$type = (string) ($_GET['type'] ?? 'html');
$requestPath = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');

$content = defaultSiteContent();
$lastmod = gmdate('Y-m-d');

try {
    $pdo = database();
    $content = readSiteContent($pdo);
    $row = $pdo->query('SELECT updated_at FROM site_content WHERE id = 1')->fetch();
    if ($row && !empty($row['updated_at'])) {
        $lastmod = substr((string) $row['updated_at'], 0, 10);
    }
} catch (Throwable) {
    // Before config.php is configured, fall back cleanly to defaultSiteContent().
}

if ($type === 'robots') {
    header('Content-Type: text/plain; charset=utf-8');
    echo seoRenderRobotsTxt($origin);
    exit;
}

if ($type === 'sitemap') {
    header('Content-Type: application/xml; charset=utf-8');
    echo seoRenderSitemapXml($origin, $lastmod);
    exit;
}

$rootIndex = projectRoot() . '/index.html';
$distIndex = projectRoot() . '/dist/public/index.html';
$indexFile = is_file($rootIndex) ? $rootIndex : $distIndex;

if (!is_file($indexFile)) {
    http_response_code(404);
    exit;
}

$html = (string) file_get_contents($indexFile);
header('Content-Type: text/html; charset=utf-8');
echo seoInjectHtml($html, $content, $origin, $requestPath);
