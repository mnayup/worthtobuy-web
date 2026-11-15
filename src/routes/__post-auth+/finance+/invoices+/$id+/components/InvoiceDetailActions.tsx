import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  MessageCircle,
  Printer,
  Smartphone,
  Trash2,
  Wallet,
  Link2,
  Check,
} from 'lucide-react';
import clsx from 'clsx';
import { money } from '~/lib/format';
import { useAuth } from '~/context/AuthContext';
import type { PrintFormat } from '../types';


interface InvoiceDetailActionsProps {
  invoice: any;
  user: any;
  fromOrders: boolean;
  printFormat: PrintFormat;
  setPrintFormat: (fmt: PrintFormat) => void;
  onOpenDeposit: () => void;
  onOpenWhatsapp: () => void;
  onOpenDelete: () => void;
}

export function InvoiceDetailActions({
  invoice,
  user,
  fromOrders,
  printFormat,
  setPrintFormat,
  onOpenDeposit,
  onOpenWhatsapp,
  onOpenDelete,
}: InvoiceDetailActionsProps) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [copiedLink, setCopiedLink] = useState(false);


  const invoiceNum =
    invoice?.invoice_number ||
    invoice?.invoiceNumber ||
    invoice?.id;
  const publicUrl =
    typeof window !== 'undefined' && invoiceNum
      ? `${window.location.origin}/invoice/${invoiceNum}`
      : '';

  const copyInvoiceLink = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const btnFormatCls =
    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition';

  return (
    <div
      className="no-print mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <button
        onClick={() => navigate(fromOrders ? '/orders' : '/invoices')}
        className="btn-secondary w-fit"
      >
        <ArrowLeft size={16} /> {fromOrders ? 'Back to Orders' : 'Back to Invoices'}
      </button>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-brand-100 p-1 border border-brand-200">
          <button
            type="button"
            onClick={() => setPrintFormat('A4')}
            className={clsx(
              btnFormatCls,
              printFormat === 'A4'
                ? 'bg-white text-brand-950 shadow-sm font-extrabold ring-1 ring-brand-200/80'
                : 'text-brand-600 hover:text-brand-900'
            )}
          >
            <FileText size={14} className={printFormat === 'A4' ? 'text-cherry-600' : ''} />
            Format A4
          </button>
          <button
            type="button"
            onClick={() => setPrintFormat('MOBILE')}
            className={clsx(
              btnFormatCls,
              printFormat === 'MOBILE'
                ? 'bg-white text-brand-950 shadow-sm font-extrabold ring-1 ring-brand-200/80'
                : 'text-brand-600 hover:text-brand-900'
            )}
          >
            <Smartphone
              size={14}
              className={printFormat === 'MOBILE' ? 'text-cherry-600' : ''}
            />
            Mobile Format (Receipt / Struk)
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenDeposit}
          className={clsx(
            'btn',
            Number(invoice.depositAmount) > 0
              ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 font-extrabold'
              : 'btn-secondary text-purple-700 hover:bg-purple-50'
          )}
          title="Manage customer deposit balance deduction for this invoice"
        >
          <Wallet size={16} className="text-purple-600" />
          <span>
            {Number(invoice.depositAmount) > 0
              ? `Deposit: -${money(invoice.depositAmount)}`
              : 'Use Deposit (Gunakan Deposit)'}
          </span>
        </button>

        {publicUrl && (
          <button
            type="button"
            onClick={copyInvoiceLink}
            className={clsx(
              'btn transition',
              copiedLink
                ? 'bg-emerald-600 text-white font-extrabold'
                : 'btn-secondary text-brand-800'
            )}
            title="Copy public link for customer to view invoice and upload proof"
          >
            {copiedLink ? (
              <>
                <Check size={16} /> Link Copied!
              </>
            ) : (
              <>
                <Link2 size={16} className="text-brand-600" /> Copy Invoice Link
              </>
            )}
          </button>
        )}

        <button onClick={onOpenWhatsapp} className="btn-secondary">
          <MessageCircle size={16} className="text-emerald-600" /> WhatsApp Template
        </button>

        <button onClick={() => window.print()} className="btn-primary">
          <Printer size={16} /> Print {printFormat === 'A4' ? 'A4 (PDF)' : 'Mobile Receipt (PDF)'}
        </button>

        {hasPermission('invoices', 'delete') && (() => {
          const paidAmount = Number(invoice?.paidAmount ?? invoice?.paid_amount ?? 0);
          const pendingPaymentsCount = (invoice?.payments || []).filter(
            (p: any) => !p.deleted_at && p.status === 'PENDING'
          ).length;
          const pendingRefundsCount = (invoice?.refunds || []).filter(
            (r: any) =>
              !r.deleted_at &&
              ['REQUESTED', 'ON_PROCESS', 'APPROVED'].includes(r.status)
          ).length;
          const canDelete =
            paidAmount <= 0 &&
            pendingPaymentsCount === 0 &&
            pendingRefundsCount === 0;

          let disableReason =
            'Hapus invoice secara permanen dan kembalikan status pesanan ke NEW';
          if (pendingPaymentsCount > 0) {
            disableReason = `Tidak dapat menghapus invoice karena terdapat ${pendingPaymentsCount} bukti pembayaran berstatus PENDING (belum diverifikasi). Silakan Check & Verify atau Reject terlebih dahulu.`;
          } else if (paidAmount > 0) {
            disableReason = `Tidak dapat menghapus invoice yang memiliki pembayaran (${money(paidAmount)}). Lakukan Manual Refund pada tabel Refund History terlebih dahulu hingga Paid menjadi Rp 0.`;
          } else if (pendingRefundsCount > 0) {
            disableReason = `Tidak dapat menghapus invoice karena masih ada ${pendingRefundsCount} proses refund yang belum selesai (PAID).`;
          }

          return (
            <button
              type="button"
              onClick={canDelete ? onOpenDelete : undefined}
              disabled={!canDelete}
              title={disableReason}
              className={clsx(
                'btn transition',
                canDelete
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-rose-100 text-rose-400 border border-rose-200 cursor-not-allowed opacity-75'
              )}
            >
              <Trash2 size={16} /> Delete Invoice
            </button>
          );
        })()}
      </div>
    </div>
  );
}
