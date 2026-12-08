import React from 'react';
import { money } from '~/lib/format';
import { SummaryLine } from './InvoiceSummaryLine';
import type { StageMode } from '../types';

interface InvoiceA4FinancialBoxProps {
  invoice: any;
  invoiceSettings: any;
  activeDisplayMode: StageMode;
  totalBill: number;
  paidAmount: number;
  outstandingAmount: number;
  dpAmount: number;
}

export function InvoiceA4FinancialBox({
  invoice,
  invoiceSettings,
  activeDisplayMode,
  totalBill,
  paidAmount,
  outstandingAmount,
  dpAmount,
}: InvoiceA4FinancialBoxProps) {
  const isOrderUnavailable = (ord: any) =>
    ord?.status === 'UNAVAILABLE' ||
    (Array.isArray(ord?.items) &&
      ord.items.length > 0 &&
      ord.items.every(
        (it: any) => (it.fulfillment_status || it.fulfillmentStatus) === 'UNAVAILABLE'
      ));

  const totalServiceFee = (invoice.orders || []).reduce(
    (acc: number, link: any) => {
      if (isOrderUnavailable(link.order)) return acc;
      return acc + Number(link.order?.service_fee ?? link.order?.serviceFee ?? 0);
    },
    0
  );
  const totalShipping = (invoice.orders || []).reduce(
    (acc: number, link: any) => {
      if (isOrderUnavailable(link.order)) return acc;
      return (
        acc +
        Number(
          link.order?.customer_shipping ??
            link.order?.customerShipping ??
            link.order?.local_shipping ??
            link.order?.localShipping ??
            0
        )
      );
    },
    0
  );
  // Aggregate all additional fees across orders
  const allAdditionalFees: Array<{ name: string; amount: number }> = [];
  (invoice.orders || []).forEach((link: any) => {
    if (isOrderUnavailable(link.order)) return;
    const raw = link.order?.additional_fees ?? link.order?.additionalFees;
    if (Array.isArray(raw)) {
      raw.forEach((f: any) => {
        const name = f.type === 'Other' ? (f.customName || 'Other Fee') : f.type;
        const amount = Number(f.amount || 0);
        if (amount > 0) {
          const existing = allAdditionalFees.find((item) => item.name === name);
          if (existing) existing.amount += amount;
          else allAdditionalFees.push({ name, amount });
        }
      });
    } else if (Number(link.order?.additional_fee ?? link.order?.additionalFee ?? 0) > 0) {
      const amount = Number(link.order?.additional_fee ?? link.order?.additionalFee);
      const existing = allAdditionalFees.find((item) => item.name === 'Additional Surcharge');
      if (existing) existing.amount += amount;
      else allAdditionalFees.push({ name: 'Additional Surcharge', amount });
    }
  });

  const totalAdditionalFee = allAdditionalFees.reduce((sum, f) => sum + f.amount, 0);
  const totalDiscount = (invoice.orders || []).reduce(
    (acc: number, link: any) => {
      if (isOrderUnavailable(link.order)) return acc;
      return acc + Number(link.order?.discount ?? 0);
    },
    0
  );
  const totalProductSubtotal = Math.max(
    0,
    totalBill - totalServiceFee - totalShipping - totalAdditionalFee + totalDiscount
  );

  const depositUsed = Number(invoice.depositAmount || invoice.deposit_amount || 0);
  const paidDeductibleRefunds = (invoice.refunds || [])
    .filter(
      (r: any) =>
        !r.deleted_at &&
        r.status === 'PAID' &&
        ['MANUAL', 'OVERPAYMENT'].includes(String(r.source || '').toUpperCase())
    )
    .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0);
  const grossPaid = paidAmount + paidDeductibleRefunds;
  const isDpScheme =
    invoice.billingModel === 'DP' ||
    invoice.billing_model === 'DP' ||
    Number(invoice.dpAmount ?? invoice.dp_amount ?? 0) > 0;

  const renderPaidSummary = (paidLabel: string, negative = false) =>
    paidDeductibleRefunds > 0 ? (
      <>
        <SummaryLine label="Verified Payments Received" value={money(grossPaid)} />
        <SummaryLine label="Refunded (Overpayment / Manual)" value={`- ${money(paidDeductibleRefunds)}`} />
        <SummaryLine
          label={`${paidLabel} (Net)`}
          value={negative ? `- ${money(paidAmount)}` : money(paidAmount)}
        />
      </>
    ) : (
      <SummaryLine
        label={paidLabel}
        value={negative ? `- ${money(paidAmount)}` : money(paidAmount)}
      />
    );

  const renderBreakdown = () => (
    <>
      {totalServiceFee > 0 || totalShipping > 0 || allAdditionalFees.length > 0 || totalDiscount > 0 ? (
        <>
          <SummaryLine label="Product Subtotal" value={money(totalProductSubtotal)} />
          {totalServiceFee > 0 && (
            <SummaryLine
              label="Service Fee (Jastip Fee)"
              value={money(totalServiceFee)}
            />
          )}
          {totalShipping > 0 && (
            <SummaryLine
              label="Estimated Shipping Cost (Ongkir)"
              value={money(totalShipping)}
            />
          )}
          {allAdditionalFees.map((af, idx) => (
            <SummaryLine
              key={`af-${idx}`}
              label={af.name}
              value={money(af.amount)}
            />
          ))}
          {totalDiscount > 0 && (
            <SummaryLine label="Discount" value={`- ${money(totalDiscount)}`} />
          )}
          <SummaryLine label="Total Order Value" value={money(totalBill)} strong />
        </>
      ) : (
        <SummaryLine label="Total Order Value" value={money(totalBill)} strong />
      )}
      {depositUsed > 0 && (
        <SummaryLine
          label="Deposit Deduction (Potongan Deposit)"
          value={`- ${money(depositUsed)}`}
        />
      )}
    </>
  );

  return (
    <div
      className={
        'mt-3.5 grid gap-4 lg:grid-cols-[1fr_320px] print:grid-cols-[1fr_275px] print:gap-3 items-start'
      }
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <div className="space-y-2.5">
        {activeDisplayMode !== 'PAID' && outstandingAmount > 0 ? (
          <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3 text-xs">
            <p className="text-[10px] font-extrabold uppercase text-brand-500 tracking-wider">
              Payment Transfer Account
            </p>
            <p className="text-sm font-black text-brand-950 mt-0.5">
              {invoiceSettings.bankName || 'BCA / Bank Transfer'} •{' '}
              {invoiceSettings.accountNumber || '1234567890'}
            </p>
            <p className="text-[11px] font-bold text-brand-700">
              a.n. {invoiceSettings.accountHolder || 'WORTHTOBUY'}
            </p>
            <p className="text-[10px] text-brand-500 mt-1 leading-tight">
              * Please include Invoice No. <strong>{invoice.invoiceNumber || invoice.invoice_number}</strong> in notes.
            </p>
          </div>
        ) : activeDisplayMode === 'PAID' ? (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3 text-xs">
            <p className="text-[10px] font-extrabold uppercase text-emerald-700 tracking-wider">
              Payment Status
            </p>
            <p className="text-sm font-black text-emerald-950 mt-0.5 flex items-center gap-1.5">
              <span>✓</span> Payment Received in Full (Lunas)
            </p>
            <p className="text-[10px] text-emerald-800 mt-0.5">
              This document serves as an official payment receipt.
            </p>
          </div>
        ) : null}

        <div
          className={
            'rounded-xl bg-brand-50/50 p-2.5 text-[11px] leading-relaxed text-brand-700 ' +
            'border border-brand-100'
          }
        >
          <p className="font-bold text-brand-900 mb-0.5">Notes & Terms:</p>
          <p>
            {invoice.notes ||
              invoiceSettings.footer ||
              'Thank you for trusting your shopping to WORTHTOBUY!'}
          </p>
        </div>
      </div>

      <div
        className={
          'rounded-xl border-2 border-brand-900 bg-brand-50/70 p-3.5 ' +
          'text-brand-950 shadow-sm'
        }
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
      >
        {activeDisplayMode === 'DP' ? (
          <>
            {renderBreakdown()}
            {depositUsed > 0 && (
              <SummaryLine
                label="Net Bill (Tagihan Bersih)"
                value={money(Math.max(0, totalBill - depositUsed))}
                strong
              />
            )}
            <div className="my-1.5 rounded-lg bg-amber-100/90 border border-amber-300 p-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-950">
                  Down Payment Bill (Tagihan DP {invoice.dpPercent || invoice.dp_percent || 50}%):
                </span>
                <span className="text-base font-black text-amber-950">
                  {money(dpAmount)}
                </span>
              </div>
            </div>
            <SummaryLine
              label="Balance at Settlement (Sisa Pelunasan)"
              value={money(Math.max(0, totalBill - dpAmount - depositUsed))}
            />
          </>
        ) : activeDisplayMode === 'SETTLEMENT' ? (
          <>
            {renderBreakdown()}
            {renderPaidSummary(isDpScheme ? 'Already Paid (DP)' : 'Already Paid', true)}
            <div className="my-1.5 rounded-lg bg-cherry-100/90 border border-cherry-300 p-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-cherry-950">
                  Settlement Balance Due (Sisa Pelunasan):
                </span>
                <span className="text-base font-black text-cherry-950">
                  {money(outstandingAmount)}
                </span>
              </div>
            </div>
          </>
        ) : activeDisplayMode === 'PAID' ? (
          <>
            {renderBreakdown()}
            {renderPaidSummary('Total Paid')}
            <div className="my-1.5 rounded-lg bg-emerald-100/90 border border-emerald-300 p-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-emerald-950">
                  Remaining Balance:
                </span>
                <span className="text-base font-black text-emerald-950">
                  Rp 0 (PAID IN FULL)
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            {renderBreakdown()}
            {depositUsed > 0 && (
              <SummaryLine
                label="Net Bill (Tagihan Bersih)"
                value={money(Math.max(0, totalBill - depositUsed))}
                strong
              />
            )}
            {renderPaidSummary('Total Paid')}
            <SummaryLine
              label="Outstanding Balance (Sisa Tagihan)"
              value={money(outstandingAmount)}
              strong
            />
          </>
        )}
      </div>
    </div>
  );
}
