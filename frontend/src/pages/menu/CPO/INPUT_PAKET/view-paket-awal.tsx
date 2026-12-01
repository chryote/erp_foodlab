import { ViewPaketAwalModal } from '@/modules/CPO/ViewPaketAwalModal';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { CardHeader } from '@/components/ui';
import '../cpo-page.css';

export default function CpoViewPaketAwalPage() {
  const { companies, loading, error } = useMenuCompany();

  if (loading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (error) {
    return <p role="alert" className="text-sm text-destructive">{error}</p>;
  }

  return (
    <div className="cpo-page">
      <CardHeader eyebrow="CPO / Kelola paket awal" title="Daftar paket awal" />
      <ViewPaketAwalModal
        isOpen
        pageMode
        companies={companies}
        onClose={() => undefined}
      />
    </div>
  );
}
