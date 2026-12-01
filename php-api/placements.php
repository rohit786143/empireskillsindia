<?php
require_once __DIR__ . '/config.php';

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$pdo = get_db();

function ensure_placements_table(PDO $pdo): void {
    try {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `student_placements` (
              `id` VARCHAR(64) NOT NULL,
              `student_name` VARCHAR(191) NOT NULL,
              `course_name` VARCHAR(191) NOT NULL DEFAULT "",
              `designation` VARCHAR(191) NOT NULL DEFAULT "",
              `company_name` VARCHAR(191) NOT NULL,
              `location` VARCHAR(191) NOT NULL DEFAULT "",
              `package_text` VARCHAR(64) NOT NULL DEFAULT "",
              `photo_url` LONGTEXT DEFAULT NULL,
              `sort_order` INT NOT NULL DEFAULT 0,
              `is_active` TINYINT(1) NOT NULL DEFAULT 1,
              `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `placement_settings` (
              `id` VARCHAR(32) NOT NULL,
              `style` VARCHAR(32) NOT NULL DEFAULT "classic",
              `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
    } catch (PDOException $e) {}
}

function get_placement_style(PDO $pdo): string {
    $valid = ['classic', 'portrait', 'horizontal', 'dark-executive', 'minimal'];
    try {
        $val = $pdo->query('SELECT style FROM placement_settings WHERE id = "main" LIMIT 1')->fetchColumn();
        if ($val && in_array((string)$val, $valid, true)) {
            return (string)$val;
        }
    } catch (PDOException $e) {}
    return 'classic';
}

function seed_default_placements_if_empty(PDO $pdo): void {
    try {
        $cnt = (int)$pdo->query('SELECT COUNT(*) FROM student_placements')->fetchColumn();
        if ($cnt > 0) return;

        $defaults = [
            ['pl_01', 'Rohit Thakur', 'Diploma in Computer Application (DCA)', 'Data Entry & MIS Executive', 'Tech Mahindra BPS', 'Chandigarh', '₹2.8 LPA', '/reviews/student-01.jpg', 1],
            ['pl_02', 'Priya Sharma', 'Diploma in Financial Accounting (TallyPrime)', 'Junior Accounts Executive', 'Bajaj Finserv', 'Mohali', '₹3.2 LPA', '/reviews/student-02.jpg', 2],
            ['pl_03', 'Vikram Verma', 'Advanced Diploma in Computer Application (ADCA)', 'IT Support Specialist', 'Wipro Digital Operations', 'Noida', '₹3.6 LPA', '/reviews/student-03.jpg', 3],
            ['pl_04', 'Anjali Katoch', 'Diploma in Hair & Skin Care', 'Senior Beauty & Skin Therapist', 'VLCC Wellness Center', 'Shimla', '₹2.6 LPA', '/reviews/student-04.jpg', 4],
            ['pl_05', 'Saurabh Chauhan', 'Diploma in Stenography', 'Office Assistant & Stenographer', 'HP State Co-op Bank (Outsourced)', 'Mandi', '₹3.0 LPA', '/reviews/student-05.jpg', 5],
            ['pl_06', 'Neha Kumari', 'Diploma in Fashion Designing', 'Assistant Apparel Designer', 'Vardhman Textiles Ltd.', 'Baddi', '₹3.1 LPA', '/reviews/student-06.jpg', 6],
            ['pl_07', 'Aakash Rana', "'O' Level (NIELIT)", 'Junior Software Associate', 'Infosys BPM', 'Chandigarh', '₹3.8 LPA', '/placements/placed-07.jpg', 7],
            ['pl_08', 'Meenakshi Devi', 'Diploma in Nursery Teacher Training (NTT)', 'Pre-Primary Educator', 'DAV Public School', 'Mandi', '₹2.5 LPA', '/placements/placed-08.jpg', 8],
            ['pl_09', 'Deepak Kashyap', 'Diploma in Computer Hardware & Networking', 'Network Support Engineer', 'Airtel Enterprise Services', 'Gurugram', '₹3.5 LPA', '/placements/placed-09.jpg', 9],
            ['pl_10', 'Kiran Bala', 'Diploma in Cosmetology', 'Salon & Cosmetology Executive', 'Lakmé Salon', 'Chandigarh', '₹2.9 LPA', '/placements/placed-10.jpg', 10],
        ];

        $ins = $pdo->prepare(
            'INSERT INTO student_placements
             (id, student_name, course_name, designation, company_name, location, package_text, photo_url, sort_order, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
        );
        foreach ($defaults as $d) {
            $ins->execute($d);
        }
    } catch (PDOException $e) {}
}

function map_placement(array $r): array {
    return [
        'id'          => $r['id'],
        'studentName' => $r['student_name'],
        'courseName'  => $r['course_name'],
        'designation' => $r['designation'],
        'companyName' => $r['company_name'],
        'location'    => $r['location'],
        'packageText' => $r['package_text'],
        'photoUrl'    => $r['photo_url'] ?: null,
        'sortOrder'   => (int)$r['sort_order'],
        'isActive'    => (int)$r['is_active'] === 1,
        'createdAt'   => $r['created_at'],
    ];
}

ensure_placements_table($pdo);
seed_default_placements_if_empty($pdo);

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $showAll = ($_GET['all'] ?? '') === 'true';
    $sql = 'SELECT * FROM student_placements' . ($showAll ? '' : ' WHERE is_active = 1') . ' ORDER BY sort_order ASC, created_at DESC';
    $rows = $pdo->query($sql)->fetchAll();
    json_response([
        'placements' => array_map('map_placement', $rows),
        'style'      => get_placement_style($pdo),
    ]);
}

if ($method === 'POST') {
    require_admin();
    $body = get_json_body();
    if (($_GET['action'] ?? '') === 'set-style' || !empty($body['setStyle'])) {
        $style = trim((string)($body['style'] ?? 'classic'));
        $valid = ['classic', 'portrait', 'horizontal', 'dark-executive', 'minimal'];
        if (!in_array($style, $valid, true)) {
            json_response(['error' => 'Invalid placement style.'], 400);
        }
        $pdo->prepare(
            'INSERT INTO placement_settings (id, style) VALUES ("main", ?)
             ON DUPLICATE KEY UPDATE style = VALUES(style)'
        )->execute([$style]);
        json_response(['success' => true, 'style' => $style]);
    }
    $studentName = trim((string)($body['studentName'] ?? ''));
    $companyName = trim((string)($body['companyName'] ?? ''));
    if ($studentName === '' || $companyName === '') {
        json_response(['error' => 'Student Name and Company / Organization Name are required.'], 400);
    }

    $id = generate_cuid();
    $stmt = $pdo->prepare(
        'INSERT INTO student_placements
         (id, student_name, course_name, designation, company_name, location, package_text, photo_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $id,
        $studentName,
        trim((string)($body['courseName'] ?? '')),
        trim((string)($body['designation'] ?? '')),
        $companyName,
        trim((string)($body['location'] ?? '')),
        trim((string)($body['packageText'] ?? '')),
        !empty($body['photoUrl']) ? (string)$body['photoUrl'] : null,
        (int)($body['sortOrder'] ?? 0),
        isset($body['isActive']) ? ($body['isActive'] ? 1 : 0) : 1,
    ]);

    $row = $pdo->prepare('SELECT * FROM student_placements WHERE id = ? LIMIT 1');
    $row->execute([$id]);
    json_response(['placement' => map_placement($row->fetch())], 201);
}

if ($method === 'PATCH' || $method === 'PUT') {
    require_admin();
    $id = trim((string)($_GET['id'] ?? ''));
    if ($id === '') json_response(['error' => 'Placement id is required.'], 400);

    $body = get_json_body();
    $fields = [];
    $params = [];
    $colMap = [
        'studentName' => 'student_name',
        'courseName'  => 'course_name',
        'designation' => 'designation',
        'companyName' => 'company_name',
        'location'    => 'location',
        'packageText' => 'package_text',
        'photoUrl'    => 'photo_url',
    ];
    foreach ($colMap as $jsonKey => $col) {
        if (array_key_exists($jsonKey, $body)) {
            $fields[] = "`{$col}` = ?";
            $params[] = $jsonKey === 'photoUrl'
                ? (!empty($body[$jsonKey]) ? (string)$body[$jsonKey] : null)
                : trim((string)$body[$jsonKey]);
        }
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
        $pdo->prepare('UPDATE student_placements SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
    }

    $row = $pdo->prepare('SELECT * FROM student_placements WHERE id = ? LIMIT 1');
    $row->execute([$id]);
    $found = $row->fetch();
    if (!$found) json_response(['error' => 'Placement record not found.'], 404);
    json_response(['placement' => map_placement($found)]);
}

if ($method === 'DELETE') {
    require_admin();
    $id = trim((string)($_GET['id'] ?? ''));
    if ($id === '') json_response(['error' => 'Placement id is required.'], 400);
    $pdo->prepare('DELETE FROM student_placements WHERE id = ?')->execute([$id]);
    json_response(['success' => true]);
}

json_response(['error' => 'Method not allowed.'], 405);
