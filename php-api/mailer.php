<?php
// Lightweight, zero-dependency Hostinger SSL/TLS SMTP Mailer & Branded HTML Payment Receipts

function ensure_smtp_table(PDO $pdo): void {
    try {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `email_smtp_config` (
              `id` VARCHAR(32) NOT NULL,
              `smtp_host` VARCHAR(191) NOT NULL DEFAULT "smtp.hostinger.com",
              `smtp_port` INT NOT NULL DEFAULT 465,
              `smtp_user` VARCHAR(191) NOT NULL DEFAULT "info@empireskillsindia.com",
              `smtp_pass` VARCHAR(255) NOT NULL DEFAULT "",
              `from_name` VARCHAR(191) NOT NULL DEFAULT "Empire Skills India",
              `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
              `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
    } catch (PDOException $e) {}
}

function get_smtp_config(PDO $pdo): array {
    ensure_smtp_table($pdo);
    $defaults = [
        'smtp_host'  => 'smtp.hostinger.com',
        'smtp_port'  => 465,
        'smtp_user'  => 'info@empireskillsindia.com',
        'smtp_pass'  => '',
        'from_name'  => 'Empire Skills India',
        'is_enabled' => 1,
    ];
    try {
        $stmt = $pdo->prepare('SELECT * FROM email_smtp_config WHERE id = ? LIMIT 1');
        $stmt->execute(['main']);
        $row = $stmt->fetch();
        if ($row) {
            return [
                'smtp_host'  => trim((string)$row['smtp_host']) ?: $defaults['smtp_host'],
                'smtp_port'  => (int)$row['smtp_port'] ?: 465,
                'smtp_user'  => trim((string)$row['smtp_user']) ?: $defaults['smtp_user'],
                'smtp_pass'  => (string)$row['smtp_pass'],
                'from_name'  => trim((string)$row['from_name']) ?: $defaults['from_name'],
                'is_enabled' => (int)$row['is_enabled'],
            ];
        }
    } catch (PDOException $e) {}
    return $defaults;
}

function smtp_read_response($fp): string {
    $data = '';
    while (!feof($fp)) {
        $line = fgets($fp, 1024);
        if ($line === false) break;
        $data .= $line;
        if (strlen($line) >= 4 && $line[3] === ' ') break;
    }
    return $data;
}

function smtp_command($fp, string $cmd, array $expectedCodes): array {
    if ($cmd !== '') {
        fwrite($fp, $cmd . "\r\n");
    }
    $resp = smtp_read_response($fp);
    $code = (int)substr(trim($resp), 0, 3);
    if (!in_array($code, $expectedCodes, true)) {
        return ['ok' => false, 'error' => trim($resp) ?: "SMTP error (code {$code})"];
    }
    return ['ok' => true, 'resp' => $resp];
}

function send_smtp_mail(PDO $pdo, string $toEmail, string $toName, string $subject, string $htmlBody): array {
    $toEmail = trim($toEmail);
    if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
        return ['ok' => false, 'error' => 'Invalid recipient email address.'];
    }
    if (strtolower($toEmail) === 'not-provided@empireskillsindia.com') {
        return ['ok' => false, 'error' => 'Placeholder email skipped.'];
    }

    $cfg = get_smtp_config($pdo);
    if (empty($cfg['is_enabled'])) {
        return ['ok' => false, 'error' => 'Email receipts are currently disabled in Admin Settings.'];
    }
    if ($cfg['smtp_pass'] === '') {
        return ['ok' => false, 'error' => 'SMTP password is not configured yet in Admin Settings.'];
    }

    $host = $cfg['smtp_host'];
    $port = (int)$cfg['smtp_port'];
    $user = $cfg['smtp_user'];
    $pass = $cfg['smtp_pass'];
    $fromName = $cfg['from_name'];

    $transport = ($port === 465) ? "ssl://{$host}:{$port}" : "tcp://{$host}:{$port}";
    $ctx = stream_context_create([
        'ssl' => [
            'verify_peer'      => true,
            'verify_peer_name' => true,
            'allow_self_signed'=> false,
        ],
    ]);

    $errno = 0;
    $errstr = '';
    $fp = @stream_socket_client($transport, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) {
        return ['ok' => false, 'error' => "Could not connect to SMTP server ({$host}:{$port}): {$errstr}"];
    }
    stream_set_timeout($fp, 15);

    $greet = smtp_command($fp, '', [220]);
    if (!$greet['ok']) { fclose($fp); return $greet; }

    $ehlo = smtp_command($fp, 'EHLO empireskillsindia.com', [250]);
    if (!$ehlo['ok']) { fclose($fp); return $ehlo; }

    if ($port === 587) {
        $tls = smtp_command($fp, 'STARTTLS', [220]);
        if (!$tls['ok']) { fclose($fp); return $tls; }
        if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
            fclose($fp);
            return ['ok' => false, 'error' => 'Failed to enable STARTTLS encryption.'];
        }
        $ehlo2 = smtp_command($fp, 'EHLO empireskillsindia.com', [250]);
        if (!$ehlo2['ok']) { fclose($fp); return $ehlo2; }
    }

    $auth = smtp_command($fp, 'AUTH LOGIN', [334]);
    if (!$auth['ok']) { fclose($fp); return $auth; }

    $uRes = smtp_command($fp, base64_encode($user), [334]);
    if (!$uRes['ok']) { fclose($fp); return $uRes; }

    $pRes = smtp_command($fp, base64_encode($pass), [235]);
    if (!$pRes['ok']) {
        fclose($fp);
        return ['ok' => false, 'error' => 'SMTP authentication failed. Please check info@empireskillsindia.com password.'];
    }

    $mf = smtp_command($fp, "MAIL FROM:<{$user}>", [250]);
    if (!$mf['ok']) { fclose($fp); return $mf; }

    $rt = smtp_command($fp, "RCPT TO:<{$toEmail}>", [250, 251]);
    if (!$rt['ok']) { fclose($fp); return $rt; }

    $dt = smtp_command($fp, 'DATA', [354]);
    if (!$dt['ok']) { fclose($fp); return $dt; }

    $safeFromName = str_replace(["\r", "\n"], '', $fromName);
    $safeToName = str_replace(["\r", "\n"], '', $toName ?: $toEmail);
    $encodedFromName = '=?UTF-8?B?' . base64_encode($safeFromName) . '?=';
    $encodedToName = '=?UTF-8?B?' . base64_encode($safeToName) . '?=';
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $msgId = '<' . uniqid('esi-', true) . '@empireskillsindia.com>';

    $headers = [
        "Date: " . date('r'),
        "From: {$encodedFromName} <{$user}>",
        "Reply-To: {$encodedFromName} <{$user}>",
        "To: {$encodedToName} <{$toEmail}>",
        "Subject: {$encodedSubject}",
        "Message-ID: {$msgId}",
        "MIME-Version: 1.0",
        "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
    ];

    $rawMessage = implode("\r\n", $headers) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($htmlBody))) . "\r\n.";
    $sendRes = smtp_command($fp, $rawMessage, [250]);
    @fwrite($fp, "QUIT\r\n");
    fclose($fp);

    return $sendRes['ok'] ? ['ok' => true] : $sendRes;
}

