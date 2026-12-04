<?php

namespace Database\Seeders;

use App\Enums\KabupatenKotaType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Seeds Indonesian administrative regions (Provinsi, Kabupaten/Kota, Kecamatan, Kelurahan/Desa)
 * and population totals (sum_population) from:
 * - cahyadsn/wilayah (Kepmendagri No 300.2.2-2138 / 300.2.2-2430 Tahun 2025) for hierarchy + level 1-2 totals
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

        ['provinsi' => $provinsi, 'kabupaten_kotas' => $kabupatenKotas, 'kecamatans' => $kecamatans] = $this->parseDataset($path);

        // Merge level 3-4 first, then level 1-2 so Kepmendagri 2025 level 1-2 totals remain authoritative.
        $populationByCode = $this->parsePopulationDataset($kecKelPopulationPath)
            + $this->parsePopulationDataset($populationPath);

        $now = now()->toDateTimeString();

        DB::transaction(function () use ($path, &$provinsi, &$kabupatenKotas, &$kecamatans, &$populationByCode, $now): void {
            $provinsiIds = $this->seedLevel(
                table: 'provinsi',
                rows: $provinsi,
                mapRow: fn (array $row): array => [
                    'code' => $row['code'],
                    'name' => $row['name'],
                    'sum_population' => $populationByCode[$row['code']] ?? null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                loadIds: true,
            );
            $provinsi = [];
            $this->syncPopulation('provinsi', $populationByCode, $now);

            $kabupatenIds = $this->seedLevel(
                table: 'kabupaten_kotas',
                rows: $kabupatenKotas,
                mapRow: function (array $row) use ($provinsiIds, $populationByCode, $now): array {
                    $provinsiId = $provinsiIds[$row['parent_code']] ?? null;
                    if ($provinsiId === null) {
                        throw new RuntimeException("Missing provinsi for kabupaten_kota {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'provinsi_id' => $provinsiId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'type' => str_starts_with($row['name'], 'Kota ')
                            ? KabupatenKotaType::Kota->value
                            : KabupatenKotaType::Kabupaten->value,
                        'sum_population' => $populationByCode[$row['code']] ?? null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                loadIds: true,
            );
            $kabupatenKotas = [];
            unset($provinsiIds);
            $this->syncPopulation('kabupaten_kotas', $populationByCode, $now);

            $kecamatanIds = $this->seedLevel(
                table: 'kecamatans',
                rows: $kecamatans,
                mapRow: function (array $row) use ($kabupatenIds, $populationByCode, $now): array {
                    $kabupatenId = $kabupatenIds[$row['parent_code']] ?? null;
                    if ($kabupatenId === null) {
                        throw new RuntimeException("Missing kabupaten_kota for kecamatan {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'kabupaten_kota_id' => $kabupatenId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'sum_population' => $populationByCode[$row['code']] ?? null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                loadIds: true,
            );
            $kecamatans = [];
            unset($kabupatenIds);
            $this->syncPopulation('kecamatans', $populationByCode, $now);

            $this->seedKelurahansFromDataset($path, $kecamatanIds, $populationByCode, $now);
            unset($kecamatanIds);
            $this->syncPopulation('kelurahans', $populationByCode, $now);
            $populationByCode = [];
        });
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
                $trimmed = rtrim($line, "\r\n");
                if ($trimmed === '') {
                    continue;
                }

                $parts = explode("\t", $trimmed, 2);
                if (count($parts) !== 2) {
                    continue;
                }

                [$code, $name] = $parts;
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
     * Streams kelurahan rows directly from the gzipped dataset in small insert batches
     * so all 83k+ records are never buffered simultaneously in PHP memory.
     *
     * @param  array<string, int>  $kecamatanIds
     * @param  array<string, int>  $populationByCode
     */
    private function seedKelurahansFromDataset(
        string $path,
        array $kecamatanIds,
        array $populationByCode,
        string $now
    ): void {
        $existingCodes = [];
        DB::table('kelurahans')
            ->whereNull('deleted_at')
            ->select(['id', 'code'])
            ->orderBy('id')
            ->chunkById(2000, function ($chunk) use (&$existingCodes): void {
                foreach ($chunk as $row) {
                    $existingCodes[$row->code] = true;
                }
            });

        $handle = gzopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException("Unable to open compressed wilayah dataset at {$path}");
        }

        $batch = [];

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

                [$code, $name] = $parts;
                if (substr_count($code, '.') !== 3 || isset($existingCodes[$code])) {
                    continue;
                }

                $parentCode = substr($code, 0, (int) strrpos($code, '.'));
                $kecamatanId = $kecamatanIds[$parentCode] ?? null;
                if ($kecamatanId === null) {
                    throw new RuntimeException("Missing kecamatan for kelurahan {$code} (parent {$parentCode}).");
                }

                $batch[] = [
                    'kecamatan_id' => $kecamatanId,
                    'code' => $code,
                    'name' => $name,
                    'sum_population' => $populationByCode[$code] ?? null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                if (count($batch) >= self::CHUNK_SIZE) {
                    DB::table('kelurahans')->insert($batch);
                    $batch = [];
                }
            }

            if ($batch !== []) {
                DB::table('kelurahans')->insert($batch);
            }
        } finally {
            gzclose($handle);
        }
    }

    /**
     * @return array<string, int>
     */
    private function parsePopulationDataset(string $path): array
    {
        $handle = gzopen($path, 'rb');
        if ($handle === false) {
            throw new RuntimeException("Unable to open compressed wilayah population dataset at {$path}");
        }

        $populationByCode = [];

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

                $populationByCode[$parts[0]] = (int) $parts[1];
            }
        } finally {
            gzclose($handle);
        }

        return $populationByCode;
    }

    /**
     * Inserts missing active region rows for one hierarchy level and returns code => id when requested.
     *
     * @param  list<array<string, string>>  $rows
     * @param  callable(array<string, string>): array<string, mixed>  $mapRow
     * @return array<string, int>
     */
    private function seedLevel(string $table, array $rows, callable $mapRow, bool $loadIds): array
    {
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

        $insertedAny = false;
        $batch = [];
        foreach ($rows as $row) {
            if (isset($existingIds[$row['code']])) {
                continue;
            }
            $batch[] = $mapRow($row);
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
        }

        return $existingIds;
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
            ->chunkById(2000, function ($existingRows) use ($populationByCode, &$updates): void {
                foreach ($existingRows as $row) {
                    if (! array_key_exists($row->code, $populationByCode)) {
                        continue;
                    }

                    $expected = $populationByCode[$row->code];
                    if ($row->sum_population !== null && (int) $row->sum_population === $expected) {
                        continue;
                    }

                    $updates[(int) $row->id] = $expected;
                }
            });

        if ($updates === []) {
            return;
        }

        foreach (array_chunk($updates, self::UPDATE_CHUNK_SIZE, true) as $chunk) {
            $cases = [];
            $bindings = [];
            $ids = [];

            foreach ($chunk as $id => $population) {
                $cases[] = 'WHEN ? THEN ?';
                $bindings[] = $id;
                $bindings[] = $population;
                $ids[] = $id;
            }

            $placeholders = implode(', ', array_fill(0, count($ids), '?'));
            $sql = sprintf(
                'UPDATE %s SET sum_population = CASE id %s END, updated_at = ? WHERE id IN (%s)',
                $table,
                implode(' ', $cases),
                $placeholders
            );

            $bindings[] = $now;
            array_push($bindings, ...$ids);

            DB::update($sql, $bindings);
        }
    }
}
