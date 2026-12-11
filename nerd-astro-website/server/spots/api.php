<?php
/**
 * Nerd Astro - spots map backend (plain PHP, no database).
 *
 *   GET  api.php            -> JSON list of spots
 *   POST api.php            -> add a spot (multipart: lat, lng, name, place, bortle, sqm, note, photo)
 *   POST api.php?delete=ID  -> remove a spot (field "key" = contents of data/admin.key)
 *
 * Data lives next to this file: data/spots.json (+ rate limits, admin key), photos/*.jpg.
 * Deployed separately from the static site, so a site deploy never wipes it.
 */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

const MAX_SPOTS = 3000;
const MAX_UPLOAD = 12 * 1024 * 1024;
const RATE_MAX = 6;          // submissions per IP per hour
const BOX = [48.5, 55.3, 13.5, 24.7]; // lat min/max, lng min/max (Poland with a margin)

$DIR = __DIR__ . '/data';
$PH = __DIR__ . '/photos';
foreach ([$DIR, $PH] as $d) if (!is_dir($d)) @mkdir($d, 0755, true);
if (!file_exists("$DIR/.htaccess")) file_put_contents("$DIR/.htaccess", "Require all denied\nDeny from all\n");
if (!file_exists("$PH/.htaccess")) file_put_contents("$PH/.htaccess", "Options -Indexes\n<FilesMatch \"\\.(php|phtml|phar|htaccess)$\">\nRequire all denied\n</FilesMatch>\n");
if (!file_exists("$DIR/admin.key")) file_put_contents("$DIR/admin.key", bin2hex(random_bytes(16)));
$DB = "$DIR/spots.json";

function out(int $code, array $body): void { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function load(string $f): array { $s = @file_get_contents($f); $a = $s ? json_decode($s, true) : []; return is_array($a) ? $a : []; }
function save(string $f, array $a): void { $t = "$f.tmp"; file_put_contents($t, json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); rename($t, $f); }
function txt($v, int $max): string {
  $s = is_string($v) ? $v : '';
  $s = strip_tags($s);
  $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '';
  $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
  return mb_substr($s, 0, $max);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
  if (isset($_GET['ping'])) out(200, ['ok' => true, 'php' => PHP_VERSION, 'gd' => function_exists('imagecreatefromstring')]);
  $spots = load($DB);
  usort($spots, fn($a, $b) => strcmp($b['created'] ?? '', $a['created'] ?? ''));
  out(200, ['spots' => $spots]);
}
if ($method !== 'POST') out(405, ['error' => 'method']);

$lock = fopen("$DIR/.lock", 'c');
flock($lock, LOCK_EX);

if (isset($_GET['delete'])) {
  $key = trim((string)@file_get_contents("$DIR/admin.key"));
  if (!hash_equals($key, (string)($_POST['key'] ?? ''))) out(403, ['error' => 'key']);
  $id = preg_replace('/[^a-f0-9]/', '', (string)$_GET['delete']);
  $spots = load($DB);
  $keep = [];
  foreach ($spots as $s) {
    if (($s['id'] ?? '') === $id) { foreach (['photo', 'thumb'] as $k) if (!empty($s[$k])) @unlink("$PH/" . basename($s[$k])); }
    else $keep[] = $s;
  }
  save($DB, $keep);
  out(200, ['ok' => true, 'removed' => count($spots) - count($keep)]);
}

// --- add a spot ---
if (!empty($_POST['website'])) out(200, ['ok' => true]); // honeypot: bots fill every field

$ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . trim((string)@file_get_contents("$DIR/admin.key")));
$rate = load("$DIR/rate.json");
$now = time();
foreach ($rate as $k => $ts) { $rate[$k] = array_values(array_filter((array)$ts, fn($t) => $t > $now - 3600)); if (!$rate[$k]) unset($rate[$k]); }
if (count($rate[$ip] ?? []) >= RATE_MAX) out(429, ['error' => 'rate']);

$lat = filter_var($_POST['lat'] ?? null, FILTER_VALIDATE_FLOAT);
$lng = filter_var($_POST['lng'] ?? null, FILTER_VALIDATE_FLOAT);
if ($lat === false || $lng === false || $lat < BOX[0] || $lat > BOX[1] || $lng < BOX[2] || $lng > BOX[3]) out(400, ['error' => 'where']);
$name = txt($_POST['name'] ?? '', 40);
if (mb_strlen($name) < 2) out(400, ['error' => 'name']);
$place = txt($_POST['place'] ?? '', 60);
$note = txt($_POST['note'] ?? '', 300);
$target = txt($_POST['target'] ?? '', 60);
$bortle = (int)($_POST['bortle'] ?? 0);
if ($bortle < 1 || $bortle > 9) $bortle = null;
$sqm = filter_var($_POST['sqm'] ?? null, FILTER_VALIDATE_FLOAT);
$sqm = ($sqm !== false && $sqm >= 15 && $sqm <= 22.5) ? round($sqm, 2) : null;
$zone = preg_match('/^(0|[1-7][ab])$/', (string)($_POST['zone'] ?? '')) ? (string)$_POST['zone'] : null;

$spots = load($DB);
if (count($spots) >= MAX_SPOTS) out(507, ['error' => 'full']);

$id = bin2hex(random_bytes(6));
$spot = ['id' => $id, 'lat' => round($lat, 4), 'lng' => round($lng, 4), 'name' => $name, 'place' => $place,
  'bortle' => $bortle, 'sqm' => $sqm, 'zone' => $zone, 'note' => $note, 'target' => $target, 'created' => gmdate('c')];

// photo: decoded and re-encoded with GD (drops EXIF incl. GPS, rejects anything that is not an image)
$f = $_FILES['photo'] ?? null;
if ($f && ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
  if ($f['error'] !== UPLOAD_ERR_OK || $f['size'] > MAX_UPLOAD) out(400, ['error' => 'photo']);
  if (!function_exists('imagecreatefromstring')) out(500, ['error' => 'gd']);
  $info = @getimagesize($f['tmp_name']);
  if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $info[0] * $info[1] > 60e6) out(400, ['error' => 'photo']);
  $im = @imagecreatefromstring((string)file_get_contents($f['tmp_name']));
  if (!$im) out(400, ['error' => 'photo']);
  $fit = function ($src, int $max) {
    $w = imagesx($src); $h = imagesy($src); $k = min(1, $max / max($w, $h));
    $nw = max(1, (int)round($w * $k)); $nh = max(1, (int)round($h * $k));
    $dst = imagecreatetruecolor($nw, $nh);
    imagefill($dst, 0, 0, imagecolorallocate($dst, 0, 0, 0));
    imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
    return $dst;
  };
  $big = $fit($im, 1800);
  $small = $fit($im, 360);
  imagejpeg($big, "$PH/$id.jpg", 86);
  imagejpeg($small, "$PH/{$id}_t.jpg", 80);
  $spot['photo'] = "photos/$id.jpg";
  $spot['thumb'] = "photos/{$id}_t.jpg";
  $spot['w'] = imagesx($big);
  $spot['h'] = imagesy($big);
}

$spots[] = $spot;
save($DB, $spots);
$rate[$ip][] = $now;
save("$DIR/rate.json", $rate);
out(201, ['ok' => true, 'spot' => $spot]);
