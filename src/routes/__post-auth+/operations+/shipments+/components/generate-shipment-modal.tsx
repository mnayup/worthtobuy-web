import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Search,
  PackagePlus,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { api, errorMessage } from '~/lib/api';
import { date, money } from '~/lib/format';

interface EligibleOrder {
  id: number;
  order_number: string;
  order_date: string;
  status: string;
  total_bill: number | string;
  paid_amount: number | string;
  outstanding_amount: number | string;
  is_fully_paid: boolean;
  customer_id: number;
  customer?: {
    id: number;
    full_name?: string;
    whatsapp?: string;
    whatsapp_group?: { name?: string } | null;
  };
  period?: {
    id: number;
    name?: string;
    code?: string;
  } | null;
  items?: Array<{
    id: number;
    quantity: number;
    manual_product_name?: string | null;
    product?: { name?: string } | null;
    fulfillment_status?: string;
  }>;
}

interface GenerateShipmentModalProps {
  open: boolean;
  onClose: () => void;
  onGenerated: () => void;
}

export function GenerateShipmentModal({
  open,
  onClose,
  onGenerated,
}: GenerateShipmentModalProps) {
  const [orders, setOrders] = useState<EligibleOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [error, setError] = useState('');

  const loadEligibleOrders = async (query = '') => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/shipments/eligible-orders', {
        params: query.trim() ? { search: query.trim() } : undefined,
      });
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setSearch('');
      setSelectedIds([]);
      setError('');
      loadEligibleOrders('');
    }
  }, [open]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const hay = [
        o.order_number,
        o.customer?.full_name,
        o.customer?.whatsapp_group?.name,
        o.period?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, search]);

  const activeCustomer = useMemo(() => {
    if (selectedIds.length === 0) return null;
    const first = orders.find((o) => selectedIds.includes(o.id));
    if (!first) return null;
    return {
      id: first.customer_id,
      name: first.customer?.full_name || 'Customer',
    };
  }, [orders, selectedIds]);

  const selectableFilteredOrders = useMemo(() => {
    if (activeCustomer) {
      return filteredOrders.filter((o) => o.customer_id === activeCustomer.id);
    }
    const distinct = new Set(filteredOrders.map((o) => o.customer_id));
    return distinct.size === 1 ? filteredOrders : [];
  }, [filteredOrders, activeCustomer]);

  const allFilteredSelected =
    selectableFilteredOrders.length > 0 &&
    selectableFilteredOrders.every((o) => selectedIds.includes(o.id));

  const toggleSelectAll = () => {
    if (selectableFilteredOrders.length === 0) return;
    if (allFilteredSelected) {
      const set = new Set(selectableFilteredOrders.map((o) => o.id));
      setSelectedIds((prev) => prev.filter((id) => !set.has(id)));
    } else {
      const next = new Set(selectedIds);
      selectableFilteredOrders.forEach((o) => next.add(o.id));
      setSelectedIds(Array.from(next));
    }
  };

  const toggleOrder = (ord: EligibleOrder) => {
    if (activeCustomer && ord.customer_id !== activeCustomer.id) return;
    setSelectedIds((prev) =>
      prev.includes(ord.id)
        ? prev.filter((id) => id !== ord.id)
        : [...prev, ord.id]
    );
  };

  const handleGenerate = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post('/shipments/generate', { orderIds: selectedIds });
      onGenerated();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-brand-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <PackagePlus size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-brand-900">
                Generate Shipment Manual dari Order
              </h3>
              <p className="text-xs text-brand-500 mt-0.5">
                Pilih satu atau beberapa order yang belum memiliki shipment (termasuk bekas shipment yang dihapus). Order milik customer yang sama otomatis digabung ke 1 shipment.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-brand-400 hover:bg-brand-100/70 hover:text-brand-700 transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search & Info Bar */}
        <div className="px-6 py-3.5 border-b border-brand-100 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Order Number, Customer, WA Group, atau Event..."
              className="input w-full pl-9 text-xs py-2"
            />
          </div>
          <div className="text-xs text-brand-600 font-semibold">
            {filteredOrders.length} order tersedia tanpa shipment
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Table Body */}
        <div className="p-6 overflow-y-auto flex-1 scrollbar-thin">
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-brand-600">
                  <tr>
                    <th className="py-3 px-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                        disabled={selectableFilteredOrders.length === 0}
                        title={
                          selectableFilteredOrders.length === 0
                            ? 'Pilih 1 order terlebih dahulu atau filter ke 1 customer untuk Select All'
                            : 'Select all orders for this customer'
                        }
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </th>
                    <th className="py-3 px-4">Order &amp; Event</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Items</th>
                    <th className="py-3 px-4 text-right">Total Bill</th>
                    <th className="py-3 px-4 text-center">Payment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-brand-500">
                        <div className="inline-flex items-center gap-2 font-semibold">
                          <Loader2 size={16} className="animate-spin text-indigo-600" />
                          Memuat daftar order...
                        </div>
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                        Tidak ada order tanpa shipment yang siap dibuatkan pengiriman.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((ord) => {
                      const isChecked = selectedIds.includes(ord.id);
                      const isDisabledCustomer = Boolean(
                        activeCustomer && ord.customer_id !== activeCustomer.id
                      );
                      const items = ord.items || [];
                      const totalQty = items.reduce(
                        (sum, it) => sum + Number(it.quantity || 1),
                        0
                      );
                      const firstProd =
                        items[0]?.product?.name ||
                        items[0]?.manual_product_name ||
                        'Item';
                      const itemsSummary =
                        items.length > 1
                          ? `${firstProd} + ${items.length - 1} lainnya`
                          : firstProd;

                      return (
                        <tr
                          key={ord.id}
                          onClick={() => {
                            if (!isDisabledCustomer) toggleOrder(ord);
                          }}
                          title={
                            isDisabledCustomer
                              ? `Hanya dapat memilih order dari customer yang sama (${activeCustomer?.name})`
                              : undefined
                          }
                          className={`transition ${
                            isDisabledCustomer
                              ? 'opacity-45 bg-slate-50/70 cursor-not-allowed'
                              : isChecked
                                ? 'bg-indigo-50/70 hover:bg-indigo-50 cursor-pointer'
                                : 'hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <td
                            className="py-3 px-4 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isDisabledCustomer}
                              onChange={() => toggleOrder(ord)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-brand-900">
                              {ord.order_number}
                            </div>
                            <div className="text-[11px] text-brand-500">
                              {ord.period?.name || 'General'} • {date(ord.order_date)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-brand-900">
                              {ord.customer?.full_name || '-'}
                            </div>
                            {ord.customer?.whatsapp_group?.name && (
                              <div className="text-[11px] text-brand-500">
                                WA: {ord.customer.whatsapp_group.name}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-brand-800 max-w-[200px] truncate">
                              {itemsSummary}
                            </div>
                            <div className="text-[11px] text-brand-500">
                              {totalQty} pcs ({items.length} baris)
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-brand-900 whitespace-nowrap">
                            {money(Number(ord.total_bill || 0))}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {ord.is_fully_paid ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 whitespace-nowrap">
                                <CheckCircle2 size={12} />
                                Full Payment Verified
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
                                <AlertCircle size={12} />
                                Verify Payment Needed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-brand-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-brand-600 font-medium">
            {selectedIds.length > 0 ? (
              <span>
                <strong>{selectedIds.length}</strong> order dipilih (Customer:{' '}
                <strong>{activeCustomer?.name}</strong>) → akan digabung menjadi{' '}
                <strong>1 shipment</strong>
              </span>
            ) : (
              <span>Pilih 1 atau beberapa order dari customer yang sama untuk digabung menjadi 1 shipment</span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-secondary text-xs py-2 px-4 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0 || submitting}
              onClick={handleGenerate}
              className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Membuat Shipment...</span>
                </>
              ) : (
                <>
                  <PackagePlus size={14} />
                  <span>Generate Shipment ({selectedIds.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
