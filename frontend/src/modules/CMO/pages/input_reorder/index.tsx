import { useMenuCompany } from '@/lib/useMenuCompany';
import { CmoInputReorderWorkspace } from './InputReorderWorkspace';

export default function CmoInputReorderPage() {
  const { company, loading, error } = useMenuCompany();

  if (loading) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Memuat data perusahaan...
      </p>
    );
  }
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-4 sm:px-6">
      {company ? (
        <CmoInputReorderWorkspace company={company} />
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Pilih perusahaan terlebih dahulu.
        </p>
      )}
    </div>
  );
}
