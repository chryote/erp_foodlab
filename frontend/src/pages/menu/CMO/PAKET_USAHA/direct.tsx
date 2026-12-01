import { useSearchParams } from 'react-router-dom';
import { Card, CardHeader } from '@/components/ui/Card';
import { DEFAULT_CMO_ENUMS, getPaymentTypeMenuTitle } from '@/lib/cmoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';

export default function CmoPaketUsahaPage() {
  const { company, loading, error } = useMenuCompany();
  const [searchParams] = useSearchParams();
  const brandName = searchParams.get('brand');
  const paymentTypeValue = searchParams.get('payment_type');
  const matchedPaymentType = DEFAULT_CMO_ENUMS.payment_type.find(
    (option) => option.value === paymentTypeValue
  );
  const paymentTypeTitle = matchedPaymentType
    ? getPaymentTypeMenuTitle(matchedPaymentType)
    : paymentTypeValue;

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
    <Card className="mx-auto max-w-4xl">
      <CardHeader
        eyebrow="CMO / Paket Usaha"
        title={brandName ? `Paket Usaha - ${brandName}` : 'Paket Usaha'}
        subtitle={
          company
            ? `${company.name}${paymentTypeTitle ? ` • ${paymentTypeTitle}` : ''}`
            : undefined
        }
      />
      <div className="px-6 pb-6 text-sm text-muted-foreground">
        {brandName && paymentTypeTitle
          ? `Opsi ${paymentTypeTitle} untuk brand ${brandName} siap diproses.`
          : 'Pilih brand paket usaha dan jenis pembayaran dari menu CMO.'}
      </div>
    </Card>
  );
}
