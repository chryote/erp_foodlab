<?php

namespace Database\Seeders;

use App\Enums\KabupatenKotaType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Seeds Indonesian administrative regions (Provinsi, Kabupaten/Kota, Kecamatan, Kelurahan/Desa)
 * from the cahyadsn/wilayah dataset (Kepmendagri No 300.2.2-2138 / 300.2.2-2430 Tahun 2025).
 */
class WilayahSeeder extends Seeder
{
    private const CHUNK_SIZE = 150;

    private const DATA_PATH = 'database/seeders/data/wilayah.tsv.gz';

    public function run(): void
    {
        $path = base_path(self::DATA_PATH);
        if (! file_exists($path)) {
            throw new RuntimeException("Wilayah dataset file not found at {$path}");
        }

        ['provinsi' => $provinsi, 'kabupaten_kotas' => $kabupatenKotas, 'kecamatans' => $kecamatans, 'kelurahans' => $kelurahans] = $this->parseDataset($path);

        $now = now()->toDateTimeString();

        DB::transaction(function () use ($provinsi, $kabupatenKotas, $kecamatans, $kelurahans, $now): void {
            $provinsiIds = $this->seedLevel(
                table: 'provinsi',
                rows: $provinsi,
                mapRow: fn (array $row): array => [
                    'code' => $row['code'],
                    'name' => $row['name'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                loadIds: true,
            );

            $kabupatenIds = $this->seedLevel(
                table: 'kabupaten_kotas',
                rows: $kabupatenKotas,
                mapRow: function (array $row) use ($provinsiIds, $now): array {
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
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                loadIds: true,
            );

            $kecamatanIds = $this->seedLevel(
                table: 'kecamatans',
                rows: $kecamatans,
                mapRow: function (array $row) use ($kabupatenIds, $now): array {
                    $kabupatenId = $kabupatenIds[$row['parent_code']] ?? null;
                    if ($kabupatenId === null) {
                        throw new RuntimeException("Missing kabupaten_kota for kecamatan {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'kabupaten_kota_id' => $kabupatenId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                loadIds: true,
            );

            $this->seedLevel(
                table: 'kelurahans',
                rows: $kelurahans,
                mapRow: function (array $row) use ($kecamatanIds, $now): array {
                    $kecamatanId = $kecamatanIds[$row['parent_code']] ?? null;
                    if ($kecamatanId === null) {
                        throw new RuntimeException("Missing kecamatan for kelurahan {$row['code']} (parent {$row['parent_code']}).");
                    }

                    return [
                        'kecamatan_id' => $kecamatanId,
                        'code' => $row['code'],
                        'name' => $row['name'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                },
                loadIds: false,
            );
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
}
