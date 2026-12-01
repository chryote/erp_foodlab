<?php

/**
 * Fetches Indonesian regional population totals (sum_population) across all 4 levels:
 * - Provinsi & Kabupaten/Kota (Level 1-2) from cahyadsn/wilayah (wilayah_penduduk.sql)
 * - Kecamatan & Kelurahan/Desa (Level 3-4) from Dukcapil Kemendagri ArcGIS REST API
 *
 * Writes compressed TSV datasets into backend/database/seeders/data/:
 * - wilayah_penduduk.tsv.gz
 * - wilayah_penduduk_kec_kel.tsv.gz
 *
 * Usage (PowerShell via Docker app container):
 *   Get-Content docs/scripts/fetch_wilayah_population.php -Raw | docker compose exec -T app php
 *
 * Usage (Bash via Docker app container):
 *   docker compose exec -T app php < docs/scripts/fetch_wilayah_population.php
 */

const CAHYADSN_PENDUDUK_URL = 'https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah_penduduk.sql';
const DUKCAPIL_KEC_QUERY_URL = 'https://gis.dukcapil.kemendagri.go.id/arcgis/rest/services/giskemendagri_sde_AGR_VISUAL_KEC_202401/MapServer/0/query';
const DUKCAPIL_KEL_QUERY_URL = 'https://gis.dukcapil.kemendagri.go.id/arcgis/rest/services/AGR_VISUAL_KEL_FIX/MapServer/0/query';

$dataDir = resolveDataDir();
$wilayahPath = $dataDir.'/wilayah.tsv.gz';

if (! file_exists($wilayahPath)) {
    fwrite(STDERR, "Error: {$wilayahPath} not found. Run from backend root (/var/www/html) or repo root.\n");
    exit(1);
}

echo "1/4 Loading local region code catalog from {$wilayahPath}...\n";
[$validProvKab, $validKec, $validKel] = loadValidCodes($wilayahPath);

echo "2/4 Fetching Level 1-2 (Provinsi & Kabupaten/Kota) from cahyadsn/wilayah...\n";
$level12Map = fetchLevel12Populations(CAHYADSN_PENDUDUK_URL, $validProvKab);
writeTsvGz($dataDir.'/wilayah_penduduk.tsv.gz', $level12Map);
echo sprintf("    Saved %d / %d Level 1-2 rows.\n", count($level12Map), count($validProvKab));

echo "3/4 Fetching Level 3 (Kecamatan) OBJECTIDs and population batches from Dukcapil ArcGIS...\n";
$kecOids = fetchObjectIds(DUKCAPIL_KEC_QUERY_URL);
$kecRaw = fetchByObjectIdsMulti(DUKCAPIL_KEC_QUERY_URL, $kecOids, 'no_prop,no_kab,no_kec,jumlah_penduduk');
$kecMap = mapKecamatanPopulations($kecRaw, $validKec);
echo sprintf("    Matched %d / %d Kecamatan rows (raw fetched: %d).\n", count($kecMap), count($validKec), count($kecRaw));

echo "4/4 Fetching Level 4 (Kelurahan/Desa) OBJECTIDs and population batches from Dukcapil ArcGIS...\n";
$kelOids = fetchObjectIds(DUKCAPIL_KEL_QUERY_URL);
$kelRaw = fetchByObjectIdsMulti(DUKCAPIL_KEL_QUERY_URL, $kelOids, 'no_prop,no_kab,no_kec,no_kel,jumlah_penduduk');
$kelMap = mapKelurahanPopulations($kelRaw, $validKel);
echo sprintf("    Matched %d / %d Kelurahan rows (raw fetched: %d).\n", count($kelMap), count($validKel), count($kelRaw));

$kecKelMap = $kecMap + $kelMap;
ksort($kecKelMap, SORT_STRING);
writeTsvGz($dataDir.'/wilayah_penduduk_kec_kel.tsv.gz', $kecKelMap);

echo "Done! Next run:\n  docker compose exec -T app php artisan db:seed --class=WilayahSeeder\n";

function resolveDataDir(): string
{
    $candidates = [
        getcwd().'/database/seeders/data',
        getcwd().'/backend/database/seeders/data',
        __DIR__.'/../../backend/database/seeders/data',
    ];

    foreach ($candidates as $dir) {
        if (is_dir($dir)) {
            return $dir;
        }
    }

    return getcwd().'/database/seeders/data';
}

/**
 * @return array{0: array<string, bool>, 1: array<string, bool>, 2: array<string, bool>}
 */
function loadValidCodes(string $wilayahPath): array
{
    $gz = gzopen($wilayahPath, 'rb');
    if ($gz === false) {
        throw new RuntimeException("Unable to open {$wilayahPath}");
    }

    $provKab = [];
    $kec = [];
    $kel = [];

    try {
        while (($line = gzgets($gz)) !== false) {
            $trimmed = rtrim($line, "\r\n");
            if ($trimmed === '') {
                continue;
            }
            [$code] = explode("\t", $trimmed, 2);
            $dots = substr_count($code, '.');
            if ($dots <= 1) {
                $provKab[$code] = true;
            } elseif ($dots === 2) {
                $kec[$code] = true;
            } elseif ($dots === 3) {
                $kel[$code] = true;
            }
        }
    } finally {
        gzclose($gz);
    }

    return [$provKab, $kec, $kel];
}

/**
 * @param  array<string, bool>  $validProvKab
 * @return array<string, int>
 */
