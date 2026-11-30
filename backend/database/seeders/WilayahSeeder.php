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

        ['provinsi' => $provinsi, 'kabupaten_kotas' => $kabupatenKotas, 'kecamatans' => $kecamatans, 'kelurahans' => $kelurahans] = $this->parseDataset($path);

        // Merge level 3-4 first, then level 1-2 so Kepmendagri 2025 level 1-2 totals remain authoritative.
        $populationByCode = $this->parsePopulationDataset($kecKelPopulationPath)
            + $this->parsePopulationDataset($populationPath);

        $now = now()->toDateTimeString();

        DB::transaction(function () use ($provinsi, $kabupatenKotas, $kecamatans, $kelurahans, $populationByCode, $now): void {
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
            $this->syncPopulation('kecamatans', $populationByCode, $now);

            $this->seedLevel(
                table: 'kelurahans',
                rows: $kelurahans,
                mapRow: function (array $row) use ($kecamatanIds, $populationByCode, $now): array {
                    $kecamatanId = $kecamatanIds[$row['parent_code']] ?? null;
                    if ($kecamatanId === null) {
                        throw new RuntimeException("Missing kecamatan for kelurahan {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'kecamatan_id' => $kecamatanId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'sum_population' => $populationByCode[$row['code']] ?? null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                loadIds: false,
            );
            $this->syncPopulation('kelurahans', $populationByCode, $now);
        });
    }

    /**
     * @return array{
     *     provinsi: list<array{code: string, name: string}>,
     *     kabupaten_kotas: list<array{code: string, parent_code: string, name: string}>,
     *     kecamatans: list<array{code: string, parent_code: string, name: string}>,
     *     kelurahans: list<array{code: string, parent_code: string, name: string}>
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
        $kelurahans = [];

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
                } elseif ($dotCount === 3) {
                    $kelurahans[] = [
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
            'kelurahans' => $kelurahans,
        ];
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
        $existingIds = DB::table($table)
            ->whereNull('deleted_at')
            ->pluck('id', 'code')
            ->map(fn ($id): int => (int) $id)
            ->all();

        $pending = [];
        foreach ($rows as $row) {
            if (isset($existingIds[$row['code']])) {
                continue;
            }
            $pending[] = $mapRow($row);
        }

        if ($pending !== []) {
            foreach (array_chunk($pending, self::CHUNK_SIZE) as $chunk) {
                DB::table($table)->insert($chunk);
            }

            if ($loadIds) {
                return DB::table($table)
                    ->whereNull('deleted_at')
                    ->pluck('id', 'code')
                    ->map(fn ($id): int => (int) $id)
                    ->all();
            }
        }

        return $loadIds ? $existingIds : [];
    }

    /**
     * Batch-updates sum_population on existing active rows where the value is missing or differs.
     *
     * @param  array<string, int>  $populationByCode
     */
    private function syncPopulation(string $table, array $populationByCode, string $now): void
    {
        $updates = [];

        $existingRows = DB::table($table)
            ->whereNull('deleted_at')
            ->get(['id', 'code', 'sum_population']);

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
