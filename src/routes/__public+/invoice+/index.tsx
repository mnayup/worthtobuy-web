import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2, AlertCircle, CheckCircle2, Truck } from 'lucide-react';
import { usePublicInvoice } from './hooks/use-public-invoice';
import { PublicInvoiceHeader } from './components/PublicInvoiceHeader';
import { PublicInvoiceOrdersTable } from './components/PublicInvoiceOrdersTable';
import { PublicInvoiceFinancialCard } from './components/PublicInvoiceFinancialCard';
import { PublicInvoiceBankTransferCard } from './components/PublicInvoiceBankTransferCard';
import { PublicInvoiceShippingMethodCard } from './components/PublicInvoiceShippingMethodCard';
import { PublicInvoiceProofUploadForm } from './components/PublicInvoiceProofUploadForm';
import { PublicInvoicePaymentsList } from './components/PublicInvoicePaymentsList';
import { PublicInvoiceRefundsList } from './components/PublicInvoiceRefundsList';

export default function PublicInvoiceViewRoute() {
  const d = usePublicInvoice();
  const [searchParams] = useSearchParams();
  const fromCustomer = searchParams.get('fromCustomer') || '';

  if (d.loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-xs font-bold text-brand-600">
          <Loader2 size={18} className="animate-spin text-cherry-600" />
          Loading invoice details...
        </div>
      </div>
    );
  }

  if (d.error && !d.invoice) {
    return (
      <div className="mx-auto max-w-lg p-6 py-20 text-center space-y-4">
        <div
          className={
            'grid h-14 w-14 place-items-center rounded-2xl bg-cherry-50 ' +
            'text-cherry-600 mx-auto border border-cherry-200'
          }
        >
          <AlertCircle size={28} />
        </div>
        <h2 className="text-lg font-black text-brand-950">Invoice Not Found</h2>
        <p className="text-xs text-brand-600 leading-relaxed">{d.error}</p>
        <Link
          to="/"
          className={
            'inline-flex items-center gap-1.5 rounded-xl bg-brand-900 px-4 py-2 ' +
            'text-xs font-bold text-white hover:bg-brand-800 transition'
          }
        >
          <ArrowLeft size={14} /> Back to Home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {fromCustomer ? (
          <Link
            to={`/track?q=${encodeURIComponent(fromCustomer)}`}
            className={
              'inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-extrabold text-rose-700 ' +
              'border border-rose-200 hover:bg-rose-100 transition'
            }
          >
            <ArrowLeft size={14} /> Kembali ke Daftar Invoice ({fromCustomer})
          </Link>
        ) : (
          <Link
            to="/"
            className={
              'inline-flex items-center gap-1.5 text-xs font-bold text-brand-500 ' +
              'hover:text-brand-900 transition'
            }
          >
            <ArrowLeft size={14} /> Back to WORTHTOBUY
          </Link>
        )}
        <div className="flex items-center gap-3">
          {d.invoice?.invoice_number && (
            <Link
              to={`/track?q=${encodeURIComponent(d.invoice.invoice_number)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
            >
              <Truck size={13} className="text-rose-500" />
              <span>Lacak Status Pengiriman</span>
            </Link>
          )}
          <span className="text-[11px] font-bold text-brand-400">
            Customer Invoice Portal
          </span>
        </div>
      </div>

      {d.error && d.invoice && (
        <div
          className={
            'rounded-2xl border border-cherry-300 bg-cherry-50/90 p-4 ' +
            'text-xs font-bold text-cherry-900 flex items-center justify-between gap-2.5 shadow-sm'
          }
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle size={18} className="text-cherry-700 shrink-0" />
            <span>{d.error}</span>
          </div>
          <button
            type="button"
            onClick={() => d.loadInvoice()}
            className="rounded-lg bg-cherry-600 px-3 py-1 text-white text-[11px] font-black hover:bg-cherry-700 shrink-0"
          >
            Refresh Invoice
          </button>
        </div>
      )}

      {d.successMsg && (
        <div
          className={
            'rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 ' +
            'text-xs font-bold text-emerald-900 flex items-center gap-2.5 shadow-sm'
          }
        >
          <CheckCircle2 size={18} className="text-emerald-700 shrink-0" />
          <span>{d.successMsg}</span>
        </div>
      )}

      {/* 1. Header with Status & Overview */}
      <PublicInvoiceHeader
        invoice={d.invoice}
        currentStage={d.currentStage}
        totalBill={d.totalBill}
        dpAmount={d.dpAmount}
        dpPercent={d.dpPercentValue}
        outstandingAmount={d.outstandingAmount}
      />

      {/* 2. Orders & Items Breakdown */}
      <PublicInvoiceOrdersTable
        orders={d.invoice?.orders || []}
        bankSettings={d.bankSettings}
      />

      {/* 3. Bank Transfer Account (Left) & Financial Summary (Right) Side-by-Side on Desktop */}
      <div className="grid gap-6 md:grid-cols-2">
        <PublicInvoiceBankTransferCard
          bankSettings={d.bankSettings}
          invoiceNumber={d.invoice?.invoice_number || d.invoice?.invoiceNumber || ''}
        />

        <PublicInvoiceFinancialCard
          invoice={d.invoice}
          currentStage={d.currentStage}
          totalBill={d.totalBill}
          paidAmount={d.paidAmount}
          outstandingAmount={d.outstandingAmount}
          dpAmount={d.dpAmount}
          dpPercent={d.dpPercentValue}
        />
      </div>

      {/* 4. Merged Delivery/Storage Option & Shipment Method Selection */}
      <PublicInvoiceShippingMethodCard
        invoiceNumber={d.invoice?.invoice_number || d.invoice?.invoiceNumber || ''}
        savedKeepItem={d.existingKeepItem}
        existingKeptUntil={d.existingKeptUntil}
        savedMethod={d.shippingMethod}
        savedCourier={d.shippingCourier}
        savedService={d.shippingService}
        savedShopeeOrderNo={d.shopeeOrderNo}
        savedShopeeVariant={d.shopeeVariant}
        draftPrefs={d.draftPrefs}
        onChangeDraftPrefs={d.setDraftPrefs}
        shipmentSettings={d.shipmentSettings}
        shippingCounters={d.shippingCounters}
        isLocked={d.isShipmentLocked}
        onSavePreferences={d.updateShippingMethod}
      />

      {/* 5. Proof of Transfer Upload Form */}
      <PublicInvoiceProofUploadForm
        invoice={d.invoice}
        payments={d.payments}
        currentStage={d.currentStage}
        dpAmount={d.dpAmount}
        totalBill={d.totalBill}
        paidAmount={d.paidAmount}
        outstandingAmount={d.outstandingAmount}
        pendingTotalAmount={d.pendingTotalAmount}
        remainingToUpload={d.remainingToUpload}
        submitting={d.submitting}
        onSubmitProof={d.submitProof}
        bankSettings={d.bankSettings}
        pendingPayments={d.pendingPayments}
        isOrdersWaitingSettlement={d.isOrdersWaitingSettlement}
      />

      {/* 5. Payment & Verification History */}
      <PublicInvoicePaymentsList payments={d.payments} />

      {/* 6. Refund History & Transfer Evidence */}
      <PublicInvoiceRefundsList refunds={d.refunds} />
    </div>
  );
}
