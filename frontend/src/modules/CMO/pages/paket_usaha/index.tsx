import { useSearchParams } from 'react-router-dom';
import { DEFAULT_CMO_ENUMS } from '@/lib/cmoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { CmoPaketUsahaWorkspace } from './PaymentPacketWorkspace';

export default function CmoPaketUsahaPage() {
  const { company, loading, error } = useMenuCompany();
  const [searchParams] = useSearchParams();
  const initialBrandName = searchParams.get('brand');
  const paymentTypeParam = searchParams.get('payment_type');
  const initialPaymentType =
    DEFAULT_CMO_ENUMS.payment_type.find(
      (option) => option.value === paymentTypeParam
    )?.value ?? DEFAULT_CMO_ENUMS.payment_type[0]?.value ?? 'DP';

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
        <CmoPaketUsahaWorkspace
          company={company}
          initialBrandName={initialBrandName}
          initialPaymentType={initialPaymentType}
        />
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Pilih perusahaan terlebih dahulu.
        </p>
      )}
    </div>
  );
}
