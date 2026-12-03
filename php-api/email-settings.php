<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/mailer.php';

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$pdo = get_db();
require_admin();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $cfg = get_smtp_config($pdo);
    json_response([
        'smtp' => [
            'host'        => $cfg['smtp_host'],
            'port'        => (int)$cfg['smtp_port'],
            'user'        => $cfg['smtp_user'],
            'fromName'    => $cfg['from_name'],
            'isEnabled'   => (bool)$cfg['is_enabled'],
            'hasPassword' => $cfg['smtp_pass'] !== '',
        ],
    ]);
}

if ($method === 'POST' || $method === 'PUT') {
    $body = get_json_body();
    $action = strtolower(trim((string)($_GET['action'] ?? 'save')));

    if ($action === 'test') {
        $testEmail = trim((string)($body['testEmail'] ?? ''));
        if (!filter_var($testEmail, FILTER_VALIDATE_EMAIL)) {
            json_response(['error' => 'Please enter a valid recipient email address for the test mail.'], 400);
        }
        $html = build_receipt_email_shell(
            'SMTP CONNECTION VERIFIED',
            'Test Payment Receipt Email',
            date('d M Y, h:i A'),
            '<p style="font-size:14px;margin:0 0 12px;">Congratulations! Your Hostinger SMTP configuration for <strong>info@empireskillsindia.com</strong> is working perfectly.</p>'
            . '<p style="font-size:13px;color:#334155;margin:0;">Automatic payment receipts will now be delivered to Main Centre students and Franchise partners whenever payments are recorded or approved.</p>'
        );
        $res = send_smtp_mail($pdo, $testEmail, 'Empire Admin Test', 'Empire Skills India — Test Payment Receipt Email', $html);
        if (!$res['ok']) {
            json_response(['error' => $res['error'] ?? 'Failed to send test email.'], 400);
        }
        json_response(['success' => true, 'message' => "Test receipt email sent successfully to {$testEmail}!"]);
    }

    ensure_smtp_table($pdo);
    $existing = get_smtp_config($pdo);

    $host = trim((string)($body['host'] ?? '')) ?: 'smtp.hostinger.com';
    $port = (int)($body['port'] ?? 465) ?: 465;
    $user = trim((string)($body['user'] ?? '')) ?: 'info@empireskillsindia.com';
    $fromName = trim((string)($body['fromName'] ?? '')) ?: 'Empire Skills India';
    $isEnabled = isset($body['isEnabled']) ? ($body['isEnabled'] ? 1 : 0) : 1;
    $newPass = (string)($body['password'] ?? '');
    $finalPass = $newPass !== '' ? $newPass : $existing['smtp_pass'];

    $stmt = $pdo->prepare(
        'INSERT INTO email_smtp_config (id, smtp_host, smtp_port, smtp_user, smtp_pass, from_name, is_enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           smtp_host = VALUES(smtp_host),
           smtp_port = VALUES(smtp_port),
           smtp_user = VALUES(smtp_user),
           smtp_pass = VALUES(smtp_pass),
           from_name = VALUES(from_name),
           is_enabled = VALUES(is_enabled)'
    );
    $stmt->execute(['main', $host, $port, $user, $finalPass, $fromName, $isEnabled]);

    json_response([
        'success' => true,
        'smtp' => [
            'host'        => $host,
            'port'        => $port,
            'user'        => $user,
            'fromName'    => $fromName,
            'isEnabled'   => (bool)$isEnabled,
            'hasPassword' => $finalPass !== '',
        ],
    ]);
}

json_response(['error' => 'Method not allowed.'], 405);
