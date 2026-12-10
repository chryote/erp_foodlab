import { useMemo, useState, type UIEvent } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import type { PacketVendor } from '@/api/client';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/shadcn/command';
import { ShadcnLabel } from '@/components/ui/shadcn/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/shadcn/popover';
import {
  uniqueCpoRecordsById,
  useInfinitePacketVendorsQuery,
} from '@/lib/cpoResources';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { cn } from '@/lib/utils';

interface PacketVendorComboboxProps {
  id: string;
  value: string;
  label?: string;
  labelPlacement?: 'top' | 'left';
  selectedLabel?: string;
  companyOwnerId?: number | null;
  disabled?: boolean;
  placeholder?: string;
  onChange: (value: string, vendor?: PacketVendor) => void;
}

export function PacketVendorCombobox({
  id,
  value,
  label,
  labelPlacement = 'top',
  selectedLabel,
  companyOwnerId,
  disabled = false,
  placeholder = 'Pilih vendor...',
  onChange,
}: PacketVendorComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [lastSelectedVendor, setLastSelectedVendor] =
    useState<PacketVendor | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const vendorsQuery = useInfinitePacketVendorsQuery(
    'name,id',
    open,
    debouncedSearch,
    companyOwnerId ?? undefined
  );
  const vendors = useMemo(
    () =>
      uniqueCpoRecordsById(
        vendorsQuery.data?.pages.flatMap((page) => page.data) ?? []
      ),
    [vendorsQuery.data]
  );

  const selectedVendorId = value.startsWith('vendor:')
    ? value.slice('vendor:'.length)
    : '';
  const selectedVendor =
    vendors.find((vendor) => String(vendor.id) === selectedVendorId) ??
    (String(lastSelectedVendor?.id) === selectedVendorId
      ? lastSelectedVendor
      : null);
  const selectedValueLabel = selectedVendor?.name ?? selectedLabel;

  const loadMoreOnScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (
      element.scrollHeight - element.scrollTop - element.clientHeight < 24 &&
      vendorsQuery.hasNextPage &&
      !vendorsQuery.isFetchingNextPage
    ) {
      void vendorsQuery.fetchNextPage();
    }
  };

  const control = (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setSearch('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label="Pilih vendor"
          disabled={disabled}
          className="flex h-9 w-full min-w-0 max-w-full items-center justify-between rounded-lg border border-input bg-background px-3 py-1.5 text-left text-sm text-foreground shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span
            className={cn(
              'truncate',
              !selectedValueLabel && 'text-muted-foreground'
            )}
          >
            {selectedValueLabel || placeholder}
          </span>
          <ChevronsUpDown
            className="ml-2 h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] border border-input p-0 shadow-md"
      >
        <Command
          shouldFilter={false}
          className="rounded-lg [&_[data-slot=command-input-wrapper]]:border-b [&_[data-slot=command-input-wrapper]]:border-input"
        >
          <CommandInput
            placeholder="Cari vendor..."
            value={search}
            onValueChange={setSearch}
            className="h-9"
          />
          <CommandList
            className="max-h-[200px] overflow-y-auto"
            data-testid={`${id}-options`}
            onScroll={loadMoreOnScroll}
          >
            <CommandEmpty>
              {vendorsQuery.isLoading
                ? 'Memuat vendor...'
                : vendorsQuery.error instanceof Error
                  ? vendorsQuery.error.message
                  : 'Vendor tidak ditemukan.'}
            </CommandEmpty>
            {vendors.length > 0 && (
              <CommandGroup>
                {vendors.map((vendor) => {
                  const vendorValue = `vendor:${vendor.id}`;
                  return (
                    <CommandItem
                      key={vendor.id}
                      value={vendorValue}
                      onSelect={() => {
                        setLastSelectedVendor(vendor);
                        onChange(vendorValue, vendor);
                        setOpen(false);
                        setSearch('');
                      }}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4',
                          value === vendorValue ? 'opacity-100' : 'opacity-0'
                        )}
                        aria-hidden="true"
                      />
                      {vendor.name}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
            {vendorsQuery.isFetchingNextPage && (
              <p className="px-3 py-2 text-center text-xs text-muted-foreground">
                Memuat vendor...
              </p>
            )}
          </CommandList>
        </Command>
        {vendorsQuery.error && !vendorsQuery.isFetchNextPageError && (
          <p className="px-3 py-2 text-xs text-destructive" role="alert">
            {vendorsQuery.error instanceof Error
              ? vendorsQuery.error.message
              : 'Gagal memuat vendor.'}
          </p>
        )}
        {vendorsQuery.isFetchNextPageError && (
          <p className="px-3 py-2 text-xs text-destructive" role="alert">
            Gagal memuat vendor berikutnya.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );

  if (!label) return control;

  return labelPlacement === 'left' ? (
    <div
      data-testid={`${id}-field`}
      className="grid min-w-0 grid-cols-1 items-center gap-1.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-3"
    >
      <ShadcnLabel htmlFor={id} className="leading-snug text-foreground">
        {label}
      </ShadcnLabel>
      <div className="min-w-0">{control}</div>
    </div>
  ) : (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <ShadcnLabel htmlFor={id}>{label}</ShadcnLabel>
      {control}
    </div>
  );
}
