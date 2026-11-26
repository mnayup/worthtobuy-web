import React, { useMemo, useState, useEffect } from 'react';
import {
  Layers,
  X,
  Filter,
  Download,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import { exportToExcel } from '~/lib/excel';
import { api } from '~/lib/api';
import type { Purchase, PurchaseItem, BulkSortingLine, ItemChecklistState } from '../types';
import { buildInitialSortingLines } from '../helpers/purchase-modal.helper';

interface PurchaseSummaryModalProps {
  open: boolean;
  purchase: Purchase | null;
  items?: PurchaseItem[];
  itemsState?: Record<number, ItemChecklistState>;
  onClose: () => void;
}

export function PurchaseSummaryModal({
  open,
  purchase,
  items,
  itemsState,
  onClose,
}: PurchaseSummaryModalProps) {
  const [selectedProductFilter, setSelectedProductFilter] = useState<string>('ALL');
  const [fetchedItems, setFetchedItems] = useState<PurchaseItem[] | null>(null);

  useEffect(() => {
    if (!open || !purchase) return;
    setSelectedProductFilter('ALL');

    // If live items + itemsState are passed from Checklist detail page, use them directly
    if (items && itemsState) {
      setFetchedItems(null);
      return;
    }

    setFetchedItems(purchase.items || []);
    api
      .get(`/purchases/${purchase.id}`)
      .then((res) => {
        if (res.data?.items) {
          setFetchedItems(res.data.items);
        }
      })
      .catch(() => {});
  }, [open, purchase, items, itemsState]);

  const activeItems = useMemo(() => {
    if (items && itemsState) return items;
    return fetchedItems ?? purchase?.items ?? [];
  }, [items, itemsState, fetchedItems, purchase]);

  // Real Got Qty is dynamically computed from Consolidated Event Purchase Checklist & Customer Allocation
  const sortingLines: BulkSortingLine[] = useMemo(() => {
    return buildInitialSortingLines(activeItems, itemsState);
  }, [activeItems, itemsState]);

  // Unique product options for the filter dropdown
  const productOptions = useMemo(() => {
    const prodMap = new Map<string, { id: number | null; name: string }>();
    for (const it of activeItems) {
      const pId = it.product_id || null;
      const pName = (it.product_name || 'Unnamed Product').trim();
      const pKey = String(pId || pName);
      if (!prodMap.has(pKey)) {
        prodMap.set(pKey, {
          id: pId,
          name: pName,
        });
      }
    }
    return Array.from(prodMap.values());
  }, [activeItems]);

  // Filtered rows based on selected product
  const displayedLines = useMemo(() => {
    if (selectedProductFilter === 'ALL') return sortingLines;
    return sortingLines.filter(
      (r) => String(r.productId || r.productName) === selectedProductFilter
    );
  }, [sortingLines, selectedProductFilter]);

  const totalPlannedQty = useMemo(() => {
    return displayedLines.reduce((sum, r) => sum + Number(r.plannedQty || 0), 0);
  }, [displayedLines]);

  const totalActualQty = useMemo(() => {
    return displayedLines.reduce((sum, r) => sum + Number(r.actualQty || 0), 0);
  }, [displayedLines]);

  // Export to Excel strictly matching Product, Variant, Size, Planned Qty, Real Got Qty
  const handleExportExcel = () => {
    if (!purchase || displayedLines.length === 0) return;

    const purchaseNum = purchase.purchase_number || purchase.purchaseNumber || 'purchase';
    const filename = `purchase-sorting-${purchaseNum}-${new Date().toISOString().slice(0, 10)}`;

    const headers = ['Product', 'Variant', 'Size', 'Plan Qty', 'Real Got Qty', 'Status / Diff'];
    const rows: (string | number)[][] = displayedLines.map((r) => {
      const diff = Number(r.actualQty || 0) - Number(r.plannedQty || 0);
      const statusText = r.isAdditional
        ? `+${r.actualQty} Extra`
        : diff > 0
          ? `+${diff} Surplus`
          : diff === 0 && r.plannedQty > 0
            ? 'Exact Match'
            : `Shortage (${diff} pcs)`;
      return [
        r.productName,
        r.variant,
        r.size,
        r.plannedQty,
        r.actualQty,
        statusText,
      ];
    });

    const totalDiff = totalActualQty - totalPlannedQty;
    const totalStatusText =
      totalActualQty >= totalPlannedQty
        ? `Covered (+${totalDiff} surplus)`
        : `Shortage (${totalDiff} pcs)`;
    rows.push(['Total', '', '', totalPlannedQty, totalActualQty, totalStatusText]);

    const totalRowIndex = rows.length - 1;

    exportToExcel(filename, 'Sorting Summary', headers, rows, {
      getCellStyle: (rowIndex, colIndex) => {
        if (rowIndex === totalRowIndex) {
          if (colIndex === 5) {
            const isCovered = totalActualQty >= totalPlannedQty;
            return {
              fill: { fgColor: { rgb: isCovered ? 'D1FAE5' : 'FFE4E6' } },
              font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: isCovered ? '065F46' : '9F1239' } },
              alignment: { vertical: 'center', horizontal: 'center' },
            };
          }
          return {
            fill: { fgColor: { rgb: 'F1F5F9' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } },
          };
        }

        if (colIndex === 5) {
          const line = displayedLines[rowIndex];
          if (!line) return undefined;
          const diff = Number(line.actualQty || 0) - Number(line.plannedQty || 0);
          if (line.isAdditional) {
            return {
              fill: { fgColor: { rgb: 'E0E7FF' } },
              font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '3730A3' } },
              alignment: { vertical: 'center', horizontal: 'center' },
            };
          }
          if (diff >= 0 && line.plannedQty > 0) {
            return {
              fill: { fgColor: { rgb: 'D1FAE5' } },
              font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '065F46' } },
              alignment: { vertical: 'center', horizontal: 'center' },
            };
          }
          return {
            fill: { fgColor: { rgb: 'FFE4E6' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '9F1239' } },
            alignment: { vertical: 'center', horizontal: 'center' },
          };
        }

        return undefined;
      },
    });
  };

  if (!open || !purchase) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-950/40 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-brand-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-brand-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shadow-2xs">
              <Layers size={20} className="text-indigo-600" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-black text-brand-900 text-lg leading-tight">
                  Purchase Sorting & Summary List
                </h3>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-brand-100 text-brand-700">
                  {purchase.purchase_number || purchase.purchaseNumber}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
                  View Only
                </span>
              </div>
              <p className="text-xs text-brand-400 mt-0.5">
                Rekap Plan Qty vs Real Got Qty otomatis dihitung dari status Bought, Reject, dan Cancel pada Consolidated Event Purchase Checklist.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-brand-400 hover:text-brand-700 hover:bg-brand-100/70 rounded-xl transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Filter & Export Toolbar */}
        <div className="px-6 py-3.5 border-b border-brand-100 bg-brand-50/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <Filter size={15} className="text-brand-500 shrink-0" />
            <span className="text-xs font-bold text-brand-700 shrink-0">Filter Product:</span>
            <select
              value={selectedProductFilter}
              onChange={(e) => setSelectedProductFilter(e.target.value)}
              className="text-xs font-semibold bg-white border border-brand-200 rounded-xl px-3 py-1.5 text-brand-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 flex-1 max-w-sm shadow-2xs cursor-pointer"
            >
              <option value="ALL">All Products ({productOptions.length})</option>
              {productOptions.map((opt) => (
                <option key={String(opt.id || opt.name)} value={String(opt.id || opt.name)}>
                  {opt.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-2.5 py-1.5 rounded-xl bg-slate-100 text-brand-700 border border-brand-200/80">
              Plan: <strong className="font-black text-brand-900">{totalPlannedQty}</strong> pcs
            </span>
            <span className="text-xs font-bold px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200/80">
              Real Got: <strong className="font-black text-indigo-900">{totalActualQty}</strong> pcs
            </span>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
              title="Export to Excel (.xlsx)"
            >
              <Download size={14} />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Content Body: View-Only Comparison Table */}
        <div className="p-6 overflow-y-auto flex-1 scrollbar-thin">
          <div className="rounded-2xl border border-brand-200/80 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 text-brand-600 font-bold border-b border-brand-100 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Variant</th>
                    <th className="py-3 px-4">Size</th>
                    <th className="py-3 px-4 text-center">Plan Qty</th>
                    <th className="py-3 px-4 text-center">Real Got Qty</th>
                    <th className="py-3 px-4 text-center">Status / Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100/60 font-medium text-brand-800">
                  {displayedLines.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-brand-400">
                        No items found matching the selected filter.
                      </td>
                    </tr>
                  ) : (
                    displayedLines.map((row) => {
                      const diff = Number(row.actualQty || 0) - Number(row.plannedQty || 0);
                      const isComplete =
                        Number(row.actualQty || 0) >= Number(row.plannedQty || 0) &&
                        row.plannedQty > 0;
                      const isShortage = Number(row.actualQty || 0) < Number(row.plannedQty || 0);

                      return (
                        <tr
                          key={row.key}
                          className={
                            'hover:bg-brand-50/40 transition ' +
                            (row.isAdditional ? 'bg-amber-50/20' : '')
                          }
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-brand-900">{row.productName}</span>
                              {row.isAdditional && (
                                <span className="rounded-md bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">
                                  Variant Changed
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-brand-800">{row.variant}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-brand-800">{row.size}</span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-mono font-bold text-brand-700">
                              {row.plannedQty}{' '}
                              <span className="text-[10px] font-normal text-brand-400">pcs</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-black text-sm text-indigo-900">
                              {row.actualQty}{' '}
                              <span className="text-[11px] font-semibold text-brand-400">pcs</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {row.isAdditional ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px]">
                                +{row.actualQty} Extra
                              </span>
                            ) : isComplete ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                                <CheckCircle size={12} />
                                {diff > 0 ? `+${diff} Surplus` : 'Exact Match'}
                              </span>
                            ) : isShortage ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 font-bold text-[11px]">
                                <AlertTriangle size={12} />
                                Shortage ({diff} pcs)
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {displayedLines.length > 0 && (
                  <tfoot className="bg-slate-50/80 border-t border-brand-200 font-bold text-xs">
                    <tr>
                      <td colSpan={3} className="py-3 px-4 text-brand-700 font-bold text-right">
                        Total
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-black text-sm text-brand-800">
                          {totalPlannedQty}{' '}
                          <span className="text-[11px] font-semibold text-brand-400">pcs</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-black text-sm text-indigo-700">
                          {totalActualQty}{' '}
                          <span className="text-[11px] font-semibold text-indigo-500">pcs</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={
                            'font-black text-xs ' +
                            (totalActualQty >= totalPlannedQty ? 'text-emerald-700' : 'text-rose-700')
                          }
                        >
                          {totalActualQty >= totalPlannedQty
                            ? `✓ Covered (+${totalActualQty - totalPlannedQty} surplus)`
                            : `⚠ Shortage (${totalActualQty - totalPlannedQty} pcs)`}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-brand-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <span className="text-xs text-brand-500 font-medium">
            Plan: {totalPlannedQty} pcs | Real Got: {totalActualQty} pcs across {displayedLines.length} item line(s)
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
