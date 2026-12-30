<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

function textValue(mixed $value, int $maxLength = 2000): string
{
    if (!is_string($value)) {
        return '';
    }
    $value = trim(strip_tags($value));
    return function_exists('mb_substr')
        ? mb_substr($value, 0, $maxLength, 'UTF-8')
        : substr($value, 0, $maxLength);
}

function safeUrl(mixed $value): string
{
    $url = textValue($value, 1000);
    if ($url === '' || str_starts_with($url, '/')) {
        return str_starts_with($url, '//') ? '' : $url;
    }
    $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
    return in_array($scheme, ['http', 'https', 'mailto', 'tel'], true) ? $url : '';
}

function itemId(mixed $value): string
{
    $id = textValue($value, 64);
    return preg_match('/^[a-zA-Z0-9_-]{1,64}$/', $id) === 1
        ? $id
        : bin2hex(random_bytes(8));
}

function cleanItems(mixed $value, int $limit, callable $cleaner): array
{
    if (!is_array($value)) {
        return [];
    }
    $items = [];
    foreach (array_slice($value, 0, $limit) as $item) {
        if (is_array($item)) {
            $items[] = $cleaner($item);
        }
    }
    return $items;
}

function normalizeTranslationItems(mixed $input, array $items, array $defaults, array $fieldLimits): array
{
    if (!is_array($input)) {
        $input = [];
    }
    $result = [];
    foreach ($items as $item) {
        $id = (string) ($item['id'] ?? '');
        $provided = is_array($input[$id] ?? null) ? $input[$id] : [];
        $default = is_array($defaults[$id] ?? null) ? $defaults[$id] : [];
        foreach ($fieldLimits as $field => $maxLength) {
            $result[$id][$field] = textValue($provided[$field] ?? $default[$field] ?? '', $maxLength);
        }
    }
    return $result;
}

function translationMap(mixed $value): array
{
    if (is_array($value)) {
        return $value;
    }
    return is_object($value) ? get_object_vars($value) : [];
}

function normalizeTranslations(mixed $input, array $defaults, array $content): array
{
    $input = is_array($input) ? $input : [];
    $fieldLimits = [
        'siteName' => 100,
        'tagline' => 180,
        'heroTitle' => 180,
        'heroDescription' => 1000,
        'aboutTitle' => 180,
        'aboutText' => 3000,
        'seoTitle' => 180,
        'seoDescription' => 320,
        'cookieBannerText' => 600,
        'cookieAcceptLabel' => 60,
        'cookieDeclineLabel' => 60,
        'privacyLinkLabel' => 120,
        'privacyTitle' => 180,
        'privacyBody' => 3000,
        'holidayHoursTitle' => 180,
        'holidayHoursText' => 3000,
    ];
    $translations = [];
    foreach (['en', 'de', 'uk'] as $locale) {
        $localeInput = is_array($input[$locale] ?? null) ? $input[$locale] : [];
        $localeDefaults = is_array($defaults[$locale] ?? null) ? $defaults[$locale] : [];
        $providedFields = is_array($localeInput['fields'] ?? null) ? $localeInput['fields'] : [];
        $defaultFields = is_array($localeDefaults['fields'] ?? null) ? $localeDefaults['fields'] : [];
        $fields = [];
        foreach ($fieldLimits as $field => $maxLength) {
            $fields[$field] = textValue($providedFields[$field] ?? $defaultFields[$field] ?? '', $maxLength);
        }

        $ui = [];
        $providedUi = is_array($localeInput['ui'] ?? null) ? $localeInput['ui'] : [];
        foreach ($providedUi as $key => $value) {
            if (is_string($key) && preg_match('/^[a-zA-Z0-9_.-]{1,120}$/', $key) === 1) {
                $ui[$key] = textValue($value, 2000);
            }
        }

        $translations[$locale] = [
            'fields' => $fields,
            'ui' => (object) $ui,
            'notices' => normalizeTranslationItems(
                $localeInput['notices'] ?? [],
                $content['notices'],
                translationMap($localeDefaults['notices'] ?? []),
                ['text' => 240],
            ),
            'popups' => normalizeTranslationItems(
                $localeInput['popups'] ?? [],
                $content['popups'],
                translationMap($localeDefaults['popups'] ?? []),
                ['title' => 180, 'body' => 1200, 'buttonLabel' => 80],
            ),
            'offerings' => normalizeTranslationItems(
                $localeInput['offerings'] ?? [],
                $content['offerings'],
                translationMap($localeDefaults['offerings'] ?? []),
                ['title' => 160, 'description' => 1000],
            ),
            'menuItems' => normalizeTranslationItems(
                $localeInput['menuItems'] ?? [],
                $content['menuItems'],
                translationMap($localeDefaults['menuItems'] ?? []),
                ['title' => 160, 'description' => 1000, 'category' => 80],
            ),
            'gallery' => normalizeTranslationItems(
                $localeInput['gallery'] ?? [],
                $content['gallery'],
                translationMap($localeDefaults['gallery'] ?? []),
                ['caption' => 240],
            ),
            'jobs' => normalizeTranslationItems(
                $localeInput['jobs'] ?? [],
                $content['jobs'],
                translationMap($localeDefaults['jobs'] ?? []),
                [
                    'title' => 160,
                    'employmentType' => 80,
                    'location' => 140,
                    'salary' => 100,
                    'description' => 2500,
                    'requirements' => 2500,
                ],
            ),
        ];
        foreach (['notices', 'popups', 'offerings', 'menuItems', 'gallery', 'jobs'] as $collection) {
            $translations[$locale][$collection] = (object) $translations[$locale][$collection];
        }
    }
    return $translations;
}

