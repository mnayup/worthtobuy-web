import React from 'react';
import type { StageMode } from '../types';
import { InvoiceA4Header } from './InvoiceA4Header';
import { InvoiceA4OrdersTable } from './InvoiceA4OrdersTable';
import { InvoiceA4StageBanner } from './InvoiceA4StageBanner';
import { InvoiceA4FinancialBox } from './InvoiceA4FinancialBox';
import { InvoiceA4PaymentHistory } from './InvoiceA4PaymentHistory';

interface InvoiceA4PaperProps {
  invoice: any;
  settings: any;
  activeDisplayMode: StageMode;
  totalBill: number;
  paidAmount: number;
  outstandingAmount: number;
  dpAmount: number;
  paymentsChronological: any[];
  canEditItems?: boolean;
  isEditingItems?: boolean;
  onToggleEditItems?: () => void;
  deletingItemId?: number | null;
  onDeleteItem?: (itemId: number, itemName?: string) => Promise<void>;
}

export function InvoiceA4Paper({
  invoice,
  settings,
  activeDisplayMode,
  totalBill,
  paidAmount,
  outstandingAmount,
  dpAmount,
  paymentsChronological,
  canEditItems,
  isEditingItems,
  onToggleEditItems,
  deletingItemId,
  onDeleteItem,
}: InvoiceA4PaperProps) {
  const brand = settings.brand || {};
  const invoiceSettings = settings.invoice || {};

  return (
    <article
      className={
        'invoice-paper invoice-paper-a4 mx-auto max-w-[980px] overflow-hidden ' +
        'print:overflow-visible rounded-[1.75rem] border border-brand-200/80 shadow-card'
      }
    >
      <InvoiceA4Header
        invoice={invoice}
        brand={brand}
        invoiceSettings={invoiceSettings}
        activeDisplayMode={activeDisplayMode}
      />

      <div className="p-5 sm:p-6 print:px-4 print:py-3">
        <InvoiceA4StageBanner
          invoice={invoice}
          activeDisplayMode={activeDisplayMode}
          totalBill={totalBill}
          paidAmount={paidAmount}
          outstandingAmount={outstandingAmount}
          dpAmount={dpAmount}
        />

        <InvoiceA4OrdersTable
          orders={invoice.orders || []}
          settings={settings}
          canEdit={canEditItems}
          isEditing={isEditingItems}
          onToggleEdit={onToggleEditItems}
          deletingItemId={deletingItemId}
          onDeleteItem={onDeleteItem}
        />

        <InvoiceA4FinancialBox
          invoice={invoice}
          invoiceSettings={invoiceSettings}
          activeDisplayMode={activeDisplayMode}
          totalBill={totalBill}
          paidAmount={paidAmount}
          outstandingAmount={outstandingAmount}
          dpAmount={dpAmount}
        />

        <InvoiceA4PaymentHistory
          invoiceNumber={invoice.invoice_number || invoice.invoiceNumber}
          paymentsChronological={paymentsChronological}
        />
      </div>
    </article>
  );
}
