import { useRef, useState, type FocusEvent, type KeyboardEvent, type UIEvent } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { TextInput } from '@/components/ui';
import { cn } from '@/lib/utils';

export interface WilayahOption {
  value: string;
  label: string;
}

interface WilayahComboboxProps {
  id: string;
  testId?: string;
  label: string;
  showLabel?: boolean;
  grouped?: boolean;
  value: string;
  selectedLabel?: string;
  options: WilayahOption[];
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  error?: string | null;
  nextPageError?: boolean;
  onChange: (value: string, option: WilayahOption) => void;
  onClear?: () => void;
  onOpenChange: (open: boolean) => void;
  onSearchChange: (search: string) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

export function WilayahCombobox({
  id,
  testId,
  label,
  showLabel = true,
  grouped = false,
  value,
  selectedLabel,
  options,
  placeholder,
  disabled = false,
  loading = false,
  loadingMore = false,
  hasMore = false,
  error,
  nextPageError = false,
  onChange,
  onClear,
  onOpenChange,
  onSearchChange,
  onLoadMore,
  onRetry,
}: WilayahComboboxProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedText =
    options.find((option) => option.value === value)?.label ??
    selectedLabel ??
    '';

  const openOptions = () => {
    if (open || disabled) return;
    setOpen(true);
    setSearch('');
    setActiveIndex(0);
    onOpenChange(true);
    onSearchChange('');
  };

  const closeOptions = () => {
    if (!open) return;
    setOpen(false);
    setSearch('');
    onOpenChange(false);
    onSearchChange('');
  };

  const selectOption = (option: WilayahOption) => {
    onChange(option.value, option);
    closeOptions();
  };

  const clearSelection = () => {
    closeOptions();
    onClear?.();
  };

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && wrapperRef.current?.contains(nextTarget)) {
      return;
    }
    closeOptions();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeOptions();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openOptions();
      } else if (options.length > 0) {
        setActiveIndex((index) => Math.min(index + 1, options.length - 1));
      }
      return;
    }
    if (event.key === 'ArrowUp' && open && options.length > 0) {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === 'Enter' && open && options.length > 0) {
      event.preventDefault();
      selectOption(options[activeIndex] ?? options[0]);
    }
  };

  const loadMoreOnScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (
      element.scrollHeight - element.scrollTop - element.clientHeight < 24 &&
      hasMore &&
      !loadingMore
    ) {
      onLoadMore();
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={cn(
        'min-w-0',
        !grouped && 'relative flex flex-col gap-1.5',
        open && 'z-40'
      )}
    >
      {!grouped && showLabel && (
        <label
          htmlFor={id}
          className="text-sm font-medium leading-none text-foreground"
        >
          {label}
        </label>
      )}
      <div className="relative min-w-0">
        {grouped ? (
          <input
            id={id}
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={`${id}-options`}
            aria-activedescendant={
              open && options.length > 0
                ? `${id}-option-${activeIndex}`
                : undefined
            }
            autoComplete="off"
            data-testid={testId}
            disabled={disabled}
            placeholder={placeholder}
            value={open ? search : selectedText}
            onFocus={openOptions}
            onClick={openOptions}
            onBlur={handleBlur}
            onChange={(event) => {
              const nextSearch = event.target.value;
              if (!open) openOptions();
              setSearch(nextSearch);
              setActiveIndex(0);
              onSearchChange(nextSearch);
            }}
            onKeyDown={handleKeyDown}
            className="h-9 w-full rounded-none border-0 bg-transparent px-3 py-1.5 pr-9 text-sm text-foreground shadow-none outline-none placeholder:text-muted-foreground focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
          />
        ) : (
          <TextInput
            id={id}
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={`${id}-options`}
            aria-activedescendant={
              open && options.length > 0
                ? `${id}-option-${activeIndex}`
                : undefined
            }
            autoComplete="off"
            data-testid={testId}
            disabled={disabled}
            placeholder={placeholder}
            value={open ? search : selectedText}
            onFocus={openOptions}
            onClick={openOptions}
            onBlur={handleBlur}
            onChange={(event) => {
              const nextSearch = event.target.value;
              if (!open) openOptions();
              setSearch(nextSearch);
              setActiveIndex(0);
              onSearchChange(nextSearch);
            }}
            onKeyDown={handleKeyDown}
            className="pr-9"
          />
        )}
        {value && onClear ? (
          <button
            type="button"
            aria-label={`Bersihkan ${label.toLowerCase()}`}
            title="Bersihkan pilihan"
            onMouseDown={(event) => event.preventDefault()}
            onClick={clearSelection}
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <ChevronsUpDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        )}
      </div>
      {open && (
        <div
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          className="absolute left-0 top-full z-30 mt-1 max-h-[220px] w-full overflow-y-auto rounded-lg border border-input bg-background p-1 shadow-lg"
          onScroll={loadMoreOnScroll}
        >
          {options.map((option, index) => (
            <button
              id={`${id}-option-${index}`}
              key={option.value}
              type="button"
              role="option"
              aria-selected={value === option.value}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectOption(option)}
              className={cn(
                'flex min-h-9 w-full items-center rounded-md px-2 text-left text-sm hover:bg-muted',
                index === activeIndex && 'bg-muted'
              )}
            >
              <Check
                className={cn(
                  'mr-2 h-4 w-4 shrink-0',
                  value === option.value ? 'opacity-100' : 'opacity-0'
                )}
                aria-hidden="true"
              />
              <span className="truncate">{option.label}</span>
            </button>
          ))}
          {options.length === 0 && (
            <p className="px-3 py-2 text-center text-xs text-muted-foreground">
              {loading ? 'Memuat data...' : error || 'Data tidak ditemukan.'}
            </p>
          )}
          {loadingMore && (
            <p className="px-3 py-2 text-center text-xs text-muted-foreground" role="status">
              Memuat data berikutnya...
            </p>
          )}
          {(error || nextPageError) && !loading && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
              <span className="text-destructive" role="alert">
                {nextPageError ? 'Gagal memuat data berikutnya.' : error}
              </span>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={onRetry}
                className="underline underline-offset-2"
              >
                Coba lagi
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
