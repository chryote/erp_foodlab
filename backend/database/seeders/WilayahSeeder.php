<?php

namespace Database\Seeders;

use App\Enums\IslandGroup;
use App\Enums\KabupatenKotaType;
use App\Http\Controllers\WilayahController;
use App\Support\WilayahShorthand;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Seeds and normalizes Indonesian administrative regions (Provinsi, Kabupaten/Kota, Kecamatan,
 * Kelurahan/Desa) and population totals (sum_population) against:
 * - cahyadsn/wilayah (Kepmendagri No 300.2.2-2138 / 300.2.2-2430 Tahun 2025) in wilayah.tsv.gz
 * - Dukcapil Kemendagri ArcGIS REST API (AGR_VISUAL_KEC_202401 / AGR_VISUAL_KEL_FIX) for level 3-4 totals
 */
class WilayahSeeder extends Seeder
{
    private const CHUNK_SIZE = 150;

    private const UPDATE_CHUNK_SIZE = 300;

    private const DATA_PATH = 'database/seeders/data/wilayah.tsv.gz';

    private const POPULATION_DATA_PATH = 'database/seeders/data/wilayah_penduduk.tsv.gz';

    private const POPULATION_KEC_KEL_DATA_PATH = 'database/seeders/data/wilayah_penduduk_kec_kel.tsv.gz';

