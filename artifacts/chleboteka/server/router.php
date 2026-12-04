<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$path = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
if (str_starts_with($path, '/cms-api')) {
    require __DIR__ . '/api.php';
    return true;
}

if ($path === '/robots.txt') {
    $_GET['type'] = 'robots';
    require __DIR__ . '/seo-endpoint.php';
    return true;
}

if ($path === '/sitemap.xml') {
    $_GET['type'] = 'sitemap';
    require __DIR__ . '/seo-endpoint.php';
    return true;
}

$documentRoot = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? (projectRoot() . '/dist/public')));
$requestedFile = $documentRoot === false ? false : realpath($documentRoot . $path);
if ($documentRoot !== false && $requestedFile !== false &&
    str_starts_with($requestedFile, $documentRoot . DIRECTORY_SEPARATOR) &&
    is_file($requestedFile) &&
    basename($requestedFile) !== 'index.html') {
    return false;
}

$_GET['type'] = 'html';
require __DIR__ . '/seo-endpoint.php';
return true;
