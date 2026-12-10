import { useMemo } from 'react';
import type { PacketVendor, PacketVendorPayload } from '@/api/client';
import { CrudModal, type CrudFieldConfig } from '@/components/ui';
import { useMasterPaketCrudResource } from '@/lib/cpoResources';
import { useMenuCompany } from '@/lib/useMenuCompany';
import '../../cpoPage.css';

export default function CpoKelolaVendorPage() {
  const { loading: companyLoading, error: companyError } = useMenuCompany();
  const {
    allPacketVendors,
    loading,
    error,
    createPacketVendor,
    updatePacketVendor,
    removePacketVendor,
    pageQuery,
  } = useMasterPaketCrudResource(true, true, 'vendor');
  const fields = useMemo<CrudFieldConfig<PacketVendor>[]>(
    () => [
      {
        key: 'name',
        label: 'Nama Vendor',
        placeholder: 'Contoh: PT. Vendor Utama',
      },
    ],
    []
  );
  const parsePayload = (
    values: Record<string, string>
  ): PacketVendorPayload | null => {
    const name = values.name?.trim();
    if (!name) return null;
    return { name };
  };

  if (companyLoading) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Memuat data perusahaan...</p>;
  }
  if (companyError) {
    return <p role="alert" className="text-sm text-destructive">{companyError}</p>;
  }

  return (
    <div className="cpo-page">
      <CrudModal
        isOpen
        pageMode
        eyebrow="CPO / Kelola vendor"
        title="Kelola vendor"
        testId="packet-vendor-crud-modal"
        resetKey="packet-vendors"
        layout="split"
        labelPlacement="left"
        modalSize="expanded"
        pageSize={10}
        fields={fields}
        items={allPacketVendors}
        displayItems={allPacketVendors}
        emptyMessage="Belum ada data vendor."
        loading={loading}
        error={error}
        hasMore={Boolean(pageQuery.hasNextPage)}
        onLoadMore={() => {
          if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
            void pageQuery.fetchNextPage();
          }
        }}
        isLoadingMore={pageQuery.isFetchingNextPage}
        loadMoreError={pageQuery.isFetchNextPageError ? 'Gagal memuat vendor berikutnya.' : null}
        onRetryLoadMore={() => {
          if (pageQuery.isFetchNextPageError) void pageQuery.fetchNextPage();
        }}
        onClose={() => undefined}
        onCreate={async (values) => {
          const payload = parsePayload(values);
          if (payload) await createPacketVendor(payload);
        }}
        onUpdate={async (id, values) => {
          const payload = parsePayload(values);
          if (payload) await updatePacketVendor(id, payload);
        }}
        onDelete={async (id) => {
          await removePacketVendor(id);
        }}
      />
    </div>
  );
}
