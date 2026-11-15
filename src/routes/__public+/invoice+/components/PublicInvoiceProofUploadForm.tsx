import React, { useState, useEffect } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { useS3Upload } from '~/hooks/useS3Upload';
import { money } from '~/lib/format';
import { ProofUploadDropzone } from './ProofUploadDropzone';
import {
  PendingProofBanner,
  PaidInFullBanner,
  PAYMENT_METHODS,
} from './PublicInvoiceProofStatusBanners';

interface Props {
  invoice?: any;
  payments?: any[];
  currentStage: 'DP' | 'SETTLEMENT' | 'PAID' | 'FULL_UNPAID';
  dpAmount: number;
  totalBill: number;
  paidAmount: number;
  outstandingAmount: number;
  pendingTotalAmount?: number;
  remainingToUpload?: number;
  submitting: boolean;
  onSubmitProof: (data: {
    amount: number;
    method: string;
    destinationAccount?: string;
    proofUrl: string;
    notes?: string;
  }) => Promise<boolean>;
  bankSettings: any;
  pendingPayments: any[];
  isOrdersWaitingSettlement: boolean;
}

export function PublicInvoiceProofUploadForm(props: Props) {
  const {
    currentStage,
    dpAmount,
    paidAmount,
    outstandingAmount,
    pendingTotalAmount = 0,
    remainingToUpload,
    submitting,
    onSubmitProof,
    bankSettings,
    pendingPayments,
    isOrdersWaitingSettlement,
  } = props;

  const effectiveRemaining =
    remainingToUpload !== undefined
      ? remainingToUpload
      : Math.max(0, outstandingAmount - pendingTotalAmount);

  const totalUploadedAndPaid = paidAmount + pendingTotalAmount;
  const isSettlement = totalUploadedAndPaid > 0;
  const defaultTarget =
    currentStage === 'DP' && totalUploadedAndPaid < dpAmount
      ? Math.max(0, dpAmount - totalUploadedAndPaid)
      : effectiveRemaining;

  const [amountStr, setAmountStr] = useState(String(defaultTarget || ''));
  const [method, setMethod] = useState('Bank Transfer BCA');
  const [notes, setNotes] = useState('');
  const [uploadedUrl, setUploadedUrl] = useState('');
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const { uploadFile, isUploading, error: uploadError } = useS3Upload();

  useEffect(() => {
    if (defaultTarget > 0) {
      setAmountStr(String(defaultTarget));
    }
  }, [defaultTarget]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError('');

    if (/\.hei[cf]$/i.test(file.name) || file.type.includes('heic') || file.type.includes('heif')) {
      try {
        const heic2any = (await import('heic2any')).default;
        const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
        const blob = Array.isArray(converted) ? converted[0] : converted;
        setLocalPreview(URL.createObjectURL(blob));
      } catch {
        setLocalPreview(URL.createObjectURL(file));
      }
    } else {
      setLocalPreview(URL.createObjectURL(file));
    }

    const publicUrl = await uploadFile(file, 'payments', 'image');
    if (publicUrl) {
      setUploadedUrl(publicUrl);
    } else {
      setLocalPreview(null);
    }
  };

  const clearProof = () => {
    setLocalPreview(null);
    setUploadedUrl('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const numericAmount = Number(amountStr.replace(/\D/g, ''));
    if (!numericAmount || numericAmount <= 0) {
      setFormError('Please enter a valid payment amount.');
      return;
    }

    if (!uploadedUrl) {
      setFormError('Please upload an image receipt/screenshot of your transfer.');
      return;
    }

    const isQris = method.toUpperCase().includes('QRIS');
    const dest = isQris
      ? `QRIS - ${bankSettings.accountHolder || 'WORTHTOBUY'}`
      : `${bankSettings.bankName || 'BCA'} - ${bankSettings.accountNumber || ''}`;
    const success = await onSubmitProof({
      amount: numericAmount,
      method,
      destinationAccount: dest,
      proofUrl: uploadedUrl,
      notes: notes || undefined,
    });

    if (success) {
      setUploadedUrl('');
      setLocalPreview(null);
      setNotes('');
    }
  };

  if (currentStage === 'PAID' || (outstandingAmount <= 0 && paidAmount > 0)) {
    return <PaidInFullBanner />;
  }

  // Only show PendingProofBanner if total uploaded payments (paid + pending) already fulfill the full invoice total
  if (effectiveRemaining <= 0 && pendingPayments && pendingPayments.length > 0) {
    return <PendingProofBanner pendingPayment={pendingPayments[0]} />;
  }

  const formattedAmount = amountStr ? Number(amountStr).toLocaleString('id-ID') : '';
  const title = isSettlement
    ? 'Upload Proof of Payment / Settlement (Konfirmasi Pembayaran Lanjutan / Pelunasan)'
    : 'Upload Proof of Transfer (Konfirmasi Pembayaran)';
  const subtitle = isSettlement
    ? 'Anda dapat mengunggah bukti pembayaran tambahan hingga seluruh total tagihan terpenuhi.'
    : 'Upload your bank transfer screenshot / receipt here. Our admin team will verify it.';

  return (
    <div
      className={
        'rounded-3xl border border-brand-200/90 bg-white p-5 sm:p-7 ' +
        'shadow-sm space-y-5'
      }
    >
      {/* If there are pending proofs, show compact notice above the upload fields */}
      {pendingPayments && pendingPayments.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-1.5">
            <span className="text-xs font-black text-amber-950 flex items-center gap-1.5">
              <span>⏳</span> Bukti Pembayaran Sebelumnya Menunggu Verifikasi ({pendingPayments.length})
            </span>
            <span className="text-[10px] font-bold text-amber-800 bg-amber-200/60 px-2 py-0.5 rounded-md">
              Sisa Belum Diupload: {money(effectiveRemaining)}
            </span>
          </div>
          <div className="divide-y divide-amber-200/60 max-h-32 overflow-y-auto text-xs">
            {pendingPayments.map((p: any) => (
              <div key={p.id} className="py-1.5 flex items-center justify-between text-amber-900">
                <span className="font-semibold">
                  {p.method || 'Transfer'}: <strong>{money(Number(p.amount))}</strong>
                </span>
                <span className="text-[10px] text-amber-700">Status: Menunggu Cek Admin</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {paidAmount > 0 && !isOrdersWaitingSettlement && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-950 flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className="font-black">Pembayaran DP / Bertahap Diterima ({money(paidAmount)})</p>
            <p className="text-[11px] text-indigo-800 mt-0.5">
              Anda tetap dapat mengunggah bukti pembayaran tambahan atau pelunasan kapan saja hingga total tagihan terpenuhi.
            </p>
          </div>
          <span className="text-[11px] font-black bg-white border border-indigo-200 text-indigo-800 px-2.5 py-1 rounded-lg">
            Sisa Tagihan: {money(effectiveRemaining)}
          </span>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2">
          <span
            className={
              'grid h-7 w-7 place-items-center rounded-lg bg-cherry-600 ' +
              'text-white font-black text-xs'
            }
          >
            ✓
          </span>
          <h2 className="text-base font-black text-brand-950">{title}</h2>
        </div>
        <p className="text-xs text-brand-500 mt-1">{subtitle}</p>
      </div>

      {(formError || uploadError) && (
        <div
          className={
            'rounded-xl bg-cherry-50 border border-cherry-200 p-3 ' +
            'text-xs font-bold text-cherry-700'
          }
        >
          {formError || uploadError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-brand-800 mb-1">
              Amount Transferred (Nominal Transfer) *
            </label>
            <div className="relative">
              <span
                className={
                  'absolute left-3.5 top-1/2 -translate-y-1/2 text-xs ' +
                  'font-black text-brand-600'
                }
              >
                Rp
              </span>
              <input
                type="text"
                required
                className={
                  'w-full rounded-xl border border-brand-200 bg-brand-50/40 ' +
                  'py-2 pl-10 pr-3 text-sm font-black text-brand-950 ' +
                  'focus:border-brand-500'
                }
                value={formattedAmount}
                onChange={(e) => setAmountStr(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
              />
            </div>
            <div className="flex items-center justify-between mt-1">
              {defaultTarget > 0 && (
                <p className="text-[10px] text-brand-500">
                  Disarankan: <strong>{money(defaultTarget)}</strong>
                </p>
              )}
              {effectiveRemaining > 0 && effectiveRemaining !== defaultTarget && (
                <button
                  type="button"
                  onClick={() => setAmountStr(String(effectiveRemaining))}
                  className="text-[10px] font-bold text-cherry-600 hover:underline cursor-pointer"
                >
                  Isi Pelunasan Penuh ({money(effectiveRemaining)})
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-brand-800 mb-1">
              Payment Method (Metode Pembayaran) *
            </label>
            <select
              className={
                'w-full rounded-xl border border-brand-200 bg-brand-50/40 ' +
                'py-2 px-3 text-xs font-bold text-brand-950 focus:border-brand-500'
              }
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-brand-800 mb-1">
            Proof of Transfer Image (Foto / Screenshot Bukti Transfer) *
          </label>

          <ProofUploadDropzone
            localPreview={localPreview}
            uploadedUrl={uploadedUrl}
            isUploading={isUploading}
            onFileChange={handleFileChange}
            onClear={clearProof}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-brand-800 mb-1">
            Notes / Sender Name (Nama Pengirim / Catatan - optional)
          </label>
          <input
            type="text"
            className={
              'w-full rounded-xl border border-brand-200 bg-brand-50/40 ' +
              'py-2 px-3 text-xs text-brand-950 focus:border-brand-500 focus:outline-none'
            }
            placeholder="e.g., Transfer dari rekening an Kak Anita"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={submitting || isUploading || !uploadedUrl}
          className={
            'w-full rounded-2xl bg-cherry-600 py-3 px-4 text-xs font-black ' +
            'text-white hover:bg-cherry-700 disabled:opacity-50 transition ' +
            'shadow-sm flex items-center justify-center gap-2 cursor-pointer'
          }
        >
          {submitting || isUploading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              {isUploading ? 'Uploading Image...' : 'Submitting Proof...'}
            </>
          ) : (
            <>
              <CheckCircle2 size={16} />
              {isSettlement
                ? 'Submit Proof of Payment (Kirim Bukti Pembayaran)'
                : 'Submit Proof of Transfer (Kirim Bukti Pembayaran)'}
            </>
          )}
        </button>
      </form>
    </div>
  );
}
