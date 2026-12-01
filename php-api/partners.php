<?php
require_once __DIR__ . '/config.php';

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$pdo = get_db();

function ensure_partners_table(PDO $pdo): void {
    try {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `partner_logos` (
              `id` VARCHAR(64) NOT NULL,
              `name` VARCHAR(191) NOT NULL DEFAULT "",
              `logo_url` LONGTEXT NOT NULL,
              `sort_order` INT NOT NULL DEFAULT 0,
              `is_active` TINYINT(1) NOT NULL DEFAULT 1,
              `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
    } catch (PDOException $e) {}
}

function map_partner(array $r): array {
    return [
        'id'        => $r['id'],
        'name'      => $r['name'],
        'logoUrl'   => $r['logo_url'],
        'sortOrder' => (int)$r['sort_order'],
        'isActive'  => (int)$r['is_active'] === 1,
        'createdAt' => $r['created_at'],
    ];
}

ensure_partners_table($pdo);

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $showAll = ($_GET['all'] ?? '') === 'true';
    $sql = 'SELECT * FROM partner_logos' . ($showAll ? '' : ' WHERE is_active = 1') . ' ORDER BY sort_order ASC, created_at DESC';
    $rows = $pdo->query($sql)->fetchAll();
    json_response(['partners' => array_map('map_partner', $rows)]);
}

if ($method === 'POST') {
    require_admin();
    $body = get_json_body();
    $logoUrl = trim((string)($body['logoUrl'] ?? ''));
    if ($logoUrl === '') {
        json_response(['error' => 'Partner logo image is required.'], 400);
    }

    $id = generate_cuid();
    $stmt = $pdo->prepare(
        'INSERT INTO partner_logos (id, name, logo_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id,
        trim((string)($body['name'] ?? '')),
        $logoUrl,
        (int)($body['sortOrder'] ?? 0),
        isset($body['isActive']) ? ($body['isActive'] ? 1 : 0) : 1,
    ]);

    $row = $pdo->prepare('SELECT * FROM partner_logos WHERE id = ? LIMIT 1');
    $row->execute([$id]);
    json_response(['partner' => map_partner($row->fetch())], 201);
}

if ($method === 'PATCH' || $method === 'PUT') {
    require_admin();
    $id = trim((string)($_GET['id'] ?? ''));
    if ($id === '') json_response(['error' => 'Partner id is required.'], 400);

    $body = get_json_body();
    $fields = [];
    $params = [];
    if (array_key_exists('name', $body)) {
        $fields[] = '`name` = ?';
        $params[] = trim((string)$body['name']);
    }
    if (array_key_exists('logoUrl', $body) && trim((string)$body['logoUrl']) !== '') {
        $fields[] = '`logo_url` = ?';
        $params[] = trim((string)$body['logoUrl']);
    }
    if (array_key_exists('sortOrder', $body)) {
        $fields[] = '`sort_order` = ?';
        $params[] = (int)$body['sortOrder'];
    }
    if (array_key_exists('isActive', $body)) {
        $fields[] = '`is_active` = ?';
        $params[] = $body['isActive'] ? 1 : 0;
    }

    if (!empty($fields)) {
        $params[] = $id;
        $pdo->prepare('UPDATE partner_logos SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
    }

    $row = $pdo->prepare('SELECT * FROM partner_logos WHERE id = ? LIMIT 1');
    $row->execute([$id]);
    $found = $row->fetch();
    if (!$found) json_response(['error' => 'Partner logo not found.'], 404);
    json_response(['partner' => map_partner($found)]);
}

if ($method === 'DELETE') {
    require_admin();
    $id = trim((string)($_GET['id'] ?? ''));
    if ($id === '') json_response(['error' => 'Partner id is required.'], 400);
    $pdo->prepare('DELETE FROM partner_logos WHERE id = ?')->execute([$id]);
    json_response(['success' => true]);
}

json_response(['error' => 'Method not allowed.'], 405);
