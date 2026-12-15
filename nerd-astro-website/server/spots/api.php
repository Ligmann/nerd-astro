<?php
/**
 * Nerd Astro - spots map backend (plain PHP, no database).
 *
 *   GET  api.php            -> JSON list of published spots
 *   POST api.php            -> send a spot for approval (multipart: lat, lng, name, place, bortle, sqm, note, photo)
 *   POST api.php?delete=ID  -> remove a published spot (field "key" = contents of data/admin.key)
 *
 * Data lives next to this file:
 *   data/spots.json       published spots only, so nothing that reads it can reveal the others
 *   data/moderation.json  waiting, rejected and deleted spots + history: {"items": [...], "history": [...]}
 *   photos/*.jpg          photos of published spots
 *   data/photos/*.jpg     photos of all the others (the web server refuses everything in data/)
 *   data/.lock            flock: every change of the files above happens under this lock
 * The CMS (server/cms, Python) approves spots and works on the same files.
 * Deployed separately from the static site, so a site deploy never wipes it.
 */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

const MAX_SPOTS = 3000;
const MAX_WAITING = 300;     // spots waiting for approval
const PLACES = 6;            // decimals of a position, about 10 cm: only cuts meaningless digits
const PUBLIC_FIELDS = ['id', 'lat', 'lng', 'name', 'place', 'bortle', 'sqm', 'zone', 'note', 'target', 'created', 'photo', 'thumb', 'w', 'h'];
const MAX_UPLOAD = 12 * 1024 * 1024;
const MAX_PIXELS = 17e6;     // GD needs 4 bytes per pixel and the container has 256 MB; the site sends max. 4 MP
const RATE_MAX = 6;          // submissions per IP per hour
const BOX = [48.5, 55.3, 13.5, 24.7]; // lat min/max, lng min/max (Poland with a margin)

$DIR = __DIR__ . '/data';
$PH = __DIR__ . '/photos';
foreach ([$DIR, $PH] as $d) if (!is_dir($d)) @mkdir($d, 0755, true);
if (!file_exists("$DIR/.htaccess")) file_put_contents("$DIR/.htaccess", "Require all denied\nDeny from all\n");
if (!file_exists("$PH/.htaccess")) file_put_contents("$PH/.htaccess", "Options -Indexes\n<FilesMatch \"\\.(php|phtml|phar|htaccess)$\">\nRequire all denied\n</FilesMatch>\n");
$HID = "$DIR/photos";
if (!is_dir($HID) && @mkdir($HID)) @chmod($HID, 02770); // the CMS runs as another user of the same group
if (!@filesize("$DIR/admin.key")) file_put_contents("$DIR/admin.key", bin2hex(random_bytes(16)));
$DB = "$DIR/spots.json";
$MOD = "$DIR/moderation.json";

