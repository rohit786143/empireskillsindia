<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/franchise-schema.php';
require_once __DIR__ . '/enrichers.php';

function ensure_google_sheets_table(PDO $pdo): void {
    try {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `google_sheets_config` (
              `owner_key` VARCHAR(64) NOT NULL,
              `webhook_url` TEXT DEFAULT NULL,
              `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
              `last_synced_at` DATETIME DEFAULT NULL,
              `last_error` VARCHAR(255) DEFAULT NULL,
              `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (`owner_key`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
    } catch (PDOException $e) {}
}

function get_sheet_config(PDO $pdo, string $ownerKey): array {
    ensure_google_sheets_table($pdo);
    try {
        $stmt = $pdo->prepare('SELECT * FROM google_sheets_config WHERE owner_key = ? LIMIT 1');
        $stmt->execute([$ownerKey]);
        $row = $stmt->fetch();
        if ($row) {
            return [
                'ownerKey'     => $row['owner_key'],
                'webhookUrl'   => trim((string)($row['webhook_url'] ?? '')),
                'isEnabled'    => (int)$row['is_enabled'] === 1,
                'lastSyncedAt' => $row['last_synced_at'] ?? null,
                'lastError'    => $row['last_error'] ?? null,
            ];
        }
    } catch (PDOException $e) {}
    return [
        'ownerKey'     => $ownerKey,
        'webhookUrl'   => '',
        'isEnabled'    => true,
        'lastSyncedAt' => null,
        'lastError'    => null,
    ];
}

function save_sheet_config(PDO $pdo, string $ownerKey, string $webhookUrl, bool $isEnabled): void {
    ensure_google_sheets_table($pdo);
    $stmt = $pdo->prepare(
        'INSERT INTO google_sheets_config (owner_key, webhook_url, is_enabled, last_error)
         VALUES (?, ?, ?, NULL)
         ON DUPLICATE KEY UPDATE
           webhook_url = VALUES(webhook_url),
           is_enabled = VALUES(is_enabled),
           last_error = NULL'
    );
    $stmt->execute([$ownerKey, trim($webhookUrl), $isEnabled ? 1 : 0]);
}

function update_sheet_sync_status(PDO $pdo, string $ownerKey, ?string $errorMsg): void {
    try {
        if ($errorMsg === null) {
            $pdo->prepare('UPDATE google_sheets_config SET last_synced_at = NOW(), last_error = NULL WHERE owner_key = ?')
                ->execute([$ownerKey]);
        } else {
            $pdo->prepare('UPDATE google_sheets_config SET last_error = ? WHERE owner_key = ?')
                ->execute([substr($errorMsg, 0, 250), $ownerKey]);
        }
    } catch (PDOException $e) {}
}

function post_to_google_sheet_webhook(string $webhookUrl, array $payload, int $timeoutSec = 8): array {
    $webhookUrl = trim($webhookUrl);
    if ($webhookUrl === '' || !preg_match('#^https://script\.google\.com/#i', $webhookUrl)) {
        return ['ok' => false, 'error' => 'Invalid Google Apps Script Web App URL (must start with https://script.google.com/).'];
    }

    $json = json_encode($payload, JSON_UNESCAPED_UNICODE);
    if ($json === false) {
        return ['ok' => false, 'error' => 'Failed to encode sync payload.'];
    }

    if (function_exists('curl_init')) {
        $ch = curl_init($webhookUrl);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $json,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS      => 5,
            CURLOPT_TIMEOUT        => $timeoutSec,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $resp = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($resp === false) {
            return ['ok' => false, 'error' => 'Connection error: ' . ($curlErr ?: 'Timeout')];
        }
        if ($httpCode >= 400) {
            return ['ok' => false, 'error' => "Google Sheet webhook returned HTTP {$httpCode}."];
        }
        $decoded = json_decode((string)$resp, true);
        if (is_array($decoded) && isset($decoded['ok']) && $decoded['ok'] === false) {
            return ['ok' => false, 'error' => (string)($decoded['error'] ?? 'Apps Script returned an error.')];
        }
        return ['ok' => true, 'response' => $decoded];
    }

    // Fallback using stream_context if curl is unavailable
    $ctx = stream_context_create([
        'http' => [
            'method'          => 'POST',
            'header'          => "Content-Type: application/json\r\nAccept: application/json\r\n",
            'content'         => $json,
            'timeout'         => $timeoutSec,
            'follow_location' => 1,
            'ignore_errors'   => true,
        ],
    ]);
    $resp = @file_get_contents($webhookUrl, false, $ctx);
    if ($resp === false) {
        return ['ok' => false, 'error' => 'Unable to reach Google Sheet webhook URL.'];
    }
    return ['ok' => true];
}

function sheet_format_dob(?string $raw): string {
    $raw = trim((string)$raw);
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $raw, $m)) {
        return "{$m[3]}/{$m[2]}/{$m[1]}";
    }
    return $raw;
}