function fmt_inr_mail(int $amt): string {
    return '₹' . number_format($amt);
}

function is_main_center_application(PDO $pdo, array $appRow): bool {
    $frId = trim((string)($appRow['franchise_id'] ?? ''));
    $frCode = strtoupper(trim((string)($appRow['franchise_code'] ?? '')));
    if ($frId === '' || $frCode === 'ESI-CTR-001') return true;
    try {
        $stmt = $pdo->prepare('SELECT is_main_center, center_code FROM franchises WHERE id = ? LIMIT 1');
        $stmt->execute([$frId]);
        $f = $stmt->fetch();
        if ($f && ((int)$f['is_main_center'] === 1 || strtoupper((string)$f['center_code']) === 'ESI-CTR-001')) {
            return true;
        }
    } catch (PDOException $e) {}
    return false;
}

function build_receipt_email_shell(string $badge, string $title, string $subtitle, string $bodyHtml): string {
    return '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#1E293B;">'
        . '<div style="max-width:600px;margin:24px auto;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #CBD5E1;box-shadow:0 4px 16px rgba(11,61,98,0.08);">'
        . '<div style="background:linear-gradient(135deg,#0B3D62,#135589);padding:24px 28px;color:#FFFFFF;border-bottom:4px solid #F07228;">'
        . '<div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#FFB36B;">' . htmlspecialchars($badge, ENT_QUOTES, 'UTF-8') . '</div>'
        . '<h1 style="margin:6px 0 4px;font-size:22px;font-weight:800;color:#FFFFFF;">EMPIRE SKILLS INDIA</h1>'
        . '<div style="font-size:13px;color:#E0F2FE;">' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . ' — ' . htmlspecialchars($subtitle, ENT_QUOTES, 'UTF-8') . '</div>'
        . '</div>'
        . '<div style="padding:24px 28px;">' . $bodyHtml . '</div>'
        . '<div style="background:#F8FAFC;padding:16px 28px;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;line-height:1.6;">'
        . '<strong style="color:#0B3D62;">Empire Skills India</strong> — An ISO 9001:2015 Certified Institution<br/>'
        . 'Corporate Office: #110/13, Near Police Station Paddal Mandi, District Mandi, Himachal Pradesh<br/>'
        . 'Helpline: 7560001910 / 9882269009 • Website: <a href="https://empireskillsindia.com" style="color:#135589;">www.empireskillsindia.com</a>'
        . '</div></div></body></html>';
}

