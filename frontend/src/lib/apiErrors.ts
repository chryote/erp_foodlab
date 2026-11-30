import { ApiRequestError } from '@/api/client';

function stripTechnicalPrefixes(message: string): string {
  return message
    .replace(/^(?:[A-Za-z ]+):\s*\d{3}(?:\s+-\s*)?/i, '')
    .replace(/^(?:SQLSTATE|QueryException)\s*.*$/i, '')
    .trim();
}

export function getApiErrorMessage(
  err: unknown,
  fallback: string
): string | null {
  if (!err) {
    return null;
  }

  if (err instanceof ApiRequestError) {
    const fieldErrors = err.errors
      ? Array.from(new Set(Object.values(err.errors).flat().filter(Boolean)))
      : [];

    if (fieldErrors.length > 0) {
      return fieldErrors.join(' ');
    }

    const serverMessage = stripTechnicalPrefixes(err.serverMessage ?? '');
    if (serverMessage && /\b(?:still referenced|cannot|unable|invalid|duplicate|already|not found)\b/i.test(serverMessage)) {
      if (/still referenced/i.test(serverMessage)) {
        return 'Data ini masih digunakan oleh data lain sehingga tidak dapat dihapus.';
      }
      if (/cannot reassign|cannot change company/i.test(serverMessage)) {
        return 'Perubahan tidak dapat dilakukan karena data ini masih digunakan oleh data lain.';
      }
    }

    if (serverMessage) {
      return serverMessage;
    }

    const statusMessages: Record<number, string> = {
      400: 'Permintaan tidak dapat diproses. Periksa kembali data yang dimasukkan.',
      401: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      403: 'Anda tidak memiliki izin untuk melakukan tindakan ini.',
      404: 'Data yang diminta tidak ditemukan.',
      409: 'Data sedang digunakan atau terdapat konflik dengan data lain.',
      422: 'Data ditolak oleh server. Periksa kembali isian Anda.',
      429: 'Terlalu banyak permintaan. Silakan coba lagi sebentar.',
      500: 'Terjadi gangguan pada server. Silakan coba lagi.',
      502: 'Server tidak dapat dihubungi sementara. Silakan coba lagi.',
      503: 'Layanan sedang tidak tersedia. Silakan coba lagi nanti.',
      504: 'Server membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi.',
    };

    return statusMessages[err.status] ?? fallback;
  }

  if (err instanceof Error) {
    if (/Tidak dapat terhubung ke server API/i.test(err.message)) {
      return 'Tidak dapat terhubung ke server. Periksa koneksi Anda dan coba lagi.';
    }
  }

  return fallback;
}
