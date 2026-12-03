<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/franchise-schema.php';
require_once __DIR__ . '/enrichers.php';
require_once __DIR__ . '/mailer.php';
require_once __DIR__ . '/sheets-sync.php';

$pdo = get_db();
ensure_franchise_schema($pdo);
$method = $_SERVER['REQUEST_METHOD'];

// GET: list admissions [Admin]
if ($method === 'GET') {
    require_admin();

    // One-time backfill: set relationType = "D/o" for all already-enrolled Female students (unless explicitly W/o)
    $doBackfillMarker = __DIR__ . '/.female_do_backfill_v1.done';
    if (!file_exists($doBackfillMarker)) {
        try {
            $fStmt = $pdo->query("SELECT id, extra_details_json FROM admission_applications WHERE LOWER(TRIM(COALESCE(gender, ''))) = 'female'");
            $updStmt = $pdo->prepare('UPDATE admission_applications SET extra_details_json = ? WHERE id = ?');
            foreach ($fStmt->fetchAll() as $fRow) {
                $extra = [];
                if (!empty($fRow['extra_details_json'])) {
                    $dec = json_decode($fRow['extra_details_json'], true);
                    if (is_array($dec)) $extra = $dec;
                }
                $curRel = isset($extra['relationType']) ? trim((string)$extra['relationType']) : '';
                if ($curRel !== 'D/o' && $curRel !== 'W/o') {
                    $extra['relationType'] = 'D/o';
                    $updStmt->execute([json_encode($extra, JSON_UNESCAPED_UNICODE), $fRow['id']]);
                }
            }
            @file_put_contents($doBackfillMarker, date('c'));
        } catch (Throwable $e) {
            // Non-fatal
        }
    }

    $id = trim((string)($_GET['id'] ?? ''));
    if ($id !== '') {
        $stmt = $pdo->prepare('SELECT * FROM admission_applications WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) json_response(['error' => 'Application not found.'], 404);
        json_response(['application' => map_application($row)]);
    }

    $where = [];
    $params = [];

    if (!empty($_GET['status']) && $_GET['status'] !== 'ALL') {
        $where[] = 'a.status = ?';
        $params[] = $_GET['status'];
    }
    if (($_GET['onlyFranchise'] ?? '') === 'true') {
        // Partner Franchises ONLY (exclude Main Centre ESI-CTR-001 which has 100% direct revenue & no sharing model)
        $where[] = 'a.franchise_id IS NOT NULL AND UPPER(COALESCE(a.franchise_code, "")) != "ESI-CTR-001" AND a.franchise_status IN ("FORWARDED_TO_MAIN", "MAIN_APPROVED", "MAIN_REJECTED")';
    } else {
        // Admissions & Students shows all Main-visible applications (forwarded by centers, approved, rejected, or legacy direct)
        // Un-forwarded franchise applications (PENDING_FRANCHISE, FRANCHISE_APPROVED, FRANCHISE_REJECTED) stay exclusively in that Franchise's dashboard
        $where[] = '(a.franchise_id IS NULL OR a.franchise_status IN ("FORWARDED_TO_MAIN", "MAIN_APPROVED", "MAIN_REJECTED"))';
    }
    if (!empty($_GET['franchiseStatus']) && $_GET['franchiseStatus'] !== 'ALL') {
        $where[] = 'a.franchise_status = ?';
        $params[] = $_GET['franchiseStatus'];
    }
    if (!empty($_GET['q'])) {
        $q = '%' . trim((string)$_GET['q']) . '%';
        $where[] = '(a.full_name LIKE ? OR a.application_ref LIKE ? OR a.enrollment_number LIKE ? OR a.mobile LIKE ? OR a.course_name LIKE ?)';
        array_push($params, $q, $q, $q, $q, $q);
    }

    $sql = 'SELECT a.*, c.duration AS joined_course_duration, c.fee AS joined_course_fee, c.fee_breakdown_json AS joined_fee_breakdown
            FROM admission_applications a
            LEFT JOIN courses c ON c.id = a.course_id';
    if (!empty($where)) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY a.created_at DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $apps = [];
    while ($row = $stmt->fetch()) {
        $mapped = enrich_application($row, map_application($row));
        $mapped['courseDuration'] = $row['joined_course_duration'] ?: '1 Year';
        $apps[] = $mapped;
    }

    json_response(['applications' => $apps]);
}

// POST: public online admission submission OR admin offline student entry
if ($method === 'POST') {
    $body = get_json_body();

    $fullName = trim((string)($body['fullName'] ?? ''));
    $fatherName = trim((string)($body['fatherName'] ?? ''));
    $motherName = trim((string)($body['motherName'] ?? ''));
    $dob = trim((string)($body['dob'] ?? ''));
    $mobile = trim((string)($body['mobile'] ?? ''));
    $email = trim((string)($body['email'] ?? ''));

    if ($fullName === '' || $fatherName === '' || $dob === '' || $mobile === '') {
        json_response(['error' => "Full name, father's name, date of birth, and mobile number are required."], 400);
    }

    $courseId = !empty($body['courseId']) ? trim((string)$body['courseId']) : null;
    $courseName = trim((string)($body['courseName'] ?? ''));
    $courseCode = trim((string)($body['courseCode'] ?? ''));

    if ($courseId) {
        $cStmt = $pdo->prepare('SELECT id, title, code FROM courses WHERE id = ? LIMIT 1');
        $cStmt->execute([$courseId]);
        $cRow = $cStmt->fetch();
        if ($cRow) {
            $courseName = $cRow['title'];
            $courseCode = $cRow['code'];
        } else {
            $courseId = null;
        }
    }

    if ($courseName === '') {
        json_response(['error' => 'Please select a valid course.'], 400);
    }

    $applicationRef = generate_application_ref($pdo);
    $admin = get_optional_admin();
    $isDirectApproved = ($admin !== null && !empty($body['autoApprove']));
    $isOfflineManual = ($admin !== null && !empty($body['offlineSubmission']));
    $enrollmentNumber = null;
    $serialNumber = null;
    $sessionVal = trim((string)($body['session'] ?? 'Jan 2027'));

    // Public online admissions cannot select expired/back sessions
    if ($admin === null && is_back_session_php($sessionVal)) {
        json_response([
            'error' => "Admission for back session \"{$sessionVal}\" is closed. Please select an upcoming session.",
        ], 400);
    }

    if ($isDirectApproved || $isOfflineManual) {
        $manualEnr = strtoupper(trim((string)($body['enrollmentNumber'] ?? '')));
        $manualSer = strtoupper(trim((string)($body['serialNumber'] ?? '')));

        if ($manualEnr === '' || $manualSer === '') {
            json_response([
                'error' => 'For offline / admin enrollment, both Enrollment Number and Serial (Certificate) Number are mandatory.',
            ], 400);
        }

        if (check_duplicate_enrollment_number($pdo, $manualEnr)) {
            json_response([
                'error' => "Enrollment Number \"{$manualEnr}\" already exists! Duplicate enrollment numbers are not allowed.",
            ], 400);
        }
        if (check_duplicate_serial_number($pdo, $manualSer)) {
            json_response([
                'error' => "Serial / Certificate Number \"{$manualSer}\" already exists! Duplicate serial numbers are not allowed.",
            ], 400);
        }

        $enrollmentNumber = $manualEnr;
        $serialNumber = $manualSer;
    } else {
        // Auto-generate course-prefixed Enrollment Number & Serial Number immediately on admission submission
        // so the student's Printable Admission Form displays their official Enrollment No. right away.
        $genNums = generate_course_enrollment_and_serial(
            $pdo,
            $courseId,
            $courseCode ?: null,
            null,
            null,
            $sessionVal
        );
        $enrollmentNumber = $genNums['enrollmentNumber'];
        $serialNumber = $genNums['serialNumber'];
    }
    $approvedAt = $isDirectApproved ? date('Y-m-d H:i:s') : null;

    $qualificationsJson = is_string($body['qualifications'] ?? null)
        ? $body['qualifications']
        : json_encode($body['qualifications'] ?? [], JSON_UNESCAPED_UNICODE);

    $extraDetailsJson = null;
    if (isset($body['extraDetails'])) {
        $extraDetailsJson = is_string($body['extraDetails'])
            ? $body['extraDetails']
            : json_encode($body['extraDetails'], JSON_UNESCAPED_UNICODE);
    }

    // Ensure extra_details_json column exists even if SQL v2 wasn't manually run yet
    try {
        $pdo->exec('ALTER TABLE admission_applications ADD COLUMN extra_details_json LONGTEXT DEFAULT NULL');
    } catch (PDOException $e) {
        // Column already exists
    }

    // Handle mandatory Franchise Study Centre selection for public online admissions
    $franchiseId = !empty($body['franchiseId']) ? trim((string)$body['franchiseId']) : null;
    $franchiseName = null;
    $franchiseCode = null;
    $franchiseStatus = 'DIRECT';
    if ($franchiseId) {
        $fStmt = $pdo->prepare('SELECT id, center_name, center_code FROM franchises WHERE id = ? AND status = "ACTIVE" LIMIT 1');
        $fStmt->execute([$franchiseId]);
        $fRow = $fStmt->fetch();
        if ($fRow) {
            $franchiseName = $fRow['center_name'];
            $franchiseCode = $fRow['center_code'];
            $franchiseStatus = 'PENDING_FRANCHISE';
        } else {
            $franchiseId = null;
        }
    }

    // Public students MUST select a valid active Study Centre / Franchise AND upload Registration Fee payment screenshot
    $paymentScreenshotUrl = !empty($body['paymentScreenshotUrl']) ? (string)$body['paymentScreenshotUrl'] : null;
    $paymentUtr = trim((string)($body['paymentUtr'] ?? ''));
    $regFeePaid = isset($body['registrationFeePaid']) ? max(0, (int)$body['registrationFeePaid']) : ($paymentScreenshotUrl ? 500 : 0);

    if ($admin === null && !$franchiseId) {
        json_response(['error' => 'Please select a valid Authorized Study Centre / Franchise before submitting.'], 400);
    }
    if ($admin === null && empty($paymentScreenshotUrl)) {
        json_response(['error' => 'Registration fee (₹500) payment screenshot is mandatory to submit the admission form.'], 400);
    }
    if ($admin === null && $paymentUtr === '') {
        json_response(['error' => 'UTR / Transaction Reference Number is mandatory to submit the admission form.'], 400);
    }

    $id = generate_cuid();
    $stmt = $pdo->prepare(
        'INSERT INTO admission_applications
        (id, application_ref, status, enrollment_number, serial_number, course_id, course_name, course_code, session, study_mode,
         franchise_id, franchise_name, franchise_code, franchise_status,
         payment_screenshot_url, payment_utr, registration_fee_paid,
         full_name, father_name, mother_name, dob, gender, category, aadhar_number, mobile, email,
         address, city, state, pincode, qualifications_json, extra_details_json, photo_url, signature_url, marksheet_url, id_proof_url, approved_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id,
        $applicationRef,
        $isDirectApproved ? 'APPROVED' : 'PENDING',
        $enrollmentNumber,
        $serialNumber,
        $courseId,
        $courseName,
        $courseCode ?: 'ESI-GEN',
        $sessionVal,
        trim((string)($body['studyMode'] ?? 'Regular')),
        $franchiseId,
        $franchiseName,
        $franchiseCode,
        $franchiseStatus,
        $paymentScreenshotUrl,
        $paymentUtr !== '' ? $paymentUtr : null,
        $regFeePaid,
        $fullName,
        $fatherName,
        $motherName ?: '—',
        $dob,
        trim((string)($body['gender'] ?? 'Male')),
        trim((string)($body['category'] ?? 'General')),
        trim((string)($body['aadharNumber'] ?? '')),
        $mobile,
        $email ?: 'not-provided@empireskillsindia.com',
        trim((string)($body['address'] ?? '')),
        trim((string)($body['city'] ?? '')),
        trim((string)($body['state'] ?? '')),
        trim((string)($body['pincode'] ?? '')),
        $qualificationsJson,
        $extraDetailsJson,
        !empty($body['photoUrl']) ? $body['photoUrl'] : null,
        !empty($body['signatureUrl']) ? $body['signatureUrl'] : null,
        !empty($body['marksheetUrl']) ? $body['marksheetUrl'] : null,
        !empty($body['idProofUrl']) ? $body['idProofUrl'] : null,
        $approvedAt,
    ]);

    $row = $pdo->prepare('SELECT * FROM admission_applications WHERE id = ?');
    $row->execute([$id]);
    $createdRow = $row->fetch();
    sync_application_to_sheets($pdo, $id);
    json_response(['application' => enrich_application($createdRow, map_application($createdRow))], 201);
}

// PATCH / PUT: approve, reject, record fee payments, or update marks [Admin]
if ($method === 'PATCH' || $method === 'PUT') {
    require_admin();
    $id = trim((string)($_GET['id'] ?? ''));
    if ($id === '') json_response(['error' => 'Application id is required.'], 400);

    // Auto-ensure fee & discount columns exist in MySQL without requiring manual SQL import
    foreach ([
        'ALTER TABLE admission_applications ADD COLUMN total_fee INT DEFAULT 0',
        'ALTER TABLE admission_applications ADD COLUMN fee_paid INT DEFAULT 0',
        'ALTER TABLE admission_applications ADD COLUMN fee_payments_json LONGTEXT DEFAULT NULL',
        'ALTER TABLE admission_applications ADD COLUMN discount_percent DECIMAL(5,2) DEFAULT 0',
        'ALTER TABLE admission_applications ADD COLUMN discount_amount INT DEFAULT 0',
    ] as $alterSql) {
        try { $pdo->exec($alterSql); } catch (PDOException $e) {}
    }

    $stmt = $pdo->prepare('SELECT * FROM admission_applications WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $existing = $stmt->fetch();
    if (!$existing) json_response(['error' => 'Application not found.'], 404);

    $body = get_json_body();
    $fields = [];
    $params = [];

    $action = $body['action'] ?? '';
    $status = $body['status'] ?? '';

    if ($action === 'APPROVE' || $status === 'APPROVED') {
        $fields[] = '`status` = ?';
        $params[] = 'APPROVED';
        if (!empty($existing['franchise_id'])) {
            $fields[] = '`franchise_status` = ?';
            $params[] = 'MAIN_APPROVED';
        }
        if (empty($existing['enrollment_number']) || empty($existing['serial_number'])) {
            $genNums = generate_course_enrollment_and_serial(
                $pdo,
                $existing['course_id'] ?? null,
                $existing['course_code'] ?? null,
                $existing['enrollment_number'] ?? null,
                $existing['serial_number'] ?? null,
                $existing['session'] ?? null
            );
            if (empty($existing['enrollment_number'])) {
                $fields[] = '`enrollment_number` = ?';
                $params[] = $genNums['enrollmentNumber'];
            }
            if (empty($existing['serial_number'])) {
                $fields[] = '`serial_number` = ?';
                $params[] = $genNums['serialNumber'];
            }
        }
        if (empty($existing['approved_at'])) {
            $fields[] = '`approved_at` = ?';
            $params[] = date('Y-m-d H:i:s');
        }
    } elseif ($action === 'REJECT' || $status === 'REJECTED') {
        $fields[] = '`status` = ?';
        $params[] = 'REJECTED';
        if (!empty($existing['franchise_id'])) {
            $fields[] = '`franchise_status` = ?';
            $params[] = 'MAIN_REJECTED';
        }
    } elseif ($status === 'PENDING') {
        $fields[] = '`status` = ?';
        $params[] = 'PENDING';
    }

    // Handle Fee Setup, Percentage Discount & Payment Installment Recording (on Approve or Collect Fee)
    if (array_key_exists('discountPercent', $body)) {
        $discPct = max(0.0, min(100.0, round((float)$body['discountPercent'], 2)));
        $fields[] = '`discount_percent` = ?';
        $params[] = $discPct;
    }
    if (array_key_exists('discountAmount', $body)) {
        $fields[] = '`discount_amount` = ?';
        $params[] = max(0, (int)$body['discountAmount']);
    }
    if (array_key_exists('totalFee', $body)) {
        $fields[] = '`total_fee` = ?';
        $params[] = max(0, (int)$body['totalFee']);
    }

    $recordedStudentTxn = null;
    $recordedFrTxn = null;

    if (!empty($body['payment']) && is_array($body['payment'])) {
        $payAmount = max(0, (int)($body['payment']['amount'] ?? 0));
        $existingPayments = [];
        if (!empty($existing['fee_payments_json'])) {
            $decoded = json_decode($existing['fee_payments_json'], true);
            if (is_array($decoded)) $existingPayments = $decoded;
        }
        if ($payAmount > 0) {
            $recordedStudentTxn = [
                'id'         => generate_cuid(),
                'amount'     => $payAmount,
                'feeType'    => trim((string)($body['payment']['feeType'] ?? 'Course Fee')),
                'mode'       => trim((string)($body['payment']['mode'] ?? 'Cash')),
                'receiptNo'  => trim((string)($body['payment']['receiptNo'] ?? '')),
                'date'       => trim((string)($body['payment']['date'] ?? '')) ?: date('Y-m-d'),
                'recordedAt' => date('Y-m-d H:i:s'),
                'remarks'    => trim((string)($body['payment']['remarks'] ?? '')),
            ];
            $existingPayments[] = $recordedStudentTxn;
            $totalPaid = 0;
            foreach ($existingPayments as $p) {
                $totalPaid += (int)($p['amount'] ?? 0);
            }
            $fields[] = '`fee_paid` = ?';
            $params[] = $totalPaid;
            $fields[] = '`fee_payments_json` = ?';
            $params[] = json_encode($existingPayments, JSON_UNESCAPED_UNICODE);
        }
    } elseif (array_key_exists('feePaid', $body)) {
        $fields[] = '`fee_paid` = ?';
        $params[] = max(0, (int)$body['feePaid']);
    }

    // Handle Franchise-to-Main-Admin Settlement Payment Recording (₹500 + 15% Royalty Ledger)
    if (!empty($body['franchisePayment']) && is_array($body['franchisePayment'])) {
        $frPayAmount = max(0, (int)($body['franchisePayment']['amount'] ?? 0));
        $existingFrPayments = [];
        if (!empty($existing['franchise_payments_json'])) {
            $decodedFr = json_decode($existing['franchise_payments_json'], true);
            if (is_array($decodedFr)) $existingFrPayments = $decodedFr;
        }
        if ($frPayAmount > 0) {
            $recordedFrTxn = [
                'id'         => generate_cuid(),
                'amount'     => $frPayAmount,
                'feeType'    => trim((string)($body['franchisePayment']['feeType'] ?? '15% Royalty Settlement')),
                'mode'       => trim((string)($body['franchisePayment']['mode'] ?? 'UPI')),
                'receiptNo'  => trim((string)($body['franchisePayment']['receiptNo'] ?? '')),
                'date'       => trim((string)($body['franchisePayment']['date'] ?? '')) ?: date('Y-m-d'),
                'recordedAt' => date('Y-m-d H:i:s'),
                'remarks'    => trim((string)($body['franchisePayment']['remarks'] ?? '')),
            ];
            $existingFrPayments[] = $recordedFrTxn;
            $totalFrPaid = 0;
            foreach ($existingFrPayments as $fp) {
                $totalFrPaid += (int)($fp['amount'] ?? 0);
            }
            $fields[] = '`franchise_paid_to_main` = ?';
            $params[] = $totalFrPaid;
            $fields[] = '`franchise_payments_json` = ?';
            $params[] = json_encode($existingFrPayments, JSON_UNESCAPED_UNICODE);
        }
    }

    if (array_key_exists('remarks', $body)) {
        $fields[] = '`remarks` = ?';
        $params[] = (string)$body['remarks'];
    }
    if (array_key_exists('isCompleted', $body)) {
        $fields[] = '`is_completed` = ?';
        $params[] = $body['isCompleted'] ? 1 : 0;
    }
    if (array_key_exists('marksObtained', $body)) {
        $fields[] = '`marks_obtained` = ?';
        $params[] = (int)$body['marksObtained'];
    }
    if (array_key_exists('totalMarks', $body)) {
        $fields[] = '`total_marks` = ?';
        $params[] = (int)$body['totalMarks'];
    }
    if (array_key_exists('percentage', $body)) {
        $pct = (float)$body['percentage'];
        $fields[] = '`percentage` = ?';
        $params[] = $pct;
        if (!array_key_exists('grade', $body)) {
            $fields[] = '`grade` = ?';
            $params[] = compute_grade($pct);
        }
    }
    if (array_key_exists('grade', $body)) {
        $fields[] = '`grade` = ?';
        $params[] = trim((string)$body['grade']);
    }
    if (array_key_exists('completionDate', $body)) {
        $fields[] = '`completion_date` = ?';
        $params[] = trim((string)$body['completionDate']);
    }
    if (array_key_exists('resultJson', $body)) {
        $fields[] = '`result_json` = ?';
        $params[] = is_string($body['resultJson']) ? $body['resultJson'] : json_encode($body['resultJson'], JSON_UNESCAPED_UNICODE);
    }

    // Full Student Profile & Academic Details Edit [Admin]
    $certSyncFields = [];
    $certSyncParams = [];

    if (array_key_exists('fullName', $body)) {
        $val = trim((string)$body['fullName']);
        if ($val === '') json_response(['error' => 'Student Full Name cannot be empty.'], 400);
        $fields[] = '`full_name` = ?';
        $params[] = $val;
        $certSyncFields[] = '`student_name` = ?';
        $certSyncParams[] = $val;
    }
    if (array_key_exists('fatherName', $body)) {
        $val = trim((string)$body['fatherName']);
        if ($val === '') json_response(['error' => "Father's Name cannot be empty."], 400);
        $fields[] = '`father_name` = ?';
        $params[] = $val;
        $certSyncFields[] = '`father_name` = ?';
        $certSyncParams[] = $val;
    }
    if (array_key_exists('motherName', $body)) {
        $val = trim((string)$body['motherName']);
        $fields[] = '`mother_name` = ?';
        $params[] = $val !== '' ? $val : '—';
        $certSyncFields[] = '`mother_name` = ?';
        $certSyncParams[] = $val !== '' ? $val : '—';
    }
    if (array_key_exists('dob', $body)) {
        $rawDob = trim((string)$body['dob']);
        if (preg_match('/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/', $rawDob, $dm)) {
            $rawDob = $dm[3] . '-' . $dm[2] . '-' . $dm[1];
        }
        $fields[] = '`dob` = ?';
        $params[] = $rawDob;
        $certSyncFields[] = '`dob` = ?';
        $certSyncParams[] = $rawDob;
    }
    if (array_key_exists('gender', $body)) {
        $fields[] = '`gender` = ?';
        $params[] = trim((string)$body['gender']) ?: 'Male';
    }
    if (array_key_exists('category', $body)) {
        $fields[] = '`category` = ?';
        $params[] = trim((string)$body['category']) ?: 'General';
    }
    if (array_key_exists('aadharNumber', $body)) {
        $fields[] = '`aadhar_number` = ?';
        $params[] = trim((string)$body['aadharNumber']);
    }
    if (array_key_exists('mobile', $body)) {
        $fields[] = '`mobile` = ?';
        $params[] = trim((string)$body['mobile']);
    }
    if (array_key_exists('email', $body)) {
        $fields[] = '`email` = ?';
        $params[] = trim((string)$body['email']);
    }
    if (array_key_exists('address', $body)) {
        $fields[] = '`address` = ?';
        $params[] = trim((string)$body['address']);
    }
    if (array_key_exists('city', $body)) {
        $fields[] = '`city` = ?';
        $params[] = trim((string)$body['city']);
    }
    if (array_key_exists('state', $body)) {
        $fields[] = '`state` = ?';
        $params[] = trim((string)$body['state']);
    }
    if (array_key_exists('pincode', $body)) {
        $fields[] = '`pincode` = ?';
        $params[] = trim((string)$body['pincode']);
    }
    if (array_key_exists('session', $body)) {
        $fields[] = '`session` = ?';
        $params[] = trim((string)$body['session']);
    }
    if (array_key_exists('studyMode', $body)) {
        $fields[] = '`study_mode` = ?';
        $params[] = trim((string)$body['studyMode']) ?: 'Regular';
    }
    if (array_key_exists('enrollmentNumber', $body)) {
        $enr = strtoupper(trim((string)$body['enrollmentNumber']));
        if ($enr !== '' && strcasecmp($enr, (string)($existing['enrollment_number'] ?? '')) !== 0) {
            $dupStmt = $pdo->prepare('SELECT id FROM admission_applications WHERE UPPER(enrollment_number) = ? AND id != ? LIMIT 1');
            $dupStmt->execute([$enr, $id]);
            if ($dupStmt->fetch()) {
                json_response(['error' => "Enrollment Number {$enr} is already assigned to another student."], 409);
            }
        }
        $fields[] = '`enrollment_number` = ?';
        $params[] = $enr !== '' ? $enr : null;
        if ($enr !== '') {
            $certSyncFields[] = '`enrollment_number` = ?';
            $certSyncParams[] = $enr;
        }
    }
    if (array_key_exists('serialNumber', $body)) {
        $ser = strtoupper(trim((string)$body['serialNumber']));
        $fields[] = '`serial_number` = ?';
        $params[] = $ser !== '' ? $ser : null;
    }
    if (array_key_exists('courseId', $body)) {
        $newCourseId = trim((string)$body['courseId']);
        if ($newCourseId !== '') {
            $cStmt = $pdo->prepare('SELECT id, title, code FROM courses WHERE id = ? LIMIT 1');
            $cStmt->execute([$newCourseId]);
            $cRow = $cStmt->fetch();
            if ($cRow) {
                $fields[] = '`course_id` = ?';
                $params[] = $cRow['id'];
                $fields[] = '`course_name` = ?';
                $params[] = $cRow['title'];
                $fields[] = '`course_code` = ?';
                $params[] = $cRow['code'];
                $certSyncFields[] = '`course_name` = ?';
                $certSyncParams[] = $cRow['title'];
                $certSyncFields[] = '`course_code` = ?';
                $certSyncParams[] = $cRow['code'];
            }
        }
    } else {
        if (array_key_exists('courseName', $body)) {
            $cn = trim((string)$body['courseName']);
            $fields[] = '`course_name` = ?';
            $params[] = $cn;
            $certSyncFields[] = '`course_name` = ?';
            $certSyncParams[] = $cn;
        }
        if (array_key_exists('courseCode', $body)) {
            $cc = trim((string)$body['courseCode']);
            $fields[] = '`course_code` = ?';
            $params[] = $cc;
            $certSyncFields[] = '`course_code` = ?';
            $certSyncParams[] = $cc;
        }
    }
    if (array_key_exists('franchiseId', $body)) {
        $newFrId = trim((string)($body['franchiseId'] ?? ''));
        if ($newFrId === '') {
            $fields[] = '`franchise_id` = ?';
            $params[] = null;
            $fields[] = '`franchise_name` = ?';
            $params[] = null;
            $fields[] = '`franchise_code` = ?';
            $params[] = null;
        } else {
            $frStmt = $pdo->prepare('SELECT id, center_name, center_code FROM franchises WHERE id = ? LIMIT 1');
            $frStmt->execute([$newFrId]);
            $frRow = $frStmt->fetch();
            if ($frRow) {
                $fields[] = '`franchise_id` = ?';
                $params[] = $frRow['id'];
                $fields[] = '`franchise_name` = ?';
                $params[] = $frRow['center_name'];
                $fields[] = '`franchise_code` = ?';
                $params[] = $frRow['center_code'];
            }
        }
    }
    if (array_key_exists('extraDetailsJson', $body)) {
        $fields[] = '`extra_details_json` = ?';
        $params[] = is_string($body['extraDetailsJson'])
            ? $body['extraDetailsJson']
            : json_encode($body['extraDetailsJson'], JSON_UNESCAPED_UNICODE);
    }
    if (array_key_exists('qualificationsJson', $body)) {
        $fields[] = '`qualifications_json` = ?';
        $params[] = is_string($body['qualificationsJson'])
            ? $body['qualificationsJson']
            : json_encode($body['qualificationsJson'], JSON_UNESCAPED_UNICODE);
    }
    if (array_key_exists('photoUrl', $body)) {
        $pUrl = !empty($body['photoUrl']) ? (string)$body['photoUrl'] : null;
        $fields[] = '`photo_url` = ?';
        $params[] = $pUrl;
        $certSyncFields[] = '`photo_url` = ?';
        $certSyncParams[] = $pUrl;
    }
    if (array_key_exists('signatureUrl', $body)) {
        $fields[] = '`signature_url` = ?';
        $params[] = !empty($body['signatureUrl']) ? (string)$body['signatureUrl'] : null;
    }
    if (array_key_exists('marksheetUrl', $body)) {
        $fields[] = '`marksheet_url` = ?';
        $params[] = !empty($body['marksheetUrl']) ? (string)$body['marksheetUrl'] : null;
    }
    if (array_key_exists('idProofUrl', $body)) {
        $fields[] = '`id_proof_url` = ?';
        $params[] = !empty($body['idProofUrl']) ? (string)$body['idProofUrl'] : null;
    }

    if (!empty($fields)) {
        $params[] = $id;
        $pdo->prepare('UPDATE admission_applications SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
    }
    if (!empty($certSyncFields)) {
        try {
            $certSyncParams[] = $id;
            $pdo->prepare('UPDATE certificates SET ' . implode(', ', $certSyncFields) . ' WHERE application_id = ?')->execute($certSyncParams);
        } catch (PDOException $e) {
            // Ignore if certificates table doesn't exist or has no matching row
        }
    }

    $upd = $pdo->prepare(
        'SELECT a.*, c.duration AS joined_course_duration, c.fee AS joined_course_fee, c.fee_breakdown_json AS joined_fee_breakdown
         FROM admission_applications a
         LEFT JOIN courses c ON c.id = a.course_id
         WHERE a.id = ?'
    );
    $upd->execute([$id]);
    $updRow = $upd->fetch();
    if ($updRow) {
        if ($recordedStudentTxn !== null) {
            send_student_payment_receipt($pdo, $updRow, $recordedStudentTxn);
        }
        if ($recordedFrTxn !== null) {
            send_franchise_royalty_receipt($pdo, $updRow, $recordedFrTxn);
        } elseif (
            ($action === 'APPROVE' || $status === 'APPROVED') &&
            ($existing['status'] ?? '') !== 'APPROVED' &&
            !empty($existing['franchise_id']) &&
            !empty($updRow['franchise_paid_to_main']) &&
            (int)$updRow['franchise_paid_to_main'] > 0
        ) {
            $fwdAmt = (int)$updRow['franchise_paid_to_main'];
            $fwdType = 'Initial Forward Payment';
            $fwdUtr = (string)($updRow['franchise_forward_utr'] ?? '');
            $fwdDate = date('Y-m-d');
            if (!empty($updRow['franchise_payments_json'])) {
                $decFr = json_decode($updRow['franchise_payments_json'], true);
                if (is_array($decFr) && count($decFr) > 0) {
                    $firstTxn = $decFr[0];
                    if ((int)($firstTxn['amount'] ?? 0) > 0) {
                        $fwdAmt = (int)$firstTxn['amount'];
                    }
                    if (!empty($firstTxn['feeType'])) $fwdType = (string)$firstTxn['feeType'];
                    if (!empty($firstTxn['receiptNo'])) $fwdUtr = (string)$firstTxn['receiptNo'];
                    if (!empty($firstTxn['date'])) $fwdDate = (string)$firstTxn['date'];
                }
            }
            send_franchise_royalty_receipt($pdo, $updRow, [
                'amount'    => $fwdAmt,
                'feeType'   => $fwdType,
                'mode'      => 'UPI / Bank',
                'receiptNo' => $fwdUtr,
                'date'      => $fwdDate,
            ]);
        }
    }
    $mappedUpd = enrich_application($updRow, map_application($updRow));
    $mappedUpd['courseDuration'] = $updRow['joined_course_duration'] ?: '1 Year';
    sync_application_to_sheets($pdo, $id);
    json_response(['application' => $mappedUpd]);
}

// DELETE [Admin]
if ($method === 'DELETE') {
    require_admin();
    $id = trim((string)($_GET['id'] ?? ''));
    if ($id === '') json_response(['error' => 'Application id is required.'], 400);
    $pdo->prepare('DELETE FROM admission_applications WHERE id = ?')->execute([$id]);
    json_response(['success' => true]);
}

json_response(['error' => 'Method not allowed.'], 405);