function sheet_student_status_label(array $enriched): string {
    $fs = (string)($enriched['franchiseStatus'] ?? '');
    $st = (string)($enriched['status'] ?? 'PENDING');
    if ($st === 'APPROVED' || $fs === 'MAIN_APPROVED') return 'Enrolled (Approved)';
    if ($st === 'REJECTED' || $fs === 'MAIN_REJECTED') return 'Rejected by Main';
    if ($fs === 'FRANCHISE_REJECTED') return 'Rejected by Center';
    if ($fs === 'FORWARDED_TO_MAIN') return 'Forwarded to Main';
    if ($fs === 'FRANCHISE_APPROVED') return 'Center Approved';
    return 'Pending Review';
}

function build_sheet_rows_from_enriched(array $enriched): array {
    $totalFee = (int)($enriched['totalFee'] ?? $enriched['courseTotalFee'] ?? 0);
    $feePaid = (int)($enriched['feePaid'] ?? 0);
    $feePending = max(0, $totalFee - $feePaid);
    $studentPayStatus = $totalFee > 0 && $feePending === 0 ? 'PAID IN FULL' : ($feePaid > 0 ? 'PARTIAL' : 'PENDING');

    $adminShareTotal = (int)($enriched['franchiseTotalDue'] ?? 500);
    $adminPaid = (int)($enriched['franchisePaidToMain'] ?? 0);
    $adminPending = max(0, $adminShareTotal - $adminPaid);
    $adminPayStatus = $adminPending === 0 ? 'SETTLED' : ($adminPaid > 0 ? 'PARTIAL' : 'PENDING');

    $statusLabel = sheet_student_status_label($enriched);
    $appliedDate = !empty($enriched['createdAt']) ? substr((string)$enriched['createdAt'], 0, 10) : date('Y-m-d');
    $updatedAt = date('d/m/Y h:i A');

    // Tab 1: Student Admissions & Fee Status (Used by Main Center & Franchise Tab 1)
    $studentRow = [
        'appId'            => (string)($enriched['id'] ?? ''),
        'enrollmentNumber' => (string)($enriched['enrollmentNumber'] ?: ($enriched['applicationRef'] ?? '')),
        'serialNumber'     => (string)($enriched['serialNumber'] ?? ''),
        'studentName'      => (string)($enriched['fullName'] ?? ''),
        'fatherName'       => (string)($enriched['fatherName'] ?? ''),
        'dob'              => sheet_format_dob($enriched['dob'] ?? ''),
        'mobile'           => (string)($enriched['mobile'] ?? ''),
        'email'            => (string)($enriched['email'] ?? ''),
        'courseName'       => (string)($enriched['courseName'] ?? ''),
        'session'          => (string)($enriched['session'] ?? ''),
        'studyMode'        => (string)($enriched['studyMode'] ?? 'Regular'),
        'admissionStatus'  => $statusLabel,
        'totalCourseFee'   => $totalFee,
        'studentFeePaid'   => $feePaid,
        'studentFeePending'=> $feePending,
        'paymentStatus'    => $studentPayStatus,
        'appliedDate'      => sheet_format_dob($appliedDate),
        'lastUpdated'      => $updatedAt,
    ];

    // Tab 2: Admin Share / Royalty Ledger (Used by Partner Franchise Tab 2 & Admin's Partner Franchise Tab)
    $royaltyRow = [
        'appId'            => (string)($enriched['id'] ?? ''),
        'enrollmentNumber' => (string)($enriched['enrollmentNumber'] ?: ($enriched['applicationRef'] ?? '')),
        'serialNumber'     => (string)($enriched['serialNumber'] ?? ''),
        'studentName'      => (string)($enriched['fullName'] ?? ''),
        'fatherName'       => (string)($enriched['fatherName'] ?? ''),
        'mobile'           => (string)($enriched['mobile'] ?? ''),
        'courseName'       => (string)($enriched['courseName'] ?? ''),
        'session'          => (string)($enriched['session'] ?? ''),
        'admissionStatus'  => $statusLabel,
        'totalCourseFee'   => $totalFee,
        'adminShareTotal'  => $adminShareTotal,
        'paidToMainAdmin'  => $adminPaid,
        'pendingToAdmin'   => $adminPending,
        'settlementStatus' => $adminPayStatus,
        'forwardUtr'       => (string)($enriched['franchiseForwardUtr'] ?? ''),
        'appliedDate'      => sheet_format_dob($appliedDate),
        'lastUpdated'      => $updatedAt,
    ];

    return [
        'studentRow' => $studentRow,
        'royaltyRow' => $royaltyRow,
    ];
}

