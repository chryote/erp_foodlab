import { useLocation } from 'react-router-dom';

type SkeletonShape =
  | 'admin'
  | 'dashboard'
  | 'form'
  | 'table'
  | 'attendance'
  | 'map'
  | 'default';

function getSkeletonShape(pathname: string): SkeletonShape {
  if (pathname === '/dashboard/admin/user-roles') return 'admin';
  if (pathname === '/dashboard/admin/master-modal') return 'table';
  if (pathname === '/attendance') return 'attendance';
  const [, moduleCode, , pageSlug] = pathname.split('/');
  if (!['cdo', 'cfo', 'cho', 'cmo', 'cpo'].includes(moduleCode)) {
    return pathname === '/' || pathname === '/dashboard'
      ? 'dashboard'
      : 'default';
  }
  if (moduleCode === 'cdo') return 'dashboard';
  if (moduleCode === 'cmo') {
    return ['analisis_potensi', 'batas_wilayah', 'lihat_peta_persebaran', 'simulasi_ongkir'].includes(pageSlug)
      ? 'map'
      : 'table';
  }
  if (
    moduleCode === 'cfo' &&
    ['view_aset', 'view_operasional', 'daftar_kapital_perusahaan'].includes(pageSlug)
  ) {
    return 'table';
  }
  if (
    moduleCode === 'cho' &&
    ['view_presensi', 'master_presensi', 'master_karyawan'].includes(pageSlug)
  ) {
    return 'table';
  }
  if (moduleCode === 'cho' && pageSlug === 'presensi') return 'attendance';
  return 'form';
}

function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-muted ${className}`}
    />
  );
}

export function PageSkeleton() {
  const { pathname } = useLocation();
  const shape = getSkeletonShape(pathname);

  return (
    <div
      role="status"
      aria-label="Memuat halaman"
      aria-busy="true"
      className="mx-auto w-full max-w-340 space-y-6 px-4 py-7 sm:px-6 lg:px-8"
    >
      <div className="space-y-3">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="h-8 w-64" />
      </div>
      {shape === 'form' ? (
        <div className="grid gap-5 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <SkeletonBlock className="h-4 w-28" />
              <SkeletonBlock className="h-10 w-full" />
            </div>
          ))}
        </div>
      ) : shape === 'table' ? (
        <div className="space-y-4">
          <div className="flex justify-between gap-3">
            <SkeletonBlock className="h-10 w-64" />
            <SkeletonBlock className="h-10 w-32" />
          </div>
          {Array.from({ length: 6 }, (_, row) => (
            <div key={row} className="flex gap-4 py-2">
              {Array.from({ length: 4 }, (_, column) => (
                <SkeletonBlock
                  key={column}
                  className={`h-4 ${column === 0 ? 'w-1/4' : 'flex-1'}`}
                />
              ))}
            </div>
          ))}
        </div>
      ) : shape === 'map' ? (
        <div className="space-y-4">
          <div className="flex gap-3">
            <SkeletonBlock className="h-10 w-64" />
            <SkeletonBlock className="h-10 w-32" />
          </div>
          <SkeletonBlock className="h-[28rem] w-full" />
        </div>
      ) : shape === 'admin' ? (
        <div className="space-y-6">
          <div className="flex gap-5">
            <SkeletonBlock className="h-8 w-24" />
            <SkeletonBlock className="h-8 w-40" />
          </div>
          <div className="grid gap-8 lg:grid-cols-[440px_minmax(0,1fr)]">
            <div className="space-y-5">
              <SkeletonBlock className="h-5 w-40" />
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="space-y-2">
                  <SkeletonBlock className="h-4 w-28" />
                  <SkeletonBlock className="h-10 w-full" />
                </div>
              ))}
            </div>
            <div className="space-y-4">
              <div className="flex justify-between gap-3">
                <SkeletonBlock className="h-5 w-32" />
                <SkeletonBlock className="h-10 w-56" />
              </div>
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex gap-4 py-2">
                  <SkeletonBlock className="h-4 w-1/4" />
                  <SkeletonBlock className="h-4 flex-1" />
                  <SkeletonBlock className="h-4 flex-1" />
                </div>
              ))}
            </div>
          </div>
      ) : shape === 'attendance' ? (
          <div className="space-y-6">
            <div className="flex items-end gap-3">
              <div className="flex-1 space-y-2">
                <SkeletonBlock className="h-4 w-40" />
                <SkeletonBlock className="h-10 w-full" />
              </div>
              <SkeletonBlock className="h-10 w-32" />
            </div>
            <div className="space-y-4">
              <div className="flex justify-between gap-3">
                <SkeletonBlock className="h-5 w-56" />
                <SkeletonBlock className="h-10 w-64" />
              </div>
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex gap-4 py-2">
                  <SkeletonBlock className="h-4 w-1/4" />
                  <SkeletonBlock className="h-4 flex-1" />
                  <SkeletonBlock className="h-4 flex-1" />
                  <SkeletonBlock className="h-4 flex-1" />
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : shape === 'dashboard' ? (
        <div className="space-y-5">
          <div className="flex gap-4">
            <SkeletonBlock className="h-24 flex-1" />
            <SkeletonBlock className="h-24 flex-1" />
            <SkeletonBlock className="h-24 flex-1" />
          </div>
          <SkeletonBlock className="h-64 w-full" />
        </div>
      ) : (
        <SkeletonBlock className="h-48 w-full" />
      )}
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}
