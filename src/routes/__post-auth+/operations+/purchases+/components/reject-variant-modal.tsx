import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowRightLeft, Check, AlertTriangle, Sparkles } from 'lucide-react';
import { money } from '~/lib/format';
import type { PurchaseItem, ItemChecklistState, BulkSortingLine } from '../types';

interface RejectVariantModalProps {
  open: boolean;
  item: PurchaseItem | null;
  state: ItemChecklistState | null;
  allItems: PurchaseItem[];
  allItemsState: Record<number, ItemChecklistState>;
  sortingLines: BulkSortingLine[];
  onClose: () => void;
  onConfirmDirectReject: (itemId: number) => void;
  onConfirmChangeVariant: (
    itemId: number,
    newVariant: string | null,
    newSize: string | null,
    newUnitPrice?: number
  ) => void;
}

export function RejectVariantModal({
  open,
  item,
  state,
  allItems,
  allItemsState,
  sortingLines,
  onClose,
  onConfirmDirectReject,
  onConfirmChangeVariant,
}: RejectVariantModalProps) {
  const [mode, setMode] = useState<'ASK' | 'CHANGE_VARIANT'>('ASK');
  const [variantInput, setVariantInput] = useState('');
  const [sizeInput, setSizeInput] = useState('');
  const [unitPriceInput, setUnitPriceInput] = useState<number | undefined>(undefined);

  const currentVariant = state?.variation ?? item?.variation ?? '';
  const currentSize = state?.size ?? item?.size ?? '';

  useEffect(() => {
    if (open && item) {
      setMode('ASK');
      setVariantInput(state?.variation ?? item.variation ?? '');
      setSizeInput(state?.size ?? item.size ?? '');
      setUnitPriceInput(state?.actual_unit_price);
    }
  }, [open, item, state]);

  // Calculate remaining available sorted stock for this product so user can pick strictly from Purchase Sorting & Summary List
  const availableSortedOptions = useMemo(() => {
    if (!item || !sortingLines || sortingLines.length === 0) return [];
    const targetProd = (item.product_name || 'Unnamed Product').trim().toLowerCase();

    const poolMap = new Map<
      string,
      { variant: string; size: string; remaining: number; totalGot: number; unitPrice: number }
    >();

    for (const line of sortingLines) {
      const lineProd = (line.productName || 'Unnamed Product').trim().toLowerCase();
      if (lineProd !== targetProd) continue;
      const actual = Math.max(0, Number(line.actualQty || 0));
      if (actual <= 0) continue;

      const v = (line.variant || 'Default').trim();
      const s = (line.size || '-').trim();
      const key = `${v.toLowerCase()}__${s.toLowerCase()}`;
      const existing = poolMap.get(key);
      if (existing) {
        existing.remaining += actual;
        existing.totalGot += actual;
        if (line.unitPrice > 0) existing.unitPrice = line.unitPrice;
      } else {
        poolMap.set(key, {
          variant: v,
          size: s,
          remaining: actual,
          totalGot: actual,
          unitPrice: line.unitPrice,
        });
      }
    }

    // Deduct quantities already marked BOUGHT by other rows of the same product
    for (const other of allItems) {
      if (other.id === item.id) continue;
      const otherProd = (other.product_name || 'Unnamed Product').trim().toLowerCase();
      if (otherProd !== targetProd) continue;

      const otherSt = allItemsState[other.id];
      const otherDecision =
        otherSt?.decision ||
        (otherSt?.status === 'PURCHASED' || other.status === 'PURCHASED'
          ? 'BOUGHT'
          : 'IDLE');
      if (otherDecision !== 'BOUGHT') continue;

      const usedQty = Math.max(0, Number(otherSt?.allocated_qty ?? other.quantity ?? 0));
      if (usedQty <= 0) continue;

      const ov = (
        otherSt?.variation?.trim() ||
        other.variation?.trim() ||
        other.color?.trim() ||
        'Default'
      ).toLowerCase();
      const os = (otherSt?.size?.trim() || other.size?.trim() || '-').toLowerCase();
      const key = `${ov}__${os}`;
      const pool = poolMap.get(key);
      if (pool) {
        pool.remaining = Math.max(0, pool.remaining - usedQty);
      }
    }

    return Array.from(poolMap.values()).filter((p) => p.remaining > 0);
  }, [item, sortingLines, allItems, allItemsState]);

  const productVariantChoices = useMemo(() => {
    const set = new Set<string>();
    availableSortedOptions.forEach((o) => {
      if (o.variant) set.add(o.variant === 'Default' ? '' : o.variant);
    });
    return Array.from(set);
  }, [availableSortedOptions]);

  const productSizeChoices = useMemo(() => {
    const set = new Set<string>();
    const activeV = variantInput.trim().toLowerCase();
    availableSortedOptions.forEach((o) => {
      const optV = (o.variant === 'Default' ? '' : o.variant).trim().toLowerCase();
      if (!activeV || optV === activeV) {
        set.add(o.size === '-' ? '' : o.size);
      }
    });
    return Array.from(set);
  }, [availableSortedOptions, variantInput]);

  const selectedSortingPool = useMemo(() => {
    const activeV = (variantInput.trim() || 'Default').toLowerCase();
    const activeS = (sizeInput.trim() || '-').toLowerCase();
    return (
      availableSortedOptions.find(
        (o) => o.variant.toLowerCase() === activeV && o.size.toLowerCase() === activeS
      ) || null
    );
  }, [availableSortedOptions, variantInput, sizeInput]);

  if (!open || !item) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-brand-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4 bg-slate-50/60">
          <div>
            <h3 className="text-sm font-black text-brand-900">
              Konfirmasi Tidak Dapat — Ubah Variant atau Reject?
            </h3>
            <p className="text-xs text-brand-500 mt-0.5">
              {item.customer_name || 'Customer'} • {item.order_number || ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-brand-400 hover:bg-brand-50 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
        {/* Current Item Summary */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-500">
                {item.brand_name || 'Brand'}
              </span>
              <h4 className="text-sm font-black text-brand-900">
                {item.product_name || 'Item'}
              </h4>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 font-semibold text-slate-700">
                  Current Variant: <strong>{currentVariant || '-'}</strong>
                </span>
                <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 font-semibold text-slate-700">
                  Current Size: <strong>{currentSize || '-'}</strong>
                </span>
                <span className="rounded-lg bg-brand-100 px-2 py-0.5 font-bold text-brand-800">
                  Qty: {item.quantity} pcs
                </span>
              </div>
            </div>
          </div>
        </div>

        {mode === 'ASK' ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-900">
              <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-sm text-amber-950">
                  Ubah Variant / Size atau Tidak?
                </p>
                <p className="text-amber-800 leading-relaxed">
                  Pilih <strong>Ubah Variant / Size</strong> jika customer bersedia mengganti ke variant/size lain (item akan disimpan sebagai <strong>Sorted / Didapat</strong>), atau pilih <strong>Tidak (Langsung Reject)</strong> jika item benar-benar tidak dapat / cancel.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode('CHANGE_VARIANT');
                  if (availableSortedOptions.length > 0 && !selectedSortingPool) {
                    const first = availableSortedOptions[0];
                    setVariantInput(first.variant === 'Default' ? '' : first.variant);
                    setSizeInput(first.size === '-' ? '' : first.size);
                    if (first.unitPrice > 0) setUnitPriceInput(first.unitPrice);
                  }
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-indigo-200 bg-indigo-50/70 p-4 text-indigo-900 hover:bg-indigo-100 hover:border-indigo-400 transition cursor-pointer"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                  <ArrowRightLeft size={18} />
                </div>
                <span className="text-sm font-black">Ya, Ubah Variant / Size</span>
                <span className="text-[11px] text-indigo-700 text-center">
                  Update variant & size lalu tandai Didapat (Sorted)
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onConfirmDirectReject(item.id);
                  onClose();
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-rose-200 bg-rose-50/70 p-4 text-rose-900 hover:bg-rose-100 hover:border-rose-400 transition cursor-pointer"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
                  <X size={18} />
                </div>
                <span className="text-sm font-black">Tidak, Langsung Reject</span>
                <span className="text-[11px] text-rose-700 text-center">
                  Tandai item sebagai Tidak Dapat / Cancel
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Available Sorted Stock Quick-Pick from Purchase Sorting & Summary List */}
            {availableSortedOptions.length > 0 ? (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                  <Sparkles size={14} className="text-indigo-600" />
                  <span>
                    Pilih Variant & Size dari Purchase Sorting & Summary List ({availableSortedOptions.length} kombinasi tersedia):
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableSortedOptions.map((opt, idx) => {
                    const nextV = opt.variant === 'Default' ? '' : opt.variant;
                    const nextS = opt.size === '-' ? '' : opt.size;
                    const isSelected =
                      variantInput.trim().toLowerCase() === nextV.toLowerCase() &&
                      sizeInput.trim().toLowerCase() === nextS.toLowerCase();
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setVariantInput(nextV);
                          setSizeInput(nextS);
                          if (opt.unitPrice > 0) setUnitPriceInput(opt.unitPrice);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                            : 'border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-100'
                        }`}
                      >
                        <span>
                          {opt.variant}
                          {opt.size && opt.size !== '-' ? ` • Size ${opt.size}` : ''}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.2 text-[10px] font-extrabold ${
                            isSelected
                              ? 'bg-indigo-800 text-indigo-100'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          Tersedia {opt.remaining} pcs
                        </span>
                        {opt.unitPrice > 0 && (
                          <span className="text-[10px] opacity-80">
                            ({money(opt.unitPrice)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800 space-y-1">
                <p className="font-bold text-rose-900">
                  Tidak ada sisa stok (Real Got Qty) yang tersedia di Purchase Sorting & Summary List untuk produk ini.
                </p>
                <p>
                  Jika barang pengganti memang dibawa ke gudang, silakan tambahkan terlebih dahulu melalui tombol <strong>Purchase Sorting & Summary List</strong>, atau pilih <strong>Tetap Reject (Tidak Dapat)</strong>.
                </p>
              </div>
            )}

            {/* Variant & Size Selection strictly from Sorting List */}
            {availableSortedOptions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-brand-800">
                    Update Variant <span className="text-slate-400 font-normal">(Sebelumnya: {currentVariant || '-'})</span>
                  </label>
                  <select
                    value={variantInput}
                    onChange={(e) => {
                      const nextV = e.target.value;
                      setVariantInput(nextV);
                      const matchingOpt = availableSortedOptions.find(
                        (o) =>
                          (o.variant === 'Default' ? '' : o.variant).toLowerCase() ===
                          nextV.toLowerCase()
                      );
                      if (matchingOpt) {
                        setSizeInput(matchingOpt.size === '-' ? '' : matchingOpt.size);
                        if (matchingOpt.unitPrice > 0) setUnitPriceInput(matchingOpt.unitPrice);
                      }
                    }}
                    className="input w-full text-sm font-semibold bg-white"
                  >
                    {productVariantChoices.map((v) => (
                      <option key={v || 'DEFAULT'} value={v}>
                        {v || 'Default'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-brand-800">
                    Update Size <span className="text-slate-400 font-normal">(Sebelumnya: {currentSize || '-'})</span>
                  </label>
                  <select
                    value={sizeInput}
                    onChange={(e) => {
                      const nextS = e.target.value;
                      setSizeInput(nextS);
                      const matchingOpt = availableSortedOptions.find(
                        (o) =>
                          (o.variant === 'Default' ? '' : o.variant).toLowerCase() ===
                            variantInput.trim().toLowerCase() &&
                          (o.size === '-' ? '' : o.size).toLowerCase() ===
                            nextS.toLowerCase()
                      );
                      if (matchingOpt && matchingOpt.unitPrice > 0) {
                        setUnitPriceInput(matchingOpt.unitPrice);
                      }
                    }}
                    className="input w-full text-sm font-semibold bg-white"
                  >
                    {productSizeChoices.map((s) => (
                      <option key={s || 'NONE'} value={s}>
                        {s || '-'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMode('ASK')}
                className="btn-secondary text-xs py-2 px-3"
              >
                ← Kembali
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onConfirmDirectReject(item.id);
                    onClose();
                  }}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                >
                  Tetap Reject (Tidak Dapat)
                </button>
                <button
                  type="button"
                  disabled={!selectedSortingPool}
                  onClick={() => {
                    if (!selectedSortingPool) return;
                    onConfirmChangeVariant(
                      item.id,
                      variantInput.trim() || null,
                      sizeInput.trim() || null,
                      unitPriceInput
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Check size={14} strokeWidth={2.5} />
                  <span>Simpan Variant & Tandai Bought</span>
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>,
    document.body
  );
}
