import { CardHeader } from '@/components/ui';
import { MasterItemVendorCrudModal } from '@/modules/CPO/MasterItemVendorCrudModal';
import { useMenuCompany } from '@/lib/useMenuCompany';

export default function CpoKelolaVendorPage() {
  const { company, companies, loading, error } = useMenuCompany();

  if (loading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (error) {
    return <p role="alert" className="text-sm text-destructive">{error}</p>;
  }

  return (
    <div className="cpo-page">
      <CardHeader eyebrow="CPO / Kelola vendor" title="Kelola vendor" />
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
