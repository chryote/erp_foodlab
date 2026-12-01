import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { DefaultPackage, EnumOption } from '@/api/client';
import type { HorizontalMenuItem } from '@/components/ui/HorizontalMenuCard';
import {
  getPaymentTypeMenuTitle,
  useCmoEnumsResource,
  usePaketUsahaPackagesResource,
} from '@/lib/cmoResources';
import { cn } from '@/lib/utils';

export interface PaketUsahaSelection {
  brandName: string;
  paymentType: EnumOption;
  packages: DefaultPackage[];
}

interface PaketUsahaCascadeMenuProps {
  companyOwnerId?: number | null;
  onSelectOption?: (selection: PaketUsahaSelection) => void;
  onSelectChild?: (item: HorizontalMenuItem) => void;
}

function toBrandTestIdSlug(brandName: string): string {
  return brandName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const PaketUsahaCascadeMenu: React.FC<PaketUsahaCascadeMenuProps> = ({
  companyOwnerId = null,
  onSelectOption,
  onSelectChild,
}) => {
  const {
    effectiveCompanyOwnerId,
    brandNames,
    packagesByBrand,
    loading,
    error,
  } = usePaketUsahaPackagesResource(companyOwnerId, true);
  const { enums } = useCmoEnumsResource(true);
  const [selectedBrandName, setSelectedBrandName] = useState<string | null>(
    null
  );
  const [selectedPaymentType, setSelectedPaymentType] = useState<string | null>(
    null
  );

  useEffect(() => {
    setSelectedBrandName(null);
    setSelectedPaymentType(null);
  }, [effectiveCompanyOwnerId]);

  useEffect(() => {
    if (selectedBrandName !== null && !brandNames.includes(selectedBrandName)) {
      setSelectedBrandName(null);
      setSelectedPaymentType(null);
    }
  }, [brandNames, selectedBrandName]);

  return (
    <div
      data-testid="horizontal-submenu-PAKET_USAHA"
      className="absolute left-1/2 top-1/2 z-40 flex w-max items-start"
    >
      <div
        role="menu"
        aria-label="Paket Usaha Brands"
        data-testid="paket-usaha-brand-list"
        className="min-w-[220px] divide-y divide-border rounded-lg border border-border bg-card shadow-lg"
      >
        {effectiveCompanyOwnerId === null ? (
          <p className="px-3.5 py-2.5 text-[13px] text-muted-foreground">
            Pilih perusahaan terlebih dahulu.
          </p>
        ) : loading ? (
          <p
            role="status"
            className="px-3.5 py-2.5 text-[13px] text-muted-foreground"
          >
            Memuat paket usaha...
          </p>
        ) : error ? (
          <p role="alert" className="px-3.5 py-2.5 text-[13px] text-destructive">
            {error}
          </p>
        ) : brandNames.length === 0 ? (
          <p className="px-3.5 py-2.5 text-[13px] text-muted-foreground">
            Belum ada paket usaha untuk perusahaan ini.
          </p>
        ) : (
          brandNames.map((brandName, index) => {
            const isSelected = selectedBrandName === brandName;
            const isFirst = index === 0;
            const isLast = index === brandNames.length - 1;
            return (
              <div
                key={brandName}
                data-testid={`paket-usaha-brand-row-${toBrandTestIdSlug(brandName)}`}
                className="relative"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`paket-usaha-brand-${toBrandTestIdSlug(brandName)}`}
                  data-brand-name={brandName}
                  aria-pressed={isSelected}
                  aria-expanded={isSelected}
                  onClick={() => {
                    setSelectedBrandName(brandName);
                    setSelectedPaymentType(null);
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors hover:bg-primary/5',
                    isFirst && 'rounded-t-lg',
                    isLast && 'rounded-b-lg',
                    isSelected
                      ? 'bg-primary/10 text-primary'
                      : 'text-card-foreground'
                  )}
                >
                  <span>{brandName}</span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>

                {isSelected && (
                  <div
                    role="menu"
                    aria-label={`Opsi Pembayaran ${brandName}`}
                    data-testid="paket-usaha-payment-type-menu"
                    className="absolute left-full top-0 z-50 ml-2 min-w-[200px] divide-y divide-border overflow-hidden rounded-lg border border-border bg-card shadow-lg"
                  >
                    {enums.payment_type.map((option) => {
                      const label = getPaymentTypeMenuTitle(option);
                      const isPaymentSelected =
                        selectedPaymentType === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="menuitem"
                          data-testid={`paket-usaha-payment-type-${option.value}`}
                          aria-pressed={isPaymentSelected}
                          onClick={() => {
                            setSelectedPaymentType(option.value);
                            onSelectOption?.({
                              brandName,
                              paymentType: option,
                              packages: packagesByBrand.get(brandName) ?? [],
                            });
                            onSelectChild?.({
                              code: `PAKET_USAHA_${option.value.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
                              title: `${brandName} - ${label}`,
                            });
                          }}
                          className={cn(
                            'flex w-full cursor-pointer items-center px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors hover:bg-primary/5',
                            isPaymentSelected
                              ? 'bg-primary/10 text-primary'
                              : 'text-card-foreground'
                          )}
                        >
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
