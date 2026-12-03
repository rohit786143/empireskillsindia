<?php
// Shared row enrichers (auto-deployed via FTP even while php-api/config.php stays untouched on Hostinger)

function enrich_course(array $rawRow, array $mapped): array {
    $fbJson = $rawRow['fee_breakdown_json'] ?? ($mapped['feeBreakdownJson'] ?? null);
    $fb = $fbJson ? json_decode($fbJson, true) : [];
    if (!is_array($fb)) $fb = [];

    // Ensure 'O' Level (NIELIT) always includes Sem1 (9000), Sem2 (9000) & Exam Fee (4200 = 2100 + 2100)
    $code = strtoupper((string)($mapped['code'] ?? ''));
    if ($code === 'NIELIT-OLV-201' && empty($fb['examFee'])) {
        $fb['registrationFee'] = $fb['registrationFee'] ?? 500;
        $fb['admissionFee']    = $fb['admissionFee'] ?? 5000;
        $fb['sem1Fee']         = $fb['sem1Fee'] ?? 9000;
        $fb['sem2Fee']         = $fb['sem2Fee'] ?? 9000;
        $fb['courseFee']       = (int)$mapped['fee'];
        $fb['examFee']         = 4200;
        $fb['examFeeNote']     = '₹4,200 (₹2,100 + ₹2,100)';
        $fbJson = json_encode($fb, JSON_UNESCAPED_UNICODE);
    }

    $mapped['feeBreakdownJson'] = $fbJson;
    $examFee = isset($fb['examFee']) ? (int)$fb['examFee'] : 0;
    $mapped['examFee'] = $examFee;
    $mapped['grandTotalFee'] = (int)$mapped['fee'] + $examFee;
    $mapped['enrollmentPrefix'] = !empty($rawRow['enrollment_prefix']) ? trim((string)$rawRow['enrollment_prefix']) : '';
    $mapped['serialPrefix'] = !empty($rawRow['serial_prefix']) ? trim((string)$rawRow['serial_prefix']) : '';

    $msRaw = $rawRow['marksheet_subjects_json'] ?? null;
    $msList = [];
    if (!empty($msRaw)) {
        $decMs = json_decode((string)$msRaw, true);
        if (is_array($decMs)) {
            foreach ($decMs as $item) {
                if (!is_array($item)) continue;
                $sName = trim((string)($item['subject'] ?? ''));
                if ($sName === '') continue;
                $maxM = max(1, (int)($item['maxMarks'] ?? 100));
                $minM = max(0, (int)($item['minMarks'] ?? (int)round($maxM * 0.4)));
                $msList[] = [
                    'subject'  => $sName,
                    'maxMarks' => $maxM,
                    'minMarks' => $minM,
                ];
            }
        }
    }
    $mapped['marksheetSubjects'] = $msList;
    return $mapped;
}

function is_back_session_php(?string $session): bool {
    $raw = strtolower(trim((string)$session));
    if ($raw === '' || !preg_match('/\b(20\d{2})\b/', $raw, $ym)) {
        return false;
    }
    $yr = (int)$ym[1];
    $parts = parse_session_month_year($session);
    $mo = (int)$parts['mm'];
    $curYr = (int)date('Y');
    $curMo = (int)date('n');
    return ($yr < $curYr) || ($yr === $curYr && $mo < $curMo);
}

function check_duplicate_enrollment_number(PDO $pdo, string $enrollmentNumber, ?string $excludeAppId = null): bool {
    $val = strtoupper(trim($enrollmentNumber));
    if ($val === '') return false;
    try {
        if ($excludeAppId) {
            $s1 = $pdo->prepare('SELECT id FROM admission_applications WHERE UPPER(TRIM(enrollment_number)) = ? AND id != ? LIMIT 1');
            $s1->execute([$val, $excludeAppId]);
        } else {
            $s1 = $pdo->prepare('SELECT id FROM admission_applications WHERE UPPER(TRIM(enrollment_number)) = ? LIMIT 1');
            $s1->execute([$val]);
        }
        if ($s1->fetch()) return true;
    } catch (PDOException $e) {}
    try {
        $s2 = $pdo->prepare('SELECT id FROM certificates WHERE UPPER(TRIM(enrollment_number)) = ? LIMIT 1');
        $s2->execute([$val]);
        if ($s2->fetch()) return true;
    } catch (PDOException $e) {}
    return false;
}

