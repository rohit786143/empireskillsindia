<?php
require_once __DIR__ . '/config.php';

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$pdo = get_db();

function ensure_course_templates_table(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $marker = __DIR__ . '/.course_templates_v1.done';
    if (is_file($marker)) {
        $checked = true;
        return;
    }
    try {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `course_pdf_templates` (
              `course_id` VARCHAR(64) NOT NULL,
              `diploma_pdf_path` VARCHAR(255) DEFAULT NULL,
              `diploma_fields_json` LONGTEXT DEFAULT NULL,
              `marksheet_pdf_path` VARCHAR(255) DEFAULT NULL,
              `marksheet_fields_json` LONGTEXT DEFAULT NULL,
              `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (`course_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
        $checked = true;
        @file_put_contents($marker, date('Y-m-d H:i:s'));
    } catch (PDOException $e) {}
}

function templates_upload_dir(): string {
    $dir = __DIR__ . '/uploads/templates';
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    return $dir;
}

function resolve_course_id(PDO $pdo, string $courseId, string $courseCode = '', string $courseName = ''): string {
    if ($courseId !== '') return $courseId;
    if ($courseCode !== '') {
        $s = $pdo->prepare('SELECT id FROM courses WHERE UPPER(TRIM(code)) = ? LIMIT 1');
        $s->execute([strtoupper(trim($courseCode))]);
        $found = $s->fetchColumn();
        if ($found) return (string)$found;
    }
    if ($courseName !== '') {
        $s = $pdo->prepare('SELECT id FROM courses WHERE LOWER(TRIM(title)) = ? LIMIT 1');
        $s->execute([strtolower(trim($courseName))]);
        $found = $s->fetchColumn();
        if ($found) return (string)$found;
    }
    return '';
}

function format_template_row(string $courseId, ?array $row): array {
    $dipPath = $row['diploma_pdf_path'] ?? null;
    $msPath = $row['marksheet_pdf_path'] ?? null;
    $hasDip = !empty($dipPath) && is_file(__DIR__ . '/' . ltrim((string)$dipPath, '/'));
    $hasMs = !empty($msPath) && is_file(__DIR__ . '/' . ltrim((string)$msPath, '/'));

    $dipFields = [];
    if (!empty($row['diploma_fields_json'])) {
        $dec = json_decode((string)$row['diploma_fields_json'], true);
        if (is_array($dec)) $dipFields = $dec;
    }
    $msFields = [];
    if (!empty($row['marksheet_fields_json'])) {
        $dec = json_decode((string)$row['marksheet_fields_json'], true);
        if (is_array($dec)) $msFields = $dec;
    }

    $v = !empty($row['updated_at']) ? strtotime((string)$row['updated_at']) : time();

    return [
        'courseId'        => $courseId,
        'hasDiplomaPdf'   => $hasDip,
        'hasMarksheetPdf' => $hasMs,
        'diplomaPdfUrl'   => $hasDip ? ("/php-api/course-templates.php?courseId=" . rawurlencode($courseId) . "&file=diploma&v=" . $v) : null,
        'marksheetPdfUrl' => $hasMs ? ("/php-api/course-templates.php?courseId=" . rawurlencode($courseId) . "&file=marksheet&v=" . $v) : null,
        'diplomaFields'   => $dipFields,
        'marksheetFields' => $msFields,
        'updatedAt'       => $row['updated_at'] ?? null,
    ];
}

ensure_course_templates_table($pdo);
$method = $_SERVER['REQUEST_METHOD'];

// GET: Stream raw PDF OR return template metadata / summary
if ($method === 'GET') {
    if (($_GET['summary'] ?? '') === '1') {
        $rows = $pdo->query('SELECT course_id, diploma_pdf_path, marksheet_pdf_path FROM course_pdf_templates')->fetchAll();
        $map = [];
        foreach ($rows as $r) {
            $dipPath = $r['diploma_pdf_path'] ?? null;
            $msPath = $r['marksheet_pdf_path'] ?? null;
            $map[$r['course_id']] = [
                'hasDiplomaPdf'   => !empty($dipPath) && is_file(__DIR__ . '/' . ltrim((string)$dipPath, '/')),
                'hasMarksheetPdf' => !empty($msPath) && is_file(__DIR__ . '/' . ltrim((string)$msPath, '/')),
            ];
        }
        json_response(['summary' => $map]);
    }

    $courseId = resolve_course_id(
        $pdo,
        trim((string)($_GET['courseId'] ?? '')),
        trim((string)($_GET['courseCode'] ?? '')),
        trim((string)($_GET['courseName'] ?? ''))
    );
    if ($courseId === '') {
        json_response(['template' => null]);
    }

    $stmt = $pdo->prepare('SELECT * FROM course_pdf_templates WHERE course_id = ? LIMIT 1');
    $stmt->execute([$courseId]);
    $row = $stmt->fetch() ?: null;

    $fileDoc = strtolower(trim((string)($_GET['file'] ?? '')));
    if ($fileDoc === 'diploma' || $fileDoc === 'marksheet') {
        $relPath = $fileDoc === 'diploma' ? ($row['diploma_pdf_path'] ?? '') : ($row['marksheet_pdf_path'] ?? '');
        $absPath = $relPath !== '' ? (__DIR__ . '/' . ltrim((string)$relPath, '/')) : '';
        if ($absPath === '' || !is_file($absPath)) {
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode(['error' => 'PDF template not found.']);
            exit;
        }
        header('Content-Type: application/pdf');
        header('Content-Length: ' . filesize($absPath));
        header('Content-Disposition: inline; filename="' . basename($absPath) . '"');
        readfile($absPath);
        exit;
    }

    json_response(['template' => format_template_row($courseId, $row)]);
}

// POST: Upload PDF or Save Field Coordinates [Admin]
if ($method === 'POST' || $method === 'PUT') {
    require_admin();
    $action = strtolower(trim((string)($_GET['action'] ?? '')));

    if ($action === 'upload') {
        $courseId = trim((string)($_POST['courseId'] ?? $_GET['courseId'] ?? ''));
        $doc = strtolower(trim((string)($_POST['doc'] ?? $_GET['doc'] ?? '')));
        $rawBytes = null;

        if (!empty($_FILES['pdf']['tmp_name']) && is_uploaded_file($_FILES['pdf']['tmp_name'])) {
            if ((int)$_FILES['pdf']['size'] > 12 * 1024 * 1024) {
                json_response(['error' => 'PDF file must be under 12 MB.'], 400);
            }
            $rawBytes = file_get_contents($_FILES['pdf']['tmp_name']);
        } else {
            $body = get_json_body();
            if ($courseId === '') $courseId = trim((string)($body['courseId'] ?? ''));
            if ($doc === '') $doc = strtolower(trim((string)($body['doc'] ?? '')));
            $b64 = (string)($body['pdfBase64'] ?? '');
            if ($b64 !== '') {
                if (strpos($b64, ',') !== false) {
                    $b64 = substr($b64, strpos($b64, ',') + 1);
                }
                $rawBytes = base64_decode($b64, true);
            }
        }

        if ($courseId === '' || !in_array($doc, ['diploma', 'marksheet'], true)) {
            json_response(['error' => 'Valid courseId and doc (diploma/marksheet) are required.'], 400);
        }
        if ($rawBytes === null || $rawBytes === false || substr($rawBytes, 0, 5) !== '%PDF-') {
            json_response(['error' => 'Please upload a valid PDF file.'], 400);
        }
        if (strlen($rawBytes) > 12 * 1024 * 1024) {
            json_response(['error' => 'PDF file must be under 12 MB.'], 400);
        }

        $safeId = preg_replace('/[^a-zA-Z0-9_\-]/', '_', $courseId);
        $fileName = "{$safeId}_{$doc}.pdf";
        $absPath = templates_upload_dir() . '/' . $fileName;
        $relPath = 'uploads/templates/' . $fileName;

        if (@file_put_contents($absPath, $rawBytes) === false) {
            json_response(['error' => 'Server could not save PDF file. Check uploads/templates permissions.'], 500);
        }

        $col = $doc === 'diploma' ? 'diploma_pdf_path' : 'marksheet_pdf_path';
        $pdo->prepare(
            "INSERT INTO course_pdf_templates (course_id, {$col})
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE {$col} = VALUES({$col})"
        )->execute([$courseId, $relPath]);

        $stmt = $pdo->prepare('SELECT * FROM course_pdf_templates WHERE course_id = ? LIMIT 1');
        $stmt->execute([$courseId]);
        json_response([
            'success'  => true,
            'template' => format_template_row($courseId, $stmt->fetch() ?: null),
            'message'  => ucfirst($doc) . ' PDF template uploaded successfully!',
        ]);
    }

    if ($action === 'save-layout') {
        $body = get_json_body();
        $courseId = trim((string)($body['courseId'] ?? $_GET['courseId'] ?? ''));
        $doc = strtolower(trim((string)($body['doc'] ?? $_GET['doc'] ?? '')));
        $fields = $body['fields'] ?? [];

        if ($courseId === '' || !in_array($doc, ['diploma', 'marksheet'], true)) {
            json_response(['error' => 'Valid courseId and doc (diploma/marksheet) are required.'], 400);
        }
        if (!is_array($fields)) $fields = [];

        $col = $doc === 'diploma' ? 'diploma_fields_json' : 'marksheet_fields_json';
        $json = json_encode($fields, JSON_UNESCAPED_UNICODE);

        $pdo->prepare(
            "INSERT INTO course_pdf_templates (course_id, {$col})
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE {$col} = VALUES({$col})"
        )->execute([$courseId, $json]);

        $stmt = $pdo->prepare('SELECT * FROM course_pdf_templates WHERE course_id = ? LIMIT 1');
        $stmt->execute([$courseId]);
        json_response([
            'success'  => true,
            'template' => format_template_row($courseId, $stmt->fetch() ?: null),
            'message'  => ucfirst($doc) . ' field positions saved!',
        ]);
    }

    json_response(['error' => 'Invalid action.'], 400);
}

// DELETE: Remove diploma or marksheet PDF template [Admin]
if ($method === 'DELETE') {
    require_admin();
    $courseId = trim((string)($_GET['courseId'] ?? ''));
    $doc = strtolower(trim((string)($_GET['doc'] ?? '')));
    if ($courseId === '' || !in_array($doc, ['diploma', 'marksheet'], true)) {
        json_response(['error' => 'Valid courseId and doc are required.'], 400);
    }

    $stmt = $pdo->prepare('SELECT * FROM course_pdf_templates WHERE course_id = ? LIMIT 1');
    $stmt->execute([$courseId]);
    $row = $stmt->fetch();
    if ($row) {
        $rel = $doc === 'diploma' ? ($row['diploma_pdf_path'] ?? '') : ($row['marksheet_pdf_path'] ?? '');
        if ($rel !== '') {
            $abs = __DIR__ . '/' . ltrim((string)$rel, '/');
            if (is_file($abs)) @unlink($abs);
        }
        if ($doc === 'diploma') {
            $pdo->prepare('UPDATE course_pdf_templates SET diploma_pdf_path = NULL, diploma_fields_json = NULL WHERE course_id = ?')
                ->execute([$courseId]);
        } else {
            $pdo->prepare('UPDATE course_pdf_templates SET marksheet_pdf_path = NULL, marksheet_fields_json = NULL WHERE course_id = ?')
                ->execute([$courseId]);
        }
    }

    $stmt->execute([$courseId]);
    json_response([
        'success'  => true,
        'template' => format_template_row($courseId, $stmt->fetch() ?: null),
    ]);
}

json_response(['error' => 'Method not allowed.'], 405);
