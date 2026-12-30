<?php
declare(strict_types=1);

require_once __DIR__ . '/content.php';

function seoRequestOrigin(): string
{
    $forwardedProto = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '';
    if (is_string($forwardedProto) && $forwardedProto !== '') {
        $proto = trim(explode(',', $forwardedProto)[0]);
    } else {
        $https = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== '' && $_SERVER['HTTPS'] !== 'off';
        $proto = $https ? 'https' : 'http';
    }
    $forwardedHost = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? '';
    $host = is_string($forwardedHost) && $forwardedHost !== ''
        ? trim(explode(',', $forwardedHost)[0])
        : (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
    return $proto . '://' . $host;
}

function seoResolveUrl(string $urlOrPath, string $origin): string
{
    $trimmed = trim($urlOrPath);
    if ($trimmed === '') {
        return '';
    }
    if (preg_match('/^https?:\/\//i', $trimmed) === 1) {
        return $trimmed;
    }
    $cleanOrigin = rtrim($origin, '/');
    if ($cleanOrigin === '') {
        return $trimmed;
    }
    return str_starts_with($trimmed, '/') ? ($cleanOrigin . $trimmed) : ($cleanOrigin . '/' . $trimmed);
}

function seoParseOpeningHours(array $openingHours): array
{
    $dayMap = [
        'Pondelok' => 'https://schema.org/Monday',
        'Utorok' => 'https://schema.org/Tuesday',
        'Streda' => 'https://schema.org/Wednesday',
        'Štvrtok' => 'https://schema.org/Thursday',
        'Piatok' => 'https://schema.org/Friday',
        'Sobota' => 'https://schema.org/Saturday',
        'Nedeľa' => 'https://schema.org/Sunday',
    ];

    $specs = [];
    foreach ($openingHours as $day => $rawValue) {
        if (!isset($dayMap[$day]) || !is_string($rawValue)) {
            continue;
        }
        $value = trim($rawValue);
        if ($value === '' || preg_match('/zatvoren|closed|geschlossen|зачинен/iu', $value) === 1) {
            continue;
        }
        if (preg_match('/(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/u', $value, $matches) === 1) {
            $specs[] = [
                '@type' => 'OpeningHoursSpecification',
                'dayOfWeek' => $dayMap[$day],
                'opens' => str_pad($matches[1], 2, '0', STR_PAD_LEFT) . ':' . $matches[2],
                'closes' => str_pad($matches[3], 2, '0', STR_PAD_LEFT) . ':' . $matches[4],
            ];
        }
    }
    return $specs;
}

function seoBuildBakeryJsonLd(array $content, string $origin): array
{
    $cleanOrigin = rtrim($origin, '/');
    $name = trim((string) ($content['siteName'] ?? '')) ?: 'Chlebotéka';
    $description = trim((string) ($content['seoDescription'] ?? ''))
        ?: trim((string) ($content['aboutText'] ?? ''))
        ?: trim((string) ($content['tagline'] ?? ''))
        ?: 'Chlebotéka spája čerstvý chlieb a pečivo, poctivé obedy, víno, syry a príjemné večerné posedenie.';
    $imageUrl = seoResolveUrl(
        trim((string) ($content['heroImageUrl'] ?? '')) ?: '/images/chleboteka-hero.jpg',
        $cleanOrigin
    );
    $logoUrl = trim((string) ($content['logoUrl'] ?? '')) !== ''
        ? seoResolveUrl((string) $content['logoUrl'], $cleanOrigin)
        : '';

    $sameAs = [];
    foreach (['instagramUrl', 'facebookUrl'] as $key) {
        $url = trim((string) ($content[$key] ?? ''));
        if ($url !== '' && preg_match('/^https?:\/\//i', $url) === 1) {
            $sameAs[] = $url;
        }
    }

    $schema = [
        '@context' => 'https://schema.org',
        '@type' => ['Bakery', 'Restaurant'],
        'name' => $name,
        'description' => $description,
        'url' => $cleanOrigin !== '' ? ($cleanOrigin . '/') : '/',
        'servesCuisine' => ['Bakery', 'European', 'Wine Bar'],
    ];

    if ($imageUrl !== '') {
        $schema['image'] = $imageUrl;
    }
    if ($logoUrl !== '') {
        $schema['logo'] = $logoUrl;
    }

    $contact = is_array($content['contact'] ?? null) ? $content['contact'] : [];
    $phone = trim((string) ($contact['phone'] ?? ''));
    $email = trim((string) ($contact['email'] ?? ''));
    $address = trim((string) ($contact['address'] ?? ''));

    if ($phone !== '') {
        $schema['telephone'] = $phone;
    }
    if ($email !== '') {
        $schema['email'] = $email;
    }
    if ($address !== '') {
        $schema['address'] = [
            '@type' => 'PostalAddress',
            'streetAddress' => $address,
        ];
    }
    if (isset($contact['latitude'], $contact['longitude']) && is_numeric($contact['latitude']) && is_numeric($contact['longitude'])) {
        $schema['geo'] = [
            '@type' => 'GeoCoordinates',
            'latitude' => (float) $contact['latitude'],
            'longitude' => (float) $contact['longitude'],
        ];
    }

    $hours = seoParseOpeningHours(is_array($content['openingHours'] ?? null) ? $content['openingHours'] : []);
    if ($hours !== []) {
        $schema['openingHoursSpecification'] = $hours;
    }
    if ($sameAs !== []) {
        $schema['sameAs'] = $sameAs;
    }

    return $schema;
}

function seoInjectHtml(string $html, array $content, string $origin, string $pathname): string
{
    $cleanOrigin = rtrim($origin, '/');
    $cleanPath = str_starts_with($pathname, '/') ? $pathname : ('/' . $pathname);
    $siteName = trim((string) ($content['siteName'] ?? '')) ?: 'Chlebotéka';
    $title = trim((string) ($content['seoTitle'] ?? '')) ?: $siteName;
    $description = trim((string) ($content['seoDescription'] ?? ''))
        ?: trim((string) ($content['heroDescription'] ?? ''))
        ?: trim((string) ($content['tagline'] ?? ''))
        ?: 'Chlebotéka spája čerstvý chlieb a pečivo, poctivé obedy, víno, syry a príjemné večerné posedenie.';
    $imagePath = trim((string) ($content['heroImageUrl'] ?? ''))
        ?: trim((string) ($content['logoUrl'] ?? ''))
        ?: '/images/chleboteka-hero.jpg';
    $imageUrl = seoResolveUrl($imagePath, $cleanOrigin);
    $canonicalUrl = $cleanOrigin !== '' ? ($cleanOrigin . $cleanPath) : $cleanPath;
    $robots = str_starts_with($cleanPath, '/admin') ? 'noindex, nofollow' : 'index, follow';

    $jsonLd = json_encode(
        seoBuildBakeryJsonLd($content, $cleanOrigin),
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG
    );

    $e = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

    $tags = [
        '<title>' . $e($title) . '</title>',
        '<meta name="description" content="' . $e($description) . '" />',
        '<meta name="robots" content="' . $e($robots) . '" />',
        '<link rel="canonical" href="' . $e($canonicalUrl) . '" />',
        '<meta property="og:site_name" content="' . $e($siteName) . '" />',
        '<meta property="og:title" content="' . $e($title) . '" />',
        '<meta property="og:description" content="' . $e($description) . '" />',
        '<meta property="og:type" content="website" />',
        '<meta property="og:locale" content="sk_SK" />',
        '<meta property="og:url" content="' . $e($canonicalUrl) . '" />',
    ];
    if ($imageUrl !== '') {
        $tags[] = '<meta property="og:image" content="' . $e($imageUrl) . '" />';
        $tags[] = '<meta property="og:image:alt" content="' . $e($title) . '" />';
    }
    $tags[] = '<meta name="twitter:card" content="summary_large_image" />';
    $tags[] = '<meta name="twitter:title" content="' . $e($title) . '" />';
    $tags[] = '<meta name="twitter:description" content="' . $e($description) . '" />';
    if ($imageUrl !== '') {
        $tags[] = '<meta name="twitter:image" content="' . $e($imageUrl) . '" />';
    }
    $tags[] = '<script type="application/ld+json" id="chleboteka-jsonld">' . $jsonLd . '</script>';

    $stripped = preg_replace(
        [
            '/<title>[\s\S]*?<\/title>\s*/i',
            '/<meta\s+name="(?:description|robots|twitter:card|twitter:title|twitter:description|twitter:image)"[^>]*>\s*/i',
            '/<meta\s+property="og:(?:site_name|title|description|type|locale|url|image|image:alt)"[^>]*>\s*/i',
            '/<link\s+rel="canonical"[^>]*>\s*/i',
            '/<script\s+type="application\/ld\+json"[^>]*id="chleboteka-jsonld"[^>]*>[\s\S]*?<\/script>\s*/i',
        ],
        '',
        $html
    ) ?? $html;

    return str_replace('</head>', '    ' . implode("\n    ", $tags) . "\n  </head>", $stripped);
}

function seoRenderRobotsTxt(string $origin): string
{
    $cleanOrigin = rtrim($origin, '/');
    $sitemapUrl = $cleanOrigin !== '' ? ($cleanOrigin . '/sitemap.xml') : '/sitemap.xml';
    return "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /cms-api/\n\nSitemap: {$sitemapUrl}\n";
}

function seoRenderSitemapXml(string $origin, string $lastmod): string
{
    $cleanOrigin = rtrim($origin, '/');
    $routes = [
        ['path' => '/', 'changefreq' => 'daily', 'priority' => '1.0'],
        ['path' => '/ponuka', 'changefreq' => 'daily', 'priority' => '0.9'],
        ['path' => '/galeria', 'changefreq' => 'weekly', 'priority' => '0.8'],
        ['path' => '/kontakt', 'changefreq' => 'monthly', 'priority' => '0.8'],
        ['path' => '/pracovne-ponuky', 'changefreq' => 'weekly', 'priority' => '0.6'],
    ];
    $e = static fn (string $v): string => htmlspecialchars($v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    $items = [];
    foreach ($routes as $route) {
        $loc = $e($cleanOrigin . $route['path']);
        $items[] = "  <url>\n    <loc>{$loc}</loc>\n    <lastmod>{$e($lastmod)}</lastmod>\n    <changefreq>{$route['changefreq']}</changefreq>\n    <priority>{$route['priority']}</priority>\n  </url>";
    }
    return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" . implode("\n", $items) . "\n</urlset>\n";
}