function check_duplicate_serial_number(PDO $pdo, string $serialNumber, ?string $excludeAppId = null, ?string $excludeCertId = null): bool {
    $val = strtoupper(trim($serialNumber));
    if ($val === '') return false;
    try {
        if ($excludeAppId) {
            $s1 = $pdo->prepare('SELECT id FROM admission_applications WHERE UPPER(TRIM(serial_number)) = ? AND id != ? LIMIT 1');
            $s1->execute([$val, $excludeAppId]);
        } else {
            $s1 = $pdo->prepare('SELECT id FROM admission_applications WHERE UPPER(TRIM(serial_number)) = ? LIMIT 1');
            $s1->execute([$val]);
        }
        if ($s1->fetch()) return true;
    } catch (PDOException $e) {}
    try {
        if ($excludeCertId) {
            $s2 = $pdo->prepare('SELECT id FROM certificates WHERE UPPER(TRIM(certificate_number)) = ? AND id != ? LIMIT 1');
            $s2->execute([$val, $excludeCertId]);
        } else {
            $s2 = $pdo->prepare('SELECT id FROM certificates WHERE UPPER(TRIM(certificate_number)) = ? LIMIT 1');
            $s2->execute([$val]);
        }
        if ($s2->fetch()) return true;
    } catch (PDOException $e) {}
    return false;
}

function parse_session_month_year(?string $session): array {
    $raw = strtolower(trim((string)$session));
    $monthMap = [
        'jan' => '01', 'feb' => '02', 'mar' => '03', 'apr' => '04',
        'may' => '05', 'jun' => '06', 'jul' => '07', 'aug' => '08',
        'sep' => '09', 'oct' => '10', 'nov' => '11', 'dec' => '12',
    ];
    $mm = '';
    foreach ($monthMap as $abbr => $code) {
        if ($raw !== '' && strpos($raw, $abbr) !== false) {
            $mm = $code;
            break;
        }
    }
    if ($mm === '') {
        $curM = (int)date('n');
        $mm = $curM >= 7 ? '07' : '01';
    }

    $yy = date('y');
    if ($raw !== '' && preg_match('/\b(20\d{2})\b/', $raw, $m)) {
        $yy = substr($m[1], -2);
    }

    return ['mm' => $mm, 'yy' => $yy];
}

function next_course_running_number(PDO $pdo, string $enrTail, string $serPrefix): int {
    $maxNum = 10000;

    // 1. Check all existing enrollment numbers matching ESI + 4 digits (MMYY) + enrTail + digits
    if ($enrTail !== '') {
        $enrRegex = '/^ESI\d{4}' . preg_quote($enrTail, '/') . '(\d+)$/i';
        foreach ([
            ['admission_applications', 'enrollment_number'],
            ['certificates', 'enrollment_number'],
        ] as $src) {
            try {
                $stmt = $pdo->prepare("SELECT `{$src[1]}` FROM `{$src[0]}` WHERE `{$src[1]}` LIKE ?");
                $stmt->execute(['ESI%' . $enrTail . '%']);
                while ($val = $stmt->fetchColumn()) {
                    if (preg_match($enrRegex, strtoupper(trim((string)$val)), $m)) {
                        $n = (int)$m[1];
                        if ($n > $maxNum) $maxNum = $n;
                    }
                }
            } catch (PDOException $e) {}
        }
    }

    // 2. Check all existing serial / certificate numbers matching serPrefix + 2 digits (YY) + digits
    if ($serPrefix !== '') {
        $serRegex = '/^' . preg_quote($serPrefix, '/') . '\d{2}(\d+)$/i';
        foreach ([
            ['admission_applications', 'serial_number'],
            ['certificates', 'certificate_number'],
        ] as $src) {
            try {
                $stmt = $pdo->prepare("SELECT `{$src[1]}` FROM `{$src[0]}` WHERE `{$src[1]}` LIKE ?");
                $stmt->execute([$serPrefix . '%']);
                while ($val = $stmt->fetchColumn()) {
                    if (preg_match($serRegex, strtoupper(trim((string)$val)), $m)) {
                        $n = (int)$m[1];
                        if ($n > $maxNum) $maxNum = $n;
                    }
                }
            } catch (PDOException $e) {}
        }
    }

    return $maxNum + 1;
}