function out(int $code, array $body): void { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function load(string $f): array { $s = @file_get_contents($f); $a = $s ? json_decode($s, true) : []; return is_array($a) ? $a : []; }
/** The spots. Stops on an unreadable file: going on with an empty list would overwrite everything with the next save. */
function spots(string $f): array {
  if (!file_exists($f)) return [];
  $s = @file_get_contents($f);
  if ($s === '') return [];
  $a = $s === false ? null : json_decode($s, true);
  if (!is_array($a)) { error_log("spots: cannot read $f"); out(500, ['error' => 'data']); }
  return $a;
}
/** Spots that are not public. Stops on a damaged file, like spots(). */
function moderation(string $f): array {
  if (file_exists($f) && !filesize($f)) { error_log("spots: $f is empty"); out(500, ['error' => 'data']); }
  $a = spots($f) + ['items' => [], 'history' => []];
  if (!is_array($a['items']) || !is_array($a['history'])) { error_log("spots: cannot read $f"); out(500, ['error' => 'data']); }
  return $a;
}
/** What everyone may see: known fields only. */
function published(array $spots): array {
  $r = [];
  foreach ($spots as $s) {
    if (!is_array($s) || ($s['status'] ?? 'published') !== 'published' || !is_numeric($s['lat'] ?? null) || !is_numeric($s['lng'] ?? null)) continue;
    $s = array_intersect_key($s, array_flip(PUBLIC_FIELDS));
    $s['lat'] = round((float)$s['lat'], PLACES);
    $s['lng'] = round((float)$s['lng'], PLACES);
    $r[] = $s;
  }
  return $r;
}
/** Replaces the file only when the new one is complete (a full disk cuts the write short). */
function save(string $f, array $a): bool {
  $s = json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  $t = "$f.tmp";
  if ($s !== false && @file_put_contents($t, $s) === strlen($s) && rename($t, $f)) return true;
  @unlink($t);
  error_log("spots: cannot write $f");
  return false;
}
/** Adding failed half way: remove the photo files that were already written. */
function drop(int $code, string $ph, string $id): void { @unlink("$ph/$id.jpg"); @unlink("$ph/{$id}_t.jpg"); out($code, ['error' => 'disk']); }
/** One visitor: an IPv4 address or an IPv6 /64 (a single home connection has the whole /64). */
function visitor(string $ip): string {
  $b = @inet_pton($ip);
  return $b !== false && strlen($b) === 16 ? bin2hex(substr($b, 0, 8)) : $ip;
}
function txt($v, int $max): string {
  $s = is_string($v) ? $v : '';
  // HTML tags go away, "SQM <21" stays (strip_tags cuts everything after such a "<")
  $s = preg_replace(['#<[a-z/!?][^<>]*>#i', '#<(?=[a-z/!?])#i'], '', $s) ?? '';
  $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '';
  $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
  return mb_substr($s, 0, $max);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' || $method === 'HEAD') {
  if (isset($_GET['ping'])) out(200, ['ok' => true, 'gd' => function_exists('imagecreatefromstring')]);
  $spots = published(spots($DB));
  usort($spots, fn($a, $b) => strcmp($b['created'] ?? '', $a['created'] ?? ''));
  out(200, ['spots' => $spots]);
}
if ($method !== 'POST') out(405, ['error' => 'method']);

$lock = @fopen("$DIR/.lock", 'c');
if (!$lock || !flock($lock, LOCK_EX)) out(500, ['error' => 'data']);

if (isset($_GET['delete'])) {
  $key = trim((string)@file_get_contents("$DIR/admin.key"));
  if ($key === '' || !hash_equals($key, (string)($_POST['key'] ?? ''))) out(403, ['error' => 'key']);
  $id = preg_replace('/[^a-f0-9]/', '', (string)$_GET['delete']);
  $spots = spots($DB);
  $keep = $files = [];
  foreach ($spots as $s) {
    if (($s['id'] ?? '') === $id) { foreach (['photo', 'thumb'] as $k) if (!empty($s[$k])) $files[] = "$PH/" . basename($s[$k]); }
    else $keep[] = $s;
  }
  if (!save($DB, $keep)) out(507, ['error' => 'disk']);
  foreach ($files as $x) @unlink($x);
  out(200, ['ok' => true, 'removed' => count($spots) - count($keep)]);
}

// --- send a spot for approval ---
if (!empty($_POST['website'])) out(200, ['ok' => true]); // honeypot: bots fill every field

$ip = hash('sha256', visitor($_SERVER['REMOTE_ADDR'] ?? '') . '|' . trim((string)@file_get_contents("$DIR/admin.key")));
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
$bortle = is_string($_POST['bortle'] ?? null) ? (int)$_POST['bortle'] : 0; // an array would become 1
if ($bortle < 1 || $bortle > 9) $bortle = null;
$sqm = filter_var($_POST['sqm'] ?? null, FILTER_VALIDATE_FLOAT);
$sqm = ($sqm !== false && $sqm >= 15 && $sqm <= 22.5) ? round($sqm, 2) : null;
$zone = is_string($_POST['zone'] ?? null) && preg_match('/^(0|[1-7][ab])$/', $_POST['zone']) ? $_POST['zone'] : null;

$mod = moderation($MOD);
$waiting = count(array_filter($mod['items'], fn($s) => ($s['status'] ?? '') === 'waiting'));
if ($waiting >= MAX_WAITING || count(spots($DB)) + count($mod['items']) >= MAX_SPOTS) out(507, ['error' => 'full']);

$id = bin2hex(random_bytes(6));
$spot = ['id' => $id, 'status' => 'waiting', 'lat' => round($lat, PLACES), 'lng' => round($lng, PLACES), 'name' => $name, 'place' => $place,
  'bortle' => $bortle, 'sqm' => $sqm, 'zone' => $zone, 'note' => $note, 'target' => $target, 'created' => gmdate('c')];

// photo: decoded and re-encoded with GD (drops EXIF incl. GPS, rejects anything that is not an image)
$f = $_FILES['photo'] ?? null;
if ($f && ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
  if ($f['error'] !== UPLOAD_ERR_OK || $f['size'] > MAX_UPLOAD) out(400, ['error' => 'photo']);
  if (!function_exists('imagecreatefromstring')) out(500, ['error' => 'gd']);
  $info = @getimagesize($f['tmp_name']);
  if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $info[0] * $info[1] > MAX_PIXELS) out(400, ['error' => 'photo']);
  // Decoding leaves this Apache process with ~100 MB, and a few such processes fill the container.
  // SIGUSR1 (10) to itself: Apache finishes this request, then replaces the process with a fresh one.
  if (PHP_SAPI === 'apache2handler' && function_exists('posix_kill')) posix_kill(getmypid(), 10);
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
  unset($im); // before the next upload starts decoding
  if (!@imagejpeg($big, "$HID/$id.jpg", 86) || !@imagejpeg($small, "$HID/{$id}_t.jpg", 80)) drop(507, $HID, $id);
  $spot['photo'] = "photos/$id.jpg"; // the address after approval
  $spot['thumb'] = "photos/{$id}_t.jpg";
  $spot['w'] = imagesx($big);
  $spot['h'] = imagesy($big);
}

$mod['items'][] = $spot;
$rate[$ip][] = $now;
if (!save("$DIR/rate.json", $rate) || !save($MOD, $mod)) drop(507, $HID, $id);
out(201, ['ok' => true, 'status' => 'waiting']);