function sheet_tab_name_for_center(?string $code, ?string $name): string {
    $c = trim((string)$code);
    $n = trim((string)$name);
    $label = $c !== '' ? "{$c} - {$n}" : ($n !== '' ? $n : 'Main Institute');
    $clean = preg_replace('/[:\\\\\/?\*\[\]]+/', ' ', $label);
    return substr(trim((string)$clean), 0, 95);
}

function resolve_center_info(PDO $pdo, array $appRow): array {
    $frId = trim((string)($appRow['franchise_id'] ?? ''));
    $frCode = trim((string)($appRow['franchise_code'] ?? ''));
    $frName = trim((string)($appRow['franchise_name'] ?? ''));
    $isMain = ($frId === '' || strtoupper($frCode) === 'ESI-CTR-001');

    if ($frId !== '') {
        try {
            $stmt = $pdo->prepare('SELECT id, center_code, center_name, is_main_center FROM franchises WHERE id = ? LIMIT 1');
            $stmt->execute([$frId]);
            if ($f = $stmt->fetch()) {
                $frCode = (string)$f['center_code'];
                $frName = (string)$f['center_name'];
                $isMain = ((int)$f['is_main_center'] === 1 || strtoupper($frCode) === 'ESI-CTR-001');
            }
        } catch (PDOException $e) {}
    }

    if ($frCode === '' && $isMain) {
        $frCode = 'ESI-CTR-001';
        $frName = $frName !== '' ? $frName : 'Empire Skills India';
    }

    return [
        'franchiseId'  => $frId,
        'centerCode'   => $frCode,
        'centerName'   => $frName,
        'isMainCenter' => $isMain,
        'tabName'      => sheet_tab_name_for_center($frCode, $frName),
    ];
}

function sync_application_to_sheets(PDO $pdo, string $applicationId): void {
    try {
        ensure_google_sheets_table($pdo);
        $stmt = $pdo->prepare(
            'SELECT a.*, c.duration AS joined_course_duration, c.fee AS joined_course_fee, c.fee_breakdown_json AS joined_fee_breakdown
             FROM admission_applications a
             LEFT JOIN courses c ON c.id = a.course_id
             WHERE a.id = ? LIMIT 1'
        );
        $stmt->execute([$applicationId]);
        $row = $stmt->fetch();
        if (!$row) return;

        $enriched = enrich_application($row, map_application($row));
        $rows = build_sheet_rows_from_enriched($enriched);
        $center = resolve_center_info($pdo, $row);

        // 1. Sync to Main Admin Master Sheet (separate tab per franchise)
        $adminCfg = get_sheet_config($pdo, 'admin');
        if ($adminCfg['isEnabled'] && $adminCfg['webhookUrl'] !== '') {
            $resAdmin = post_to_google_sheet_webhook($adminCfg['webhookUrl'], [
                'mode'         => 'upsert_admin',
                'tabName'      => $center['tabName'],
                'centerCode'   => $center['centerCode'],
                'centerName'   => $center['centerName'],
                'isMainCenter' => $center['isMainCenter'],
                'row'          => $center['isMainCenter'] ? $rows['studentRow'] : $rows['royaltyRow'],
            ], 5);
            update_sheet_sync_status($pdo, 'admin', $resAdmin['ok'] ? null : ($resAdmin['error'] ?? 'Sync failed'));
        }

        // 2. Sync to the specific Franchise's own Google Sheet (if configured)
        if ($center['franchiseId'] !== '') {
            $frCfg = get_sheet_config($pdo, $center['franchiseId']);
            if ($frCfg['isEnabled'] && $frCfg['webhookUrl'] !== '') {
                $resFr = post_to_google_sheet_webhook($frCfg['webhookUrl'], [
                    'mode'         => 'upsert_franchise',
                    'centerCode'   => $center['centerCode'],
                    'centerName'   => $center['centerName'],
                    'isMainCenter' => $center['isMainCenter'],
                    'studentRow'   => $rows['studentRow'],
                    'royaltyRow'   => $center['isMainCenter'] ? null : $rows['royaltyRow'],
                ], 5);
                update_sheet_sync_status($pdo, $center['franchiseId'], $resFr['ok'] ? null : ($resFr['error'] ?? 'Sync failed'));
            }
        }
    } catch (Throwable $e) {
        // Never block admission or payment operations if Google Sheets sync fails
    }
}

