import { MasterItemVendorCrudModal } from '@/modules/CPO/MasterItemVendorCrudModal';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { CardHeader } from '@/components/ui';
import '../cpo-page.css';

export default function CpoMasterItemVendorPage() {
  const { company, companies, loading, error } = useMenuCompany();

  if (loading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (error) {
    return <p role="alert" className="text-sm text-destructive">{error}</p>;
  }

  return (
    <div className="cpo-page">
      <CardHeader eyebrow="CPO / Kelola item" title="Kelola item" />
      <MasterItemVendorCrudModal
        isOpen
        pageMode
        company={company}
        companies={companies}
        onClose={() => undefined}
      />
    </div>
  );
}
