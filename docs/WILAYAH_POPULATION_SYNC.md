# Wilayah Population Data Sync

Refreshes the compressed population seed files in `backend/database/seeders/data/`:

- `wilayah_penduduk.tsv.gz` — Level 1–2 (`provinsi`, `kabupaten_kotas`) from [`cahyadsn/wilayah`](https://github.com/cahyadsn/wilayah) (`db/wilayah_penduduk.sql`).
- `wilayah_penduduk_kec_kel.tsv.gz` — Level 3–4 (`kecamatans`, `kelurahans`) from Dukcapil Kemendagri's public ArcGIS REST API (`giskemendagri_sde_AGR_VISUAL_KEC_202401` and `AGR_VISUAL_KEL_FIX`), fetched via parallel `objectIds` batches (`returnGeometry=false`).

## Run the Script

From the project root (`d:\erp_foodlab`):

### Windows PowerShell (Docker `app` container)
```powershell
Get-Content docs/scripts/fetch_wilayah_population.php -Raw | docker compose exec -T app php
docker compose exec -T app php artisan db:seed --class=WilayahSeeder
```

### Bash / Linux / macOS (Docker `app` container)
```bash
docker compose exec -T app php < docs/scripts/fetch_wilayah_population.php
docker compose exec -T app php artisan db:seed --class=WilayahSeeder
```

## Notes
- `WilayahSeeder` is idempotent: it inserts any missing regions and batch-updates `sum_population` only where values are `NULL` or changed.
- Newer 2025 Kepmendagri codes not present in Dukcapil's 2024 GIS layers remain `NULL` for `sum_population`.