function send_student_payment_receipt(PDO $pdo, array $appRow, array $txn): void {
    try {
        if (!is_main_center_application($pdo, $appRow)) return;

        $email = trim((string)($appRow['email'] ?? ''));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strtolower($email) === 'not-provided@empireskillsindia.com') {
            return;
        }

        $studentName = htmlspecialchars((string)($appRow['full_name'] ?? 'Student'), ENT_QUOTES, 'UTF-8');
        $enrollment = htmlspecialchars((string)($appRow['enrollment_number'] ?: $appRow['application_ref'] ?? '—'), ENT_QUOTES, 'UTF-8');
        $courseName = htmlspecialchars((string)($appRow['course_name'] ?? ''), ENT_QUOTES, 'UTF-8');
        $session = htmlspecialchars((string)($appRow['session'] ?? ''), ENT_QUOTES, 'UTF-8');

        $amount = (int)($txn['amount'] ?? 0);
        if ($amount <= 0) return;

        $feeType = htmlspecialchars((string)($txn['feeType'] ?? 'Course Fee'), ENT_QUOTES, 'UTF-8');
        $mode = htmlspecialchars((string)($txn['mode'] ?? 'Online / Cash'), ENT_QUOTES, 'UTF-8');
        $utr = htmlspecialchars((string)($txn['receiptNo'] ?? '—'), ENT_QUOTES, 'UTF-8');
        $date = htmlspecialchars((string)($txn['date'] ?? date('Y-m-d')), ENT_QUOTES, 'UTF-8');

        $enriched = function_exists('enrich_application')
            ? enrich_application($appRow, map_application($appRow))
            : ['totalFee' => (int)($appRow['total_fee'] ?? 0), 'feePaid' => (int)($appRow['fee_paid'] ?? 0)];
        $totalFee = (int)($enriched['totalFee'] ?? 0);
        $totalPaid = (int)($enriched['feePaid'] ?? $amount);
        $balance = max(0, $totalFee - $totalPaid);

        $body = '<p style="margin:0 0 14px;font-size:14px;">Dear <strong>' . $studentName . '</strong>,</p>'
            . '<p style="margin:0 0 18px;font-size:13px;line-height:1.6;color:#334155;">We have received and verified your fee payment at <strong>Empire Skills India (Main Institute)</strong>. Below is your official payment receipt:</p>'
            . '<div style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;padding:14px 16px;margin-bottom:18px;text-align:center;">'
            . '<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#047857;">Amount Received</div>'
            . '<div style="font-size:28px;font-weight:800;color:#065F46;margin-top:2px;">' . fmt_inr_mail($amount) . '</div>'
            . '</div>'
            . '<table style="width:100%;border-collapse:collapse;font-size:13px;">'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Student Name</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $studentName . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Enrollment / Ref No.</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;font-family:monospace;text-align:right;color:#0B3D62;">' . $enrollment . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Course &amp; Session</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $courseName . ($session ? " ({$session})" : '') . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Fee Head</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $feeType . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Payment Mode &amp; Date</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $mode . ' • ' . $date . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">UTR / Receipt Ref.</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;font-family:monospace;text-align:right;">' . ($utr ?: '—') . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Total Paid / Total Fee</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . fmt_inr_mail($totalPaid) . ' / ' . fmt_inr_mail($totalFee) . '</td></tr>'
            . '<tr><td style="padding:10px;color:#0B3D62;font-weight:700;">Remaining Balance</td><td style="padding:10px;font-weight:800;text-align:right;color:' . ($balance === 0 ? '#059669' : '#D65B14') . ';">' . ($balance === 0 ? '₹0 (PAID IN FULL)' : fmt_inr_mail($balance)) . '</td></tr>'
            . '</table>'
            . '<p style="margin:18px 0 0;font-size:12px;color:#64748B;">You can also view your complete fee ledger and ID card anytime in the <a href="https://empireskillsindia.com/student-zone/" style="color:#135589;font-weight:700;">Student Zone</a>.</p>';

        $html = build_receipt_email_shell('OFFICIAL FEE PAYMENT RECEIPT', 'Student Fee Receipt', $enrollment, $body);
        $subject = "Fee Payment Receipt — " . fmt_inr_mail($amount) . " Received ({$appRow['full_name']})";
        send_smtp_mail($pdo, $email, (string)($appRow['full_name'] ?? 'Student'), $subject, $html);
    } catch (Throwable $e) {
        // Never block payment recording if email fails
    }
}

