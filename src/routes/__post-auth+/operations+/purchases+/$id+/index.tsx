import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Layers,
  Check,
  X,
  Archive,
  Search,
  Save,
  Crown,
  AlertCircle,
  Package,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '~/lib/api';
import { money } from '~/lib/format';
import { StatusBadge } from '~/components/StatusBadge';
import { FileUploadInput } from '~/components/FileUploadInput';
import type { Option } from '~/types';
import type {
  Purchase,
  PurchaseItem,
  BulkSortingLine,
  ItemChecklistState,
  ChecklistRowDisplayStatus,
} from '../types';
import {
  buildInitialItemsState,
  applySortingToCustomerItems,
  getChecklistRowDisplayStatus,
} from '../helpers/purchase-modal.helper';
import { loadUsers } from '../helpers/purchase-options.helper';
import { PurchaseSummaryModal } from '../components/purchase-summary-modal';
import { RejectVariantModal } from '../components/reject-variant-modal';

type TopFilterType =
  | 'ALL'
  | 'AWAITING_DP'
  | 'WAITING_FOR_PURCHASE'
  | 'PURCHASED'
  | 'SORTED'
  | 'TIDAK_DAPAT'
  | 'TITIP_SIMPAN';

export default function PurchaseChecklistDetailRoute() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [itemsState, setItemsState] = useState<Record<number, ItemChecklistState>>({});
  const [sortingLines, setSortingLines] = useState<BulkSortingLine[]>([]);
  const [openSortingModal, setOpenSortingModal] = useState(false);
  const [showMetaPanel, setShowMetaPanel] = useState(false);

  // Filters
  const [activeStatusFilter, setActiveStatusFilter] = useState<TopFilterType>('ALL');
  const [activeItemFilter, setActiveItemFilter] = useState<string>('ALL');
  const [isItemDropdownOpen, setIsItemDropdownOpen] = useState(false);
  const [itemDropdownSearch, setItemDropdownSearch] = useState('');
  const itemDropdownRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        itemDropdownRef.current &&
        !itemDropdownRef.current.contains(event.target as Node)
      ) {
        setIsItemDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reject / Change Variant Modal state
  const [rejectModalItem, setRejectModalItem] = useState<PurchaseItem | null>(null);

  // Inline variant/size editor state (for manual variant edit without rejecting)
  const [editingVariantItemId, setEditingVariantItemId] = useState<number | null>(null);

  // Batch metadata fields
  const [paymentMethod, setPaymentMethod] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [shopperId, setShopperId] = useState<number | string>('');
  const [shopperOptions, setShopperOptions] = useState<Option[]>([]);

  useEffect(() => {
    loadUsers('').then(setShopperOptions).catch(() => { });
  }, []);

  const fetchPurchaseDetail = useCallback(
    async (passedSortingLines?: BulkSortingLine[]) => {
      if (!id) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.get(`/purchases/${id}`);
        const data: Purchase = res.data;
        setPurchase(data);

        const initial = buildInitialItemsState(data.items || []);
        const effectiveSorting =
          passedSortingLines && passedSortingLines.length > 0
            ? passedSortingLines
            : Array.isArray(data.sortingLines) && data.sortingLines.length > 0
              ? data.sortingLines
              : Array.isArray(data.sorting_lines) && data.sorting_lines.length > 0
                ? data.sorting_lines
                : [];

        setSortingLines(effectiveSorting);
        if (effectiveSorting.length > 0) {
          setItemsState(
            applySortingToCustomerItems(data.items || [], effectiveSorting, initial)
          );
        } else {
          setItemsState(initial);
        }

        setPaymentMethod(data.payment_method || data.paymentMethod || '');
        setReceiptUrl(data.receipt_url || data.receiptUrl || '');
        setNotes(data.notes || '');
        const sId = data.shopper_id || data.shopperId || '';
        setShopperId(sId);
      } catch (err: any) {
        setErrorMsg(
          err?.response?.data?.message || 'Gagal memuat detail checklist pembelian.'
        );
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const stateLines = (location.state as any)?.sortingLines;
    fetchPurchaseDetail(stateLines);
  }, [fetchPurchaseDetail, location.state]);

  const items = useMemo(() => purchase?.items || [], [purchase]);
  const hasSortingLines = useMemo(
    () => sortingLines.length > 0 || purchase?.status === 'SORTING',
    [sortingLines, purchase?.status]
  );

  const handleItemStateChange = useCallback(
    (itemId: number, patch: Partial<ItemChecklistState>) => {
      setItemsState((prev) => {
        const current = prev[itemId];
        if (!current) return prev;
        return {
          ...prev,
          [itemId]: { ...current, ...patch },
        };
      });
    },
    []
  );

  // Per-row display status map
  const rowStatusMap = useMemo(() => {
    const map: Record<number, ChecklistRowDisplayStatus> = {};
    for (const it of items) {
      map[it.id] = getChecklistRowDisplayStatus(it, itemsState[it.id], hasSortingLines);
    }
    return map;
  }, [items, itemsState, hasSortingLines]);

  // Top Summary & Filter Card Counts
  const filterCounts = useMemo(() => {
    const stats = {
      ALL: { rows: 0, pcs: 0 },
      AWAITING_DP: { rows: 0, pcs: 0 },
      WAITING_FOR_PURCHASE: { rows: 0, pcs: 0 },
      PURCHASED: { rows: 0, pcs: 0 },
      SORTED: { rows: 0, pcs: 0 },
      TIDAK_DAPAT: { rows: 0, pcs: 0 },
      TITIP_SIMPAN: { rows: 0, pcs: 0 },
    };

    for (const it of items) {
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id] || 'WAITING_FOR_PURCHASE';
      const qty = Number(it.quantity || 1);
      const allocQty =
        disp === 'SORTED' ? Number(st?.allocated_qty ?? qty) : qty;

      stats.ALL.rows += 1;
      stats.ALL.pcs += qty;

      stats[disp].rows += 1;
      stats[disp].pcs += allocQty;

      const isKept = Boolean(st ? st.kept_until : it.kept_until);
      if (isKept) {
        stats.TITIP_SIMPAN.rows += 1;
        stats.TITIP_SIMPAN.pcs += allocQty;
      }
    }

    return stats;
  }, [items, itemsState, rowStatusMap]);

  // Per-item breakdown (Ordered vs Real Got vs Sorted vs Spare Stock)
  const itemBreakdownList = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        productId: number | null;
        productName: string;
        brandName: string;
        orderedPcs: number;
        eligiblePcs: number;
        realGotPcs: number;
        sortedPcs: number;
        rejectedPcs: number;
        spareStockPcs: number;
        rowCount: number;
      }
    >();

    for (const it of items) {
      const pName = (it.product_name || 'Item').trim();
      const key = pName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          productId: it.product_id || null,
          productName: pName,
          brandName: it.brand_name || '-',
          orderedPcs: 0,
          eligiblePcs: 0,
          realGotPcs: 0,
          sortedPcs: 0,
          rejectedPcs: 0,
          spareStockPcs: 0,
          rowCount: 0,
        });
      }
      const entry = map.get(key)!;
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id];
      const qty = Number(it.quantity || 1);

      if (!it.is_manual_purchase) {
        entry.orderedPcs += qty;
        if (it.is_eligible_to_buy) entry.eligiblePcs += qty;
      } else {
        entry.realGotPcs += qty;
      }
      entry.rowCount += 1;

      if (disp === 'SORTED' && !it.is_manual_purchase) {
        entry.sortedPcs += Number(st?.allocated_qty ?? qty);
      } else if (disp === 'TIDAK_DAPAT') {
        entry.rejectedPcs += qty;
      }
    }

    // Add realGotPcs from sortingLines
    if (sortingLines.length > 0) {
      // Reset manual realGotPcs if sortingLines exist for that product
      const seenSortingKeys = new Set<string>();
      for (const l of sortingLines) {
        const pName = (l.productName || 'Item').trim();
        const key = pName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            key,
            productId: l.productId || null,
            productName: pName,
            brandName: l.brandName || '-',
            orderedPcs: 0,
            eligiblePcs: 0,
            realGotPcs: 0,
            sortedPcs: 0,
            rejectedPcs: 0,
            spareStockPcs: 0,
            rowCount: 0,
          });
        }
        const entry = map.get(key)!;
        if (!seenSortingKeys.has(key)) {
          entry.realGotPcs = 0;
          seenSortingKeys.add(key);
        }
        entry.realGotPcs += Math.max(0, Number(l.actualQty || 0));
      }
    }

    // Compute spare stock for each item
    for (const entry of map.values()) {
      // Non-rejected customer demand or sorted qty
      const customerAllocated =
        entry.sortedPcs > 0
          ? entry.sortedPcs
          : Math.max(0, entry.orderedPcs - entry.rejectedPcs);
      entry.spareStockPcs = Math.max(0, entry.realGotPcs - customerAllocated);
    }

    return Array.from(map.values());
  }, [items, itemsState, rowStatusMap, sortingLines]);

  // Overall Financial & Quantity Metrics
  const overallMetrics = useMemo(() => {
    let totalOrderedPcs = 0;
    let totalEligiblePcs = 0;
    let totalSortedPcs = 0;
    let totalRejectedPcs = 0;
    let totalEstimatedCost = 0;
    let totalActualCost = 0;

    for (const it of items) {
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id];
      const qty = Number(it.quantity || 1);
      const unitEst = Number(it.estimated_price || 0) / (qty || 1);
      const unitAct = Number(st?.actual_unit_price ?? Number(it.actual_price || 0) / (qty || 1));

      if (!it.is_manual_purchase) {
        totalOrderedPcs += qty;
        if (it.is_eligible_to_buy) totalEligiblePcs += qty;
      }

      totalEstimatedCost += Number(it.estimated_price || 0);

      if (disp === 'SORTED') {
        const alloc = Number(st?.allocated_qty ?? qty);
        totalSortedPcs += alloc;
        totalActualCost += unitAct * alloc;
      } else if (disp === 'TIDAK_DAPAT') {
        totalRejectedPcs += qty;
      } else {
        totalActualCost += unitAct * qty;
      }
    }

    const totalRealGotPcs =
      sortingLines.length > 0
        ? sortingLines.reduce((sum, l) => sum + Math.max(0, Number(l.actualQty || 0)), 0)
        : totalSortedPcs;

    const totalSpareStockPcs = itemBreakdownList.reduce(
      (sum, b) => sum + b.spareStockPcs,
      0
    );

    if (sortingLines.length > 0 && totalSortedPcs === 0) {
      totalActualCost = sortingLines.reduce(
        (sum, l) =>
          sum + Math.max(0, Number(l.actualQty || 0)) * Math.max(0, Number(l.unitPrice || 0)),
        0
      );
    }

    return {
      totalOrderedPcs,
      totalEligiblePcs,
      totalRealGotPcs,
      totalSortedPcs,
      totalRejectedPcs,
      totalSpareStockPcs,
      totalEstimatedCost,
      totalActualCost,
      priceDiff: totalActualCost - totalEstimatedCost,
    };
  }, [items, itemsState, rowStatusMap, sortingLines, itemBreakdownList]);

  // Filtered rows for the Allocation Table
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id];
      const isKept = Boolean(st ? st.kept_until : it.kept_until);

      if (activeStatusFilter === 'TITIP_SIMPAN') {
        if (!isKept) return false;
      } else if (activeStatusFilter !== 'ALL') {
        if (disp !== activeStatusFilter) return false;
      }

      if (activeItemFilter !== 'ALL') {
        const pKey = (it.product_name || 'Item').trim().toLowerCase();
        if (pKey !== activeItemFilter) return false;
      }

      if (q) {
        const haystack = [
          it.order_number,
          it.customer_name,
          it.whatsapp_group_name,
          it.brand_name,
          it.product_name,
          st?.variation ?? it.variation,
          st?.size ?? it.size,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [items, itemsState, rowStatusMap, activeStatusFilter, activeItemFilter, searchQuery]);

  // Action Handlers: Bought / Reject / Titip Simpan
  const handleSelectBought = (item: PurchaseItem) => {
    const st = itemsState[item.id];
    const currentDecision = st?.decision || 'IDLE';
    if (currentDecision === 'BOUGHT') {
      // Toggle back to IDLE if clicked again
      handleItemStateChange(item.id, {
        decision: 'IDLE',
        status: hasSortingLines ? 'SORTING' : 'WAITING_PURCHASE',
        allocated_qty: item.quantity,
      });
    } else {
      handleItemStateChange(item.id, {
        decision: 'BOUGHT',
        status: 'PURCHASED',
        allocated_qty: st?.allocated_qty && st.allocated_qty > 0 ? st.allocated_qty : item.quantity,
      });
    }
  };

  const handleClickReject = (item: PurchaseItem) => {
    const st = itemsState[item.id];
    const currentDecision = st?.decision || 'IDLE';
    if (currentDecision === 'REJECTED') {
      // Toggle back to IDLE if clicked again
      handleItemStateChange(item.id, {
        decision: 'IDLE',
        status: hasSortingLines ? 'SORTING' : 'WAITING_PURCHASE',
        allocated_qty: item.quantity,
      });
      return;
    }
    // Open Pop-Up "Ubah Variant atau Tidak?"
    setRejectModalItem(item);
  };

  const handleConfirmDirectReject = (itemId: number) => {
    handleItemStateChange(itemId, {
      decision: 'REJECTED',
      status: 'UNAVAILABLE',
      allocated_qty: 0,
    });
  };

  const handleConfirmChangeVariant = (
    itemId: number,
    newVariant: string | null,
    newSize: string | null,
    newUnitPrice?: number
  ) => {
    const targetItem = items.find((i) => i.id === itemId);
    const st = itemsState[itemId];
    handleItemStateChange(itemId, {
      variation: newVariant,
      size: newSize,
      decision: 'BOUGHT',
      status: 'PURCHASED',
      allocated_qty:
        st?.allocated_qty && st.allocated_qty > 0
          ? st.allocated_qty
          : targetItem?.quantity || 1,
      ...(newUnitPrice !== undefined && newUnitPrice > 0
        ? { actual_unit_price: newUnitPrice }
        : {}),
    });
  };

  const handleToggleTitipSimpan = (item: PurchaseItem) => {
    const st = itemsState[item.id];
    const isCurrentlyKept = Boolean(st?.kept_until);
    if (isCurrentlyKept) {
      handleItemStateChange(item.id, { kept_until: null });
    } else {
      const defaultKeepDate = new Date(Date.now() + 14 * 86400000)
        .toISOString()
        .slice(0, 10);
      handleItemStateChange(item.id, { kept_until: defaultKeepDate });
    }
  };

  const handleMarkAllEligibleBought = () => {
    setItemsState((prev) => {
      const next = { ...prev };
      for (const it of filteredItems) {
        if (!it.is_eligible_to_buy) continue;
        const curr = next[it.id];
        if (!curr) continue;
        next[it.id] = {
          ...curr,
          decision: 'BOUGHT',
          status: 'PURCHASED',
          allocated_qty: curr.allocated_qty > 0 ? curr.allocated_qty : it.quantity,
        };
      }
      return next;
    });
  };

  const handleResetAllToIdle = () => {
    setItemsState((prev) => {
      const next = { ...prev };
      for (const it of filteredItems) {
        const curr = next[it.id];
        if (!curr) continue;
        next[it.id] = {
          ...curr,
          decision: 'IDLE',
          status: hasSortingLines ? 'SORTING' : 'WAITING_PURCHASE',
          allocated_qty: it.quantity,
        };
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!purchase) return;
    setSaving(true);
    setErrorMsg(null);
    setSaveSuccessMsg(null);
    try {
      const payload = {
        paymentMethod: paymentMethod || undefined,
        receiptUrl: receiptUrl || undefined,
        notes: notes || undefined,
        shopperId: shopperId ? Number(shopperId) : undefined,
        sortingLines: sortingLines.length > 0 ? sortingLines : undefined,
        items: items.map((it) => {
          const st = itemsState[it.id];
          const decision =
            st?.decision ||
            (it.status === 'PURCHASED'
              ? 'BOUGHT'
              : it.status === 'UNAVAILABLE'
                ? 'REJECTED'
                : 'IDLE');
          const isBought = decision === 'BOUGHT';
          const isRejected = decision === 'REJECTED';
          const allocQty = isRejected
            ? 0
            : st
              ? st.allocated_qty
              : it.quantity;

          return {
            id: it.id,
            order_item_id: it.order_item_id,
            decision,
            status: isBought
              ? 'PURCHASED'
              : isRejected
                ? 'UNAVAILABLE'
                : hasSortingLines
                  ? 'SORTING'
                  : 'WAITING_PURCHASE',
            is_bought: isBought,
            is_rejected: isRejected,
            allocated_qty: allocQty,
            actual_price: st
              ? st.actual_unit_price
              : Number(it.actual_price || 0) / (it.quantity || 1),
            kept_until: st ? st.kept_until : it.kept_until || null,
            variation: st ? st.variation : it.variation || null,
            size: st ? st.size : it.size || null,
          };
        }),
      };

      const res = await api.put(`/purchases/${purchase.id}`, payload);
      const updated: Purchase = res.data;
      setPurchase(updated);
      const rebuilt = buildInitialItemsState(updated.items || []);
      setItemsState(rebuilt);
      setSaveSuccessMsg(
        overallMetrics.totalSpareStockPcs > 0
          ? `Perubahan berhasil disimpan! ${overallMetrics.totalSpareStockPcs} pcs sisa pembelian telah disinkronkan menjadi stok produk.`
          : 'Perubahan alokasi pembelian berhasil disimpan!'
      );
      setTimeout(() => setSaveSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || 'Gagal menyimpan perubahan alokasi pembelian.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderRowStatusBadge = (status: ChecklistRowDisplayStatus) => {
    switch (status) {
      case 'AWAITING_DP':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Awaiting DP
          </span>
        );
      case 'WAITING_FOR_PURCHASE':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
            Waiting For Purchase
          </span>
        );
      case 'PURCHASED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Purchased
          </span>
        );
      case 'SORTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 whitespace-nowrap">
            <Check size={11} strokeWidth={3} className="text-emerald-600" />
            Sorted
          </span>
        );
      case 'TIDAK_DAPAT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 whitespace-nowrap">
            <X size={11} strokeWidth={3} className="text-rose-600" />
            Tidak Dapat / Cancel
          </span>
        );
    }
  };

  if (loading && !purchase) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (!purchase) {
    return (
      <div className="p-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
          <p className="text-sm font-bold text-rose-800">
            {errorMsg || 'Data pembelian tidak ditemukan.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/purchases')}
            className="btn-secondary text-xs"
          >
            ← Kembali ke Purchases
          </button>
        </div>
      </div>
    );
  }

  const purchaseNo = purchase.purchase_number || purchase.purchaseNumber || `PUR-${purchase.id}`;
  const batchNo = purchase.batch_number || purchase.batchNumber || 1;
  const unverifiedDpPcs = filterCounts.AWAITING_DP.pcs;
  const isAwaitingPurchase = purchase.status === 'WAITING_PURCHASE' && !hasSortingLines;

  return (
    <div className="space-y-5 pb-20">
      {/* Top Navigation & Title Header */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/purchases')}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 bg-white text-brand-700 hover:bg-slate-50 transition cursor-pointer"
              title="Back to Purchases"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-brand-900">
                  {purchaseNo}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 text-xs font-bold text-indigo-700">
                  <Layers size={12} /> Batch {batchNo}
                </span>
                <StatusBadge value={purchase.status || 'WAITING_PURCHASE'} />
                {purchase.period?.name && (
                  <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                    Event: {purchase.period.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-brand-500 mt-0.5">
                Consolidated Event Purchase Checklist & Customer Allocation
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOpenSortingModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
            >
              <Layers size={14} className="text-indigo-600" />
              <span>Purchase Sorting & Summary List</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMetaPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-brand-700 hover:bg-slate-50 transition cursor-pointer"
            >
              <span>Shopper & Bukti Nota</span>
              {showMetaPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {!isAwaitingPurchase && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cherry-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-cherry-700 transition cursor-pointer disabled:opacity-50"
              >
                <Save size={14} />
                <span>{saving ? 'Menyimpan...' : 'Save & Execute Purchases'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-2 border-t border-slate-100">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-400 block">
              Target to Buy
            </span>
            <span className="text-sm font-black text-brand-900">
              {overallMetrics.totalEligiblePcs} pcs
            </span>
            {overallMetrics.totalOrderedPcs !== overallMetrics.totalEligiblePcs && (
              <span className="text-[10px] text-slate-400 block">
                Total Order: {overallMetrics.totalOrderedPcs} pcs
              </span>
            )}
          </div>

          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block">
              Real Got (Sorting)
            </span>
            <span className="text-sm font-black text-indigo-900">
              {overallMetrics.totalRealGotPcs} pcs
            </span>
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
              Allocated (Sorted)
            </span>
            <span className="text-sm font-black text-emerald-700">
              {overallMetrics.totalSortedPcs} pcs
            </span>
          </div>

          <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 block">
              Spare to Stock
            </span>
            <span className="text-sm font-black text-teal-800">
              {overallMetrics.totalSpareStockPcs} pcs
            </span>
          </div>

          <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
              Tidak Dapat / Cancel
            </span>
            <span className="text-sm font-black text-rose-700">
              {overallMetrics.totalRejectedPcs} pcs
            </span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-400 block">
              Estimated Cost
            </span>
            <span className="text-sm font-black text-brand-900">
              {money(overallMetrics.totalEstimatedCost)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-400 block">
              Actual Cost
            </span>
            <span className="text-sm font-black text-brand-900">
              {money(overallMetrics.totalActualCost)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-400 block">
              Difference
            </span>
            <span
              className={`text-sm font-black ${overallMetrics.priceDiff > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
            >
              {money(overallMetrics.priceDiff)}
            </span>
          </div>
        </div>

        {/* Collapsible Shopper, Payment Method & Receipt Panel */}
        {showMetaPanel && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200">
            <div className="space-y-3">
              <div>
                <label className="label text-xs font-bold">Assigned Shopper</label>
                <select
                  className="input w-full text-sm"
                  value={shopperId}
                  onChange={(e) => setShopperId(e.target.value)}
                >
                  <option value="">-- Pilih Shopper --</option>
                  {shopperOptions.map((opt) => (
                    <option key={String(opt.value)} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label text-xs font-bold">Payment Method</label>
                <input
                  type="text"
                  className="input w-full text-sm"
                  placeholder="e.g. BCA Transfer, Credit Card, Cash..."
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label text-xs font-bold">Notes</label>
              <textarea
                rows={4}
                className="input w-full text-sm"
                placeholder="Catatan pembelian / lokasi toko..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div>
              <label className="label text-xs font-bold">Receipt / Proof of Purchase</label>
              <FileUploadInput
                value={receiptUrl}
                onChange={(val: string) => setReceiptUrl(val)}
                allowedType="image"
                entityType="misc"
                placeholder="Upload foto bukti pembelian / struk..."
              />
            </div>
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {saveSuccessMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-2xs">
          <div className="flex items-center gap-2">
            <Check size={16} className="text-emerald-600" />
            <span>{saveSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveSuccessMsg(null)}
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-600 hover:text-rose-900 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Top Filter Cards: Waiting For Purchase, Purchased, Sorted, Tidak Dapat / Cancel, Titip Simpan (+ All & Awaiting DP) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveStatusFilter('ALL')}
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'ALL'
              ? 'border-brand-900 bg-brand-900 text-white shadow-sm'
              : 'border-slate-200 bg-white text-brand-900 hover:border-brand-300 hover:bg-slate-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'ALL' ? 'text-slate-300' : 'text-brand-500'
              }`}
          >
            All Items
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.ALL.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'ALL' ? 'text-slate-200' : 'text-brand-400'
                }`}
            >
              {filterCounts.ALL.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(
              activeStatusFilter === 'AWAITING_DP' ? 'ALL' : 'AWAITING_DP'
            )
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'AWAITING_DP'
              ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
              : 'border-amber-200 bg-amber-50/50 text-amber-950 hover:border-amber-300 hover:bg-amber-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'AWAITING_DP' ? 'text-amber-100' : 'text-amber-700'
              }`}
          >
            Awaiting DP
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.AWAITING_DP.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'AWAITING_DP' ? 'text-amber-100' : 'text-amber-700'
                }`}
            >
              {filterCounts.AWAITING_DP.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(
              activeStatusFilter === 'WAITING_FOR_PURCHASE' ? 'ALL' : 'WAITING_FOR_PURCHASE'
            )
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'WAITING_FOR_PURCHASE'
              ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
              : 'border-sky-200 bg-sky-50/50 text-sky-950 hover:border-sky-300 hover:bg-sky-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'WAITING_FOR_PURCHASE' ? 'text-sky-100' : 'text-sky-700'
              }`}
          >
            Waiting For Purchase
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">
              {filterCounts.WAITING_FOR_PURCHASE.rows}
            </span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'WAITING_FOR_PURCHASE' ? 'text-sky-100' : 'text-sky-700'
                }`}
            >
              {filterCounts.WAITING_FOR_PURCHASE.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(activeStatusFilter === 'PURCHASED' ? 'ALL' : 'PURCHASED')
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'PURCHASED'
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
              : 'border-indigo-200 bg-indigo-50/50 text-indigo-950 hover:border-indigo-300 hover:bg-indigo-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'PURCHASED' ? 'text-indigo-100' : 'text-indigo-700'
              }`}
          >
            Purchased
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.PURCHASED.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'PURCHASED' ? 'text-indigo-100' : 'text-indigo-700'
                }`}
            >
              {filterCounts.PURCHASED.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(activeStatusFilter === 'SORTED' ? 'ALL' : 'SORTED')
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'SORTED'
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
              : 'border-emerald-200 bg-emerald-50/50 text-emerald-950 hover:border-emerald-300 hover:bg-emerald-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'SORTED' ? 'text-emerald-100' : 'text-emerald-700'
              }`}
          >
            Sorted
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.SORTED.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'SORTED' ? 'text-emerald-100' : 'text-emerald-700'
                }`}
            >
              {filterCounts.SORTED.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(
              activeStatusFilter === 'TIDAK_DAPAT' ? 'ALL' : 'TIDAK_DAPAT'
            )
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'TIDAK_DAPAT'
              ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
              : 'border-rose-200 bg-rose-50/50 text-rose-950 hover:border-rose-300 hover:bg-rose-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'TIDAK_DAPAT' ? 'text-rose-100' : 'text-rose-700'
              }`}
          >
            Tidak Dapat / Cancel
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.TIDAK_DAPAT.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'TIDAK_DAPAT' ? 'text-rose-100' : 'text-rose-700'
                }`}
            >
              {filterCounts.TIDAK_DAPAT.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(
              activeStatusFilter === 'TITIP_SIMPAN' ? 'ALL' : 'TITIP_SIMPAN'
            )
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'TITIP_SIMPAN'
              ? 'border-purple-600 bg-purple-600 text-white shadow-sm'
              : 'border-purple-200 bg-purple-50/50 text-purple-950 hover:border-purple-300 hover:bg-purple-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 ${activeStatusFilter === 'TITIP_SIMPAN' ? 'text-purple-100' : 'text-purple-700'
              }`}
          >
            <Archive size={12} /> Titip Simpan
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.TITIP_SIMPAN.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'TITIP_SIMPAN' ? 'text-purple-100' : 'text-purple-700'
                }`}
            >
              {filterCounts.TITIP_SIMPAN.pcs} pcs
            </span>
          </div>
        </button>
      </div>

      {unverifiedDpPcs > 0 && !isAwaitingPurchase && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800">
          <AlertCircle size={15} className="text-amber-600 shrink-0" />
          <span>
            <strong>{unverifiedDpPcs} pcs Awaiting DP:</strong> Customer belum membayar DP dan bukan Priority VIP. Sebaiknya dibeli setelah DP terverifikasi.
          </span>
        </div>
      )}

      {isAwaitingPurchase ? (
        /* Empty / Guidance state if purchase is still Awaiting Purchase */
        <div className="rounded-3xl border border-indigo-200/80 bg-white p-8 sm:p-12 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100">
            <Layers size={30} />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-lg font-black text-brand-900">
              Customer Allocation Belum Tersedia
            </h3>
            <p className="text-xs text-brand-500 leading-relaxed">
              Batch pembelian ini masih berstatus <strong>Waiting to Purchase</strong>. Silakan buka <strong>Purchase Sorting & Summary List</strong> terlebih dahulu untuk merekap belanjaan fisik yang didapat (Real Got Qty), lalu klik <em>Apply & Proceed to Customer Assignment</em> untuk membuka alokasi per pelanggan.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setOpenSortingModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition cursor-pointer"
            >
              <Layers size={15} />
              <span>Buka Purchase Sorting & Summary List</span>
            </button>
          </div>
        </div>
      ) : (
        /* Allocation Table Card */
        <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
        {/* Table Toolbar with Search & Item Dropdown Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Order Number, Customer Name, WA Group, Brand, Item..."
                className="input w-full pl-9 text-xs py-2"
              />
            </div>

            <div ref={itemDropdownRef} className="relative min-w-[260px] max-w-sm">
              <button
                type="button"
                onClick={() => setIsItemDropdownOpen((prev) => !prev)}
                className="input w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-brand-900 bg-white hover:border-brand-300 transition cursor-pointer"
                aria-label="Filter Spesifik Per Item"
              >
                <div className="flex items-center gap-2 truncate">
                  <Package size={14} className="text-brand-500 shrink-0" />
                  <span className="truncate">
                    {activeItemFilter === 'ALL'
                      ? `Semua Item (${itemBreakdownList.length} Produk • ${overallMetrics.totalOrderedPcs} pcs)`
                      : (() => {
                        const found = itemBreakdownList.find(
                          (x) => x.key === activeItemFilter
                        );
                        return found
                          ? `[${found.brandName}] ${found.productName} (${found.orderedPcs} pcs)`
                          : 'Semua Item';
                      })()}
                  </span>
                </div>
                <ChevronDown
                  size={14}
                  className={`text-slate-400 shrink-0 transition-transform ${isItemDropdownOpen ? 'rotate-180' : ''
                    }`}
                />
              </button>

              {isItemDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-30 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                  <div className="p-2.5 border-b border-slate-100 bg-slate-50/70">
                    <div className="relative">
                      <Search
                        size={13}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        autoFocus
                        value={itemDropdownSearch}
                        onChange={(e) => setItemDropdownSearch(e.target.value)}
                        placeholder="Cari nama produk atau brand..."
                        className="input w-full pl-8 pr-7 py-1.5 text-xs bg-white"
                      />
                      {itemDropdownSearch && (
                        <button
                          type="button"
                          onClick={() => setItemDropdownSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveItemFilter('ALL');
                        setIsItemDropdownOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left transition cursor-pointer flex items-center justify-between gap-2 ${activeItemFilter === 'ALL'
                          ? 'bg-indigo-50/80 text-indigo-950 font-black'
                          : 'hover:bg-slate-50 text-brand-900 font-bold'
                        }`}
                    >
                      <div>
                        <div className="text-xs">
                          Semua Item ({itemBreakdownList.length} Produk)
                        </div>
                        <div className="text-[10px] font-medium text-brand-500 mt-0.5">
                          Order: {overallMetrics.totalOrderedPcs} pcs • Got: {overallMetrics.totalRealGotPcs} pcs • Spare: {overallMetrics.totalSpareStockPcs} pcs
                        </div>
                      </div>
                      {activeItemFilter === 'ALL' && (
                        <Check size={14} className="text-indigo-600 shrink-0" />
                      )}
                    </button>

                    {itemBreakdownList
                      .filter((entry) => {
                        const q = itemDropdownSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          entry.productName.toLowerCase().includes(q) ||
                          entry.brandName.toLowerCase().includes(q)
                        );
                      })
                      .map((entry) => {
                        const isSelected = activeItemFilter === entry.key;
                        return (
                          <button
                            key={entry.key}
                            type="button"
                            onClick={() => {
                              setActiveItemFilter(entry.key);
                              setIsItemDropdownOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 text-left transition cursor-pointer flex items-center justify-between gap-2 ${isSelected
                                ? 'bg-indigo-50/80 text-indigo-950'
                                : 'hover:bg-slate-50 text-brand-900'
                              }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[9px] font-extrabold uppercase text-brand-700 shrink-0">
                                  {entry.brandName}
                                </span>
                                <span className="text-xs font-bold truncate">
                                  {entry.productName}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-brand-500 font-semibold mt-1">
                                <span>Order: {entry.orderedPcs}</span>
                                <span>•</span>
                                <span>Got: {entry.realGotPcs}</span>
                                <span>•</span>
                                <span>Sorted: {entry.sortedPcs}</span>
                                {entry.spareStockPcs > 0 && (
                                  <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.2 text-teal-700 font-bold">
                                    +{entry.spareStockPcs} Spare
                                  </span>
                                )}
                              </div>
                            </div>
                            {isSelected && (
                              <Check size={14} className="text-indigo-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            {activeItemFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setActiveItemFilter('ALL')}
                className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                title="Reset Filter Item"
              >
                <X size={12} />
                <span>Reset Item</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-brand-500">
              Menampilkan <strong>{filteredItems.length}</strong> dari {items.length} baris
            </span>
            <button
              type="button"
              onClick={handleMarkAllEligibleBought}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
              title="Tandai semua item yang tampil (yang sudah DP / VIP) sebagai Bought (Sorted)"
            >
              <Check size={13} strokeWidth={2.5} />
              <span>Tandai Semua Bought</span>
            </button>
            <button
              type="button"
              onClick={handleResetAllToIdle}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              title="Reset pilihan Bought / Reject ke kondisi awal (Idle)"
            >
              <span>Reset ke Idle</span>
            </button>
          </div>
        </div>

        {/* Responsive Allocation Table matching Attached Screenshot */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-black uppercase tracking-wider text-brand-700">
                <th className="py-3 px-3 whitespace-nowrap">Order Number</th>
                <th className="py-3 px-3 whitespace-nowrap">Customer Name</th>
                <th className="py-3 px-3 whitespace-nowrap">WA Group</th>
                <th className="py-3 px-3 whitespace-nowrap">Brand</th>
                <th className="py-3 px-3 whitespace-nowrap">Item</th>
                <th className="py-3 px-3 whitespace-nowrap">Variant</th>
                <th className="py-3 px-3 whitespace-nowrap">Size</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Qty</th>
                <th className="py-3 px-3 whitespace-nowrap">Harga Item</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Titip Simpan</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-brand-400 font-medium">
                    Tidak ada item yang sesuai dengan filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const st = itemsState[item.id];
                  const dispStatus = rowStatusMap[item.id] || 'WAITING_FOR_PURCHASE';
                  const decision =
                    st?.decision ||
                    (item.status === 'PURCHASED'
                      ? 'BOUGHT'
                      : item.status === 'UNAVAILABLE'
                        ? 'REJECTED'
                        : 'IDLE');
                  const isBought = decision === 'BOUGHT';
                  const isRejected = decision === 'REJECTED';
                  const isKept = Boolean(st ? st.kept_until : item.kept_until);
                  const currentVar = st?.variation !== undefined ? st.variation : item.variation;
                  const currentSize = st?.size !== undefined ? st.size : item.size;
                  const isEditingVar = editingVariantItemId === item.id;
                  const unitPrice =
                    st?.actual_unit_price ??
                    Number(item.actual_price || item.estimated_price || 0) /
                    (item.quantity || 1);

                  return (
                    <tr
                      key={item.id}
                      className={`transition ${isBought
                          ? 'bg-emerald-50/20 hover:bg-emerald-50/40'
                          : isRejected
                            ? 'bg-rose-50/20 hover:bg-rose-50/40 opacity-80'
                            : 'hover:bg-slate-50/80'
                        }`}
                    >
                      {/* 1. Order Number */}
                      <td className="py-3 px-3 whitespace-nowrap font-mono font-bold text-brand-900">
                        <div className="flex items-center gap-1.5">
                          <span>{item.order_number || `ORD-${item.order_id}`}</span>
                          {item.is_priority_customer && (
                            <span
                              className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-sans font-bold text-amber-800"
                              title="Priority VIP Customer"
                            >
                              <Crown size={10} /> VIP
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Customer Name */}
                      <td className="py-3 px-3 font-bold text-brand-900 whitespace-nowrap">
                        <div>{item.customer_name || '-'}</div>
                        {item.customer_whatsapp && (
                          <div className="text-[10px] font-normal text-brand-400">
                            {item.customer_whatsapp}
                          </div>
                        )}
                      </td>

                      {/* 3. WA Group */}
                      <td className="py-3 px-3 whitespace-nowrap text-brand-700 font-medium">
                        {item.whatsapp_group_name ? (
                          <span className="inline-flex items-center rounded-lg bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            {item.whatsapp_group_name}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* 4. Brand */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-brand-700">
                          {item.brand_name || '-'}
                        </span>
                      </td>

                      {/* 5. Item */}
                      <td className="py-3 px-3 font-bold text-brand-900 min-w-[180px]">
                        {item.product_name || 'Item'}
                      </td>

                      {/* 6. Variant */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isEditingVar ? (
                          <input
                            type="text"
                            value={currentVar || ''}
                            onChange={(e) =>
                              handleItemStateChange(item.id, {
                                variation: e.target.value || null,
                              })
                            }
                            placeholder="Variant..."
                            className="input h-7 w-28 text-xs px-2 py-1"
                          />
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="font-semibold text-brand-800">
                              {currentVar || '-'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingVariantItemId(isEditingVar ? null : item.id)
                              }
                              className="text-slate-400 hover:text-indigo-600 p-0.5 rounded cursor-pointer"
                              title="Ubah Variant / Size"
                            >
                              <ArrowRightLeft size={11} />
                            </button>
                          </div>
                        )}
                      </td>

                      {/* 7. Size */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isEditingVar ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={currentSize || ''}
                              onChange={(e) =>
                                handleItemStateChange(item.id, {
                                  size: e.target.value || null,
                                })
                              }
                              placeholder="Size..."
                              className="input h-7 w-20 text-xs px-2 py-1"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingVariantItemId(null)}
                              className="rounded bg-indigo-600 text-white p-1 hover:bg-indigo-700 cursor-pointer"
                              title="Selesai Edit Variant/Size"
                            >
                              <Check size={11} />
                            </button>
                          </div>
                        ) : (
                          <span className="font-semibold text-brand-800">
                            {currentSize || '-'}
                          </span>
                        )}
                      </td>

                      {/* 8. Qty */}
                      <td className="py-3 px-3 whitespace-nowrap text-center">
                        {item.quantity > 1 && isBought ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={item.quantity}
                              value={st?.allocated_qty ?? item.quantity}
                              onChange={(e) => {
                                const val = Math.max(
                                  1,
                                  Math.min(item.quantity, Number(e.target.value || 1))
                                );
                                handleItemStateChange(item.id, { allocated_qty: val });
                              }}
                              className="input h-7 w-14 text-center text-xs font-bold px-1"
                              title={`Max dipesan: ${item.quantity} pcs`}
                            />
                            <span className="text-[10px] text-slate-400">
                              /{item.quantity}
                            </span>
                          </div>
                        ) : (
                          <span className="font-black text-brand-900">
                            {isBought
                              ? st?.allocated_qty ?? item.quantity
                              : item.quantity}{' '}
                            pcs
                          </span>
                        )}
                      </td>

                      {/* 9. Harga Item */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="relative w-32">
                          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                            Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={
                              unitPrice > 0
                                ? Math.round(unitPrice).toLocaleString('id-ID')
                                : '0'
                            }
                            onChange={(e) => {
                              const rawDigits = e.target.value.replace(/[^\d]/g, '');
                              const num = rawDigits ? parseInt(rawDigits, 10) : 0;
                              handleItemStateChange(item.id, {
                                actual_unit_price: num,
                              });
                            }}
                            className="input h-8 w-full pl-7 pr-2 text-xs font-bold text-brand-900"
                          />
                        </div>
                      </td>

                      {/* 10. Status */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {renderRowStatusBadge(dispStatus)}
                      </td>

                      {/* 11. Titip Simpan */}
                      <td className="py-3 px-3 whitespace-nowrap text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleTitipSimpan(item)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${isKept
                                ? 'border-purple-600 bg-purple-600 text-white shadow-2xs'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-purple-300 hover:bg-purple-50 hover:text-purple-800'
                              }`}
                            title={
                              isKept
                                ? 'Titip Simpan Aktif (Klik untuk membatalkan)'
                                : 'Klik untuk menandai Titip Simpan di Gudang'
                            }
                          >
                            <Archive size={12} />
                            <span>{isKept ? 'Titip Simpan ✓' : 'Titip Simpan'}</span>
                          </button>
                          {isKept && (
                            <input
                              type="date"
                              value={
                                st?.kept_until
                                  ? String(st.kept_until).slice(0, 10)
                                  : item.kept_until
                                    ? String(item.kept_until).slice(0, 10)
                                    : ''
                              }
                              onChange={(e) =>
                                handleItemStateChange(item.id, {
                                  kept_until: e.target.value || null,
                                })
                              }
                              className="h-6 rounded border border-purple-200 bg-purple-50/60 px-1.5 text-[10px] font-semibold text-purple-900"
                            />
                          )}
                        </div>
                      </td>

                      {/* 12. Action (Idle Switch Selector: Bought vs Reject + Titip Simpan) */}
                      <td className="py-3 px-3 whitespace-nowrap text-center">
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 shadow-2xs">
                          <button
                            type="button"
                            onClick={() => handleSelectBought(item)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${isBought
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-emerald-700 hover:bg-white/70'
                              }`}
                            title="Tandai Bought (Didapat) -> Status Sorted"
                          >
                            <Check size={12} strokeWidth={2.5} />
                            <span>Bought (Didapat)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleClickReject(item)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${isRejected
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-rose-700 hover:bg-white/70'
                              }`}
                            title="Tandai Reject (Tidak Dapat) / Ubah Variant"
                          >
                            <X size={12} strokeWidth={2.5} />
                            <span>Reject (Tidak Dapat)</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Sticky / Bottom Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-brand-700">
              Sorted (Didapat):{' '}
              <strong className="text-emerald-600 font-black">
                {overallMetrics.totalSortedPcs} pcs
              </strong>
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-brand-700">
              Tidak Dapat / Cancel:{' '}
              <strong className="text-rose-600 font-black">
                {overallMetrics.totalRejectedPcs} pcs
              </strong>
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-brand-700">
              Titip Simpan:{' '}
              <strong className="text-purple-700 font-black">
                {filterCounts.TITIP_SIMPAN.pcs} pcs
              </strong>
            </span>
            {overallMetrics.totalSpareStockPcs > 0 && (
              <>
                <span className="text-slate-300">|</span>
                <span className="rounded-lg bg-teal-50 border border-teal-200 px-2 py-0.5 font-bold text-teal-800">
                  Spare Masuk Stok Produk: +{overallMetrics.totalSpareStockPcs} pcs
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/purchases')}
              className="btn-secondary text-xs py-2 px-4"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cherry-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-cherry-700 transition cursor-pointer disabled:opacity-50"
            >
              <Save size={14} />
              <span>{saving ? 'Menyimpan...' : 'Save & Execute Purchases'}</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Purchase Sorting & Summary List Modal */}
      <PurchaseSummaryModal
        open={openSortingModal}
        purchase={purchase}
        onClose={() => setOpenSortingModal(false)}
        onProceedToAssignment={async (lines) => {
          setSortingLines(lines);
          setOpenSortingModal(false);
          try {
            const newProductSpecs = lines
              .filter((l) => l.productId)
              .map((l) => ({
                productId: l.productId,
                variant: l.variant,
                size: l.size,
                buyPrice: l.unitPrice,
              }));

            await api.put(`/purchases/${purchase.id}`, {
              status: 'SORTING',
              sortingLines: lines,
              newProductSpecs,
            });
            await fetchPurchaseDetail(lines);
          } catch (err) {
            console.warn('Could not update status to SORTING:', err);
            setItemsState((prev) =>
              applySortingToCustomerItems(items, lines, prev)
            );
          }
        }}
      />

      {/* Reject Pop-up: "Ubah Variant atau Tidak?" */}
      <RejectVariantModal
        open={Boolean(rejectModalItem)}
        item={rejectModalItem}
        state={rejectModalItem ? itemsState[rejectModalItem.id] || null : null}
        allItems={items}
        allItemsState={itemsState}
        sortingLines={sortingLines}
        onClose={() => setRejectModalItem(null)}
        onConfirmDirectReject={handleConfirmDirectReject}
        onConfirmChangeVariant={handleConfirmChangeVariant}
      />
    </div>
  );
}
