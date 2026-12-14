function formatDateParts(year: number, month: number, day: number): string {
  return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${String(year).padStart(4, '0')}`;
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

function formatTimeParts(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function isValidTimeParts(hours: number, minutes: number): boolean {
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function formatDateObject(date: Date, includeTime: boolean): string {
  const dateLabel = formatDateParts(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  );
  return includeTime
    ? `${dateLabel} ${formatTimeParts(date.getHours(), date.getMinutes())}`
    : dateLabel;
}

export function formatDateValue(value?: string | Date | null): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '-' : formatDateObject(value, false);
  }

  const raw = value?.trim();
  if (!raw) {
    return '-';
  }

  const timeOnly = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(raw);
  if (timeOnly) {
    const hours = Number(timeOnly[1]);
    const minutes = Number(timeOnly[2]);
    return isValidTimeParts(hours, minutes)
      ? formatTimeParts(hours, minutes)
      : raw;
  }

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    return isValidDateParts(Number(year), Number(month), Number(day))
      ? formatDateParts(Number(year), Number(month), Number(day))
      : raw;
  }

  const normalized = raw.replace(
    /^(\d{4}-\d{2}-\d{2})\s+/,
    '$1T'
  );
  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) {
    const hasTime = /[T\s]\d{1,2}:\d{2}/.test(raw);
    return formatDateObject(parsed, hasTime);
  }

  return raw;
}

export function formatTimeValue(value?: string | null): string {
  const raw = value?.trim();
  if (!raw) {
    return '-';
  }

  const timeOnly = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(raw);
  if (timeOnly) {
    const hours = Number(timeOnly[1]);
    const minutes = Number(timeOnly[2]);
    return isValidTimeParts(hours, minutes)
      ? formatTimeParts(hours, minutes)
      : raw;
  }

  const parsed = new Date(
    raw.replace(/^(\d{4}-\d{2}-\d{2})\s+/, '$1T')
  );
  if (!/[T\s]\d{1,2}:\d{2}/.test(raw)) {
    return '-';
  }
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }
  return formatTimeParts(parsed.getHours(), parsed.getMinutes());
}
