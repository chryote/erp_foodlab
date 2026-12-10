import { useLocation } from 'react-router-dom';

type SkeletonVariant =
  | 'dashboard'
  | 'form'
  | 'table'
  | 'map'
  | 'auth'
  | 'attendance'
  | 'contract'
  | 'default';

const skeletonBlock = (className: string) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-md bg-muted ${className}`}
  />
);

function getSkeletonVariant(pathname: string): SkeletonVariant {
  if (pathname === '/login') return 'auth';
  if (pathname === '/attendance') return 'attendance';
  if (pathname.startsWith('/contracts/')) return 'contract';
  const [, moduleCode, , pageSlug] = pathname.split('/');
  if (['cdo', 'cfo', 'cho', 'cmo', 'cpo'].includes(moduleCode)) {
    if (
      moduleCode === 'cmo' &&
      [
      'analisis_potensi',
      'batas_wilayah',
      'lihat_peta_persebaran',
      'simulasi_ongkir',
      ].includes(pageSlug)
    ) {
      return 'map';
    }
    if (moduleCode === 'cdo') return 'dashboard';
    if (moduleCode === 'cfo' && pageSlug?.startsWith('view')) return 'table';
    if (
      moduleCode === 'cpo' &&
      [
        'input_item',
        'input_paket',
        'kelola_vendor',
        'master_ekspedisi',
        'master_paket',
      ].includes(pageSlug)
    ) {
      return 'table';
    }
    if (moduleCode === 'cho' && pageSlug?.includes('presensi')) return 'table';
    return 'form';
  }
  if (pathname.startsWith('/dashboard')) return 'dashboard';
  return 'default';
}

function FormSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-5 md:grid-cols-2">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="space-y-2">
            {skeletonBlock('h-4 w-28')}
            {skeletonBlock('h-10 w-full')}
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-3">
        {skeletonBlock('h-10 w-24')}
        {skeletonBlock('h-10 w-28')}
      </div>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {skeletonBlock('h-10 w-64')}
        {skeletonBlock('h-10 w-32')}
      </div>
      <div className="space-y-4 overflow-hidden">
        <div className="flex gap-4 py-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex-1">
              {skeletonBlock('h-4 w-3/4')}
            </div>
          ))}
        </div>
        {Array.from({ length: 5 }, (_, row) => (
          <div key={row} className="flex gap-4 py-2">
            {Array.from({ length: 4 }, (_, column) => (
              <div key={column} className="flex-1">
                {skeletonBlock('h-4 w-5/6')}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  const { pathname } = useLocation();
  const variant = getSkeletonVariant(pathname);

  return (
    <div
      role="status"
      aria-label="Memuat halaman"
      aria-busy="true"
      className="mx-auto w-full max-w-340 space-y-6 px-4 py-7 sm:px-6 lg:px-8"
    >
      <div className="space-y-3">
        {skeletonBlock('h-4 w-32')}
        {skeletonBlock('h-8 w-64')}
      </div>
      {variant === 'form' ? (
        <FormSkeleton />
      ) : variant === 'table' ? (
        <TableSkeleton />
      ) : variant === 'map' ? (
        <div className="space-y-4">
          <div className="flex gap-3">
            {skeletonBlock('h-10 w-64')}
            {skeletonBlock('h-10 w-32')}
          </div>
          {skeletonBlock('h-[28rem] w-full')}
        </div>
      ) : variant === 'auth' ? (
        <div className="mx-auto max-w-md space-y-5">
          {skeletonBlock('h-8 w-2/3')}
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="space-y-2">
              {skeletonBlock('h-4 w-24')}
              {skeletonBlock('h-10 w-full')}
            </div>
          ))}
          {skeletonBlock('h-10 w-full')}
        </div>
      ) : variant === 'attendance' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {skeletonBlock('h-80 w-full')}
          {skeletonBlock('h-80 w-full')}
        </div>
      ) : variant === 'contract' ? (
        <div className="space-y-4">
          {skeletonBlock('h-8 w-1/2')}
          {skeletonBlock('h-40 w-full')}
          {skeletonBlock('h-48 w-full')}
        </div>
      ) : variant === 'dashboard' ? (
        <div className="space-y-5">
          <div className="flex gap-4">
            {skeletonBlock('h-24 flex-1')}
            {skeletonBlock('h-24 flex-1')}
            {skeletonBlock('h-24 flex-1')}
          </div>
          {skeletonBlock('h-64 w-full')}
        </div>
      ) : (
        <div className="space-y-5">
          {skeletonBlock('h-10 w-1/3')}
          {skeletonBlock('h-48 w-full')}
        </div>
      )}
      <span className="sr-only">Memuat halaman...</span>
    </div>
  );
}
