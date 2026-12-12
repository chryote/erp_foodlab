<?php

namespace App\Services;

use App\Enums\WilayahLevel;
use Illuminate\Support\Facades\Cache;
use JsonException;
use PDO;
use RuntimeException;

/**
 * Loads pre-built Kemendagri-normalized GeoJSON boundaries from
 * database/seeders/data/wilayah-boundaries/ (sharded admin.sqlite + kelurahan_*.sqlite,
 * single boundaries.sqlite, or per-code GeoJSON files).
 */
class WilayahBoundaryService
{
    private const CACHE_TTL_SECONDS = 3600;

    /**
     * Returns a single normalized boundary payload for (level, code), or null if unavailable.
     *
     * @return array{
     *     level: string,
     *     code: string,
     *     parent_code: string|null,
     *     name: string,
     *     bbox: array{0: float, 1: float, 2: float, 3: float},
     *     feature: array<string, mixed>
     * }|null
     */
    public function findBoundary(WilayahLevel $level, string $code): ?array
    {
        $baseDir = $this->resolveBaseDir();
        $cacheKey = $this->cacheKey($baseDir, "boundary:{$level->value}:{$code}");

        $cachedGz = Cache::get($cacheKey);
        if (is_string($cachedGz)) {
            $decoded = $this->decodeCachedPayload($cachedGz);
            if ($decoded !== null) {
                return $decoded;
            }
        }

        $resolved = $this->readBoundaryFromLooseFile($baseDir, $level, $code)
            ?? $this->readBoundaryFromSqlite($baseDir, $level, $code);

        if ($resolved !== null) {
            $encoded = $this->encodeCachedPayload($resolved);
            if ($encoded !== null) {
                Cache::put($cacheKey, $encoded, self::CACHE_TTL_SECONDS);
            }
        }

        return $resolved;
    }

    /**
     * Returns a GeoJSON FeatureCollection payload for a level (all provinces, or children under parent_code).
     *
     * @return array{
     *     type: string,
     *     level: string,
     *     parent_code: string|null,
     *     count: int,
     *     bbox: array{0: float, 1: float, 2: float, 3: float}|null,
     *     features: list<array<string, mixed>>
     * }
     */
    public function listBoundaries(WilayahLevel $level, ?string $parentCode = null): array
    {
        $baseDir = $this->resolveBaseDir();
        $scope = $level === WilayahLevel::Provinsi ? 'all' : ($parentCode ?? '');
        $cacheKey = $this->cacheKey($baseDir, "boundaries:{$level->value}:{$scope}");

        $cachedGz = Cache::get($cacheKey);
        if (is_string($cachedGz)) {
            $decoded = $this->decodeCachedPayload($cachedGz);
            if ($decoded !== null) {
                return $decoded;
            }
        }

        $sqlitePaths = $this->resolveSqlitePaths($baseDir, $level, $parentCode);
        $features = $sqlitePaths !== []
            ? $this->readBoundariesFromSqlite($sqlitePaths, $level, $parentCode)
            : $this->readBoundariesFromLooseDirectory($baseDir, $level, $parentCode);

        $payload = [
            'type' => 'FeatureCollection',
            'level' => $level->value,
            'parent_code' => $level === WilayahLevel::Provinsi ? null : $parentCode,
            'count' => count($features),
            'bbox' => $this->computeCollectionBbox($features),
            'features' => $features,
        ];

        $encoded = $this->encodeCachedPayload($payload);
        if ($encoded !== null) {
            Cache::put($cacheKey, $encoded, self::CACHE_TTL_SECONDS);
        }

        return $payload;
    }

    private function resolveBaseDir(): string
    {
        $configured = config('wilayah.boundaries_path');
        if (is_string($configured) && $configured !== '') {
            return rtrim($configured, DIRECTORY_SEPARATOR.'/\\');
        }

        $seederDataDir = database_path('seeders/data/wilayah-boundaries');
        if (is_dir($seederDataDir)) {
            return $seederDataDir;
        }

        return storage_path('app/wilayah-boundaries');
    }

    private function cacheKey(string $baseDir, string $suffix): string
    {
        return 'erp_foodlab:wilayah:'.md5($baseDir).':'.$suffix;
    }

