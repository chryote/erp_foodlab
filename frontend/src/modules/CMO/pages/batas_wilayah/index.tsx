import { useMemo, useState } from 'react';
import type { WilayahLevel } from '@/api/client';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  SelectInput,
} from '@/components/ui';
import {
  useWilayahBoundariesQuery,
  useWilayahBoundaryQuery,
  useWilayahCascadingResource,
} from '@/lib/cmoResources';
import { WilayahBoundaryMap } from '@/modules/CMO/WilayahBoundaryMap';

const LEVEL_LABELS: Record<WilayahLevel, string> = {
  provinsi: 'Provinsi',
  kabupaten_kota: 'Kabupaten / Kota',
  kecamatan: 'Kecamatan',
  kelurahan: 'Kelurahan / Desa',
};

export function CmoBatasWilayahPage() {
  const [provinsiId, setProvinsiId] = useState('');
  const [kabupatenKotaId, setKabupatenKotaId] = useState('');
  const [kecamatanId, setKecamatanId] = useState('');
  const [kelurahanId, setKelurahanId] = useState('');
  const [showSubBoundaries, setShowSubBoundaries] = useState(true);

  const parsedProvinsiId = provinsiId ? Number(provinsiId) : null;
  const parsedKabupatenId = kabupatenKotaId ? Number(kabupatenKotaId) : null;
  const parsedKecamatanId = kecamatanId ? Number(kecamatanId) : null;
  const parsedKelurahanId = kelurahanId ? Number(kelurahanId) : null;

  const {
    provinsiList,
    kabupatenList,
    kecamatanList,
    kelurahanList,
    loadingProvinsi,
    loadingKabupaten,
    loadingKecamatan,
    loadingKelurahan,
    error: cascadingError,
  } = useWilayahCascadingResource(
    parsedProvinsiId,
    parsedKabupatenId,
    parsedKecamatanId,
    true
  );

  const selectedProvinsi = useMemo(
    () => provinsiList.find((p) => p.id === parsedProvinsiId) ?? null,
    [provinsiList, parsedProvinsiId]
  );
  const selectedKabupaten = useMemo(
    () => kabupatenList.find((k) => k.id === parsedKabupatenId) ?? null,
    [kabupatenList, parsedKabupatenId]
  );
  const selectedKecamatan = useMemo(
    () => kecamatanList.find((k) => k.id === parsedKecamatanId) ?? null,
    [kecamatanList, parsedKecamatanId]
  );
  const selectedKelurahan = useMemo(
    () => kelurahanList.find((k) => k.id === parsedKelurahanId) ?? null,
    [kelurahanList, parsedKelurahanId]
  );

  const activeTarget = useMemo<{
    level: WilayahLevel;
    code: string;
    name: string;
    population: number | null;
  } | null>(() => {
    if (selectedKelurahan?.code) {
      return {
        level: 'kelurahan',
        code: selectedKelurahan.code,
        name: selectedKelurahan.name,
        population: selectedKelurahan.sum_population ?? null,
      };
    }
    if (selectedKecamatan?.code) {
      return {
        level: 'kecamatan',
        code: selectedKecamatan.code,
        name: selectedKecamatan.name,
        population: selectedKecamatan.sum_population ?? null,
      };
    }
    if (selectedKabupaten?.code) {
      return {
        level: 'kabupaten_kota',
        code: selectedKabupaten.code,
        name: selectedKabupaten.name,
        population: selectedKabupaten.sum_population ?? null,
      };
    }
    if (selectedProvinsi?.code) {
      return {
        level: 'provinsi',
        code: selectedProvinsi.code,
        name: selectedProvinsi.name,
        population: selectedProvinsi.sum_population ?? null,
      };
    }
    return null;
  }, [
    selectedProvinsi,
    selectedKabupaten,
    selectedKecamatan,
    selectedKelurahan,
  ]);

  const childOverlayTarget = useMemo<{
    level: WilayahLevel;
    parentCode: string | null;
  } | null>(() => {
    if (!showSubBoundaries) {
      return null;
    }
    if (selectedKelurahan && selectedKecamatan?.code) {
      return { level: 'kelurahan', parentCode: selectedKecamatan.code };
    }
    if (selectedKecamatan?.code) {
      return { level: 'kelurahan', parentCode: selectedKecamatan.code };
    }
    if (selectedKabupaten?.code) {
      return { level: 'kecamatan', parentCode: selectedKabupaten.code };
    }
    if (selectedProvinsi?.code) {
      return { level: 'kabupaten_kota', parentCode: selectedProvinsi.code };
    }
    return { level: 'provinsi', parentCode: null };
  }, [
    selectedProvinsi,
    selectedKabupaten,
    selectedKecamatan,
    selectedKelurahan,
    showSubBoundaries,
  ]);

  const activeBoundaryQuery = useWilayahBoundaryQuery(
    activeTarget?.level ?? null,
    activeTarget?.code ?? null,
    activeTarget !== null
  );

  const childBoundariesQuery = useWilayahBoundariesQuery(
    childOverlayTarget?.level ?? null,
    childOverlayTarget?.parentCode ?? null,
    childOverlayTarget !== null
  );

  const handleReset = () => {
    setProvinsiId('');
    setKabupatenKotaId('');
    setKecamatanId('');
    setKelurahanId('');
  };

  const handleMapFeatureSelect = (feature: {
    level: WilayahLevel;
    code: string;
  }) => {
    if (feature.level === 'provinsi') {
      const matched = provinsiList.find((p) => p.code === feature.code);
      if (matched) {
        setProvinsiId(String(matched.id));
        setKabupatenKotaId('');
        setKecamatanId('');
        setKelurahanId('');
      }
      return;
    }
    if (feature.level === 'kabupaten_kota') {
      const matched = kabupatenList.find((k) => k.code === feature.code);
      if (matched) {
        setKabupatenKotaId(String(matched.id));
        setKecamatanId('');
        setKelurahanId('');
      }
      return;
    }
    if (feature.level === 'kecamatan') {
      const matched = kecamatanList.find((k) => k.code === feature.code);
      if (matched) {
        setKecamatanId(String(matched.id));
        setKelurahanId('');
      }
      return;
    }
    if (feature.level === 'kelurahan') {
      const matched = kelurahanList.find((k) => k.code === feature.code);
      if (matched) {
        setKelurahanId(String(matched.id));
      }
    }
  };

  const boundaryError =
    activeBoundaryQuery.error instanceof Error
      ? activeBoundaryQuery.error.message
      : null;

  return (
    <div className="space-y-5" data-testid="cmo-batas-wilayah-page">
      <CardHeader
        eyebrow="CMO / Batas Wilayah"
        title="Batas Wilayah"
        subtitle="Sorot poligon batas administratif Provinsi, Kabupaten/Kota, Kecamatan, dan Kelurahan dari data spasial Kemendagri."
        actions={
          <Button
            type="button"
            variant="secondary"
            data-testid="batas-wilayah-reset-btn"
            disabled={!provinsiId}
            onClick={handleReset}
          >
            Reset pilihan
          </Button>
        }
      />

      {cascadingError && (
        <p role="alert" className="text-sm text-destructive">
          {cascadingError}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <Card className="space-y-4 p-4 xl:col-span-4">
          <SelectInput
              id="batas-wilayah-provinsi-select"
              data-testid="batas-wilayah-provinsi-select"
              label="Provinsi"
              placeholder={
                loadingProvinsi ? 'Memuat provinsi...' : 'Pilih provinsi...'
              }
              options={provinsiList.map((p) => ({
                value: String(p.id),
                label: `${p.code} — ${p.name}`,
              }))}
              value={provinsiId}
              onChange={(e) => {
                setProvinsiId(e.target.value);
                setKabupatenKotaId('');
                setKecamatanId('');
                setKelurahanId('');
              }}
            />

            <SelectInput
              id="batas-wilayah-kabupaten-select"
              data-testid="batas-wilayah-kabupaten-select"
              label="Kabupaten / Kota"
              disabled={!provinsiId || loadingKabupaten}
              placeholder={
                !provinsiId
                  ? 'Pilih provinsi dahulu...'
                  : loadingKabupaten
                    ? 'Memuat kabupaten/kota...'
                    : 'Pilih kabupaten/kota...'
              }
              options={kabupatenList.map((k) => ({
                value: String(k.id),
                label: `${k.code} — ${k.name}`,
              }))}
              value={kabupatenKotaId}
              onChange={(e) => {
                setKabupatenKotaId(e.target.value);
                setKecamatanId('');
                setKelurahanId('');
              }}
            />

            <SelectInput
              id="batas-wilayah-kecamatan-select"
              data-testid="batas-wilayah-kecamatan-select"
              label="Kecamatan"
              disabled={!kabupatenKotaId || loadingKecamatan}
              placeholder={
                !kabupatenKotaId
                  ? 'Pilih kabupaten/kota dahulu...'
                  : loadingKecamatan
                    ? 'Memuat kecamatan...'
                    : 'Pilih kecamatan...'
              }
              options={kecamatanList.map((k) => ({
                value: String(k.id),
                label: `${k.code} — ${k.name}`,
              }))}
              value={kecamatanId}
              onChange={(e) => {
                setKecamatanId(e.target.value);
                setKelurahanId('');
              }}
            />

            <SelectInput
              id="batas-wilayah-kelurahan-select"
              data-testid="batas-wilayah-kelurahan-select"
              label="Kelurahan / Desa"
              disabled={!kecamatanId || loadingKelurahan}
              placeholder={
                !kecamatanId
                  ? 'Pilih kecamatan dahulu...'
                  : loadingKelurahan
                    ? 'Memuat kelurahan...'
                    : 'Pilih kelurahan/desa...'
              }
              options={kelurahanList.map((k) => ({
                value: String(k.id),
                label: `${k.code} — ${k.name}`,
              }))}
              value={kelurahanId}
              onChange={(e) => setKelurahanId(e.target.value)}
            />

            <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={showSubBoundaries}
                onChange={(e) => setShowSubBoundaries(e.target.checked)}
                data-testid="batas-wilayah-show-sub-toggle"
                className="h-4 w-4 accent-primary"
              />
              <span>Tampilkan poligon sub-wilayah untuk drill-down</span>
            </label>

            <div
              data-testid="batas-wilayah-info-card"
              className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs"
            >
              {activeTarget ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {activeTarget.name}
                    </span>
                    <Badge variant="ok">
                      {LEVEL_LABELS[activeTarget.level]}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                    <span>Kode Kemendagri</span>
                    <span className="text-right font-mono text-foreground">
                      {activeTarget.code}
                    </span>
                    <span>Populasi</span>
                    <span className="text-right text-foreground">
                      {activeTarget.population !== null
                        ? activeTarget.population.toLocaleString('id-ID')
                        : '—'}
                    </span>
                    <span>Status poligon</span>
                    <span className="text-right text-foreground">
                      {activeBoundaryQuery.isLoading
                        ? 'Memuat...'
                        : activeBoundaryQuery.data
                          ? activeBoundaryQuery.data.feature.geometry.type
                          : 'Tidak tersedia'}
                    </span>
                  </div>
                  {activeBoundaryQuery.data && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      BBox: [{activeBoundaryQuery.data.bbox.join(', ')}]
                    </p>
                  )}
                  {boundaryError && (
                    <p role="status" className="text-[11px] text-destructive">
                      {boundaryError}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">
                  Pilih Provinsi hingga Kelurahan di atas atau klik salah satu
                  poligon di peta untuk menyorot batas wilayahnya.
                  {childBoundariesQuery.data &&
                    ` (${childBoundariesQuery.data.count} poligon provinsi dimuat)`}
                </p>
              )}
            </div>
        </Card>

        <section className="min-w-0 space-y-2 xl:col-span-8">
          <WilayahBoundaryMap
            activeBoundary={activeBoundaryQuery.data ?? null}
            childCollection={childBoundariesQuery.data ?? null}
            onSelectFeature={handleMapFeatureSelect}
          />
        </section>
      </div>
    </div>
  );
}

export default CmoBatasWilayahPage;