function sync_all_to_admin_sheet(PDO $pdo): array {
    $cfg = get_sheet_config($pdo, 'admin');
    if ($cfg['webhookUrl'] === '') {
        return ['ok' => false, 'error' => 'Please save your Admin Google Apps Script Web App URL first.'];
    }

    $franchises = [];
    try {
        $fRows = $pdo->query('SELECT id, center_code, center_name, is_main_center FROM franchises ORDER BY is_main_center DESC, created_at ASC')->fetchAll();
        foreach ($fRows as $f) {
            $isMain = ((int)$f['is_main_center'] === 1 || strtoupper((string)$f['center_code']) === 'ESI-CTR-001');
            $franchises[$f['id']] = [
                'franchiseId'  => $f['id'],
                'centerCode'   => (string)$f['center_code'],
                'centerName'   => (string)$f['center_name'],
                'isMainCenter' => $isMain,
                'tabName'      => sheet_tab_name_for_center($f['center_code'], $f['center_name']),
                'rows'         => [],
            ];
        }
    } catch (PDOException $e) {}

    $appRows = $pdo->query(
        'SELECT a.*, c.duration AS joined_course_duration, c.fee AS joined_course_fee, c.fee_breakdown_json AS joined_fee_breakdown
         FROM admission_applications a
         LEFT JOIN courses c ON c.id = a.course_id
         ORDER BY a.created_at DESC'
    )->fetchAll();

    $totalSynced = 0;
    foreach ($appRows as $r) {
        $enriched = enrich_application($r, map_application($r));
        $built = build_sheet_rows_from_enriched($enriched);
        $center = resolve_center_info($pdo, $r);
        $key = $center['franchiseId'] !== '' ? $center['franchiseId'] : 'direct_main';
        if (!isset($franchises[$key])) {
            $franchises[$key] = [
                'franchiseId'  => $center['franchiseId'],
                'centerCode'   => $center['centerCode'],
                'centerName'   => $center['centerName'],
                'isMainCenter' => $center['isMainCenter'],
                'tabName'      => $center['tabName'],
                'rows'         => [],
            ];
        }
        $franchises[$key]['rows'][] = $franchises[$key]['isMainCenter']
            ? $built['studentRow']
            : $built['royaltyRow'];
        $totalSynced++;
    }

    $res = post_to_google_sheet_webhook($cfg['webhookUrl'], [
        'mode'    => 'full_sync_admin',
        'centers' => array_values($franchises),
    ], 15);

    update_sheet_sync_status($pdo, 'admin', $res['ok'] ? null : ($res['error'] ?? 'Sync failed'));
    if (!$res['ok']) return $res;

    return [
        'ok'           => true,
        'syncedCount'  => $totalSynced,
        'centersCount' => count($franchises),
    ];
}

