import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  type PublicContractDetail,
  fetchPublicContract,
  signPublicContract,
} from '@/api/client';
import { Badge, Button } from '@/components/ui';
import { formatCapitalIdr } from '@/modules/CFO/CapitalCompanyCrudModal';
import { formatInvoiceTimestamp } from '@/modules/CMO/PaymentPacketInvoiceModal';

const CANVAS_WIDTH = 360;
const CANVAS_HEIGHT = 150;

function fillWhiteCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function getCanvasPoint(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
  const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;

  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

export const PublicContractSignPage: React.FC = () => {
  const { contractId } = useParams<{ contractId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const parsedContractId = Number(contractId);

  const [contract, setContract] = useState<PublicContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [agreed, setAgreed] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!Number.isInteger(parsedContractId) || parsedContractId <= 0 || !token) {
      setLoading(false);
      setLoadError('Tautan kontrak tidak valid atau token tidak ditemukan.');
      return;
    }

    setLoading(true);
    setLoadError(null);

    fetchPublicContract(parsedContractId, token)
      .then((res) => {
        if (!cancelled) {
          setContract(res.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat dokumen Surat Kontrak.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [parsedContractId, token]);

  useEffect(() => {
    if (canvasRef.current && contract && !contract.is_signed) {
      fillWhiteCanvas(canvasRef.current);
    }
  }, [contract]);

  const handleClearCanvas = useCallback(() => {
    if (canvasRef.current) {
      fillWhiteCanvas(canvasRef.current);
    }
    setHasInk(false);
    setSubmitError(null);
  }, []);

  const beginStroke = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    setDrawing(true);
    setHasInk(true);
    setSubmitError(null);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const point = getCanvasPoint(canvas, clientX, clientY);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    ctx.lineTo(point.x + 0.01, point.y + 0.01);
    ctx.stroke();
  };

  const continueStroke = (clientX: number, clientY: number) => {
    if (!drawing) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const point = getCanvasPoint(canvas, clientX, clientY);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const endStroke = () => {
    setDrawing(false);
  };

  const handleSubmitSignature = async () => {
    if (!contract || !token) {
      return;
    }
    if (!agreed) {
      setSubmitError(
        'Harap centang persetujuan isi Surat Kontrak terlebih dahulu.'
      );
      return;
    }
    if (!hasInk || !canvasRef.current) {
      setSubmitError(
        'Silakan gambar tanda tangan Anda pada kotak hitam-putih terlebih dahulu.'
      );
      return;
    }

    const signatureDataUrl = canvasRef.current.toDataURL('image/png');
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await signPublicContract(
        contract.id,
        token,
        signatureDataUrl
      );
      setContract(res.data);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan tanda tangan kontrak.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div
        data-testid="public-contract-loading"
        className="flex min-h-screen items-center justify-center bg-neutral-100 p-6 text-sm text-neutral-600"
      >
        Memuat dokumen Surat Kontrak...
      </div>
    );
  }

  if (loadError || !contract) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-100 p-6">
        <div
          data-testid="public-contract-error"
          className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm"
        >
          <h1 className="text-lg font-semibold text-neutral-900">
            Dokumen Kontrak Tidak Dapat Diakses
          </h1>
          <p className="mt-2 text-sm text-red-600">
            {loadError ?? 'Tautan kontrak tidak valid.'}
          </p>
        </div>
      </div>
    );
  }

  const customer = contract.customer;
  const addressParts = [
    customer?.send_address,
    customer?.kelurahan,
    customer?.kecamatan,
    customer?.kabupaten_kota,
    customer?.provinsi,
  ].filter(Boolean);
  const fullAddress = addressParts.length > 0 ? addressParts.join(', ') : '-';
  const signedAtFormatted = formatInvoiceTimestamp(contract.signed_at);
  const paidAtFormatted = formatInvoiceTimestamp(contract.invoice?.paid_at);

  return (
    <div
      data-testid="public-contract-sign-page"
      className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              {contract.company_name ?? 'Foodlab ERP'}
            </p>
            <h1 className="mt-1 text-xl font-bold text-neutral-900">
              SURAT KONTRAK KEMITRAAN PAKET USAHA
            </h1>
            <p className="mt-0.5 text-xs text-neutral-500">
              Nomor Kontrak:{' '}
              <strong data-testid="public-contract-number">
                {contract.contract_code ?? contract.contract_number}
              </strong>
            </p>
          </div>
          <Badge
            variant={contract.is_signed ? 'ok' : 'warn'}
            data-testid="public-contract-status-badge"
          >
            {contract.is_signed
              ? 'Sudah Ditandatangani'
              : 'Menunggu Tanda Tangan'}
          </Badge>
        </div>

        <article
          data-testid="public-contract-document-body"
          className="space-y-4 rounded-xl border border-neutral-200 bg-neutral-50/70 p-5 text-sm leading-relaxed text-neutral-800"
        >
          <p>
            Pada hari ini, kedua belah pihak yang bertanda tangan di bawah ini
            sepakat untuk mengikatkan diri dalam Perjanjian Kerja Sama Kemitraan
            Paket Usaha antara:
          </p>

          <div className="grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-white p-3.5 text-xs sm:grid-cols-2">
            <div>
              <div className="font-semibold text-neutral-900">
                Pihak Pertama (Penyelenggara)
              </div>
              <div className="mt-1 text-neutral-700">
                {contract.company_name ?? 'PT. Slaras Nusa Foodlab'}
              </div>
              {contract.vendor_name && (
                <div className="text-neutral-500">
                  Vendor/Unit: {contract.vendor_name}
                </div>
              )}
            </div>
            <div>
              <div className="font-semibold text-neutral-900">
                Pihak Kedua (Mitra Usaha)
              </div>
              <div className="mt-1 font-medium text-neutral-800">
                {customer?.name ?? '-'}
              </div>
              <div className="text-neutral-600">
                NIK: {customer?.nik ?? '-'} • Telp:{' '}
                {customer?.phone_number ?? '-'}
              </div>
              <div className="text-neutral-500">Alamat: {fullAddress}</div>
            </div>
          </div>

          <p>
            <strong>Pasal 1 — Objek Perjanjian:</strong> Pihak Pertama setuju
            untuk menyerahkan hak kemitraan dan paket usaha{' '}
            <strong>{contract.packet_name ?? 'Paket Usaha'}</strong> (Merek:{' '}
            <strong>{contract.brand_name ?? '-'}</strong>) dengan skema
            pembayaran <strong>{contract.payment_type ?? '-'}</strong> dan
            ekspedisi pengiriman{' '}
            <strong>{contract.expedition_name ?? '-'}</strong> senilai total{' '}
            <strong>
              {formatCapitalIdr(Number(contract.invoice?.gross_amount ?? 0))}
            </strong>{' '}
            {contract.invoice?.order_id
              ? `(Order ID: ${contract.invoice.order_id}${paidAtFormatted ? `, lunas pada ${paidAtFormatted}` : ''})`
              : ''}
            .
          </p>

          <p>
            <strong>Pasal 2 — Hak dan Kewajiban Para Pihak:</strong> Pihak
            Pertama berkewajiban menyiapkan perlengkapan paket usaha, bahan baku
            awal, serta dukungan operasional sesuai standar yang berlaku. Pihak
            Kedua berkewajiban menjalankan operasional gerai sesuai pedoman
            merek dan menjaga kualitas penyajian kepada pelanggan akhir.
          </p>

          <p>
            <strong>Pasal 3 — Penutup &amp; Pengesahan:</strong> Surat Kontrak
            ini dibuat dalam keadaan sadar tanpa adanya paksaan dari pihak mana
            pun. Dengan membubuhkan tanda tangan elektronik di bawah ini, kedua
            belah pihak menyatakan setuju atas seluruh ketentuan dalam perjanjian
            ini.
          </p>
        </article>

        {contract.is_signed ? (
          <div
            data-testid="public-contract-signed-summary"
            className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5"
          >
            <div className="text-sm font-semibold text-emerald-800">
              Surat Kontrak Telah Sah Ditandatangani
            </div>
            <div className="text-xs text-emerald-700">
              Ditandatangani oleh <strong>{customer?.name ?? '-'}</strong> pada{' '}
              <strong data-testid="public-contract-signed-at">
                {signedAtFormatted ?? contract.signed_at}
              </strong>
              .
            </div>
            {contract.signature_url && (
              <div className="mt-1">
                <div className="mb-1 text-xs font-medium text-neutral-600">
                  Tanda Tangan Tersimpan:
                </div>
                <img
                  src={contract.signature_url}
                  alt="Tanda tangan digital mitra"
                  data-testid="public-contract-signature-image"
                  className="h-[120px] w-[280px] rounded-lg border border-neutral-300 bg-white object-contain p-2"
                />
              </div>
            )}
          </div>
        ) : (
          <div
            data-testid="public-contract-signature-section"
            className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-5"
          >
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">
                Kotak Tanda Tangan Digital (Hitam &amp; Putih)
              </h2>
              <p className="text-xs text-neutral-500">
                Gambar tanda tangan Anda menggunakan mouse, stylus, atau jari di
                dalam kotak putih di bawah ini.
              </p>
            </div>

            <div className="flex flex-col items-start gap-2">
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                data-testid="public-contract-signature-canvas"
                className="w-full max-w-[360px] cursor-crosshair touch-none rounded-lg border-2 border-dashed border-neutral-400 bg-white"
                onPointerDown={(e) => {
                  e.preventDefault();
                  beginStroke(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (drawing) {
                    continueStroke(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={endStroke}
                onPointerLeave={endStroke}
                onMouseDown={(e) => {
                  if (!drawing) {
                    beginStroke(e.clientX, e.clientY);
                  }
                }}
                onMouseMove={(e) => {
                  if (drawing) {
                    continueStroke(e.clientX, e.clientY);
                  }
                }}
                onMouseUp={endStroke}
              />
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-3 text-xs"
                data-testid="public-contract-clear-signature-btn"
                onClick={handleClearCanvas}
              >
                Hapus Tanda Tangan
              </Button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-700">
              <input
                type="checkbox"
                data-testid="public-contract-agree-checkbox"
                checked={agreed}
                onChange={(e) => {
                  setAgreed(e.target.checked);
                  setSubmitError(null);
                }}
              />
              <span>
                Saya telah membaca dan menyetujui seluruh isi Surat Kontrak
                Kemitraan Paket Usaha di atas.
              </span>
            </label>

            {submitError && (
              <div
                role="alert"
                data-testid="public-contract-submit-error"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {submitError}
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="button"
                disabled={submitting}
                data-testid="public-contract-submit-btn"
                onClick={handleSubmitSignature}
              >
                {submitting
                  ? 'Menyimpan Tanda Tangan...'
                  : 'Simpan & Tandatangani Kontrak'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicContractSignPage;
