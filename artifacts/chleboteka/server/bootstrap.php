<?php
declare(strict_types=1);

require_once __DIR__ . '/content.php';

function projectRoot(): string
{
    return dirname(__DIR__);
}

function isDevelopment(): bool
{
    return getenv('APP_ENV') === 'development';
}

function appConfig(): array
{
    if (isDevelopment()) {
        return [
            'driver' => 'sqlite',
            'sqlite_path' => __DIR__ . '/data/preview.sqlite',
            'app_secret' => 'local-preview-only-secret-change-before-use',
        ];
    }

    $configPath = projectRoot() . '/config.php';
    if (!is_file($configPath)) {
        throw new RuntimeException('Chýba konfiguračný súbor config.php.');
    }

    $config = require $configPath;
    if (!is_array($config)) {
        throw new RuntimeException('Konfiguračný súbor config.php nemá správny formát.');
    }

    $secret = $config['app_secret'] ?? '';
    if (!is_string($secret) || strlen($secret) < 32 || str_contains($secret, 'ZMENIT')) {
        throw new RuntimeException('V config.php nastavte vlastný bezpečnostný kľúč.');
    }

    return $config;
}

function database(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $config = appConfig();
    $driver = $config['driver'] ?? 'mysql';
    if ($driver === 'sqlite') {
        $path = $config['sqlite_path'] ?? (__DIR__ . '/data/preview.sqlite');
        $directory = dirname($path);
        if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
            throw new RuntimeException('Nepodarilo sa pripraviť lokálnu databázu.');
        }
        $pdo = new PDO('sqlite:' . $path);
        $pdo->exec('PRAGMA journal_mode = WAL');
    } elseif ($driver === 'mysql') {
        $host = trim((string) ($config['db_host'] ?? ''));
        $port = trim((string) ($config['db_port'] ?? ''));
        if ($port === '' && preg_match('/^(.+):(\d+)$/', $host, $matches) === 1) {
            $host = trim($matches[1]);
            $port = $matches[2];
        }
        $name = trim((string) ($config['db_name'] ?? ''));
        $user = (string) ($config['db_user'] ?? '');
        $password = (string) ($config['db_password'] ?? '');
        if ($host === '' || $name === '' || $user === '') {
            throw new RuntimeException('V config.php doplňte údaje databázy MySQL/MariaDB.');
        }
        $dsn = $port !== ''
            ? sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $name)
            : sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $host, $name);
        $pdo = new PDO($dsn, $user, $password);
    } else {
        throw new RuntimeException('Nepodporovaný typ databázy.');
    }

    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
    ensureSchema($pdo, $driver);
    seedDefaultAdmin($pdo);
    return $pdo;
}

function ensureSchema(PDO $pdo, string $driver): void
{
    if ($driver === 'sqlite') {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS admin_users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username VARCHAR(80) NOT NULL UNIQUE,
                password_hash VARCHAR(255) NOT NULL,
                must_change_password INTEGER NOT NULL DEFAULT 0,
                created_at VARCHAR(30) NOT NULL
            )'
        );
        $adminColumns = $pdo->query('PRAGMA table_info(admin_users)')->fetchAll();
        if (!in_array('must_change_password', array_column($adminColumns, 'name'), true)) {
            $pdo->exec('ALTER TABLE admin_users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0');
        }
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS site_content (
                id INTEGER PRIMARY KEY,
                content_json TEXT NOT NULL,
                updated_at VARCHAR(30) NOT NULL
            )'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS login_attempts (
                ip_hash VARCHAR(64) PRIMARY KEY,
                attempts INTEGER NOT NULL,
                window_start INTEGER NOT NULL,
                blocked_until INTEGER NOT NULL
            )'
        );
        return;
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS admin_users (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(80) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            must_change_password TINYINT(1) NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
    if (!$pdo->query("SHOW COLUMNS FROM admin_users LIKE 'must_change_password'")->fetch()) {
        $pdo->exec('ALTER TABLE admin_users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0');
    }
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS site_content (
            id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
            content_json LONGTEXT NOT NULL,
            updated_at DATETIME NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS login_attempts (
            ip_hash CHAR(64) NOT NULL PRIMARY KEY,
            attempts SMALLINT UNSIGNED NOT NULL,
            window_start INT UNSIGNED NOT NULL,
            blocked_until INT UNSIGNED NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
}

function seedDefaultAdmin(PDO $pdo): void
{
    if (adminCount($pdo) > 0) {
        return;
    }

    $statement = $pdo->prepare(
        'INSERT INTO admin_users (username, password_hash, must_change_password, created_at)
         VALUES (:username, :hash, 1, :created)'
    );
    try {
        $statement->execute([
            'username' => 'admin',
            'hash' => createAdminPasswordHash('admin123'),
            'created' => gmdate('Y-m-d H:i:s'),
        ]);
    } catch (PDOException $error) {
        if (adminCount($pdo) === 0) {
            throw $error;
        }
    }
}

function createAdminPasswordHash(string $password): string
{
    // Pre-hashing keeps bcrypt's 72-byte input limit from making trailing characters irrelevant.
    return password_hash(hash('sha256', $password), PASSWORD_DEFAULT);
}

function verifyAdminPassword(string $password, string $storedHash): bool
{
    return password_verify(hash('sha256', $password), $storedHash)
        || password_verify($password, $storedHash);
}

function jsonResponse(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function requestJson(): array
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > 2_000_000) {
        jsonResponse(['error' => 'Odoslaný obsah je príliš veľký.'], 413);
    }

    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }

    try {
        $data = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        jsonResponse(['error' => 'Požiadavka nemá platný JSON formát.'], 400);
    }
    if (!is_array($data)) {
        jsonResponse(['error' => 'Očakávaný je objekt s údajmi.'], 400);
    }
    return $data;
}

function ensureSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $forwardedProto = strtolower(trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
    $https = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== '' && $_SERVER['HTTPS'] !== 'off')
        || $forwardedProto === 'https';
    session_name('chleboteka_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
    if (!isset($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
}

function requireCsrf(): void
{
    $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $expected = $_SESSION['csrf_token'] ?? '';
    if (!is_string($provided) || !is_string($expected) || $expected === '' || !hash_equals($expected, $provided)) {
        jsonResponse(['error' => 'Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.'], 403);
    }
}

function requireAdmin(bool $allowPasswordChange = false): void
{
    if (empty($_SESSION['admin_id'])) {
        jsonResponse(['error' => 'Na túto akciu sa musíte prihlásiť.'], 401);
    }
    if (!$allowPasswordChange && !empty($_SESSION['must_change_password'])) {
        jsonResponse([
            'error' => 'Pred pokračovaním si zmeňte predvolené heslo.',
            'passwordChangeRequired' => true,
        ], 403);
    }
}

function adminCount(PDO $pdo): int
{
    return (int) $pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
}

function readSiteContent(PDO $pdo): array
{
    $row = $pdo->query('SELECT content_json FROM site_content WHERE id = 1')->fetch();
    if (!$row || !isset($row['content_json'])) {
        return defaultSiteContent();
    }
    $decoded = json_decode((string) $row['content_json'], true);
    return is_array($decoded) ? mergeSiteContentDefaults($decoded) : defaultSiteContent();
}

function mergeSiteContentDefaults(array $content): array
{
    $merge = static function (array $current, array $defaults) use (&$merge): array {
        foreach ($defaults as $key => $defaultValue) {
            if (!array_key_exists($key, $current)) {
                $current[$key] = $defaultValue;
            } elseif (
                is_array($current[$key]) &&
                is_array($defaultValue) &&
                !array_is_list($current[$key]) &&
                !array_is_list($defaultValue)
            ) {
                $current[$key] = $merge($current[$key], $defaultValue);
            }
        }
        return $current;
    };

    $defaults = defaultSiteContent();
    $wasSeededV2 = ($content['offeringsSeededV2'] ?? false) === true;
    $content = $merge($content, $defaults);
    if (is_array($content['notices'] ?? null)) {
        foreach ($content['notices'] as &$notice) {
            if (is_array($notice)) {
                unset($notice['href']);
            }
        }
        unset($notice);
    }

    if (!$wasSeededV2 && is_array($content['offerings'] ?? null)) {
        $defaultById = [];
        foreach ($defaults['offerings'] as $def) {
            $defaultById[$def['id']] = $def;
        }
        $seenIds = [];
        foreach ($content['offerings'] as &$item) {
            if (!is_array($item)) {
                continue;
            }
            $id = (string) ($item['id'] ?? '');
            if ($id !== '') {
                $seenIds[$id] = true;
            }
            if (($item['imageUrl'] ?? '') === '' && isset($defaultById[$id])) {
                $item['imageUrl'] = $defaultById[$id]['imageUrl'];
            }
        }
        unset($item);
        foreach (['bakery', 'wine', 'lunch', 'evening'] as $category) {
            $count = 0;
            foreach ($content['offerings'] as $existing) {
                if (is_array($existing) && ($existing['category'] ?? '') === $category) {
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
        $content['offeringsSeededV2'] = true;
    }

    return $content;
}

function saveSiteContent(PDO $pdo, array $content): void
{
    $json = json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    $now = gmdate('Y-m-d H:i:s');
    $existing = $pdo->query('SELECT id FROM site_content WHERE id = 1')->fetch();
    if ($existing) {
        $statement = $pdo->prepare('UPDATE site_content SET content_json = :content, updated_at = :updated WHERE id = 1');
        $statement->execute(['content' => $json, 'updated' => $now]);
    } else {
        $statement = $pdo->prepare('INSERT INTO site_content (id, content_json, updated_at) VALUES (1, :content, :updated)');
        $statement->execute(['content' => $json, 'updated' => $now]);
    }
}
