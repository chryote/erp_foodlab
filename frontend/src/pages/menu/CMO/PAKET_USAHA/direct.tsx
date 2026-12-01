import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, CardHeader } from '@/components/ui';
import { DEFAULT_CMO_ENUMS, getPaymentTypeMenuTitle } from '@/lib/cmoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import { PaymentPacketCrudWorkspace } from '@/modules/CMO/PaymentPacketCrudWorkspace';

export default function CmoPaketUsahaPage() {
  const navigate = useNavigate();
  const { company, companies, loading, error } = useMenuCompany();
  const [searchParams] = useSearchParams();
  const brandName = searchParams.get('brand');
  const paymentTypeValue = searchParams.get('payment_type');
  const [modalOpen, setModalOpen] = useState(true);

  useEffect(() => {
    setModalOpen(true);
  }, [brandName, paymentTypeValue, company?.id]);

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
    <>
      <Card className="mx-auto max-w-4xl">
        <CardHeader
          eyebrow="CMO / Paket Usaha"
          title={brandName ? `Paket Usaha - ${brandName}` : 'Paket Usaha'}
          subtitle={
            company
              ? `${company.name}${paymentTypeTitle ? ` • ${paymentTypeTitle}` : ''}`
              : undefined
          }
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate('/dashboard')}
              >
                Kembali ke Dashboard
              </Button>
              <Button
                type="button"
                data-testid="open-payment-packet-wizard-modal"
                onClick={() => setModalOpen(true)}
              >
                Buka Paket Usaha
              </Button>
            </div>
          }
        />
        <div className="px-6 pb-6 text-sm text-muted-foreground">
          {brandName && paymentTypeTitle
            ? `Klik "Buka Paket Usaha" untuk mengelola wizard ${paymentTypeTitle} brand ${brandName}.`
            : 'Klik "Buka Paket Usaha" untuk mengelola transaksi paket usaha.'}
        </div>
      </Card>

      <PaymentPacketCrudWorkspace
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        company={company}
        companies={companies}
        brandName={brandName}
        paymentType={paymentTypeValue}
      />
    </>
  );
}