function fetchLevel12Populations(string $url, array $validProvKab): array
{
    $sql = httpGet($url, 30);
    preg_match_all("/\('([^']+)','((?:[^'\\\\]|''|\\\\')*)','(\d+)','(\d+)','(\d+)'\)/", $sql, $matches, PREG_SET_ORDER);

    $map = [];
    foreach ($matches as $row) {
        $code = $row[1];
        if (! isset($validProvKab[$code])) {
            continue;
        }
        $map[$code] = (int) $row[5];
    }

    ksort($map, SORT_STRING);

    return $map;
}

/**
 * @return list<int>
 */
function fetchObjectIds(string $queryUrl): array
{
    $url = $queryUrl.'?'.http_build_query([
        'where' => '1=1',
        'returnIdsOnly' => 'true',
        'f' => 'json',
    ]);

    $json = json_decode(httpGet($url, 30), true);
    if (! is_array($json) || ! isset($json['objectIds']) || ! is_array($json['objectIds'])) {
        throw new RuntimeException("Failed to fetch objectIds from {$queryUrl}");
    }

    return array_map('intval', $json['objectIds']);
}

/**
 * @param  list<int>  $oids
 * @return list<array<string, mixed>>
 */
function fetchByObjectIdsMulti(
    string $queryUrl,
    array $oids,
    string $outFields,
    int $chunkSize = 1000,
    int $concurrency = 8
): array {
    $chunks = array_chunk($oids, $chunkSize);
    $results = [];
    $mh = curl_multi_init();
    $idx = 0;
    $activeHandles = [];

    $addNext = static function () use (&$idx, $chunks, $queryUrl, $outFields, $mh, &$activeHandles): bool {
        if (! isset($chunks[$idx])) {
            return false;
        }

        $chunkIdx = $idx++;
        $ch = curl_init($queryUrl);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => http_build_query([
                'objectIds' => implode(',', $chunks[$chunkIdx]),
                'outFields' => $outFields,
                'returnGeometry' => 'false',
                'f' => 'json',
            ]),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
        ]);
        curl_multi_add_handle($mh, $ch);
        $activeHandles[(int) $ch] = [$ch, $chunkIdx];

        return true;
    };

    for ($i = 0; $i < $concurrency; $i++) {
        $addNext();
    }

    do {
        curl_multi_exec($mh, $active);
        while ($info = curl_multi_info_read($mh)) {
            $ch = $info['handle'];
            $key = (int) $ch;
            [, $chunkIdx] = $activeHandles[$key];
            $raw = curl_multi_getcontent($ch);
            $json = json_decode($raw ?: '', true);

            if (! is_array($json) || empty($json['features'])) {
                throw new RuntimeException("Chunk {$chunkIdx} failed for {$queryUrl}: ".substr((string) $raw, 0, 300));
            }

            foreach ($json['features'] as $feature) {
                $results[] = $feature['attributes'];
            }

            curl_multi_remove_handle($mh, $ch);
            curl_close($ch);
            unset($activeHandles[$key]);
            $addNext();
        }

        if ($active) {
            curl_multi_select($mh, 0.5);
        }
    } while ($active || $activeHandles !== []);

    curl_multi_close($mh);

    return $results;
}

/**
 * @param  list<array<string, mixed>>  $rows
 * @param  array<string, bool>  $validKec
 * @return array<string, int>
 */
function mapKecamatanPopulations(array $rows, array $validKec): array
{
    $map = [];
    foreach ($rows as $row) {
        $prop = (int) ($row['no_prop'] ?? 0);
        $kab = (int) ($row['no_kab'] ?? 0);
        $kec = (int) ($row['no_kec'] ?? 0);
        $pop = $row['jumlah_penduduk'] ?? null;

        if ($prop <= 0 || $kab <= 0 || $kec <= 0 || $pop === null) {
            continue;
        }

        $code = sprintf('%02d.%02d.%02d', $prop, $kab, $kec);
        if (! isset($validKec[$code])) {
            continue;
        }

        $map[$code] = (int) round((float) $pop);
    }

    ksort($map, SORT_STRING);

    return $map;
}

/**
 * @param  list<array<string, mixed>>  $rows
 * @param  array<string, bool>  $validKel
 * @return array<string, int>
 */
function mapKelurahanPopulations(array $rows, array $validKel): array
{
    $map = [];
    foreach ($rows as $row) {
        $prop = (int) ($row['no_prop'] ?? 0);
        $kab = (int) ($row['no_kab'] ?? 0);
        $kec = (int) ($row['no_kec'] ?? 0);
        $kel = (int) ($row['no_kel'] ?? 0);
        $pop = $row['jumlah_penduduk'] ?? null;

        if ($prop <= 0 || $kab <= 0 || $kec <= 0 || $kel <= 0 || $pop === null) {
            continue;
        }

        $code = sprintf('%02d.%02d.%02d.%04d', $prop, $kab, $kec, $kel);
        if (! isset($validKel[$code])) {
            continue;
        }

        $map[$code] = (int) round((float) $pop);
    }

    ksort($map, SORT_STRING);

    return $map;
}

/**
 * @param  array<string, int>  $map
 */
function writeTsvGz(string $path, array $map): void
{
    $gz = gzopen($path, 'wb9');
    if ($gz === false) {
        throw new RuntimeException("Unable to write {$path}");
    }

    try {
        foreach ($map as $code => $population) {
            gzwrite($gz, "{$code}\t{$population}\n");
        }
    } finally {
        gzclose($gz);
    }
}

function httpGet(string $url, int $timeoutSeconds): string
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => $timeoutSeconds,
    ]);

    $body = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    if ($body === false || $status >= 400) {
        throw new RuntimeException("HTTP GET failed ({$status}) for {$url}: {$error}");
    }

    return (string) $body;
}
