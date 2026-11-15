import { useNavigate } from 'react-router-dom';
import { Eye, Printer, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { date, money } from '~/lib/format';
import { StatusBadge } from '~/components/StatusBadge';
import { type Invoice } from '../types';

interface InvoicesTableRowProps {
  invoice: Invoice;
  canDeleteInvoices?: boolean;
  isSelected: boolean;
  onToggle: (checked: boolean) => void;
  onDelete?: () => void;
}

export function InvoicesTableRow({
  invoice,
  canDeleteInvoices,
  isSelected,
  onToggle,
  onDelete,
}: InvoicesTableRowProps) {
  const navigate = useNavigate();

  const dueDate = invoice.dueDate || invoice.due_date;
  const outstanding = Number(invoice.outstandingAmount ?? invoice.outstanding_amount ?? 0);
  const overdue = dueDate && new Date(dueDate) < new Date() && outstanding > 0;

  const eventCodes = [
    ...new Set<string>(
      (invoice.orders || [])
        .map((link: any) => String(link.order?.period?.code || ''))
        .filter(Boolean)
    ),
  ];

  const totalBill = Number(invoice.totalBill ?? invoice.total_bill ?? 0);
  const paidAmount = Number(invoice.paidAmount ?? invoice.paid_amount ?? 0);
  const depositAmt = Number(invoice.depositAmount ?? invoice.deposit_amount ?? 0);
  const dpAmt = Number(
    invoice.dpAmount ?? invoice.dp_amount ?? Math.round(totalBill * 0.5)
  );
  const dpPct = invoice.dpPercent ?? invoice.dp_percent ?? 50;
  const invNum = invoice.invoiceNumber || invoice.invoice_number;
  const custName = invoice.customer?.fullName || invoice.customer?.full_name;

  const hasDp =
    invoice.billingModel === 'DP' ||
    invoice.billing_model === 'DP' ||
    Number(invoice.dpAmount ?? invoice.dp_amount ?? 0) > 0;

  const hasPendingPayment = (invoice.payments || []).some(
    (p: any) => !p.deleted_at && p.status === 'PENDING'
  );
  const hasPendingRefund = (invoice.refunds || []).some(
    (r: any) =>
      !r.deleted_at &&
      ['REQUESTED', 'ON_PROCESS', 'APPROVED'].includes(r.status)
  );
  const canDeleteThisInvoice =
    paidAmount <= 0 && !hasPendingPayment && !hasPendingRefund;
  const cannotDeleteReason = hasPendingPayment
    ? 'Tidak dapat menghapus invoice karena masih ada pembayaran berstatus PENDING (belum diverifikasi)'
    : paidAmount > 0
      ? 'Hanya invoice dengan Paid Rp 0 yang dapat dihapus (lakukan Manual Refund terlebih dahulu)'
      : 'Tidak dapat menghapus invoice karena masih ada proses refund yang belum selesai';

  return (
    <tr
      className={clsx(
        'transition-colors duration-100',
        isSelected
          ? 'bg-cherry-50/60 hover:bg-cherry-50/80'
          : 'hover:bg-brand-50/80'
      )}
    >
      {canDeleteInvoices && (
        <td className="w-12 px-4 py-3.5 text-center">
          <input
            type="checkbox"
            disabled={!canDeleteThisInvoice}
            title={
              canDeleteThisInvoice
                ? `Select invoice ${invNum}`
                : cannotDeleteReason
            }
            className={clsx(
              'h-4 w-4 rounded border-brand-300 accent-cherry-500 transition focus:ring-2 focus:ring-cherry-400',
              canDeleteThisInvoice ? 'cursor-pointer' : 'cursor-not-allowed opacity-35'
            )}
            aria-label={`Select invoice ${invNum}`}
            checked={isSelected}
            onChange={(e) => canDeleteThisInvoice && onToggle(e.target.checked)}
          />
        </td>
      )}

      <td className="table-cell">
        <div className="flex items-center gap-1.5">
          <p className="font-extrabold text-brand-900">{invNum}</p>
          {hasDp && (
            <span
              className={
                'rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] ' +
                'font-black text-amber-800'
              }
            >
              DP {dpPct}%
            </span>
          )}
          {depositAmt > 0 && (
            <span
              className={
                'rounded-md bg-purple-100 px-1.5 py-0.5 text-[10px] ' +
                'font-black text-purple-800'
              }
              title={`Deposit Deduction (Potongan Deposit): ${money(depositAmt)}`}
            >
              Deposit: -{money(depositAmt)}
            </span>
          )}
        </div>
        <p className="text-[11px] font-semibold text-brand-400">
          {invoice.orders?.length || 0} orders linked
        </p>
      </td>

      <td className="table-cell">
        <p className="font-bold text-brand-800">{custName}</p>
        <p className="text-xs text-brand-400">{invoice.customer?.whatsapp}</p>
      </td>

      <td className="table-cell">
        <div className="flex max-w-[220px] flex-wrap gap-1">
          {eventCodes.length ? (
            eventCodes.map((code: string) => (
              <span key={code} className="pill text-[11px] !py-0.5">
                {code}
              </span>
            ))
          ) : (
            <span className="text-xs text-brand-300">-</span>
          )}
        </div>
      </td>

      <td className="table-cell font-black text-brand-900">
        {money(totalBill)}
      </td>

      <td className="table-cell">
        <p className="font-bold text-emerald-600">{money(paidAmount)}</p>
        {hasDp && paidAmount === 0 ? (
          <p className="text-xs font-bold text-amber-600">
            Bill DP: {money(dpAmt)}
          </p>
        ) : (
          <p className="text-xs text-cherry-500 font-semibold">
            Due: {money(outstanding)}
          </p>
        )}
      </td>

      <td className="table-cell">
        <p className={overdue ? 'font-black text-rose-600' : 'text-brand-700'}>
          {date(dueDate)}
        </p>
        {overdue && <p className="text-[11px] font-bold text-rose-500">Overdue</p>}
      </td>

      <td className="table-cell">
        <StatusBadge value={invoice.status} />
      </td>

      <td className="px-4 py-3.5 text-right">
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => navigate(`/invoices/${invoice.id}`)}
            className={
              'rounded-xl p-2 text-brand-500 transition ' +
              'hover:bg-brand-100 hover:text-brand-900'
            }
            title="View Invoice"
          >
            <Eye size={16} />
          </button>
          <button
            onClick={() => navigate(`/invoices/${invoice.id}?print=1`)}
            className="rounded-xl p-2 text-cherry-600 transition hover:bg-cherry-50"
            title="Print Invoice"
          >
            <Printer size={16} />
          </button>
          {onDelete && (
            <button
              onClick={canDeleteThisInvoice ? onDelete : undefined}
              disabled={!canDeleteThisInvoice}
              className={clsx(
                'rounded-xl p-2 transition',
                canDeleteThisInvoice
                  ? 'text-rose-500 hover:bg-rose-50 hover:text-rose-700'
                  : 'text-rose-300 cursor-not-allowed opacity-50'
              )}
              title={
                canDeleteThisInvoice
                  ? 'Delete Invoice'
                  : cannotDeleteReason
              }
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