    public function run(): void
    {
        $path = base_path(self::DATA_PATH);
        if (! file_exists($path)) {
            throw new RuntimeException("Wilayah dataset file not found at {$path}");
        }

        $populationPath = base_path(self::POPULATION_DATA_PATH);
        if (! file_exists($populationPath)) {
            throw new RuntimeException("Wilayah population dataset file not found at {$populationPath}");
        }

        $kecKelPopulationPath = base_path(self::POPULATION_KEC_KEL_DATA_PATH);
        if (! file_exists($kecKelPopulationPath)) {
            throw new RuntimeException("Wilayah kecamatan/kelurahan population dataset file not found at {$kecKelPopulationPath}");
        }

        DB::connection()->disableQueryLog();

        ['provinsi' => $provinsi, 'kabupaten_kotas' => $kabupatenKotas, 'kecamatans' => $kecamatans] = $this->parseDataset($path);

        // Merge level 3-4 first, then level 1-2 so Kepmendagri 2025 level 1-2 totals remain authoritative.
        $populationByCode = [];
        $this->loadPopulationDataset($kecKelPopulationPath, $populationByCode);
        $this->loadPopulationDataset($populationPath, $populationByCode);

        $now = now()->toDateTimeString();

        DB::transaction(function () use ($path, &$provinsi, &$kabupatenKotas, &$kecamatans, &$populationByCode, $now): void {
            $provinsiIds = $this->seedAndNormalizeLevel(
                table: 'provinsi',
                rows: $provinsi,
                selectColumns: ['id', 'code', 'name', 'shorthand', 'island_group'],
                mapInsertRow: fn (array $row): array => [
                    'code' => $row['code'],
                    'name' => $row['name'],
                    'shorthand' => WilayahShorthand::generate($row['name']),
                    'island_group' => IslandGroup::fromProvinsiCode($row['code'])?->value,
                    'sum_population' => $populationByCode[$row['code']] ?? null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                mapExpectedAttributes: function (array $row): array {
                    $expected = ['name' => $row['name']];
                    $islandGroup = IslandGroup::fromProvinsiCode($row['code'])?->value;
                    if ($islandGroup !== null) {
                        $expected['island_group'] = $islandGroup;
                    }

                    return $expected;
                },
                loadIds: true,
                now: $now,
            );
            $provinsi = [];
            $this->syncPopulation('provinsi', $populationByCode, $now);

            $kabupatenIds = $this->seedAndNormalizeLevel(
                table: 'kabupaten_kotas',
                rows: $kabupatenKotas,
                selectColumns: ['id', 'code', 'provinsi_id', 'name', 'shorthand', 'type'],
                mapInsertRow: function (array $row) use ($provinsiIds, $populationByCode, $now): array {
                    $provinsiId = $provinsiIds[$row['parent_code']] ?? null;
                    if ($provinsiId === null) {
                        throw new RuntimeException("Missing provinsi for kabupaten_kota {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'provinsi_id' => $provinsiId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'shorthand' => WilayahShorthand::generate($row['name']),
                        'type' => $this->resolveKabupatenKotaType($row['name']),
                        'sum_population' => $populationByCode[$row['code']] ?? null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                mapExpectedAttributes: function (array $row) use ($provinsiIds): array {
                    $provinsiId = $provinsiIds[$row['parent_code']] ?? null;
                    if ($provinsiId === null) {
                        throw new RuntimeException("Missing provinsi for kabupaten_kota {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'provinsi_id' => $provinsiId,
                        'name' => $row['name'],
                        'type' => $this->resolveKabupatenKotaType($row['name']),
                    ];
                },
                loadIds: true,
                now: $now,
            );
            $kabupatenKotas = [];
            unset($provinsiIds);
            $this->syncPopulation('kabupaten_kotas', $populationByCode, $now);

            $kecamatanIds = $this->seedAndNormalizeLevel(
                table: 'kecamatans',
                rows: $kecamatans,
                selectColumns: ['id', 'code', 'kabupaten_kota_id', 'name', 'shorthand'],
                mapInsertRow: function (array $row) use ($kabupatenIds, $populationByCode, $now): array {
                    $kabupatenId = $kabupatenIds[$row['parent_code']] ?? null;
                    if ($kabupatenId === null) {
                        throw new RuntimeException("Missing kabupaten_kota for kecamatan {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'kabupaten_kota_id' => $kabupatenId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'shorthand' => WilayahShorthand::generate($row['name']),
                        'sum_population' => $populationByCode[$row['code']] ?? null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                mapExpectedAttributes: function (array $row) use ($kabupatenIds): array {
                    $kabupatenId = $kabupatenIds[$row['parent_code']] ?? null;
                    if ($kabupatenId === null) {
                        throw new RuntimeException("Missing kabupaten_kota for kecamatan {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'kabupaten_kota_id' => $kabupatenId,
                        'name' => $row['name'],
                    ];
                },
                loadIds: true,
                now: $now,
            );
            $kecamatans = [];
            unset($kabupatenIds);
            $this->syncPopulation('kecamatans', $populationByCode, $now);

            $this->seedAndNormalizeKelurahansFromDataset($path, $kecamatanIds, $populationByCode, $now);
            unset($kecamatanIds);
            $this->syncPopulation('kelurahans', $populationByCode, $now);
            $populationByCode = [];
        });

        Cache::forget(WilayahController::CACHE_KEY_PROVINSI);
    }

    /**
     * @return array{
     *     provinsi: list<array{code: string, name: string}>,
     *     kabupaten_kotas: list<array{code: string, parent_code: string, name: string}>,
     *     kecamatans: list<array{code: string, parent_code: string, name: string}>
     * }
     */
    private function parseDataset(string $path): array
    {
        $handle = gzopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException("Unable to open compressed wilayah dataset at {$path}");
        }

        $provinsi = [];
        $kabupatenKotas = [];
        $kecamatans = [];

        try {
            while (($line = gzgets($handle)) !== false) {
                $parsed = $this->parseNormalizedTsvLine($line);
                if ($parsed === null) {
                    continue;
                }

                [$code, $name] = $parsed;
                $dotCount = substr_count($code, '.');

                if ($dotCount === 0) {
                    $provinsi[] = ['code' => $code, 'name' => $name];
                } elseif ($dotCount === 1) {
                    $kabupatenKotas[] = [
                        'code' => $code,
                        'parent_code' => substr($code, 0, (int) strrpos($code, '.')),
                        'name' => $name,
                    ];
                } elseif ($dotCount === 2) {
                    $kecamatans[] = [
                        'code' => $code,
                        'parent_code' => substr($code, 0, (int) strrpos($code, '.')),
                        'name' => $name,
                    ];
                }
            }
        } finally {
            gzclose($handle);
        }

        return [
            'provinsi' => $provinsi,
            'kabupaten_kotas' => $kabupatenKotas,
            'kecamatans' => $kecamatans,
        ];
    }

    /**
     * Streams kelurahan rows directly from the gzipped dataset in small insert/update batches
     * so all 83k+ records are never buffered simultaneously in PHP memory.
     *
     * @param  array<string, int>  $kecamatanIds
     * @param  array<string, int>  $populationByCode
     */
    private function seedAndNormalizeKelurahansFromDataset(
        string $path,
        array $kecamatanIds,
        array $populationByCode,
        string $now
    ): void {
        /** @var array<string, array{0: int, 1: int, 2: string, 3: bool}> $existingByCode */
        $existingByCode = [];
        DB::table('kelurahans')
            ->whereNull('deleted_at')
            ->select(['id', 'code', 'kecamatan_id', 'name', 'shorthand'])
            ->orderBy('id')
            ->chunkById(2000, function ($chunk) use (&$existingByCode): void {
                foreach ($chunk as $row) {
                    $existingByCode[(string) $row->code] = [
                        (int) $row->id,
                        (int) $row->kecamatan_id,
                        (string) $row->name,
                        $row->shorthand === null || trim((string) $row->shorthand) === '',
                    ];
                }
            });

        $handle = gzopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException("Unable to open compressed wilayah dataset at {$path}");
        }

        $insertBatch = [];
        /** @var array<int, array{kecamatan_id?: int, name?: string, shorthand?: string}> $updates */
        $updates = [];

        try {
            while (($line = gzgets($handle)) !== false) {
                $parsed = $this->parseNormalizedTsvLine($line);
                if ($parsed === null) {
                    continue;
                }

                [$code, $name] = $parsed;
                if (substr_count($code, '.') !== 3) {
                    continue;
                }

                $parentCode = substr($code, 0, (int) strrpos($code, '.'));
                $kecamatanId = $kecamatanIds[$parentCode] ?? null;
                if ($kecamatanId === null) {
                    throw new RuntimeException("Missing kecamatan for kelurahan {$code} (parent {$parentCode}).");
                }

                if (isset($existingByCode[$code])) {
                    [$existingId, $existingKecamatanId, $existingName, $needsShorthand] = $existingByCode[$code];
                    $diff = [];
                    if ($existingKecamatanId !== $kecamatanId) {
                        $diff['kecamatan_id'] = $kecamatanId;
                    }
                    if ($existingName !== $name) {
                        $diff['name'] = $name;
                    }
                    if ($needsShorthand) {
                        $generated = WilayahShorthand::generate($name);
                        if ($generated !== null) {
                            $diff['shorthand'] = $generated;
                        }
                    }
                    if ($diff !== []) {
                        $updates[$existingId] = $diff;
                        if (count($updates) >= self::UPDATE_CHUNK_SIZE) {
                            $this->applyColumnUpdates('kelurahans', $updates, $now);
                            $updates = [];
                        }
                    }

                    continue;
                }

                $insertBatch[] = [
                    'kecamatan_id' => $kecamatanId,
                    'code' => $code,
                    'name' => $name,
                    'shorthand' => WilayahShorthand::generate($name),
                    'sum_population' => $populationByCode[$code] ?? null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                if (count($insertBatch) >= self::CHUNK_SIZE) {
                    DB::table('kelurahans')->insert($insertBatch);
                    $insertBatch = [];
                }
            }

            if ($insertBatch !== []) {
                DB::table('kelurahans')->insert($insertBatch);
            }
        } finally {
            gzclose($handle);
        }

        unset($existingByCode);
        $this->applyColumnUpdates('kelurahans', $updates, $now);
    }

    /**
     * @param  array<string, int>  $populationByCode
     */
    private function loadPopulationDataset(string $path, array &$populationByCode): void
    {
        $handle = gzopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException("Unable to open compressed wilayah population dataset at {$path}");
        }

        try {
            while (($line = gzgets($handle)) !== false) {
                $trimmed = rtrim($line, "\r\n");
                if ($trimmed === '') {
                    continue;
                }

                $parts = explode("\t", $trimmed, 2);
                if (count($parts) !== 2) {
                    continue;
                }

                $code = trim($parts[0]);
                if ($code === '') {
                    continue;
                }

                $populationByCode[$code] = (int) trim($parts[1]);
            }
        } finally {
            gzclose($handle);
        }
    }

    /**
     * Inserts missing active region rows and normalizes existing rows against wilayah.tsv.gz.
     *
     * @param  list<array<string, string>>  $rows
     * @param  list<string>  $selectColumns
     * @param  callable(array<string, string>): array<string, mixed>  $mapInsertRow
     * @param  callable(array<string, string>): array<string, int|string>  $mapExpectedAttributes
     * @return array<string, int>
     */
    private function seedAndNormalizeLevel(
        string $table,
        array $rows,
        array $selectColumns,
        callable $mapInsertRow,
        callable $mapExpectedAttributes,
        bool $loadIds,
        string $now
    ): array {
        $existingByCode = [];
        DB::table($table)
            ->whereNull('deleted_at')
            ->select($selectColumns)
            ->orderBy('id')
            ->chunkById(2000, function ($chunk) use (&$existingByCode): void {
                foreach ($chunk as $row) {
                    $existingByCode[$row->code] = $row;
                }
            });

        $insertedAny = false;
        $batch = [];
        $updates = [];

        foreach ($rows as $row) {
            $code = $row['code'];
            if (isset($existingByCode[$code])) {
                $existing = $existingByCode[$code];
                $expected = $mapExpectedAttributes($row);
                $diff = [];
                foreach ($expected as $column => $value) {
                    $currentValue = $existing->{$column};
                    $matches = is_int($value)
                        ? ((int) $currentValue === $value)
                        : ((string) $currentValue === $value);
                    if (! $matches) {
                        $diff[$column] = $value;
                    }
                }
                if (property_exists($existing, 'shorthand') && ($existing->shorthand === null || trim((string) $existing->shorthand) === '')) {
                    $generatedShorthand = WilayahShorthand::generate($row['name']);
                    if ($generatedShorthand !== null) {
                        $diff['shorthand'] = $generatedShorthand;
                    }
                }
                if ($diff !== []) {
                    $updates[(int) $existing->id] = $diff;
                    if (count($updates) >= self::UPDATE_CHUNK_SIZE) {
                        $this->applyColumnUpdates($table, $updates, $now);
                        $updates = [];
                    }
                }

                continue;
            }

            $batch[] = $mapInsertRow($row);
            if (count($batch) >= self::CHUNK_SIZE) {
                DB::table($table)->insert($batch);
                $batch = [];
                $insertedAny = true;
            }
        }

        if ($batch !== []) {
            DB::table($table)->insert($batch);
            $batch = [];
            $insertedAny = true;
        }

        $this->applyColumnUpdates($table, $updates, $now);

        if (! $loadIds) {
            return [];
        }

        if ($insertedAny) {
            $existingIds = [];
            DB::table($table)
                ->whereNull('deleted_at')
                ->select(['id', 'code'])
                ->orderBy('id')
                ->chunkById(2000, function ($chunk) use (&$existingIds): void {
                    foreach ($chunk as $row) {
                        $existingIds[$row->code] = (int) $row->id;
                    }
                });

            return $existingIds;
        }

        return array_map(static fn (object $row): int => (int) $row->id, $existingByCode);
    }

    /**
     * Batch-updates sum_population on existing active rows where the value is missing or differs.
     *
     * @param  array<string, int>  $populationByCode
     */
    private function syncPopulation(string $table, array $populationByCode, string $now): void
    {
        $updates = [];

        DB::table($table)
            ->whereNull('deleted_at')
            ->select(['id', 'code', 'sum_population'])
            ->orderBy('id')
            ->chunkById(2000, function ($existingRows) use ($table, $populationByCode, &$updates, $now): void {
                foreach ($existingRows as $row) {
                    if (! array_key_exists((string) $row->code, $populationByCode)) {
                        continue;
                    }

                    $expected = $populationByCode[(string) $row->code];
                    if ($row->sum_population !== null && (int) $row->sum_population === $expected) {
                        continue;
                    }

                    $updates[(int) $row->id] = ['sum_population' => $expected];
                    if (count($updates) >= self::UPDATE_CHUNK_SIZE) {
                        $this->applyColumnUpdates($table, $updates, $now);
                        $updates = [];
                    }
                }
            });

        $this->applyColumnUpdates($table, $updates, $now);
    }

    /**
     * @param  array<int, array<string, int|string>>  $updates
     */
    private function applyColumnUpdates(string $table, array $updates, string $now): void
    {
        if ($updates === []) {
            return;
        }

        // Group row updates by column set so each chunk executes a single CASE-based UPDATE.
        /** @var array<string, array<int, array<string, int|string>>> $grouped */
        $grouped = [];
        foreach ($updates as $id => $columns) {
            ksort($columns);
            $signature = implode('|', array_keys($columns));
            $grouped[$signature][$id] = $columns;
        }

        foreach ($grouped as $groupUpdates) {
            foreach (array_chunk($groupUpdates, self::UPDATE_CHUNK_SIZE, true) as $chunk) {
                $firstRow = reset($chunk);
                $columns = array_keys($firstRow);
                $ids = array_keys($chunk);

                $setClauses = [];
                $bindings = [];

                foreach ($columns as $column) {
                    $cases = [];
                    foreach ($chunk as $id => $rowValues) {
                        $cases[] = 'WHEN ? THEN ?';
                        $bindings[] = $id;
                        $bindings[] = $rowValues[$column];
                    }
                    $setClauses[] = sprintf('%s = CASE id %s END', $column, implode(' ', $cases));
                }

                $setClauses[] = 'updated_at = ?';
                $bindings[] = $now;

                $placeholders = implode(', ', array_fill(0, count($ids), '?'));
                array_push($bindings, ...$ids);

                $sql = sprintf(
                    'UPDATE %s SET %s WHERE id IN (%s)',
                    $table,
                    implode(', ', $setClauses),
                    $placeholders
                );

                DB::update($sql, $bindings);
            }
        }
    }

    /**
     * @return array{0: string, 1: string}|null
     */
    private function parseNormalizedTsvLine(string $line): ?array
    {
        $trimmed = rtrim($line, "\r\n");
        if ($trimmed === '') {
            return null;
        }

        $parts = explode("\t", $trimmed, 2);
        if (count($parts) !== 2) {
            return null;
        }

        $code = trim($parts[0]);
        $name = preg_replace('/\s+/u', ' ', trim($parts[1])) ?? '';
        if ($code === '' || $name === '') {
            return null;
        }

        return [$code, $name];
    }

    private function resolveKabupatenKotaType(string $name): string
    {
        return str_starts_with($name, 'Kota ')
            ? KabupatenKotaType::Kota->value
            : KabupatenKotaType::Kabupaten->value;
    }
}
