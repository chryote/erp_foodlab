import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const KNOWN_APP_STORAGE_HOST =
  /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|nginx|app|.+\.sslip\.io|(?:.+\.)?slarasnusafoodlab\.tech)$/i;

const APP_STORAGE_SUBDIR =
  /^\/storage\/(?:employees|contracts|users|documents)\//i;

export function resolveDocumentUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (/^\/storage\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^storage\//i.test(trimmed)) {
    return `/${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname.startsWith('/storage/')) {
        const currentHost =
          typeof window !== 'undefined' ? window.location.hostname : '';
        if (
          KNOWN_APP_STORAGE_HOST.test(parsed.hostname) ||
          (currentHost !== '' &&
            parsed.hostname.toLowerCase() === currentHost.toLowerCase()) ||
          APP_STORAGE_SUBDIR.test(parsed.pathname)
        ) {
          return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
      }
    } catch {
      const fallbackMatch =
        /(\/storage\/(?:employees|contracts|users|documents)\/.+)$/i.exec(
          trimmed
        );
      if (fallbackMatch) {
        return fallbackMatch[1];
      }
    }
  }
  return trimmed;
}

export function formatCapitalInput(value: string): string {
  const [integerPart, ...fractionParts] = value
    .replace(/[^\d,]/g, '')
    .split(',');
  const normalizedInteger = integerPart.replace(/^0+(?=\d)/, '');
  const groupedInteger = normalizedInteger.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '.'
  );
  if (fractionParts.length === 0) {
    return groupedInteger;
  }

  return `${groupedInteger || '0'},${fractionParts.join('').slice(0, 2)}`;
}

export function formatWilayahShorthand(value: string): string {
  const formattedValue = value.replace(/^(\s*)Kota\b/i, '$1Kt.');
  if (/^\s*\p{Lu}+\s*$/u.test(formattedValue)) {
    return formattedValue;
  }

  return formattedValue.replace(/\p{L}+/gu, (word) => {
    const uppercaseWord = word.toUpperCase();
    if (uppercaseWord === 'DKI' || uppercaseWord === 'DIY') {
      return uppercaseWord;
    }

    return `${word[0].toUpperCase()}${word.slice(1).toLowerCase()}`;
  });
}
