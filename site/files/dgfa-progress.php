<?php
declare(strict_types=1);

// Shared checkbox state for the DGFA and BMS review pages.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    reply(405, ['error' => 'Method not allowed']);
}

$scope = $_GET['scope'] ?? '';
if (!is_string($scope) || !preg_match('/\A(?:dgfa|bms-[a-f0-9]{16})\z/', $scope)) {
    reply(400, ['error' => 'Invalid progress scope']);
}

$documentRoot = $_SERVER['DOCUMENT_ROOT'] ?? '';
$public = $documentRoot !== '' ? realpath($documentRoot) : false;
if ($public === false || dirname($public) === $public) {
    reply(503, ['error' => 'Shared progress is unavailable']);
}
$private = dirname($public);
$keyFile = $private . '/dgfa-progress-key.txt';
$key = trim((string) @file_get_contents($keyFile));
if ($key === '') {
    reply(503, ['error' => 'Shared progress has not been configured']);
}

if ($method === 'POST') {
    if (!hash_equals($key, $_SERVER['HTTP_X_DGFA_PROGRESS_CODE'] ?? '')) {
        reply(403, ['error' => 'Edit code required']);
    }
    $body = file_get_contents('php://input', false, null, 0, 262145);
    if ($body === false || strlen($body) > 262144) {
        reply(413, ['error' => 'Progress request is too large']);
    }
    $data = json_decode($body, true, 8);
    $keys = $data['keys'] ?? null;
    $checked = $data['checked'] ?? null;
    if (!is_array($keys) || count($keys) > 2000 || !is_bool($checked)) {
        reply(400, ['error' => 'Invalid progress update']);
    }
    foreach ($keys as $item) {
        if (!is_string($item) || !preg_match('/\A[A-Za-z0-9_.%:-]{1,160}\z/', $item)) {
            reply(400, ['error' => 'Invalid progress ID']);
        }
    }
    if ($keys === []) {
        reply(200, ['saved' => true]);
    }
}

try {
    $directory = $private . '/.dgfa-progress';
    if (!is_dir($directory) && !@mkdir($directory, 0700) && !is_dir($directory)) {
        throw new RuntimeException('Unable to create progress directory');
    }
    $resolved = realpath($directory);
    if ($resolved === false || $resolved === $public || dirname($resolved) !== $private) {
        throw new RuntimeException('Progress directory must be outside the document root');
    }
    $db = new PDO('sqlite:' . $resolved . '/checks.sqlite3', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('CREATE TABLE IF NOT EXISTS checks (
        scope TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (scope, item)
    )');
    if ($method === 'GET') {
        $query = $db->prepare('SELECT item FROM checks WHERE scope = ? ORDER BY item');
        $query->execute([$scope]);
        reply(200, ['checked' => $query->fetchAll(PDO::FETCH_COLUMN)]);
    }

    $db->beginTransaction();
    $update = $db->prepare($checked
        ? 'INSERT OR IGNORE INTO checks (scope, item) VALUES (?, ?)'
        : 'DELETE FROM checks WHERE scope = ? AND item = ?');
    foreach (array_unique($keys) as $item) {
        $update->execute([$scope, $item]);
    }
    $db->commit();
    reply(200, ['saved' => true]);
} catch (Throwable $error) {
    error_log('DGFA shared progress: ' . $error->getMessage());
    reply(503, ['error' => 'Shared progress is temporarily unavailable']);
}