function sync_all_to_franchise_sheet(PDO $pdo, string $franchiseId): array {
    $cfg = get_sheet_config($pdo, $franchiseId);
    if ($cfg['webhookUrl'] === '') {
        return ['ok' => false, 'error' => 'Please save your Google Apps Script Web App URL first.'];
    }

    $fStmt = $pdo->prepare('SELECT id, center_code, center_name, is_main_center FROM franchises WHERE id = ? LIMIT 1');
    $fStmt->execute([$franchiseId]);
    $f = $fStmt->fetch();
    if (!$f) {
        return ['ok' => false, 'error' => 'Franchise center not found.'];
    }
    $isMain = ((int)$f['is_main_center'] === 1 || strtoupper((string)$f['center_code']) === 'ESI-CTR-001');

    $aStmt = $pdo->prepare(
        'SELECT a.*, c.duration AS joined_course_duration, c.fee AS joined_course_fee, c.fee_breakdown_json AS joined_fee_breakdown
         FROM admission_applications a
         LEFT JOIN courses c ON c.id = a.course_id
         WHERE a.franchise_id = ?
         ORDER BY a.created_at DESC'
    );
    $aStmt->execute([$franchiseId]);
    $appRows = $aStmt->fetchAll();

    $studentRows = [];
    $royaltyRows = [];
    foreach ($appRows as $r) {
        $enriched = enrich_application($r, map_application($r));
        $built = build_sheet_rows_from_enriched($enriched);
        $studentRows[] = $built['studentRow'];
        if (!$isMain) {
            $royaltyRows[] = $built['royaltyRow'];
        }
    }

    $res = post_to_google_sheet_webhook($cfg['webhookUrl'], [
        'mode'         => 'full_sync_franchise',
        'centerCode'   => (string)$f['center_code'],
        'centerName'   => (string)$f['center_name'],
        'isMainCenter' => $isMain,
        'studentRows'  => $studentRows,
        'royaltyRows'  => $royaltyRows,
    ], 15);

    update_sheet_sync_status($pdo, $franchiseId, $res['ok'] ? null : ($res['error'] ?? 'Sync failed'));
    if (!$res['ok']) return $res;

    return [
        'ok'          => true,
        'syncedCount' => count($studentRows),
    ];
}

// Only act as HTTP API endpoint when directly requested (not when included via require_once)
if (basename((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === 'sheets-sync.php') {
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');

    $pdo = get_db();
    ensure_franchise_schema($pdo);
    ensure_google_sheets_table($pdo);

    $scope = strtolower(trim((string)($_GET['scope'] ?? 'admin')));
    $method = $_SERVER['REQUEST_METHOD'];

    if ($scope === 'franchise') {
        $frSession = require_franchise();
        $ownerKey = (string)($frSession['franchiseId'] ?? $frSession['id'] ?? '');
        if ($ownerKey === '') {
            json_response(['error' => 'Invalid franchise session.'], 401);
        }
    } else {
        require_admin();
        $ownerKey = 'admin';
    }

    if ($method === 'GET') {
        json_response(['config' => get_sheet_config($pdo, $ownerKey)]);
    }

    if ($method === 'POST' || $method === 'PUT') {
        $body = get_json_body();
        $action = strtolower(trim((string)($_GET['action'] ?? $body['action'] ?? 'save')));

        if ($action === 'sync') {
            $res = ($ownerKey === 'admin')
                ? sync_all_to_admin_sheet($pdo)
                : sync_all_to_franchise_sheet($pdo, $ownerKey);
            if (!$res['ok']) {
                json_response(['error' => $res['error'] ?? 'Google Sheet sync failed.', 'config' => get_sheet_config($pdo, $ownerKey)], 400);
            }
            json_response([
                'success'      => true,
                'syncedCount'  => $res['syncedCount'] ?? 0,
                'centersCount' => $res['centersCount'] ?? 1,
                'config'       => get_sheet_config($pdo, $ownerKey),
                'message'      => ($ownerKey === 'admin')
                    ? "Synced {$res['syncedCount']} student record(s) across {$res['centersCount']} franchise tab(s) to Admin Google Sheet!"
                    : "Synced {$res['syncedCount']} student record(s) to your Google Sheet!",
            ]);
        }

        $webhookUrl = trim((string)($body['webhookUrl'] ?? ''));
        $isEnabled = !isset($body['isEnabled']) || (bool)$body['isEnabled'];

        if ($webhookUrl !== '' && !preg_match('#^https://script\.google\.com/#i', $webhookUrl)) {
            json_response([
                'error' => 'Please paste the Google Apps Script Web App URL (it starts with https://script.google.com/macros/s/...).',
            ], 400);
        }

        save_sheet_config($pdo, $ownerKey, $webhookUrl, $isEnabled);
        json_response([
            'success' => true,
            'config'  => get_sheet_config($pdo, $ownerKey),
            'message' => 'Google Sheet Sync settings saved!',
        ]);
    }

    json_response(['error' => 'Method not allowed.'], 405);
}