function send_franchise_royalty_receipt(PDO $pdo, array $appRow, array $txn): void {
    try {
        if (is_main_center_application($pdo, $appRow)) return;
        $frId = trim((string)($appRow['franchise_id'] ?? ''));
        if ($frId === '') return;

        $fStmt = $pdo->prepare('SELECT center_name, center_code, owner_name, email FROM franchises WHERE id = ? LIMIT 1');
        $fStmt->execute([$frId]);
        $fr = $fStmt->fetch();
        if (!$fr || !filter_var(trim((string)$fr['email']), FILTER_VALIDATE_EMAIL)) return;

        $amount = (int)($txn['amount'] ?? 0);
        if ($amount <= 0) return;

        $centerName = htmlspecialchars((string)$fr['center_name'], ENT_QUOTES, 'UTF-8');
        $centerCode = htmlspecialchars((string)$fr['center_code'], ENT_QUOTES, 'UTF-8');
        $ownerName = htmlspecialchars((string)($fr['owner_name'] ?: $fr['center_name']), ENT_QUOTES, 'UTF-8');
        $studentName = htmlspecialchars((string)($appRow['full_name'] ?? 'Student'), ENT_QUOTES, 'UTF-8');
        $enrollment = htmlspecialchars((string)($appRow['enrollment_number'] ?: $appRow['application_ref'] ?? '—'), ENT_QUOTES, 'UTF-8');
        $courseName = htmlspecialchars((string)($appRow['course_name'] ?? ''), ENT_QUOTES, 'UTF-8');
        $feeType = htmlspecialchars((string)($txn['feeType'] ?? '15% Royalty Settlement'), ENT_QUOTES, 'UTF-8');
        $utr = htmlspecialchars((string)($txn['receiptNo'] ?? '—'), ENT_QUOTES, 'UTF-8');
        $date = htmlspecialchars((string)($txn['date'] ?? date('Y-m-d')), ENT_QUOTES, 'UTF-8');

        $enriched = function_exists('enrich_application')
            ? enrich_application($appRow, map_application($appRow))
            : [];
        $totalDue = (int)($enriched['franchiseTotalDue'] ?? 500);
        $totalPaid = (int)($enriched['franchisePaidToMain'] ?? $amount);
        $pending = max(0, $totalDue - $totalPaid);

        $body = '<p style="margin:0 0 14px;font-size:14px;">Dear <strong>' . $ownerName . '</strong> (' . $centerName . '),</p>'
            . '<p style="margin:0 0 18px;font-size:13px;line-height:1.6;color:#334155;">Main Admin has verified and credited your franchise settlement payment to <strong>Empire Skills India</strong>. Here is your official receipt:</p>'
            . '<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:14px 16px;margin-bottom:18px;text-align:center;">'
            . '<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#1D4ED8;">Settlement Amount Credited</div>'
            . '<div style="font-size:28px;font-weight:800;color:#0B3D62;margin-top:2px;">' . fmt_inr_mail($amount) . '</div>'
            . '</div>'
            . '<table style="width:100%;border-collapse:collapse;font-size:13px;">'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Study Center</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">[' . $centerCode . '] ' . $centerName . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Student Name</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $studentName . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Enrollment / Ref No.</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;font-family:monospace;text-align:right;color:#0B3D62;">' . $enrollment . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Course</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $courseName . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Payment Head</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . $feeType . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">UTR / Reference &amp; Date</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;font-family:monospace;text-align:right;">' . ($utr ?: '—') . ' • ' . $date . '</td></tr>'
            . '<tr><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;color:#64748B;">Total Paid / Admin Share</td><td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;text-align:right;">' . fmt_inr_mail($totalPaid) . ' / ' . fmt_inr_mail($totalDue) . '</td></tr>'
            . '<tr><td style="padding:10px;color:#0B3D62;font-weight:700;">Remaining Admin Share</td><td style="padding:10px;font-weight:800;text-align:right;color:' . ($pending === 0 ? '#059669' : '#D65B14') . ';">' . ($pending === 0 ? '₹0 (SETTLED IN FULL)' : fmt_inr_mail($pending)) . '</td></tr>'
            . '</table>'
            . '<p style="margin:18px 0 0;font-size:12px;color:#64748B;">View your complete Admin Ledger anytime in your <a href="https://empireskillsindia.com/franchise/login/" style="color:#135589;font-weight:700;">Partner Dashboard</a>.</p>';

        $html = build_receipt_email_shell('FRANCHISE SETTLEMENT RECEIPT', 'Main Admin Payment Receipt', $centerCode, $body);
        $subject = "Franchise Payment Receipt — " . fmt_inr_mail($amount) . " Verified ({$appRow['full_name']})";
        send_smtp_mail($pdo, trim((string)$fr['email']), (string)$fr['center_name'], $subject, $html);
    } catch (Throwable $e) {
        // Never block payment recording if email fails
    }
}
