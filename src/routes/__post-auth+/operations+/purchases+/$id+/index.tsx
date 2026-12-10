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
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Loader2,
} from 'lucide-react';
import { api } from '~/lib/api';
import { money } from '~/lib/format';
import { exportToExcel } from '~/lib/excel';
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
  buildInitialSortingLines,
  getChecklistRowDisplayStatus,
} from '../helpers/purchase-modal.helper';
import { loadUsers } from '../helpers/purchase-options.helper';
import { PurchaseSummaryModal } from '../components/purchase-summary-modal';
import { RejectVariantModal } from '../components/reject-variant-modal';

type TopFilterType =
  | 'ALL'
  | 'AWAITING_DP'
  | 'SORTED'
  | 'BOUGHT'
  | 'TIDAK_DAPAT'
  | 'CANCELLED'
  | 'TITIP_SIMPAN'
  | 'SPARE_STOCK';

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
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const dirtyItemIdsRef = useRef<Set<number>>(new Set());
  const metaDirtyRef = useRef(false);
  const notesDirtyRef = useRef(false);
  const sortingDirtyRef = useRef(false);
  const tableSectionRef = useRef<HTMLDivElement | null>(null);

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
    async (passedSortingLines?: BulkSortingLine[], overridePage?: number) => {
      if (!id) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.get(`/purchases/${id}`, {
          params: {
            page: overridePage ?? currentPage,
            limit: pageSize,
            status: activeStatusFilter,
            itemFilter: activeItemFilter,
            search: searchQuery.trim() || undefined,
          },
        });
        const data: Purchase & {
          pagination?: {
            total: number;
            filteredTotal: number;
            page: number;
            limit: number;
            totalPages: number;
          };
          filterCounts?: any;
          overallMetrics?: any;
          itemBreakdownList?: any[];
        } = res.data;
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
        setItemsState((prev) => {
          const merged: Record<number, ItemChecklistState> = { ...initial };
          for (const dirtyId of dirtyItemIdsRef.current) {
            if (prev[dirtyId]) merged[dirtyId] = prev[dirtyId];
          }
          return merged;
        });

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
    [id, currentPage, pageSize, activeStatusFilter, activeItemFilter, searchQuery]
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
      dirtyItemIdsRef.current.add(itemId);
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

  // Per-item breakdown (Ordered vs Real Got vs Sorted vs Spare Stock)
  const itemBreakdownList = useMemo(() => {
    const serverBreakdown = (purchase as any)?.itemBreakdownList;
    if ((purchase as any)?.pagination && Array.isArray(serverBreakdown)) {
      return serverBreakdown.map((b: any) => ({
        key: b.key,
        productId: null,
        productName: b.name || 'Item',
        brandName: b.brandName || 'Item',
        orderedPcs: Number(b.pcs || 0),
        eligiblePcs: Number(b.pcs || 0),
        manualPlannedPcs: 0,
        manualVerifiedBoughtPcs: 0,
        realGotPcs: Number(b.boughtPcs || 0) + Number(b.cancelledPcs || 0),
        sortedPcs: Number(b.boughtPcs || 0),
        rejectedPcs: Number(b.rejectedPcs || 0),
        cancelledPcs: Number(b.cancelledPcs || 0),
        unassignedCustomerPcs: 0,
        spareStockPcs: Number(b.cancelledPcs || 0),
        rowCount: Number(b.rows || 0),
      }));
    }

    const map = new Map<
      string,
      {
        key: string;
        productId: number | null;
        productName: string;
        brandName: string;
        orderedPcs: number;
        eligiblePcs: number;
        manualPlannedPcs: number;
        manualVerifiedBoughtPcs: number;
        realGotPcs: number;
        sortedPcs: number;
        rejectedPcs: number;
        cancelledPcs: number;
        unassignedCustomerPcs: number;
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
          manualPlannedPcs: 0,
          manualVerifiedBoughtPcs: 0,
          realGotPcs: 0,
          sortedPcs: 0,
          rejectedPcs: 0,
          cancelledPcs: 0,
          unassignedCustomerPcs: 0,
          spareStockPcs: 0,
          rowCount: 0,
        });
      }
      const entry = map.get(key)!;
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id];
      const qty = Number(it.quantity || 1);
      const decision =
        st?.decision ||
        it.decision ||
        (it.status === 'PURCHASED'
          ? 'BOUGHT'
          : it.status === 'UNAVAILABLE'
            ? it.purchase_notes === 'CANCEL_TO_STOCK'
              ? 'CANCELLED'
              : 'REJECTED'
            : 'IDLE');

      if (!it.is_manual_purchase) {
        entry.orderedPcs += qty;
        if (it.is_eligible_to_buy) entry.eligiblePcs += qty;
      } else {
        entry.manualPlannedPcs += qty;
        if (decision === 'BOUGHT') {
          const verifiedQty = Number(st?.allocated_qty ?? qty);
          entry.manualVerifiedBoughtPcs += verifiedQty;
          entry.realGotPcs += verifiedQty;
        }
      }
      entry.rowCount += 1;

      if (disp === 'SORTED' && !it.is_manual_purchase) {
        const boughtQty = Number(st?.allocated_qty ?? qty);
        entry.sortedPcs += boughtQty;
        entry.realGotPcs += boughtQty;
      } else if (disp === 'TIDAK_DAPAT') {
        entry.rejectedPcs += qty;
      } else if (disp === 'CANCELLED') {
        entry.cancelledPcs += qty;
        entry.realGotPcs += qty;
      } else if (!it.is_manual_purchase) {
        entry.unassignedCustomerPcs += qty;
      }
    }

    // Compute spare stock for each item:
    // Spare to Stock = Total Real Purchased (Real Got) - Manual Stock Planned + Verified Bought Manual Stock - Customer Items (Bought + Unassigned)
    for (const entry of map.values()) {
      const customerOccupiedOrUnassigned = entry.sortedPcs + entry.unassignedCustomerPcs;
      const overPurchasedOrReleasedSpare = Math.max(
        0,
        entry.realGotPcs - entry.manualPlannedPcs - customerOccupiedOrUnassigned
      );
      entry.spareStockPcs = entry.manualVerifiedBoughtPcs + overPurchasedOrReleasedSpare;
    }

    return Array.from(map.values());
  }, [purchase, items, itemsState, rowStatusMap]);

  // Overall Financial & Quantity Metrics
  const overallMetrics = useMemo(() => {
    const serverOverall = (purchase as any)?.overallMetrics;
    if ((purchase as any)?.pagination && serverOverall) {
      const totalSortedPcs = Number(serverOverall.totalSortedPcs || 0);
      const totalRejectedPcs = Number(serverOverall.totalRejectedPcs || 0);
      const totalCancelledPcs = Number(serverOverall.totalCancelledPcs || 0);
      const totalSpareStockPcs = Number(serverOverall.totalSpareStockPcs || 0);
      const totalEstimatedCost = Number(serverOverall.totalEstimatedPrice || 0);
      const totalActualCost = Number(serverOverall.totalActualPrice || 0);
      return {
        totalOrderedPcs: Number(serverOverall.totalQuantity || 0),
        totalEligiblePcs: Number(serverOverall.eligibleQuantity || 0),
        totalRealGotPcs: totalSortedPcs + totalCancelledPcs,
        totalSortedPcs,
        totalRejectedPcs,
        totalCancelledPcs,
        totalSpareStockPcs,
        totalEstimatedCost,
        totalActualCost,
        priceDiff: totalActualCost - totalEstimatedCost,
      };
    }

    let totalOrderedPcs = 0;
    let totalEligiblePcs = 0;
    let totalSortedPcs = 0;
    let totalRejectedPcs = 0;
    let totalCancelledPcs = 0;
    let totalEstimatedCost = 0;
    let totalActualCost = 0;

    for (const it of items) {
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id];
      const qty = Number(it.quantity || 1);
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
      } else if (disp === 'CANCELLED') {
        totalCancelledPcs += qty;
        totalActualCost += unitAct * qty;
      } else {
        totalActualCost += unitAct * qty;
      }
    }

    const totalRealGotPcs = totalSortedPcs + totalCancelledPcs;

    const totalSpareStockPcs = itemBreakdownList.reduce(
      (sum, b) => sum + b.spareStockPcs,
      0
    );

    return {
      totalOrderedPcs,
      totalEligiblePcs,
      totalRealGotPcs,
      totalSortedPcs,
      totalRejectedPcs,
      totalCancelledPcs,
      totalSpareStockPcs,
      totalEstimatedCost,
      totalActualCost,
      priceDiff: totalActualCost - totalEstimatedCost,
    };
  }, [purchase, items, itemsState, rowStatusMap, itemBreakdownList]);

  // Top Summary & Filter Card Counts
  const filterCounts = useMemo(() => {
    const sf = (purchase as any)?.filterCounts;
    if ((purchase as any)?.pagination && sf) {
      return {
        ALL: {
          rows: sf.ALL?.rows ?? 0,
          pcs:
            overallMetrics.totalRealGotPcs > 0
              ? overallMetrics.totalRealGotPcs
              : (sf.ALL?.pcs ?? 0),
          orderPcs: sf.ALL?.pcs ?? 0,
        },
        AWAITING_DP: {
          orders: sf.AWAITING_DP?.orders ?? sf.AWAITING_DP?.rows ?? 0,
          rows: sf.AWAITING_DP?.rows ?? 0,
          pcs: sf.AWAITING_DP?.pcs ?? 0,
        },
        SORTED: { rows: sf.SORTED?.rows ?? 0, pcs: sf.SORTED?.pcs ?? 0 },
        BOUGHT: { rows: sf.BOUGHT?.rows ?? 0, pcs: sf.BOUGHT?.pcs ?? 0 },
        TIDAK_DAPAT: { rows: sf.TIDAK_DAPAT?.rows ?? 0, pcs: sf.TIDAK_DAPAT?.pcs ?? 0 },
        CANCELLED: { rows: sf.CANCELLED?.rows ?? 0, pcs: sf.CANCELLED?.pcs ?? 0 },
        TITIP_SIMPAN: { rows: sf.TITIP_SIMPAN?.rows ?? 0, pcs: sf.TITIP_SIMPAN?.pcs ?? 0 },
        SPARE_STOCK: { rows: sf.SPARE_STOCK?.rows ?? 0, pcs: sf.SPARE_STOCK?.pcs ?? 0 },
      };
    }

    const stats = {
      ALL: { rows: 0, pcs: 0, orderPcs: 0 },
      AWAITING_DP: { orders: 0, rows: 0, pcs: 0 },
      SORTED: { rows: 0, pcs: 0 },
      BOUGHT: { rows: 0, pcs: 0 },
      TIDAK_DAPAT: { rows: 0, pcs: 0 },
      CANCELLED: { rows: 0, pcs: 0 },
      TITIP_SIMPAN: { rows: 0, pcs: 0 },
      SPARE_STOCK: { rows: 0, pcs: 0 },
    };

    const awaitingDpOrderSet = new Set<string | number>();

    for (const it of items) {
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id] || 'WAITING_FOR_PURCHASE';
      const qty = Number(it.quantity || 1);
      const allocQty =
        disp === 'SORTED' ? Number(st?.allocated_qty ?? qty) : qty;

      const decision =
        st?.decision ||
        it.decision ||
        (it.status === 'PURCHASED'
          ? 'BOUGHT'
          : it.status === 'UNAVAILABLE'
            ? it.purchase_notes === 'CANCEL_TO_STOCK'
              ? 'CANCELLED'
              : 'REJECTED'
            : 'IDLE');

      stats.ALL.rows += 1;
      stats.ALL.orderPcs += qty;

      if (disp === 'AWAITING_DP') {
        stats.AWAITING_DP.rows += 1;
        stats.AWAITING_DP.pcs += qty;
        const orderKey =
          it.order_number ||
          (it.order_id ? `ORD-${it.order_id}` : null) ||
          (it.customer_name ? `CUST-${it.customer_name}` : `ITEM-${it.id}`);
        awaitingDpOrderSet.add(orderKey);
      }

      const isManualRow = Boolean(
        it.is_manual_purchase || it.order_number === 'STOCK-PURCHASE'
      );
      const isSpareRow = isManualRow
        ? decision === 'BOUGHT' || decision === 'IDLE'
        : decision === 'CANCELLED' || decision === 'IDLE';

      if (isSpareRow) {
        stats.SPARE_STOCK.rows += 1;
        stats.SPARE_STOCK.pcs += qty;
      }

      if (decision === 'BOUGHT') {
        stats.BOUGHT.rows += 1;
        stats.BOUGHT.pcs += allocQty;
      } else if (decision === 'REJECTED') {
        stats.TIDAK_DAPAT.rows += 1;
        stats.TIDAK_DAPAT.pcs += qty;
      } else if (decision === 'CANCELLED') {
        stats.CANCELLED.rows += 1;
        stats.CANCELLED.pcs += qty;
      }

      if (decision !== 'IDLE') {
        stats.SORTED.rows += 1;
        stats.SORTED.pcs += decision === 'BOUGHT' ? allocQty : qty;
      }

      const isKept = Boolean(st ? st.kept_until : it.kept_until);
      if (isKept) {
        stats.TITIP_SIMPAN.rows += 1;
        stats.TITIP_SIMPAN.pcs += allocQty;
      }
    }

    stats.AWAITING_DP.orders = awaitingDpOrderSet.size;
    stats.ALL.pcs =
      overallMetrics.totalRealGotPcs > 0
        ? overallMetrics.totalRealGotPcs
        : stats.ALL.orderPcs;

    return stats;
  }, [purchase, items, itemsState, rowStatusMap, overallMetrics, itemBreakdownList]);

  // Filtered rows for the Allocation Table
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      const st = itemsState[it.id];
      const disp = rowStatusMap[it.id];
      const isKept = Boolean(st ? st.kept_until : it.kept_until);
      const decision =
        st?.decision ||
        it.decision ||
        (it.status === 'PURCHASED'
          ? 'BOUGHT'
          : it.status === 'UNAVAILABLE'
            ? it.purchase_notes === 'CANCEL_TO_STOCK'
              ? 'CANCELLED'
              : 'REJECTED'
            : 'IDLE');

      if (activeStatusFilter === 'TITIP_SIMPAN') {
        if (!isKept) return false;
      } else if (activeStatusFilter === 'AWAITING_DP') {
        if (disp !== 'AWAITING_DP') return false;
      } else if (activeStatusFilter === 'SORTED') {
        if (decision === 'IDLE') return false;
      } else if (activeStatusFilter === 'BOUGHT') {
        if (decision !== 'BOUGHT') return false;
      } else if (activeStatusFilter === 'TIDAK_DAPAT') {
        if (decision !== 'REJECTED') return false;
      } else if (activeStatusFilter === 'CANCELLED') {
        if (decision !== 'CANCELLED') return false;
      } else if (activeStatusFilter === 'SPARE_STOCK') {
        const isManualRow = Boolean(
          it.is_manual_purchase || it.order_number === 'STOCK-PURCHASE'
        );
        const isSpare = isManualRow
          ? decision === 'BOUGHT' || decision === 'IDLE'
          : decision === 'CANCELLED' || decision === 'IDLE';
        if (!isSpare) return false;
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
  }, [items, itemsState, rowStatusMap, activeStatusFilter, activeItemFilter, searchQuery, itemBreakdownList]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeStatusFilter, activeItemFilter, searchQuery, pageSize]);

  const serverPagination = (purchase as any)?.pagination as
    | { total: number; filteredTotal: number; page: number; limit: number; totalPages: number }
    | undefined;

  const totalPages = serverPagination?.totalPages ?? (
    pageSize <= 0 ? 1 : Math.max(1, Math.ceil(filteredItems.length / pageSize))
  );

  const safePage = serverPagination?.page ?? Math.min(currentPage, totalPages);

  const paginatedItems = serverPagination ? items : (
    pageSize <= 0
      ? filteredItems
      : filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize)
  );
  const totalFilteredCount = serverPagination?.filteredTotal ?? filteredItems.length;
  const totalEventRowsCount = serverPagination?.total ?? items.length;

  // Compute remaining pool per (productName, variant, size) from Purchase Sorting & Summary List
  const getRemainingSortingPoolForItem = useCallback(
    (
      targetItem: PurchaseItem,
      stateMap: Record<number, ItemChecklistState> = itemsState
    ): { remaining: number; totalGot: number; unitPrice: number } | null => {
      if (sortingLines.length === 0) return null;
      const targetProd = (targetItem.product_name || 'Unnamed Product').trim().toLowerCase();
      const targetSt = stateMap[targetItem.id];
      const activeVar = (
        targetSt?.variation?.trim() ||
        targetItem.variation?.trim() ||
        targetItem.color?.trim() ||
        'Default'
      ).toLowerCase();
      const activeSize = (
        targetSt?.size?.trim() ||
        targetItem.size?.trim() ||
        '-'
      ).toLowerCase();

      let totalGot = 0;
      let unitPrice = 0;
      for (const line of sortingLines) {
        const lineProd = (line.productName || 'Unnamed Product').trim().toLowerCase();
        if (lineProd !== targetProd) continue;
        const lv = (line.variant || 'Default').trim().toLowerCase();
        const ls = (line.size || '-').trim().toLowerCase();
        if (lv === activeVar && ls === activeSize) {
          totalGot += Math.max(0, Number(line.actualQty || 0));
          if (line.unitPrice > 0) unitPrice = line.unitPrice;
        }
      }

      let allocatedToOthers = 0;
      for (const other of items) {
        if (other.id === targetItem.id) continue;
        const otherProd = (other.product_name || 'Unnamed Product').trim().toLowerCase();
        if (otherProd !== targetProd) continue;
        const otherSt = stateMap[other.id];
        const otherDecision =
          otherSt?.decision ||
          other.decision ||
          (other.status === 'PURCHASED' ? 'BOUGHT' : 'IDLE');
        if (otherDecision !== 'BOUGHT') continue;

        const ov = (
          otherSt?.variation?.trim() ||
          other.variation?.trim() ||
          other.color?.trim() ||
          'Default'
        ).toLowerCase();
        const os = (otherSt?.size?.trim() || other.size?.trim() || '-').toLowerCase();
        if (ov === activeVar && os === activeSize) {
          allocatedToOthers += Math.max(
            0,
            Number(otherSt?.allocated_qty ?? other.quantity ?? 0)
          );
        }
      }

      return {
        remaining: Math.max(0, totalGot - allocatedToOthers),
        totalGot,
        unitPrice,
      };
    },
    [sortingLines, items, itemsState]
  );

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
      return;
    }

    handleItemStateChange(item.id, {
      decision: 'BOUGHT',
      status: 'PURCHASED',
      allocated_qty:
        st?.allocated_qty && st.allocated_qty > 0 ? st.allocated_qty : item.quantity,
    });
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

  const handleSelectCancel = (item: PurchaseItem) => {
    const st = itemsState[item.id];
    const currentDecision = st?.decision || 'IDLE';
    if (currentDecision === 'CANCELLED') {
      // Toggle back to IDLE if clicked again
      handleItemStateChange(item.id, {
        decision: 'IDLE',
        status: hasSortingLines ? 'SORTING' : 'WAITING_PURCHASE',
        allocated_qty: item.quantity,
      });
    } else {
      handleItemStateChange(item.id, {
        decision: 'CANCELLED',
        status: 'UNAVAILABLE',
        allocated_qty: 0,
      });
    }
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
    const alloc = targetItem?.quantity || 1;

    handleItemStateChange(itemId, {
      variation: newVariant,
      size: newSize,
      decision: 'BOUGHT',
      status: 'PURCHASED',
      allocated_qty: alloc,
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
      for (const it of items) {
        if (!it.is_eligible_to_buy) continue;
        const curr = next[it.id];
        if (!curr) continue;
        dirtyItemIdsRef.current.add(it.id);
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
      for (const it of items) {
        const curr = next[it.id];
        if (!curr) continue;
        dirtyItemIdsRef.current.add(it.id);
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
      const dirtyItems = Array.from(dirtyItemIdsRef.current)
        .map((itemId) => {
          const st = itemsState[itemId];
          const it = items.find((x) => x.id === itemId);
          if (!st) return null;
          const decision = st.decision || 'IDLE';
          const isBought = decision === 'BOUGHT';
          const isRejected = decision === 'REJECTED' || decision === 'CANCELLED';
          const allocQty = isRejected ? 0 : st.allocated_qty;
          return {
            id: st.id,
            order_item_id: st.order_item_id ?? it?.order_item_id,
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
            actual_price: st.actual_unit_price,
            kept_until: st.kept_until,
            variation: st.variation,
            size: st.size,
          };
        })
        .filter(Boolean);

      const passedSortingState = (location.state as any)?.sortingLines;
      if (Array.isArray(passedSortingState) && passedSortingState.length > 0) {
        sortingDirtyRef.current = true;
      }

      const payload: any = {
        _paginated: true,
        items: dirtyItems,
      };
      if (metaDirtyRef.current) {
        payload.paymentMethod = paymentMethod || undefined;
        payload.receiptUrl = receiptUrl || undefined;
        payload.shopperId = shopperId ? Number(shopperId) : undefined;
      }
      if (notesDirtyRef.current) {
        payload.notes = notes || undefined;
      }
      if (sortingDirtyRef.current && sortingLines.length > 0) {
        payload.sortingLines = sortingLines;
      }

      await api.put(`/purchases/${purchase.id}`, payload);
      dirtyItemIdsRef.current.clear();
      metaDirtyRef.current = false;
      notesDirtyRef.current = false;
      sortingDirtyRef.current = false;
      await fetchPurchaseDetail();
      setSaveSuccessMsg('Perubahan alokasi pembelian berhasil disimpan!');
      setTimeout(() => setSaveSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || 'Gagal menyimpan perubahan alokasi pembelian.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportChecklistExcel = async () => {
    if (!purchase) return;
    let exportSourceItems = items;
    if (serverPagination && items.length < serverPagination.total) {
      try {
        const res = await api.get(`/purchases/${purchase.id}`);
        if (Array.isArray(res.data?.items)) {
          exportSourceItems = res.data.items;
        }
      } catch {
        // Fallback to currently loaded items
      }
    }
    if (exportSourceItems.length === 0) return;

    const getDecision = (it: PurchaseItem) => {
      const st = itemsState[it.id];
      return (
        st?.decision ||
        it.decision ||
        (it.status === 'PURCHASED'
          ? 'BOUGHT'
          : it.status === 'UNAVAILABLE'
            ? it.purchase_notes === 'CANCEL_TO_STOCK'
              ? 'CANCELLED'
              : 'REJECTED'
            : 'IDLE')
      );
    };

    const getGroupRank = (decision: string) => {
      if (decision === 'BOUGHT') return 1;
      if (decision === 'REJECTED') return 2;
      if (decision === 'CANCELLED') return 3;
      return 4; // IDLE / Not yet allocated
    };

    const sortedItems = [...exportSourceItems].sort((a, b) => {
      const rankA = getGroupRank(getDecision(a));
      const rankB = getGroupRank(getDecision(b));
      if (rankA !== rankB) return rankA - rankB;
      const prodCmp = (a.product_name || '').localeCompare(b.product_name || '');
      if (prodCmp !== 0) return prodCmp;
      return (a.customer_name || '').localeCompare(b.customer_name || '');
    });

    const headers = [
      'Action Group',
      'Customer',
      'Order Number',
      'WA Group',
      'Brand',
      'Item',
      'Variant',
      'Size',
      'Qty Order',
      'Allocated Qty',
      'Harga Item (IDR)',
      'Status',
      'Titip Simpan',
      'Keterangan Variant',
    ];

    const groupRanks: number[] = [];

    const rows = sortedItems.map((it) => {
      const st = itemsState[it.id];
      const decision = getDecision(it);
      const rank = getGroupRank(decision);
      groupRanks.push(rank);

      const disp = rowStatusMap[it.id] || 'WAITING_FOR_PURCHASE';
      const currentVar = st?.variation !== undefined ? st.variation : it.variation;
      const currentSize = st?.size !== undefined ? st.size : it.size;
      const origVar = it.variation || '';
      const origSize = it.size || '';
      const isVariantChanged =
        (currentVar || '').trim().toLowerCase() !== origVar.trim().toLowerCase() ||
        (currentSize || '').trim().toLowerCase() !== origSize.trim().toLowerCase();

      const allocQty =
        decision === 'BOUGHT'
          ? Number(st?.allocated_qty ?? it.quantity)
          : decision === 'REJECTED' || decision === 'CANCELLED'
            ? 0
            : Number(it.quantity || 1);

      const unitPrice =
        st?.actual_unit_price ??
        Number(it.actual_price || it.estimated_price || 0) / (it.quantity || 1);

      const groupLabel =
        rank === 1
          ? isVariantChanged
            ? '1. Bought (Variant Changed)'
            : '1. Bought'
          : rank === 2
            ? '2. Reject (Tidak Dapat)'
            : rank === 3
              ? '3. Cancel (To Stock)'
              : '4. Not Yet Allocated';

      const statusLabel =
        disp === 'SORTED'
          ? 'Sorted'
          : disp === 'TIDAK_DAPAT'
            ? 'Tidak Dapat'
            : disp === 'CANCELLED'
              ? 'Cancel (To Stock)'
              : disp === 'AWAITING_DP'
                ? 'Awaiting DP'
                : disp === 'PURCHASED'
                  ? 'Purchased'
                  : 'Waiting For Purchase';

      const keptDate = st ? st.kept_until : it.kept_until;
      const variantNote = isVariantChanged
        ? `Diubah dari: ${origVar || '-'} / ${origSize || '-'}`
        : '-';

      return [
        groupLabel,
        it.customer_name || '-',
        it.order_number || `ORD-${it.order_id}`,
        it.whatsapp_group_name || '-',
        it.brand_name || '-',
        it.product_name || 'Item',
        currentVar || '-',
        currentSize || '-',
        Number(it.quantity || 1),
        allocQty,
        unitPrice,
        statusLabel,
        keptDate ? `Ya (${String(keptDate).slice(0, 10)})` : 'Tidak',
        variantNote,
      ];
    });

    const pNo = purchase.purchase_number || purchase.purchaseNumber || `PUR-${purchase.id}`;
    const filename = `purchase-checklist-${pNo}-${new Date().toISOString().slice(0, 10)}`;

    exportToExcel(filename, 'Purchase Allocation', headers, rows, {
      getCellStyle: (rowIndex, colIndex) => {
        if (colIndex !== 0 && colIndex !== 11) return undefined;
        const rank = groupRanks[rowIndex];
        if (rank === 1) {
          return {
            fill: { fgColor: { rgb: 'D1FAE5' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '065F46' } },
            alignment: { vertical: 'center', horizontal: 'center' },
          };
        }
        if (rank === 2) {
          return {
            fill: { fgColor: { rgb: 'FFE4E6' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '9F1239' } },
            alignment: { vertical: 'center', horizontal: 'center' },
          };
        }
        if (rank === 3) {
          return {
            fill: { fgColor: { rgb: 'FEF3C7' } },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '92400E' } },
            alignment: { vertical: 'center', horizontal: 'center' },
          };
        }
        return {
          fill: { fgColor: { rgb: 'F1F5F9' } },
          font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '475569' } },
          alignment: { vertical: 'center', horizontal: 'center' },
        };
      },
    });
  };

  const renderRowStatusBadge = (
    status: ChecklistRowDisplayStatus,
    decision?: 'IDLE' | 'BOUGHT' | 'REJECTED' | 'CANCELLED'
  ) => {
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
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
            <Package size={11} className="text-amber-600" />
            Cancel (To Stock)
          </span>
        );
      case 'TIDAK_DAPAT':
        if (decision === 'CANCELLED') {
          return (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
              <Package size={11} className="text-amber-600" />
              Cancel (To Stock)
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 whitespace-nowrap">
            <X size={11} strokeWidth={3} className="text-rose-600" />
            Tidak Dapat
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
  const isAwaitingPurchase = false;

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

        {/* Summary Metrics Bar (Financial metrics) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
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
                  onChange={(e) => {
                    metaDirtyRef.current = true;
                    setShopperId(e.target.value);
                  }}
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
                  onChange={(e) => {
                    metaDirtyRef.current = true;
                    setPaymentMethod(e.target.value);
                  }}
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
                onChange={(e) => {
                  notesDirtyRef.current = true;
                  setNotes(e.target.value);
                }}
              />
            </div>

            <div>
              <label className="label text-xs font-bold">Receipt / Proof of Purchase</label>
              <FileUploadInput
                value={receiptUrl}
                onChange={(val: string) => {
                  metaDirtyRef.current = true;
                  setReceiptUrl(val);
                }}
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

      {/* Top Filter Cards: All Items (Purchased), Awaiting DP (Orders), Sorted (Mapped by Action), Bought, Tidak Dapat, Cancel, Titip Simpan, Spare to Stock */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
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
            <span className="text-xl font-black">{filterCounts.ALL.rows} items</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'ALL' ? 'text-slate-300' : 'text-brand-500'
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
            <span className="text-xl font-black">{filterCounts.AWAITING_DP.orders} orders</span>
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
            setActiveStatusFilter(activeStatusFilter === 'SORTED' ? 'ALL' : 'SORTED')
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'SORTED'
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
              : 'border-indigo-200 bg-indigo-50/50 text-indigo-950 hover:border-indigo-300 hover:bg-indigo-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'SORTED' ? 'text-indigo-100' : 'text-indigo-700'
              }`}
          >
            Sorted
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.SORTED.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'SORTED' ? 'text-indigo-100' : 'text-indigo-700'
                }`}
            >
              {filterCounts.SORTED.pcs} pcs
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(activeStatusFilter === 'BOUGHT' ? 'ALL' : 'BOUGHT')
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'BOUGHT'
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
              : 'border-emerald-200 bg-emerald-50/50 text-emerald-950 hover:border-emerald-300 hover:bg-emerald-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'BOUGHT' ? 'text-emerald-100' : 'text-emerald-700'
              }`}
          >
            Bought
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.BOUGHT.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'BOUGHT' ? 'text-emerald-100' : 'text-emerald-700'
                }`}
            >
              {filterCounts.BOUGHT.pcs} pcs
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
            Tidak Dapat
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
              activeStatusFilter === 'CANCELLED' ? 'ALL' : 'CANCELLED'
            )
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'CANCELLED'
              ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
              : 'border-amber-200 bg-amber-50/60 text-amber-950 hover:border-amber-300 hover:bg-amber-100/70'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${activeStatusFilter === 'CANCELLED' ? 'text-amber-50' : 'text-amber-700'
              }`}
          >
            Cancel
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.CANCELLED.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'CANCELLED' ? 'text-amber-50' : 'text-amber-700'
                }`}
            >
              {filterCounts.CANCELLED.pcs} pcs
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

        <button
          type="button"
          onClick={() =>
            setActiveStatusFilter(
              activeStatusFilter === 'SPARE_STOCK' ? 'ALL' : 'SPARE_STOCK'
            )
          }
          className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${activeStatusFilter === 'SPARE_STOCK'
              ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
              : 'border-teal-200 bg-teal-50/50 text-teal-950 hover:border-teal-300 hover:bg-teal-50'
            }`}
        >
          <span
            className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 ${activeStatusFilter === 'SPARE_STOCK' ? 'text-teal-100' : 'text-teal-700'
              }`}
          >
            <Package size={12} /> Spare to Stock
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-1">
            <span className="text-xl font-black">{filterCounts.SPARE_STOCK.rows}</span>
            <span
              className={`text-xs font-bold ${activeStatusFilter === 'SPARE_STOCK' ? 'text-teal-100' : 'text-teal-700'
                }`}
            >
              {filterCounts.SPARE_STOCK.pcs} pcs
            </span>
          </div>
        </button>
      </div>

      {unverifiedDpPcs > 0 && !isAwaitingPurchase && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800">
          <AlertCircle size={15} className="text-amber-600 shrink-0" />
          <span>
            <strong>{filterCounts.AWAITING_DP.orders} Orders ({unverifiedDpPcs} pcs) Awaiting DP:</strong> Customer belum membayar DP dan bukan Priority VIP. Sebaiknya dialokasikan setelah DP terverifikasi.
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
            {loading && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-cherry-200 bg-cherry-50 px-2.5 py-1 text-[11px] font-bold text-cherry-700">
                <Loader2 size={12} className="animate-spin" />
                <span>Memuat data...</span>
              </span>
            )}
            <span className="text-xs font-semibold text-brand-500">
              Menampilkan <strong>{totalFilteredCount}</strong> dari {totalEventRowsCount} baris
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
            <button
              type="button"
              onClick={handleExportChecklistExcel}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
              title="Export semua data checklist ke Excel (urut: Bought, Reject, Cancel, Not Yet Allocated)"
            >
              <Download size={13} />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Responsive Allocation Table matching Attached Screenshot */}
        <div ref={tableSectionRef} className="relative overflow-x-auto">
          {loading && (
            <div className="pointer-events-none absolute inset-x-0 top-14 z-10 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-cherry-200 bg-white/95 px-4 py-1.5 text-xs font-bold text-cherry-700 shadow-md backdrop-blur-xs">
                <Loader2 size={14} className="animate-spin text-cherry-600" />
                <span>Memuat halaman {currentPage}...</span>
              </div>
            </div>
          )}
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-black uppercase tracking-wider text-brand-700">
                <th className="py-3 px-3 whitespace-nowrap min-w-[200px] max-w-[240px]">Customer & Order</th>
                <th className="py-3 px-3 whitespace-nowrap">Brand</th>
                <th className="py-3 px-3 whitespace-nowrap min-w-[140px] max-w-[220px]">Item</th>
                <th className="py-3 px-3 whitespace-nowrap min-w-[140px] max-w-[200px]">Variant</th>
                <th className="py-3 px-3 whitespace-nowrap min-w-[100px] max-w-[150px]">Size</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Qty</th>
                <th className="py-3 px-3 whitespace-nowrap">Harga Item</th>
                <th className="py-3 px-3 whitespace-nowrap">Status</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Titip Simpan</th>
                <th className="py-3 px-3 whitespace-nowrap text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                Array.from({ length: pageSize > 0 ? Math.min(pageSize, 10) : 10 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} className="animate-pulse bg-white">
                    <td className="py-3.5 px-3">
                      <div className="h-3.5 w-32 rounded bg-slate-200/80 mb-1.5" />
                      <div className="h-2.5 w-24 rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-3"><div className="h-3.5 w-16 rounded bg-slate-200/80" /></td>
                    <td className="py-3.5 px-3"><div className="h-3.5 w-36 rounded bg-slate-200/80" /></td>
                    <td className="py-3.5 px-3"><div className="h-5 w-20 rounded-md bg-slate-100" /></td>
                    <td className="py-3.5 px-3"><div className="h-5 w-12 rounded-md bg-slate-100" /></td>
                    <td className="py-3.5 px-3 text-center"><div className="mx-auto h-4 w-8 rounded bg-slate-200/80" /></td>
                    <td className="py-3.5 px-3"><div className="h-7 w-24 rounded-lg bg-slate-100" /></td>
                    <td className="py-3.5 px-3"><div className="h-5 w-24 rounded-full bg-slate-100" /></td>
                    <td className="py-3.5 px-3 text-center"><div className="mx-auto h-6 w-12 rounded-lg bg-slate-100" /></td>
                    <td className="py-3.5 px-3 text-center"><div className="mx-auto h-7 w-24 rounded-lg bg-slate-100" /></td>
                  </tr>
                ))
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-brand-400 font-medium">
                    Tidak ada item yang sesuai dengan filter yang dipilih.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => {
                  const st = itemsState[item.id];
                  const dispStatus = rowStatusMap[item.id] || 'WAITING_FOR_PURCHASE';
                  const decision =
                    st?.decision ||
                    item.decision ||
                    (item.status === 'PURCHASED'
                      ? 'BOUGHT'
                      : item.status === 'UNAVAILABLE'
                        ? item.purchase_notes === 'CANCEL_TO_STOCK'
                          ? 'CANCELLED'
                          : 'REJECTED'
                        : 'IDLE');
                  const isBought = decision === 'BOUGHT';
                  const isRejected = decision === 'REJECTED';
                  const isCancelled = decision === 'CANCELLED';
                  const isKept = Boolean(st ? st.kept_until : item.kept_until);
                  const currentVar = st?.variation !== undefined ? st.variation : item.variation;
                  const currentSize = st?.size !== undefined ? st.size : item.size;
                  const unitPrice =
                    st?.actual_unit_price ??
                    Number(item.actual_price || item.estimated_price || 0) /
                    (item.quantity || 1);

                  return (
                    <tr
                      key={item.id}
                      className={`transition ${isBought
                          ? 'bg-emerald-50/20 hover:bg-emerald-50/40'
                          : isCancelled
                            ? 'bg-orange-50/25 hover:bg-orange-50/50'
                            : isRejected
                              ? 'bg-rose-50/20 hover:bg-rose-50/40 opacity-80'
                              : 'hover:bg-slate-50/80'
                        }`}
                    >
                      {/* 1. Customer & Order Combined */}
                      <td className="py-3 px-3 min-w-[200px] max-w-[240px]">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-brand-900 leading-tight">
                              {item.customer_name || '-'}
                            </span>
                            {item.is_priority_customer && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-sans font-bold text-amber-800"
                                title="Priority VIP Customer"
                              >
                                <Crown size={9} /> VIP
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                            <span className="font-mono font-bold text-brand-600">
                              {item.order_number || `ORD-${item.order_id}`}
                            </span>
                            {item.whatsapp_group_name && (
                              <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-800">
                                {item.whatsapp_group_name}
                              </span>
                            )}
                          </div>

                          {item.customer_whatsapp && (
                            <div className="text-[10px] text-brand-400">
                              {item.customer_whatsapp}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 2. Brand */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-brand-700">
                          {item.brand_name || '-'}
                        </span>
                      </td>

                      {/* 3. Item */}
                      <td className="py-3 px-3 font-bold text-brand-900 min-w-[140px] max-w-[220px] break-words whitespace-normal leading-snug">
                        {item.product_name || 'Item'}
                      </td>

                      {/* 4. Variant */}
                      <td className="py-3 px-3 min-w-[140px] max-w-[200px] break-words whitespace-normal">
                        <span className="font-semibold text-brand-800 break-words leading-tight">
                          {currentVar || '-'}
                        </span>
                      </td>

                      {/* 5. Size */}
                      <td className="py-3 px-3 min-w-[100px] max-w-[150px] break-words whitespace-normal">
                        <span className="font-semibold text-brand-800 break-words leading-tight">
                          {currentSize || '-'}
                        </span>
                      </td>

                      {/* 6. Qty */}
                      <td className="py-3 px-3 whitespace-nowrap text-center">
                        {item.quantity > 1 && isBought ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={1}
                              max={item.quantity}
                              value={st?.allocated_qty ?? item.quantity}
                              onChange={(e) => {
                                const poolInfo = getRemainingSortingPoolForItem(item);
                                const maxCap = poolInfo
                                  ? Math.min(item.quantity, Math.max(1, poolInfo.remaining))
                                  : item.quantity;
                                const val = Math.max(
                                  1,
                                  Math.min(maxCap, Number(e.target.value || 1))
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
                        {renderRowStatusBadge(dispStatus, decision)}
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

                      {/* 12. Action (Idle Switch Selector: Bought vs Reject vs Cancel) */}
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
                            <span>Bought</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleClickReject(item)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${isRejected
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-rose-700 hover:bg-white/70'
                              }`}
                            title="Tandai Reject (Tidak Dapat di Event — Tidak Masuk Stok) / Ubah Variant"
                          >
                            <X size={12} strokeWidth={2.5} />
                            <span>Reject</span>
                          </button>

                          {!item.is_manual_purchase && (
                            <button
                              type="button"
                              onClick={() => handleSelectCancel(item)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${isCancelled
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-amber-700 hover:bg-amber-100/70'
                                }`}
                              title="Tandai Cancel (Barang Sudah Dibeli Tapi Customer Batal -> Masuk Spare to Stock)"
                            >
                              <Package size={12} strokeWidth={2.5} />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Bar */}
        {totalFilteredCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-brand-500 font-medium">
              <span>
                Menampilkan{' '}
                <strong className="text-brand-800">
                  {pageSize <= 0 ? 1 : (safePage - 1) * pageSize + 1}
                </strong>
                –
                <strong className="text-brand-800">
                  {pageSize <= 0
                    ? totalFilteredCount
                    : Math.min(safePage * pageSize, totalFilteredCount)}
                </strong>{' '}
                dari <strong className="text-brand-800">{totalFilteredCount}</strong> baris
              </span>
              <span className="text-slate-300">|</span>
              <label className="inline-flex items-center gap-1.5">
                <span>Per halaman:</span>
                <select
                  value={pageSize}
                  disabled={loading}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-brand-800 focus:border-cherry-400 focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={0}>Semua</option>
                </select>
              </label>
            </div>

            {pageSize > 0 && totalPages > 1 && (
              <div className="flex items-center gap-1">
                {loading && (
                  <Loader2 size={14} className="animate-spin text-cherry-600 mr-1.5" />
                )}
                <button
                  type="button"
                  disabled={loading || safePage <= 1}
                  onClick={() => handlePageChange(Math.max(1, safePage - 1))}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 bg-white text-brand-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                  title="Halaman sebelumnya"
                >
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(
                    (p) =>
                      p === 1 ||
                      p === totalPages ||
                      Math.abs(p - safePage) <= 1
                  )
                  .reduce<Array<number | 'ellipsis'>>((acc, p, idx, arr) => {
                    if (idx > 0 && p - arr[idx - 1] > 1) acc.push('ellipsis');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((entry, idx) =>
                    entry === 'ellipsis' ? (
                      <span
                        key={`el-${idx}`}
                        className="px-1.5 text-brand-400 font-bold"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={entry}
                        type="button"
                        disabled={loading}
                        onClick={() => handlePageChange(entry)}
                        className={`inline-flex items-center justify-center h-8 min-w-[32px] px-2 rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          entry === safePage
                            ? 'bg-cherry-600 text-white shadow-xs'
                            : 'border border-slate-200 bg-white text-brand-700 hover:bg-slate-50'
                        }`}
                      >
                        {entry}
                      </button>
                    )
                  )}
                <button
                  type="button"
                  disabled={loading || safePage >= totalPages}
                  onClick={() => handlePageChange(Math.min(totalPages, safePage + 1))}
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 bg-white text-brand-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                  title="Halaman berikutnya"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Sticky / Bottom Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-brand-700">
              Bought:{' '}
              <strong className="text-emerald-600 font-black">
                {overallMetrics.totalSortedPcs} pcs
              </strong>
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-brand-700">
              Tidak Dapat:{' '}
              <strong className="text-rose-600 font-black">
                {overallMetrics.totalRejectedPcs} pcs
              </strong>
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-brand-700">
              Cancel:{' '}
              <strong className="text-amber-600 font-black">
                {overallMetrics.totalCancelledPcs} pcs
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

      {/* Purchase Sorting & Summary List Modal (View Only) */}
      <PurchaseSummaryModal
        open={openSortingModal}
        purchase={purchase}
        onClose={() => setOpenSortingModal(false)}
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
