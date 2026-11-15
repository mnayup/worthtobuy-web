import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react';
import { api, errorMessage } from '~/lib/api';
import { money } from '~/lib/format';
import { FileUploadInput } from '~/components/FileUploadInput';

interface InvoiceManualRefundModalProps {
  open: boolean;
  invoice: any;
  paidAmount: number;
  onClose: () => void;
  onSaved: () => void;
}

export function InvoiceManualRefundModal({
  open,
  invoice,
  paidAmount,
  onClose,
  onSaved,
}: InvoiceManualRefundModalProps) {
  const [amount, setAmount] = useState<number>(paidAmount);
  const [reason, setReason] = useState(
    'Manual refund pembatalan / pengembalian dana invoice'
  );
  const [refundType, setRefundType] = useState<
    'CUSTOMER_DEPOSIT' | 'DIRECT_TRANSFER'
  >('CUSTOMER_DEPOSIT');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [refundedAt, setRefundedAt] = useState(
    new Date().toISOString().slice(0, 16)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && invoice) {
      setAmount(paidAmount > 0 ? paidAmount : 0);
      setReason('Manual refund pembatalan / pengembalian dana invoice');
      setRefundType('CUSTOMER_DEPOSIT');
      setBankName('');
      setAccountNumber('');
      setAccountHolder(
        invoice.customer?.full_name || invoice.customer?.fullName || ''
      );
      setProofUrl('');
      setNotes('');
      setRefundedAt(new Date().toISOString().slice(0, 16));
      setError('');
    }
  }, [open, invoice, paidAmount]);

  if (!open || !invoice) return null;

  const invoiceNumber =
    invoice.invoice_number || invoice.invoiceNumber || `#${invoice.id}`;
  const customerName =
    invoice.customer?.full_name || invoice.customer?.fullName || 'Customer';
  const customerId = invoice.customer_id ?? invoice.customer?.id;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount || 0);
    if (numericAmount <= 0) {
      setError('Nominal refund harus lebih dari Rp 0.');
      return;
    }
    if (numericAmount > paidAmount) {
      setError(
        `Nominal refund tidak boleh melebihi total pembayaran saat ini (${money(paidAmount)}).`
      );
      return;
    }

    if (refundType === 'DIRECT_TRANSFER') {
      if (!bankName.trim() || !accountNumber.trim() || !accountHolder.trim()) {
        setError(
          'Nama Bank, Nomor Rekening, dan Nama Penerima wajib diisi untuk transfer rekening.'
        );
        return;
      }
    }

    setSaving(true);
    setError('');
    try {
      await api.post('/refunds', {
        invoiceId: invoice.id,
        customerId,
        amount: numericAmount,
        reason: reason.trim() || `Manual refund invoice ${invoiceNumber}`,
        source: 'MANUAL',
        refundType,
        status: 'PAID',
        refundedAt: refundedAt
          ? new Date(refundedAt).toISOString()
          : new Date().toISOString(),
        bankName:
          refundType === 'DIRECT_TRANSFER' ? bankName.trim() : undefined,
        accountNumber:
          refundType === 'DIRECT_TRANSFER' ? accountNumber.trim() : undefined,
        accountHolder:
          refundType === 'DIRECT_TRANSFER' ? accountHolder.trim() : undefined,
        proofUrl:
          refundType === 'DIRECT_TRANSFER' && proofUrl.trim()
            ? proofUrl.trim()
            : undefined,
        notes: notes.trim() || undefined,
      });
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  const remainingPaidAfterRefund = Math.max(0, paidAmount - Number(amount || 0));

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-brand-950/40 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[94vh] w-full max-w-xl overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl border border-brand-100 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4 bg-brand-50/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-honey-100 px-2 py-0.5 text-[11px] font-black uppercase text-honey-800">
                Manual Refund Invoice
              </span>
              <span className="text-xs font-bold text-brand-600">
                {invoiceNumber}
              </span>
            </div>
            <h2 className="mt-1 text-base font-black text-brand-950">
              Kembalikan Pembayaran Invoice (Reset Paid Rp 0)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-brand-400 hover:bg-brand-100 hover:text-brand-700 transition cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="scrollbar-thin max-h-[calc(94vh-80px)] overflow-y-auto p-6 space-y-5"
        >
          {error && (
            <div className="rounded-xl bg-cherry-50 border border-cherry-200 p-3 text-sm font-bold text-cherry-700 flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Invoice Payment Summary Banner */}
          <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-brand-500 font-semibold">Pelanggan</p>
                <p className="font-extrabold text-brand-900 mt-0.5">
                  {customerName}
                </p>
              </div>
              <div>
                <p className="text-brand-500 font-semibold">Sudah Dibayar</p>
                <p className="text-sm font-black text-emerald-700 mt-0.5">
                  {money(paidAmount)}
                </p>
              </div>
              <div>
                <p className="text-brand-500 font-semibold">
                  Sisa Paid Setelah Refund
                </p>
                <p
                  className={`text-sm font-black mt-0.5 ${
                    remainingPaidAfterRefund === 0
                      ? 'text-cherry-600'
                      : 'text-brand-900'
                  }`}
                >
                  {money(remainingPaidAfterRefund)}
                  {remainingPaidAfterRefund === 0 && (
                    <span className="ml-1 text-[10px] font-extrabold text-emerald-700">
                      (Siap Dihapus)
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Refund Amount */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase tracking-wider text-brand-700">
                Nominal Manual Refund (IDR) *
              </label>
              {amount !== paidAmount && (
                <button
                  type="button"
                  onClick={() => setAmount(paidAmount)}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-cherry-600 hover:underline"
                >
                  <RotateCcw size={11} /> Refund Penuh ({money(paidAmount)})
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-brand-600">
                Rp.
              </span>
              <input
                required
                type="text"
                className="input !pl-11 font-black text-brand-900"
                value={amount ? Number(amount).toLocaleString('id-ID') : ''}
                placeholder="0"
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, '');
                  setAmount(Number(raw || 0));
                }}
              />
            </div>
            <p className="text-[11px] text-brand-500">
              Refund penuh sebesar <strong>{money(paidAmount)}</strong> akan
              mengubah total pembayaran invoice menjadi <strong>Rp 0</strong>{' '}
              sehingga invoice dapat dihapus.
            </p>
          </div>

          {/* Resolution Type */}
          <div className="space-y-2.5">
            <label className="text-xs font-black uppercase tracking-wider text-brand-700">
              Metode Pengembalian Dana *
            </label>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div
                onClick={() => setRefundType('CUSTOMER_DEPOSIT')}
                className={`cursor-pointer rounded-2xl border-2 p-3.5 transition-all ${
                  refundType === 'CUSTOMER_DEPOSIT'
                    ? 'border-purple-600 bg-purple-50/50 shadow-2xs'
                    : 'border-brand-200 bg-white hover:border-brand-300'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${
                      refundType === 'CUSTOMER_DEPOSIT'
                        ? 'border-purple-300 bg-purple-600 text-white'
                        : 'border-brand-200 bg-brand-100 text-brand-600'
                    }`}
                  >
                    <Wallet size={16} />
                  </div>
                  <div>
                    <p className="text-xs font-black text-brand-950">
                      Saldo Deposit Pelanggan
                    </p>
                    <p className="mt-0.5 text-[11px] text-brand-600 leading-snug">
                      Pindahkan dana ke saldo deposit pelanggan untuk dipakai di
                      invoice lain.
                    </p>
                  </div>
                </div>
              </div>

              <div
                onClick={() => setRefundType('DIRECT_TRANSFER')}
                className={`cursor-pointer rounded-2xl border-2 p-3.5 transition-all ${
                  refundType === 'DIRECT_TRANSFER'
                    ? 'border-sky-600 bg-sky-50/50 shadow-2xs'
                    : 'border-brand-200 bg-white hover:border-brand-300'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${
                      refundType === 'DIRECT_TRANSFER'
                        ? 'border-sky-300 bg-sky-600 text-white'
                        : 'border-brand-200 bg-brand-100 text-brand-600'
                    }`}
                  >
                    <ArrowUpRight size={16} />
                  </div>
                  <div>
                    <p className="text-xs font-black text-brand-950">
                      Transfer Balik Rekening
                    </p>
                    <p className="mt-0.5 text-[11px] text-brand-600 leading-snug">
                      Kembalikan dana langsung ke rekening bank / e-wallet
                      pelanggan.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {refundType === 'DIRECT_TRANSFER' && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-700">
                    Nama Bank / E-Wallet *
                  </label>
                  <input
                    type="text"
                    className="input bg-white"
                    placeholder="Contoh: BCA, Mandiri, ShopeePay"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-brand-700">
                    Nomor Rekening *
                  </label>
                  <input
                    type="text"
                    className="input bg-white"
                    placeholder="Contoh: 1234567890"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-brand-700">
                  Atas Nama Penerima *
                </label>
                <input
                  type="text"
                  className="input bg-white"
                  placeholder="Nama pemilik rekening"
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-brand-700">
                  Bukti Transfer Pengembalian (Opsional)
                </label>
                <FileUploadInput
                  value={proofUrl}
                  onChange={setProofUrl}
                  entityType="refunds"
                  placeholder="Upload bukti transfer refund"
                />
              </div>
            </div>
          )}

          {/* Reason & Date */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-brand-700">
                Alasan Refund *
              </label>
              <input
                type="text"
                className="input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Alasan manual refund..."
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-brand-700">
                Tanggal & Waktu Refund
              </label>
              <input
                type="datetime-local"
                className="input"
                value={refundedAt}
                onChange={(e) => setRefundedAt(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-brand-700">
              Catatan Tambahan (Opsional)
            </label>
            <textarea
              className="input min-h-[64px]"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan internal pengembalian dana..."
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-brand-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              disabled={saving}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn bg-honey-600 text-white hover:bg-honey-700 font-black shadow-sm"
            >
              <CheckCircle2 size={16} />
              <span>
                {saving
                  ? 'Memproses Refund...'
                  : `Proses Manual Refund (${money(amount || 0)})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
