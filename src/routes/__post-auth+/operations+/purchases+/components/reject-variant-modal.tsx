import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowRightLeft, Check, AlertTriangle } from 'lucide-react';
import type { PurchaseItem, ItemChecklistState, BulkSortingLine } from '../types';

interface RejectVariantModalProps {
  open: boolean;
  item: PurchaseItem | null;
  state: ItemChecklistState | null;
  allItems?: PurchaseItem[];
  allItemsState?: Record<number, ItemChecklistState>;
  sortingLines?: BulkSortingLine[];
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
  onClose,
  onConfirmDirectReject,
  onConfirmChangeVariant,
}: RejectVariantModalProps) {
  const [mode, setMode] = useState<'ASK' | 'CHANGE_VARIANT'>('ASK');
  const [variantInput, setVariantInput] = useState('');
  const [sizeInput, setSizeInput] = useState('');
  const [customVariant, setCustomVariant] = useState('');
  const [customSize, setCustomSize] = useState('');
  const [unitPriceInput, setUnitPriceInput] = useState<number | undefined>(undefined);

  const currentVariant = state?.variation ?? item?.variation ?? '';
  const currentSize = state?.size ?? item?.size ?? '';

  useEffect(() => {
    if (open && item) {
      setMode('ASK');
      setVariantInput(state?.variation ?? item.variation ?? '');
      setSizeInput(state?.size ?? item.size ?? '');
      setCustomVariant('');
      setCustomSize('');
      setUnitPriceInput(state?.actual_unit_price);
    }
  }, [open, item, state]);

  // Variants and sizes from the Products menu (plus current item value if not in list)
  const productVariantChoices = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    const push = (val?: string | null) => {
      const trimmed = String(val || '').trim();
      if (!trimmed) return;
      const lower = trimmed.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(trimmed);
      }
    };
    (item?.product_variants || []).forEach(push);
    push(currentVariant);
    return list;
  }, [item?.product_variants, currentVariant]);

  const productSizeChoices = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    const push = (val?: string | null) => {
      const trimmed = String(val || '').trim();
      if (!trimmed) return;
      const lower = trimmed.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push(trimmed);
      }
    };
    (item?.product_sizes || []).forEach(push);
    push(currentSize);
    return list;
  }, [item?.product_sizes, currentSize]);

  if (!open || !item) return null;

  const resolvedVariant =
    variantInput === '__CUSTOM__' ? customVariant.trim() : variantInput.trim();
  const resolvedSize =
    sizeInput === '__CUSTOM__' ? customSize.trim() : sizeInput.trim();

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
                    Pilih <strong>Ubah Variant / Size</strong> jika customer bersedia mengganti ke variant/size lain (item akan disimpan sebagai <strong>Sorted / Didapat</strong>), atau pilih <strong>Tidak (Langsung Reject)</strong> jika item benar-benar tidak dapat.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('CHANGE_VARIANT')}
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
                    Tandai item sebagai Tidak Dapat
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Variant & Size Selection following Products Menu */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-brand-800">
                    Update Variant{' '}
                    <span className="text-slate-400 font-normal">
                      (Sebelumnya: {currentVariant || '-'})
                    </span>
                  </label>
                  {productVariantChoices.length > 0 ? (
                    <>
                      <select
                        value={variantInput}
                        onChange={(e) => setVariantInput(e.target.value)}
                        className="input w-full text-sm font-semibold bg-white"
                      >
                        <option value="">- Default / Tanpa Variant -</option>
                        {productVariantChoices.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                        <option value="__CUSTOM__">+ Ketik Variant Lain...</option>
                      </select>
                      {variantInput === '__CUSTOM__' && (
                        <input
                          type="text"
                          value={customVariant}
                          onChange={(e) => setCustomVariant(e.target.value)}
                          placeholder="Masukkan variant baru..."
                          className="input w-full text-sm bg-white mt-1.5"
                          autoFocus
                        />
                      )}
                    </>
                  ) : (
                    <input
                      type="text"
                      value={variantInput}
                      onChange={(e) => setVariantInput(e.target.value)}
                      placeholder="Masukkan variant..."
                      className="input w-full text-sm bg-white"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-brand-800">
                    Update Size{' '}
                    <span className="text-slate-400 font-normal">
                      (Sebelumnya: {currentSize || '-'})
                    </span>
                  </label>
                  {productSizeChoices.length > 0 ? (
                    <>
                      <select
                        value={sizeInput}
                        onChange={(e) => setSizeInput(e.target.value)}
                        className="input w-full text-sm font-semibold bg-white"
                      >
                        <option value="">- Tanpa Size -</option>
                        {productSizeChoices.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                        <option value="__CUSTOM__">+ Ketik Size Lain...</option>
                      </select>
                      {sizeInput === '__CUSTOM__' && (
                        <input
                          type="text"
                          value={customSize}
                          onChange={(e) => setCustomSize(e.target.value)}
                          placeholder="Masukkan size baru..."
                          className="input w-full text-sm bg-white mt-1.5"
                          autoFocus
                        />
                      )}
                    </>
                  ) : (
                    <input
                      type="text"
                      value={sizeInput}
                      onChange={(e) => setSizeInput(e.target.value)}
                      placeholder="Masukkan size..."
                      className="input w-full text-sm bg-white"
                    />
                  )}
                </div>
              </div>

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
                    onClick={() => {
                      onConfirmChangeVariant(
                        item.id,
                        resolvedVariant || null,
                        resolvedSize || null,
                        unitPriceInput
                      );
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer"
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