function generate_course_enrollment_and_serial(
    PDO $pdo,
    ?string $courseId,
    ?string $courseCode = null,
    ?string $existingEnrollment = null,
    ?string $existingSerial = null,
    ?string $session = null
): array {
    foreach ([
        'ALTER TABLE courses ADD COLUMN enrollment_prefix VARCHAR(64) DEFAULT NULL',
        'ALTER TABLE courses ADD COLUMN serial_prefix VARCHAR(64) DEFAULT NULL',
        'ALTER TABLE admission_applications ADD COLUMN serial_number VARCHAR(64) DEFAULT NULL',
    ] as $sql) {
        try { $pdo->exec($sql); } catch (PDOException $e) {}
    }

    $enrPrefix = '';
    $serPrefix = '';
    try {
        if (!empty($courseId)) {
            $stmt = $pdo->prepare('SELECT enrollment_prefix, serial_prefix FROM courses WHERE id = ? LIMIT 1');
            $stmt->execute([$courseId]);
            $cRow = $stmt->fetch();
            if ($cRow) {
                $enrPrefix = strtoupper(trim((string)($cRow['enrollment_prefix'] ?? '')));
                $serPrefix = strtoupper(trim((string)($cRow['serial_prefix'] ?? '')));
            }
        } elseif (!empty($courseCode)) {
            $stmt = $pdo->prepare('SELECT enrollment_prefix, serial_prefix FROM courses WHERE code = ? LIMIT 1');
            $stmt->execute([$courseCode]);
            $cRow = $stmt->fetch();
            if ($cRow) {
                $enrPrefix = strtoupper(trim((string)($cRow['enrollment_prefix'] ?? '')));
                $serPrefix = strtoupper(trim((string)($cRow['serial_prefix'] ?? '')));
            }
        }
    } catch (PDOException $e) {}

    $parts = parse_session_month_year($session);
    $mm = $parts['mm'];
    $yy = $parts['yy'];

    // Split enrollment prefix after "ESI" (e.g., "ESIDS" -> "ESI" + MM + YY + "DS" + 10001)
    $enrTail = '';
    if ($enrPrefix !== '') {
        $enrTail = strpos($enrPrefix, 'ESI') === 0 ? substr($enrPrefix, 3) : $enrPrefix;
    }

    $nextSeq = ($enrPrefix !== '' || $serPrefix !== '')
        ? next_course_running_number($pdo, $enrTail, $serPrefix)
        : 10001;

    $enrollmentNumber = !empty($existingEnrollment) ? trim($existingEnrollment) : '';
    if ($enrollmentNumber === '') {
        if ($enrPrefix !== '') {
            $enrollmentNumber = 'ESI' . $mm . $yy . $enrTail . $nextSeq;
        } else {
            $enrollmentNumber = generate_enrollment_number($pdo);
        }
    }

    $serialNumber = !empty($existingSerial) ? trim($existingSerial) : '';
    if ($serialNumber === '') {
        if ($serPrefix !== '') {
            $serialNumber = $serPrefix . $yy . $nextSeq;
        } else {
            $serialNumber = generate_certificate_number($pdo);
        }
    }

    return [
        'enrollmentNumber' => $enrollmentNumber,
        'serialNumber'     => $serialNumber,
    ];
}