function normalizeSiteContent(array $input): array
{
    $defaults = defaultSiteContent();
    $sectionsInput = is_array($input['sections'] ?? null) ? $input['sections'] : [];
    $sections = [];
    foreach ($defaults['sections'] as $key => $defaultValue) {
        $sections[$key] = filter_var($sectionsInput[$key] ?? $defaultValue, FILTER_VALIDATE_BOOLEAN);
    }

    $contactInput = is_array($input['contact'] ?? null) ? $input['contact'] : [];
    $latitude = is_numeric($contactInput['latitude'] ?? null) ? (float) $contactInput['latitude'] : null;
    $longitude = is_numeric($contactInput['longitude'] ?? null) ? (float) $contactInput['longitude'] : null;
    if ($latitude !== null && ($latitude < -90 || $latitude > 90)) {
        $latitude = null;
    }
    if ($longitude !== null && ($longitude < -180 || $longitude > 180)) {
        $longitude = null;
    }

    $hoursInput = is_array($input['openingHours'] ?? null) ? $input['openingHours'] : [];
    $openingHours = [];
    foreach ($defaults['openingHours'] as $day => $defaultValue) {
        $openingHours[$day] = textValue($hoursInput[$day] ?? $defaultValue, 120);
    }

    $content = [
        'siteName' => textValue($input['siteName'] ?? $defaults['siteName'], 100),
        'tagline' => textValue($input['tagline'] ?? $defaults['tagline'], 180),
        'logoUrl' => safeUrl($input['logoUrl'] ?? ''),
        'heroImageUrl' => safeUrl($input['heroImageUrl'] ?? $defaults['heroImageUrl']),
        'heroTitle' => textValue($input['heroTitle'] ?? $defaults['heroTitle'], 180),
        'heroDescription' => textValue($input['heroDescription'] ?? $defaults['heroDescription'], 1000),
        'aboutTitle' => textValue($input['aboutTitle'] ?? $defaults['aboutTitle'], 180),
        'aboutText' => textValue($input['aboutText'] ?? $defaults['aboutText'], 3000),
        'sections' => $sections,
        'notices' => cleanItems($input['notices'] ?? [], 20, static fn (array $item): array => [
            'id' => itemId($item['id'] ?? ''),
            'text' => textValue($item['text'] ?? '', 240),
            'active' => filter_var($item['active'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]),
        'popups' => cleanItems($input['popups'] ?? [], 12, static function (array $item): array {
            $rawDuration = is_numeric($item['durationSeconds'] ?? null)
                ? (int) round((float) $item['durationSeconds'])
                : 15;
            return [
                'id' => itemId($item['id'] ?? ''),
                'title' => textValue($item['title'] ?? '', 180),
                'body' => textValue($item['body'] ?? '', 1200),
                'imageUrl' => safeUrl($item['imageUrl'] ?? ''),
                'buttonLabel' => textValue($item['buttonLabel'] ?? '', 80),
                'buttonUrl' => safeUrl($item['buttonUrl'] ?? ''),
                'active' => filter_var($item['active'] ?? false, FILTER_VALIDATE_BOOLEAN),
                'showOnEveryPage' => true,
                'durationSeconds' => max(1, min(300, $rawDuration)),
            ];
        }),
        'offerings' => cleanItems($input['offerings'] ?? [], 40, static fn (array $item): array => [
            'id' => itemId($item['id'] ?? ''),
            'title' => textValue($item['title'] ?? '', 160),
            'description' => textValue($item['description'] ?? '', 1000),
            'imageUrl' => safeUrl($item['imageUrl'] ?? ''),
            'category' => in_array($item['category'] ?? '', ['bakery', 'wine', 'lunch', 'evening'], true)
                ? $item['category']
                : 'bakery',
            'active' => filter_var($item['active'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]),
        'menuItems' => cleanItems($input['menuItems'] ?? [], 100, static fn (array $item): array => [
            'id' => itemId($item['id'] ?? ''),
            'title' => textValue($item['title'] ?? '', 160),
            'description' => textValue($item['description'] ?? '', 1000),
            'price' => textValue($item['price'] ?? '', 40),
            'category' => textValue($item['category'] ?? '', 80),
            'active' => filter_var($item['active'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]),
        'gallery' => cleanItems($input['gallery'] ?? [], 80, static fn (array $item): array => [
            'id' => itemId($item['id'] ?? ''),
            'imageUrl' => safeUrl($item['imageUrl'] ?? ''),
            'caption' => textValue($item['caption'] ?? '', 240),
            'active' => filter_var($item['active'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]),
        'jobs' => cleanItems($input['jobs'] ?? [], 40, static fn (array $item): array => [
            'id' => itemId($item['id'] ?? ''),
            'title' => textValue($item['title'] ?? '', 160),
            'employmentType' => textValue($item['employmentType'] ?? '', 80),
            'location' => textValue($item['location'] ?? '', 140),
            'salary' => textValue($item['salary'] ?? '', 100),
            'description' => textValue($item['description'] ?? '', 2500),
            'requirements' => textValue($item['requirements'] ?? '', 2500),
            'contactEmail' => textValue($item['contactEmail'] ?? '', 180),
            'active' => filter_var($item['active'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]),
        'contact' => [
            'address' => textValue($contactInput['address'] ?? '', 240),
            'phone' => textValue($contactInput['phone'] ?? '', 60),
            'email' => textValue($contactInput['email'] ?? '', 180),
            'latitude' => $latitude,
            'longitude' => $longitude,
            'mapZoom' => max(3, min(19, (int) ($contactInput['mapZoom'] ?? 15))),
            'mapUrl' => safeUrl($contactInput['mapUrl'] ?? ''),
        ],
        'openingHours' => $openingHours,
        'seoTitle' => textValue($input['seoTitle'] ?? $defaults['seoTitle'], 180),
        'seoDescription' => textValue($input['seoDescription'] ?? $defaults['seoDescription'], 320),
        'instagramUrl' => safeUrl($input['instagramUrl'] ?? ''),
        'facebookUrl' => safeUrl($input['facebookUrl'] ?? ''),
        'cookieNotice' => (static function () use ($input, $defaults): array {
            $cookieInput = is_array($input['cookieNotice'] ?? null) ? $input['cookieNotice'] : [];
            $def = $defaults['cookieNotice'];
            return [
                'enabled' => array_key_exists('enabled', $cookieInput)
                    ? filter_var($cookieInput['enabled'], FILTER_VALIDATE_BOOLEAN)
                    : (bool) $def['enabled'],
                'bannerText' => textValue($cookieInput['bannerText'] ?? $def['bannerText'], 600),
                'acceptLabel' => textValue($cookieInput['acceptLabel'] ?? $def['acceptLabel'], 60),
                'declineLabel' => textValue($cookieInput['declineLabel'] ?? $def['declineLabel'], 60),
                'privacyLinkLabel' => textValue($cookieInput['privacyLinkLabel'] ?? $def['privacyLinkLabel'], 120),
                'privacyTitle' => textValue($cookieInput['privacyTitle'] ?? $def['privacyTitle'], 180),
                'privacyBody' => textValue($cookieInput['privacyBody'] ?? $def['privacyBody'], 3000),
            ];
        })(),
        'holidayHours' => (static function () use ($input, $defaults): array {
            $holidayInput = is_array($input['holidayHours'] ?? null) ? $input['holidayHours'] : [];
            $def = $defaults['holidayHours'];
            return [
                'title' => textValue($holidayInput['title'] ?? $def['title'], 180),
                'text' => textValue($holidayInput['text'] ?? $def['text'], 3000),
                'imageUrl' => safeUrl($holidayInput['imageUrl'] ?? $def['imageUrl']),
            ];
        })(),
        'uiTexts' => (static function () use ($input): object {
            $providedUi = is_array($input['uiTexts'] ?? null) ? $input['uiTexts'] : [];
            $uiTexts = [];
            foreach ($providedUi as $key => $value) {
                if (is_string($key) && preg_match('/^[a-zA-Z0-9_.-]{1,120}$/', $key) === 1) {
                    $cleaned = textValue($value, 2000);
                    if ($cleaned !== '') {
                        $uiTexts[$key] = $cleaned;
                    }
                }
            }
            return (object) $uiTexts;
        })(),
        'offeringsSeededV2' => true,
    ];

    if (($input['offeringsSeededV2'] ?? false) !== true) {
        $defaultById = [];
        foreach ($defaults['offerings'] as $def) {
            $defaultById[$def['id']] = $def;
        }
        $seenIds = [];
        foreach ($content['offerings'] as &$item) {
            $seenIds[$item['id']] = true;
            if (($item['imageUrl'] ?? '') === '' && isset($defaultById[$item['id']])) {
                $item['imageUrl'] = $defaultById[$item['id']]['imageUrl'];
            }
        }
        unset($item);
        foreach (['bakery', 'wine', 'lunch', 'evening'] as $category) {
            $count = 0;
            foreach ($content['offerings'] as $existing) {
                if (($existing['category'] ?? '') === $category) {
                    $count++;
                }
            }
            if ($count >= 2) {
                continue;
            }
            foreach ($defaults['offerings'] as $def) {
                if ($def['category'] !== $category || isset($seenIds[$def['id']])) {
                    continue;
                }
                $content['offerings'][] = $def;
                $seenIds[$def['id']] = true;
                $count++;
                if ($count >= 2) {
                    break;
                }
            }
        }
    }

    $enabledInput = is_array($input['enabledLanguages'] ?? null)
        ? $input['enabledLanguages']
        : $defaults['enabledLanguages'];
    $content['enabledLanguages'] = [];
    foreach ($enabledInput as $language) {
        if (in_array($language, ['en', 'de', 'uk'], true) && !in_array($language, $content['enabledLanguages'], true)) {
            $content['enabledLanguages'][] = $language;
        }
    }
    $content['translations'] = normalizeTranslations(
        $input['translations'] ?? [],
        $defaults['translations'],
        $content,
    );

    if ($content['siteName'] === '') {
        jsonResponse(['error' => 'Názov stránky nesmie byť prázdny.'], 422);
    }
    foreach ($content['notices'] as $notice) {
        if ($notice['text'] === '') {
            jsonResponse(['error' => 'Každý oznam musí obsahovať text.'], 422);
        }
    }
    foreach ($content['popups'] as $popup) {
        if ($popup['title'] === '' || $popup['body'] === '') {
            jsonResponse(['error' => 'Každé popup okno musí mať nadpis a text.'], 422);
        }
    }

    return $content;
}

function adminSessionPayload(PDO $pdo): array
{
    $username = null;
    $mustChangePassword = false;
    if (!empty($_SESSION['admin_id'])) {
        $statement = $pdo->prepare('SELECT username, must_change_password FROM admin_users WHERE id = :id');
        $statement->execute(['id' => (int) $_SESSION['admin_id']]);
        $admin = $statement->fetch();
        $username = $admin['username'] ?? null;
        $mustChangePassword = (bool) ($admin['must_change_password'] ?? false);
    }

    return [
        'authenticated' => $username !== null,
        'setupRequired' => adminCount($pdo) === 0,
        'username' => is_string($username) ? $username : null,
        'mustChangePassword' => $mustChangePassword,
        'csrfToken' => (string) ($_SESSION['csrf_token'] ?? ''),
    ];
}

function clientIpHash(PDO $pdo): string
{
    $config = appConfig();
    $ip = is_string($_SERVER['REMOTE_ADDR'] ?? null) ? $_SERVER['REMOTE_ADDR'] : 'unknown';
    return hash_hmac('sha256', $ip, (string) ($config['app_secret'] ?? 'local-preview-only-secret-change-before-use'));
}

function checkLoginLock(PDO $pdo, string $ipHash): void
{
    $statement = $pdo->prepare('SELECT blocked_until FROM login_attempts WHERE ip_hash = :ip_hash');
    $statement->execute(['ip_hash' => $ipHash]);
    $blockedUntil = (int) ($statement->fetchColumn() ?: 0);
    if ($blockedUntil > time()) {
        jsonResponse(['error' => 'Príliš veľa pokusov. Skúste sa prihlásiť neskôr.'], 429);
    }
}

function recordLoginFailure(PDO $pdo, string $ipHash): void
{
    $now = time();
    $statement = $pdo->prepare('SELECT attempts, window_start FROM login_attempts WHERE ip_hash = :ip_hash');
    $statement->execute(['ip_hash' => $ipHash]);
    $row = $statement->fetch();
    if (!$row || $now - (int) $row['window_start'] > 900) {
        $attempts = 1;
        $windowStart = $now;
        $blockedUntil = 0;
    } else {
        $attempts = (int) $row['attempts'] + 1;
        $windowStart = (int) $row['window_start'];
        $blockedUntil = $attempts >= 5 ? $now + 900 : 0;
    }

    if ($row) {
        $update = $pdo->prepare(
            'UPDATE login_attempts SET attempts = :attempts, window_start = :window_start, blocked_until = :blocked_until WHERE ip_hash = :ip_hash'
        );
        $update->execute([
            'attempts' => $attempts,
            'window_start' => $windowStart,
            'blocked_until' => $blockedUntil,
            'ip_hash' => $ipHash,
        ]);
    } else {
        $insert = $pdo->prepare(
            'INSERT INTO login_attempts (ip_hash, attempts, window_start, blocked_until) VALUES (:ip_hash, :attempts, :window_start, :blocked_until)'
        );
        $insert->execute([
            'ip_hash' => $ipHash,
            'attempts' => $attempts,
            'window_start' => $windowStart,
            'blocked_until' => $blockedUntil,
        ]);
    }
}

function clearLoginFailures(PDO $pdo, string $ipHash): void
{
    $statement = $pdo->prepare('DELETE FROM login_attempts WHERE ip_hash = :ip_hash');
    $statement->execute(['ip_hash' => $ipHash]);
}

function renewAdminSession(int $adminId, bool $mustChangePassword): void
{
    session_regenerate_id(true);
    $_SESSION['admin_id'] = $adminId;
    $_SESSION['must_change_password'] = $mustChangePassword;
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

function uploadsDirectory(): string
{
    $buildRoot = projectRoot() . '/dist/public';
    $root = is_dir($buildRoot) ? $buildRoot : projectRoot();
    return $root . '/uploads';
}

function extractUploadFilename(mixed $value): ?string
{
    if (!is_string($value)) {
        return null;
    }
    if (preg_match('/^\/uploads\/([a-f0-9]+\.(?:jpg|jpeg|png|webp))$/', trim($value), $matches) === 1) {
        return $matches[1];
    }
    return null;
}

function collectReferencedUploads(mixed $value, array &$collected = []): array
{
    if (is_string($value)) {
        $filename = extractUploadFilename($value);
        if ($filename !== null) {
            $collected[$filename] = true;
        }
        return $collected;
    }
    if (is_array($value)) {
        foreach ($value as $item) {
            collectReferencedUploads($item, $collected);
        }
    }
    return $collected;
}

function deleteUploadFile(string $filename): void
{
    if (preg_match('/^[a-f0-9]+\.(?:jpg|jpeg|png|webp)$/', $filename) !== 1) {
        return;
    }
    $path = uploadsDirectory() . '/' . $filename;
    if (is_file($path)) {
        @unlink($path);
    }
}

function handleImageUpload(PDO $pdo): array
{
    $file = $_FILES['image'] ?? null;
    if (!is_array($file)) {
        jsonResponse(['error' => 'Vyberte obrázok, ktorý chcete nahrať.'], 422);
    }
    $uploadError = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if (in_array($uploadError, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
        jsonResponse(['error' => 'Obrázok je príliš veľký pre nastavenie hostingu. Skúste menší obrázok.'], 413);
    }
    if ($uploadError !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Vyberte obrázok, ktorý chcete nahrať.'], 422);
    }
    if ((int) ($file['size'] ?? 0) > 10 * 1024 * 1024) {
        jsonResponse(['error' => 'Obrázok môže mať najviac 10 MB.'], 413);
    }

    $tmp = (string) ($file['tmp_name'] ?? '');
    if ($tmp === '' || !is_uploaded_file($tmp)) {
        jsonResponse(['error' => 'Nahraný súbor sa nepodarilo overiť.'], 422);
    }
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($tmp);
    $extensions = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    if (!is_string($mime) || !isset($extensions[$mime])) {
        jsonResponse(['error' => 'Povolené sú iba obrázky JPG, PNG a WebP.'], 415);
    }

    $directory = uploadsDirectory();
    if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
        jsonResponse(['error' => 'Priečinok pre obrázky sa nepodarilo pripraviť.'], 500);
    }
    $filename = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
    if (!move_uploaded_file($tmp, $directory . '/' . $filename)) {
        jsonResponse(['error' => 'Obrázok sa nepodarilo uložiť.'], 500);
    }
    $denyFile = $directory . '/.htaccess';
    if (!is_file($denyFile)) {
        file_put_contents($denyFile, "Options -ExecCGI\n<FilesMatch \"\\.(php|phtml|phar)$\">\n  Require all denied\n</FilesMatch>\n");
    }

    $previousFilename = extractUploadFilename($_POST['previousUrl'] ?? null);
    if ($previousFilename !== null && $previousFilename !== $filename) {
        $savedUploads = collectReferencedUploads(readSiteContent($pdo));
        if (!isset($savedUploads[$previousFilename])) {
            deleteUploadFile($previousFilename);
        }
    }

    return ['url' => '/uploads/' . $filename];
}

ensureSession();

$requestPath = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
$prefix = '/cms-api';
$route = str_starts_with($requestPath, $prefix) ? substr($requestPath, strlen($prefix)) : '';
$route = '/' . trim($route, '/');
if ($route === '/') {
    $route = '';
}
$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

try {
    $pdo = database();

    if ($method === 'GET' && $route === '/site') {
        jsonResponse(publicSiteContent(readSiteContent($pdo)));
    }

    if ($method === 'GET' && $route === '/admin/session') {
        jsonResponse(adminSessionPayload($pdo));
    }

    if ($method === 'POST' && in_array($route, ['/admin/login', '/admin/logout'], true)) {
        requireCsrf();

        if ($route === '/admin/login') {
            $ipHash = clientIpHash($pdo);
            checkLoginLock($pdo, $ipHash);
            $data = requestJson();
            $password = (string) ($data['password'] ?? '');
            $statement = $pdo->query('SELECT id, username, password_hash, must_change_password FROM admin_users ORDER BY id LIMIT 1');
            $admin = $statement->fetch();
            if (!$admin || !verifyAdminPassword($password, (string) $admin['password_hash'])) {
                recordLoginFailure($pdo, $ipHash);
                jsonResponse(['error' => 'Meno alebo heslo nie je správne.'], 401);
            }
            clearLoginFailures($pdo, $ipHash);
            renewAdminSession((int) $admin['id'], (bool) $admin['must_change_password']);
            jsonResponse(adminSessionPayload($pdo));
        }

        requireAdmin(true);
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        jsonResponse(['success' => true]);
    }

    if ($method === 'GET' && $route === '/admin/site') {
        requireAdmin();
        jsonResponse(readSiteContent($pdo));
    }

    if (in_array($method, ['PUT', 'POST'], true) && $route === '/admin/site') {
        requireCsrf();
        requireAdmin();
        $previousContent = readSiteContent($pdo);
        $content = normalizeSiteContent(requestJson());
        saveSiteContent($pdo, $content);
        $previousUploads = collectReferencedUploads($previousContent);
        $nextUploads = collectReferencedUploads($content);
        foreach (array_keys($previousUploads) as $filename) {
            if (!isset($nextUploads[$filename])) {
                deleteUploadFile((string) $filename);
            }
        }
        jsonResponse($content);
    }

    if ($method === 'PUT' && $route === '/admin/password') {
        requireCsrf();
        requireAdmin(true);
        $data = requestJson();
        $currentPassword = (string) ($data['currentPassword'] ?? '');
        $newPassword = (string) ($data['newPassword'] ?? '');
        if ($newPassword === '') {
            jsonResponse(['error' => 'Heslo nesmie byť prázdne.'], 422);
        }
        $statement = $pdo->prepare('SELECT password_hash, must_change_password FROM admin_users WHERE id = :id');
        $statement->execute(['id' => (int) $_SESSION['admin_id']]);
        $admin = $statement->fetch();
        $mustChangePassword = (bool) ($admin['must_change_password'] ?? false);
        if (!$admin || (!$mustChangePassword && !verifyAdminPassword($currentPassword, (string) $admin['password_hash']))) {
            jsonResponse(['error' => 'Súčasné heslo nie je správne.'], 401);
        }
        $update = $pdo->prepare('UPDATE admin_users SET password_hash = :hash, must_change_password = 0 WHERE id = :id');
        $update->execute([
            'hash' => createAdminPasswordHash($newPassword),
            'id' => (int) $_SESSION['admin_id'],
        ]);
        $_SESSION['must_change_password'] = false;
        jsonResponse(['success' => true]);
    }

    if ($method === 'POST' && $route === '/admin/upload') {
        requireCsrf();
        requireAdmin();
        jsonResponse(handleImageUpload($pdo), 201);
    }

    jsonResponse(['error' => 'Požadovaná adresa sa nenašla.'], 404);
} catch (Throwable $error) {
    error_log('[Chleboteka] ' . $error->getMessage());
    $message = $error instanceof RuntimeException ? $error->getMessage() : 'Server požiadavku nedokázal dokončiť.';
    jsonResponse(['error' => $message], $error instanceof RuntimeException ? 503 : 500);
}