    /**
     * Resolves matching SQLite shard file(s) for a level and optional code/parent_code.
     *
     * @return list<string>
     */
    private function resolveSqlitePaths(string $baseDir, WilayahLevel $level, ?string $codeOrParent = null): array
    {
        $single = $baseDir.DIRECTORY_SEPARATOR.'boundaries.sqlite';
        if (is_file($single)) {
            return [$single];
        }

        if ($level !== WilayahLevel::Kelurahan) {
            $admin = $baseDir.DIRECTORY_SEPARATOR.'admin.sqlite';

            return is_file($admin) ? [$admin] : [];
        }

        if (is_string($codeOrParent) && $codeOrParent !== '') {
            $provCode = str_contains($codeOrParent, '.')
                ? substr($codeOrParent, 0, (int) strpos($codeOrParent, '.'))
                : $codeOrParent;
            $manifestShard = $this->resolveKelurahanShardFromManifest($baseDir, $provCode);
            if ($manifestShard !== null) {
                return [$manifestShard];
            }
        }

        $shards = glob($baseDir.DIRECTORY_SEPARATOR.'kelurahan_*.sqlite') ?: [];
        sort($shards);

        return array_values(array_filter($shards, 'is_file'));
    }

    private function resolveKelurahanShardFromManifest(string $baseDir, string $provCode): ?string
    {
        $manifestPath = $baseDir.DIRECTORY_SEPARATOR.'manifest.json';
        if (! is_file($manifestPath)) {
            return null;
        }

        $raw = file_get_contents($manifestPath);
        if ($raw === false) {
            return null;
        }

        try {
            $decoded = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        $shardName = $decoded['kelurahan_shards'][$provCode] ?? null;
        if (! is_string($shardName) || $shardName === '') {
            return null;
        }

        $safeName = basename($shardName);
        $shardPath = $baseDir.DIRECTORY_SEPARATOR.$safeName;

        return is_file($shardPath) ? $shardPath : null;
    }

    private function openSqlite(string $sqlitePath): PDO
    {
        $pdo = new PDO('sqlite:'.$sqlitePath);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

        return $pdo;
    }

    /**
     * @return array{
     *     level: string,
     *     code: string,
     *     parent_code: string|null,
     *     name: string,
     *     bbox: array{0: float, 1: float, 2: float, 3: float},
     *     feature: array<string, mixed>
     * }|null
     */
    private function readBoundaryFromSqlite(string $baseDir, WilayahLevel $level, string $code): ?array
    {
        $sqlitePaths = $this->resolveSqlitePaths($baseDir, $level, $code);
        if ($sqlitePaths === []) {
            return null;
        }

        foreach ($sqlitePaths as $sqlitePath) {
            $pdo = $this->openSqlite($sqlitePath);
            $stmt = $pdo->prepare(
                'SELECT level, code, parent_code, name, min_lng, min_lat, max_lng, max_lat, geojson_gz
                 FROM boundaries
                 WHERE level = :level AND code = :code
                 LIMIT 1'
            );
            $stmt->execute([
                ':level' => $level->value,
                ':code' => $code,
            ]);

            $row = $stmt->fetch();
            if (is_array($row)) {
                return $this->hydrateSingleBoundary($row);
            }
        }

        return null;
    }

    /**
     * @param  list<string>  $sqlitePaths
     * @return list<array<string, mixed>>
     */
    private function readBoundariesFromSqlite(array $sqlitePaths, WilayahLevel $level, ?string $parentCode): array
    {
        $features = [];

        foreach ($sqlitePaths as $sqlitePath) {
            $pdo = $this->openSqlite($sqlitePath);
            if ($level === WilayahLevel::Provinsi) {
                $stmt = $pdo->prepare(
                    'SELECT level, code, parent_code, name, min_lng, min_lat, max_lng, max_lat, geojson_gz
                     FROM boundaries
                     WHERE level = :level
                     ORDER BY code ASC'
                );
                $stmt->execute([':level' => $level->value]);
            } else {
                $stmt = $pdo->prepare(
                    'SELECT level, code, parent_code, name, min_lng, min_lat, max_lng, max_lat, geojson_gz
                     FROM boundaries
                     WHERE level = :level AND parent_code = :parent_code
                     ORDER BY code ASC'
                );
                $stmt->execute([
                    ':level' => $level->value,
                    ':parent_code' => (string) $parentCode,
                ]);
            }

            while ($row = $stmt->fetch()) {
                if (! is_array($row)) {
                    continue;
                }
                $hydrated = $this->hydrateSingleBoundary($row);
                $features[] = $hydrated['feature'];
            }
        }

        return $features;
    }

    /**
     * @return array{
     *     level: string,
     *     code: string,
     *     parent_code: string|null,
     *     name: string,
     *     bbox: array{0: float, 1: float, 2: float, 3: float},
     *     feature: array<string, mixed>
     * }|null
     */
    private function readBoundaryFromLooseFile(string $baseDir, WilayahLevel $level, string $code): ?array
    {
        $gzPath = $baseDir.DIRECTORY_SEPARATOR.$level->value.DIRECTORY_SEPARATOR.$code.'.geojson.gz';
        $jsonPath = $baseDir.DIRECTORY_SEPARATOR.$level->value.DIRECTORY_SEPARATOR.$code.'.geojson';

        $rawJson = null;
        if (is_file($gzPath)) {
            $compressed = file_get_contents($gzPath);
            $decoded = $compressed !== false ? gzdecode($compressed) : false;
            $rawJson = $decoded !== false ? $decoded : null;
        } elseif (is_file($jsonPath)) {
            $contents = file_get_contents($jsonPath);
            $rawJson = $contents !== false ? $contents : null;
        }

        if ($rawJson === null) {
            return null;
        }

        return $this->hydrateLooseGeoJson($rawJson, $level, $code);
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function readBoundariesFromLooseDirectory(string $baseDir, WilayahLevel $level, ?string $parentCode): array
    {
        $dir = $baseDir.DIRECTORY_SEPARATOR.$level->value;
        if (! is_dir($dir)) {
            return [];
        }

        $files = glob($dir.DIRECTORY_SEPARATOR.'*.geojson*') ?: [];
        sort($files);

        $features = [];
        foreach ($files as $file) {
            $baseName = basename($file);
            $code = preg_replace('/\.geojson(?:\.gz)?$/', '', $baseName) ?? '';
            if ($code === '') {
                continue;
            }

            if ($level !== WilayahLevel::Provinsi && $parentCode !== null) {
                $derivedParent = str_contains($code, '.')
                    ? substr($code, 0, (int) strrpos($code, '.'))
                    : '';
                if ($derivedParent !== $parentCode) {
                    continue;
                }
            }

            $boundary = $this->readBoundaryFromLooseFile($baseDir, $level, $code);
            if ($boundary !== null) {
                $features[] = $boundary['feature'];
            }
        }

        return $features;
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array{
     *     level: string,
     *     code: string,
     *     parent_code: string|null,
     *     name: string,
     *     bbox: array{0: float, 1: float, 2: float, 3: float},
     *     feature: array<string, mixed>
     * }
     */
    private function hydrateSingleBoundary(array $row): array
    {
        $compressed = $row['geojson_gz'];
        if (! is_string($compressed)) {
            throw new RuntimeException('Invalid boundary geometry blob.');
        }

        $json = gzdecode($compressed);
        if ($json === false) {
            throw new RuntimeException("Unable to decompress boundary geometry for {$row['level']}:{$row['code']}.");
        }

        try {
            /** @var array<string, mixed> $geometry */
            $geometry = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new RuntimeException(
                "Corrupt boundary GeoJSON for {$row['level']}:{$row['code']}.",
                0,
                $exception
            );
        }

        $bbox = [
            round((float) $row['min_lng'], 5),
            round((float) $row['min_lat'], 5),
            round((float) $row['max_lng'], 5),
            round((float) $row['max_lat'], 5),
        ];

        $parentCode = $row['parent_code'] !== null ? (string) $row['parent_code'] : null;

        return [
            'level' => (string) $row['level'],
            'code' => (string) $row['code'],
            'parent_code' => $parentCode,
            'name' => (string) $row['name'],
            'bbox' => $bbox,
            'feature' => [
                'type' => 'Feature',
                'id' => (string) $row['code'],
                'properties' => [
                    'level' => (string) $row['level'],
                    'code' => (string) $row['code'],
                    'parent_code' => $parentCode,
                    'name' => (string) $row['name'],
                    'bbox' => $bbox,
                ],
                'geometry' => $geometry,
            ],
        ];
    }

    /**
     * @return array{
     *     level: string,
     *     code: string,
     *     parent_code: string|null,
     *     name: string,
     *     bbox: array{0: float, 1: float, 2: float, 3: float},
     *     feature: array<string, mixed>
     * }
     */
    private function hydrateLooseGeoJson(string $rawJson, WilayahLevel $level, string $code): array
    {
        try {
            /** @var array<string, mixed> $decoded */
            $decoded = json_decode($rawJson, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new RuntimeException("Invalid GeoJSON file for {$level->value}:{$code}.", 0, $exception);
        }

        if (($decoded['type'] ?? null) === 'Feature') {
            $geometry = is_array($decoded['geometry'] ?? null) ? $decoded['geometry'] : [];
            $props = is_array($decoded['properties'] ?? null) ? $decoded['properties'] : [];
            $name = (string) ($props['name'] ?? $code);
            $parentCode = isset($props['parent_code'])
                ? (string) $props['parent_code']
                : ($level === WilayahLevel::Provinsi ? null : (str_contains($code, '.') ? substr($code, 0, (int) strrpos($code, '.')) : null));
        } else {
            $geometry = $decoded;
            $name = $code;
            $parentCode = $level === WilayahLevel::Provinsi ? null : (str_contains($code, '.') ? substr($code, 0, (int) strrpos($code, '.')) : null);
        }

        $bbox = $this->computeGeometryBbox($geometry);

        return [
            'level' => $level->value,
            'code' => $code,
            'parent_code' => $parentCode,
            'name' => $name,
            'bbox' => $bbox,
            'feature' => [
                'type' => 'Feature',
                'id' => $code,
                'properties' => [
                    'level' => $level->value,
                    'code' => $code,
                    'parent_code' => $parentCode,
                    'name' => $name,
                    'bbox' => $bbox,
                ],
                'geometry' => $geometry,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function encodeCachedPayload(array $payload): ?string
    {
        try {
            $json = json_encode($payload, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        $gz = gzencode($json, 6);

        return $gz !== false ? $gz : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function decodeCachedPayload(string $compressed): ?array
    {
        $json = gzdecode($compressed);
        if ($json === false) {
            return null;
        }

        try {
            $decoded = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return null;
        }

        return is_array($decoded) ? $decoded : null;
    }

    /**
     * @param  array<string, mixed>  $geometry
     * @return array{0: float, 1: float, 2: float, 3: float}
     */
    private function computeGeometryBbox(array $geometry): array
    {
        $minLng = INF;
        $minLat = INF;
        $maxLng = -INF;
        $maxLat = -INF;

        $walk = static function (mixed $node) use (&$walk, &$minLng, &$minLat, &$maxLng, &$maxLat): void {
            if (! is_array($node) || $node === []) {
                return;
            }
            if (isset($node[0], $node[1]) && is_numeric($node[0]) && is_numeric($node[1])) {
                $lng = (float) $node[0];
                $lat = (float) $node[1];
                $minLng = min($minLng, $lng);
                $minLat = min($minLat, $lat);
                $maxLng = max($maxLng, $lng);
                $maxLat = max($maxLat, $lat);

                return;
            }
            foreach ($node as $child) {
                $walk($child);
            }
        };

        $walk($geometry['coordinates'] ?? []);

        if ($minLng === INF) {
            return [0.0, 0.0, 0.0, 0.0];
        }

        return [round($minLng, 5), round($minLat, 5), round($maxLng, 5), round($maxLat, 5)];
    }

    /**
     * @param  list<array<string, mixed>>  $features
     * @return array{0: float, 1: float, 2: float, 3: float}|null
     */
    private function computeCollectionBbox(array $features): ?array
    {
        if ($features === []) {
            return null;
        }

        $minLng = INF;
        $minLat = INF;
        $maxLng = -INF;
        $maxLat = -INF;

        foreach ($features as $feature) {
            $bbox = $feature['properties']['bbox'] ?? null;
            if (! is_array($bbox) || count($bbox) !== 4) {
                continue;
            }
            $minLng = min($minLng, (float) $bbox[0]);
            $minLat = min($minLat, (float) $bbox[1]);
            $maxLng = max($maxLng, (float) $bbox[2]);
            $maxLat = max($maxLat, (float) $bbox[3]);
        }

        if ($minLng === INF) {
            return null;
        }

        return [round($minLng, 5), round($minLat, 5), round($maxLng, 5), round($maxLat, 5)];
    }
}