function enrich_application(array $rawRow, array $mapped): array {
    $mapped['extraDetailsJson'] = $rawRow['extra_details_json'] ?? ($mapped['extraDetailsJson'] ?? null);
    $mapped['serialNumber'] = !empty($rawRow['serial_number']) ? trim((string)$rawRow['serial_number']) : null;
    $mapped['franchiseId'] = $rawRow['franchise_id'] ?? null;
    $mapped['franchiseName'] = $rawRow['franchise_name'] ?? null;
    $mapped['franchiseCode'] = $rawRow['franchise_code'] ?? null;
    $mapped['franchiseStatus'] = $rawRow['franchise_status'] ?? 'DIRECT';
    $mapped['franchiseRemarks'] = $rawRow['franchise_remarks'] ?? null;
    $mapped['forwardedAt'] = $rawRow['forwarded_at'] ?? null;
    $mapped['paymentScreenshotUrl'] = $rawRow['payment_screenshot_url'] ?? null;
    $mapped['paymentUtr'] = $rawRow['payment_utr'] ?? null;
    $mapped['registrationFeePaid'] = isset($rawRow['registration_fee_paid']) ? (int)$rawRow['registration_fee_paid'] : 0;
    $mapped['totalFee'] = isset($rawRow['total_fee']) && $rawRow['total_fee'] !== null
        ? (int)$rawRow['total_fee']
        : (int)($mapped['totalFee'] ?? 0);
    $mapped['feePaid'] = isset($rawRow['fee_paid']) && $rawRow['fee_paid'] !== null
        ? (int)$rawRow['fee_paid']
        : (int)($mapped['feePaid'] ?? 0);
    $mapped['feePaymentsJson'] = $rawRow['fee_payments_json'] ?? ($mapped['feePaymentsJson'] ?? null);

    $fbJson = $rawRow['joined_fee_breakdown'] ?? null;
    $mapped['courseFeeBreakdownJson'] = $fbJson;

    $examFee = 0;
    if ($fbJson) {
        $fb = json_decode($fbJson, true);
        if (is_array($fb) && isset($fb['examFee'])) {
            $examFee = (int)$fb['examFee'];
        }
    }
    $courseBaseFee = isset($rawRow['joined_course_fee']) && $rawRow['joined_course_fee'] !== null
        ? (int)$rawRow['joined_course_fee']
        : 0;
    $courseGrandTotal = $courseBaseFee + $examFee;
    $mapped['courseTotalFee'] = $courseGrandTotal;
    $mapped['discountPercent'] = isset($rawRow['discount_percent']) && $rawRow['discount_percent'] !== null
        ? round((float)$rawRow['discount_percent'], 2)
        : 0;
    $mapped['discountAmount'] = isset($rawRow['discount_amount']) && $rawRow['discount_amount'] !== null
        ? max(0, (int)$rawRow['discount_amount'])
        : 0;

    if ($mapped['totalFee'] <= 0 && $courseGrandTotal > 0) {
        $mapped['totalFee'] = $courseGrandTotal;
    }

    // Franchise-to-Main-Admin Settlement Math applies ONLY to Partner Franchises (NOT Main Centre ESI-CTR-001 or Direct)
    $isPartnerFranchise = !empty($rawRow['franchise_id'])
        && strtoupper(trim((string)($rawRow['franchise_code'] ?? ''))) !== 'ESI-CTR-001';

    $effectiveTotal = max(0, (int)$mapped['totalFee']);
    if ($isPartnerFranchise) {
        $forwardFee = 500;
        $remainingBase = max(0, $effectiveTotal - $forwardFee);
        $royalty15 = (int)round($remainingBase * 0.15);
        $franchiseTotalDue = $forwardFee + $royalty15;
        $franchisePaid = isset($rawRow['franchise_paid_to_main']) ? (int)$rawRow['franchise_paid_to_main'] : 0;
        $franchisePending = max(0, $franchiseTotalDue - $franchisePaid);
    } else {
        $forwardFee = 0;
        $remainingBase = 0;
        $royalty15 = 0;
        $franchiseTotalDue = 0;
        $franchisePaid = 0;
        $franchisePending = 0;
    }

    $mapped['franchiseForwardFee'] = $forwardFee;
    $mapped['franchiseRemainingBase'] = $remainingBase;
    $mapped['franchiseRoyalty15'] = $royalty15;
    $mapped['franchiseTotalDue'] = $franchiseTotalDue;
    $mapped['franchisePaidToMain'] = $franchisePaid;
    $mapped['franchisePendingToMain'] = $franchisePending;
    $mapped['franchisePaymentsJson'] = $rawRow['franchise_payments_json'] ?? null;
    $mapped['franchiseForwardProofUrl'] = $rawRow['franchise_forward_proof_url'] ?? null;
    $mapped['franchiseForwardUtr'] = $rawRow['franchise_forward_utr'] ?? null;

    return $mapped;
}
