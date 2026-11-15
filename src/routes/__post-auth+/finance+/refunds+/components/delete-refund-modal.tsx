import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, Trash2, Wallet, X } from 'lucide-react';
import { api, errorMessage } from '~/lib/api';
import { money } from '~/lib/format';
import type { Refund } from '../types';

interface DeleteRefundModalProps {
  open: boolean;
  refund: Refund | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function DeleteRefundModal({ open, refund, onClose, onSuccess }: DeleteRefundModalProps) {
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTyped('');
    setError('');
    setDeleting(false);
  }, [refund, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, deleting, onClose]);

  if (!open || !refund) return null;

  const r: any = refund;
  const refundNumber: string = r.refund_number || r.refundNumber || '';
  const status: string = r.status;
  const refundType: string = r.refund_type || r.refundType;
  const source: string = r.source;
  const amount = Number(r.amount || 0);
  const customerName =
    r.customer?.full_name ||
    r.customer?.fullName ||
    r.invoice?.customer?.full_name ||
    r.order?.customer?.full_name ||
    '-';
  const target =
    r.invoice?.invoice_number || r.invoice?.invoiceNumber || r.order?.order_number || r.order?.orderNumber || '-';

  const isPaid = status === 'PAID';
  const isPaidDeposit = isPaid && refundType === 'CUSTOMER_DEPOSIT';
  const matches = typed.trim() === refundNumber && refundNumber.length > 0;

  async function handleDelete() {
    if (!matches || !refund) return;
    setDeleting(true);
    setError('');
    try {
      await api.delete(`/refunds/${r.id}`, { data: { confirmation: typed.trim() } });
      onSuccess();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return createPortal(
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-brand-950/50 backdrop-blur-sm"
        onClick={() => {
          if (!deleting) onClose();
        }}
      />
      <div className="relative w-full max-w-lg overflow-hidden rounded-[2rem] bg-white p-6 sm:p-7 shadow-2xl border border-brand-100 animate-rise">
        {!deleting && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 rounded-xl p-2 text-brand-400 hover:bg-brand-50 hover:text-brand-700 transition"
          >
            <X size={18} />
          </button>
        )}

        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
            <Trash2 size={22} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-black tracking-tight text-brand-950">Hapus Data Refund</h3>
            <p className="text-xs font-semibold text-brand-500 mt-0.5">
              Tindakan ini menghapus refund dari daftar dan menghitung ulang saldo terkait.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50/60 p-3.5 text-xs space-y-1.5">
          <Row label="Refund #" value={<span className="font-mono font-black">{refundNumber}</span>} />
          <Row label="Pelanggan" value={customerName} />
          <Row label="Invoice / Order" value={target} />
          <Row label="Status" value={status} />
          <Row label="Tipe" value={refundType === 'CUSTOMER_DEPOSIT' ? 'Customer Deposit' : 'Direct Transfer'} />
          <Row label="Nominal" value={<span className="font-black text-brand-950">{money(amount)}</span>} />
        </div>

        {isPaidDeposit && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-purple-200 bg-purple-50 p-3 text-[11px] font-semibold text-purple-900">
            <Wallet size={15} className="shrink-0 mt-0.5 text-purple-600" />
            <span>
              Saldo deposit <b>{customerName}</b> akan <b>berkurang {money(amount)}</b>. Penghapusan ditolak bila
              deposit tersebut sudah terpakai di invoice — batalkan pemakaian deposit di invoice terlebih dahulu.
            </span>
          </div>
        )}
        {isPaid && source === 'OVERPAYMENT' && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-900">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
            <span>
              Refund kelebihan bayar ini akan dibuka kembali: sistem otomatis membuat refund baru berstatus
              REQUESTED karena kelebihan pembayaran pada invoice masih ada.
            </span>
          </div>
        )}
        {isPaid && source === 'MANUAL' && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-900">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
            <span>Total terbayar pada invoice terkait akan dihitung ulang (nominal refund ini tidak lagi dikurangkan).</span>
          </div>
        )}

        <label className="mt-5 block text-xs font-bold text-brand-700">
          Ketik <span className="font-mono font-black text-rose-700 select-all">{refundNumber}</span> untuk konfirmasi
        </label>
        <input
          autoFocus
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleDelete();
          }}
          placeholder={refundNumber}
          disabled={deleting}
          className="mt-1.5 w-full rounded-xl border border-brand-300 bg-white px-3 py-2.5 font-mono text-sm text-brand-950 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
        />

        {error && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">{error}</p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="rounded-xl border border-brand-300 bg-white px-4 py-2 text-xs font-black text-brand-800 hover:bg-brand-50 transition disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={!matches || deleting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700 transition disabled:cursor-not-allowed disabled:opacity-40"
          >
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            Hapus Refund
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-semibold text-brand-500">{label}</span>
      <span className="text-right font-bold text-brand-900 break-all">{value}</span>
    </div>
  );
}
