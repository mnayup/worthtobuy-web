import type {
  Purchase,
  PurchaseItem,
  BulkSortingLine,
  ChecklistRowDisplayStatus,
} from '../types';
import type { ItemChecklistState } from '../components/purchase-items-checklist';

export function getChecklistRowDisplayStatus(
  item: PurchaseItem,
  state?: ItemChecklistState,
  hasSortingLines = false
): ChecklistRowDisplayStatus {
  const decision =
    state?.decision ||
    item.decision ||
    (state?.status === 'PURCHASED' || item.status === 'PURCHASED'
      ? 'BOUGHT'
      : state?.status === 'UNAVAILABLE' || item.status === 'UNAVAILABLE'
        ? item.purchase_notes === 'CANCEL_TO_STOCK'
          ? 'CANCELLED'
          : 'REJECTED'
        : 'IDLE');

  if (decision === 'BOUGHT') return 'SORTED';
  if (decision === 'CANCELLED') return 'CANCELLED';
  if (decision === 'REJECTED') return 'TIDAK_DAPAT';
  if (!item.is_eligible_to_buy) return 'AWAITING_DP';
  if (
    item.status === 'SORTING' ||
    state?.status === 'SORTING' ||
    hasSortingLines
  ) {
    return 'PURCHASED';
  }
  return 'WAITING_FOR_PURCHASE';
}

export function buildInitialSortingLines(
  items: PurchaseItem[] = [],
  itemsState?: Record<number, ItemChecklistState>
): BulkSortingLine[] {
  const map = new Map<string, BulkSortingLine>();

  for (const it of items) {
    const st = itemsState?.[it.id];
    const prodName = (it.product_name || 'Unnamed Product').trim();
    const origVariant = it.variation?.trim() || it.color?.trim() || 'Default';
    const origSize = it.size?.trim() || '-';
    const activeVariant =
      st?.variation !== undefined ? st.variation?.trim() || 'Default' : origVariant;
    const activeSize =
      st?.size !== undefined ? st.size?.trim() || '-' : origSize;

    const normProd = prodName.toLowerCase();
    const origKey = `${normProd}__${origVariant.toLowerCase()}__${origSize.toLowerCase()}`;
    const activeKey = `${normProd}__${activeVariant.toLowerCase()}__${activeSize.toLowerCase()}`;

    const qty = Number(it.quantity || 1);
    const unitPrice =
      st?.actual_unit_price !== undefined && st.actual_unit_price > 0
        ? st.actual_unit_price
        : Number(it.actual_price || it.estimated_price || 0) / (qty || 1);

    const decision: 'IDLE' | 'BOUGHT' | 'REJECTED' | 'CANCELLED' =
      st?.decision ||
      it.decision ||
      (it.status === 'PURCHASED'
        ? 'BOUGHT'
        : it.status === 'UNAVAILABLE'
          ? it.purchase_notes === 'CANCEL_TO_STOCK'
            ? 'CANCELLED'
            : 'REJECTED'
          : 'IDLE');

    const realGotQty =
      decision === 'BOUGHT'
        ? Math.max(0, Number(st?.allocated_qty ?? qty))
        : decision === 'CANCELLED'
          ? qty
          : 0;

    const existingOrig = map.get(origKey);
    if (existingOrig) {
      existingOrig.plannedQty += qty;
    } else {
      map.set(origKey, {
        key: origKey,
        productId: it.product_id,
        productName: prodName,
        brandName: it.brand_name,
        variant: origVariant,
        size: origSize,
        plannedQty: qty,
        actualQty: 0,
        unitPrice,
        isAdditional: false,
      });
    }

    if (realGotQty > 0) {
      const existingActive = map.get(activeKey);
      if (existingActive) {
        existingActive.actualQty += realGotQty;
        if (unitPrice > 0) existingActive.unitPrice = unitPrice;
      } else {
        map.set(activeKey, {
          key: activeKey,
          productId: it.product_id,
          productName: prodName,
          brandName: it.brand_name,
          variant: activeVariant,
          size: activeSize,
          plannedQty: 0,
          actualQty: realGotQty,
          unitPrice,
          isAdditional: activeKey !== origKey,
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    const cmpProd = a.productName.localeCompare(b.productName);
    if (cmpProd !== 0) return cmpProd;
    const cmpVar = a.variant.localeCompare(b.variant);
    if (cmpVar !== 0) return cmpVar;
    return a.size.localeCompare(b.size);
  });
}

export function buildInitialItemsState(
  items: PurchaseItem[] = []
): Record<number, ItemChecklistState> {
  const initial: Record<number, ItemChecklistState> = {};
  items.forEach((item) => {
    const qty = item.quantity || 1;
    const act = Number(item.actual_price ?? item.estimated_price ?? 0);
    const est = Number(item.estimated_price ?? 0);
    const decision: 'IDLE' | 'BOUGHT' | 'REJECTED' | 'CANCELLED' =
      item.decision ||
      (item.status === 'PURCHASED'
        ? 'BOUGHT'
        : item.status === 'UNAVAILABLE'
          ? item.purchase_notes === 'CANCEL_TO_STOCK'
            ? 'CANCELLED'
            : 'REJECTED'
          : 'IDLE');
    initial[item.id] = {
      id: item.id,
      order_item_id: item.order_item_id || item.id,
      status: (item.status as any) || 'WAITING_PURCHASE',
      decision,
      allocated_qty: item.status === 'UNAVAILABLE' ? 0 : item.quantity,
      max_qty: item.quantity,
      actual_unit_price: act > 0 ? act / qty : est / qty,
      estimated_unit_price: est / qty,
      kept_until: item.kept_until || null,
      variation: item.variation || null,
      size: item.size || null,
    };
  });
  return initial;
}

export function computePurchaseMetrics(
  items: PurchaseItem[] = [],
  itemsState: Record<number, ItemChecklistState>
) {
  let actualBought = 0;
  let rejectedCount = 0;
  let refundedCount = 0;
  let computedActualPrice = 0;
  let computedEstimatedPrice = 0;

  items.forEach((it) => {
    const st = itemsState[it.id];
    const unitEst = Number(it.estimated_price || 0) / (it.quantity || 1);
    const hasDp = Boolean(it.has_paid_dp);

    if (st) {
      if (st.status === 'PURCHASED') {
        actualBought += st.allocated_qty;
        computedActualPrice += st.actual_unit_price * st.allocated_qty;
        computedEstimatedPrice += unitEst * st.allocated_qty;
        if (st.allocated_qty < it.quantity) {
          const shortQty = it.quantity - st.allocated_qty;
          rejectedCount += shortQty;
          if (hasDp) refundedCount += shortQty;
        }
      } else if (st.status === 'UNAVAILABLE') {
        rejectedCount += it.quantity;
        if (hasDp) refundedCount += it.quantity;
      }
    } else {
      if (it.status === 'PURCHASED') {
        actualBought += it.quantity;
        computedActualPrice += Number(it.actual_price || 0);
        computedEstimatedPrice += Number(it.estimated_price || 0);
      } else if (it.status === 'UNAVAILABLE') {
        rejectedCount += it.quantity;
        if (hasDp) refundedCount += it.quantity;
      }
    }
  });

  return { actualBought, rejectedCount, refundedCount, computedActualPrice, computedEstimatedPrice };
}

export function applySortingToCustomerItems(
  items: PurchaseItem[] = [],
  sortingLines: BulkSortingLine[] = [],
  prevState: Record<number, ItemChecklistState> = {}
): Record<number, ItemChecklistState> {
  const nextState: Record<number, ItemChecklistState> = { ...prevState };

  // Build available pool per (normProd, normVariant, normSize)
  const poolMap = new Map<string, { remaining: number; unitPrice: number }>();
  for (const line of sortingLines) {
    const normProd = (line.productName || 'Unnamed Product').trim().toLowerCase();
    const normVar = (line.variant || 'Default').trim().toLowerCase();
    const normSize = (line.size || '-').trim().toLowerCase();
    const key = `${normProd}__${normVar}__${normSize}`;
    const existing = poolMap.get(key);
    if (existing) {
      existing.remaining += Math.max(0, Number(line.actualQty || 0));
      if (line.unitPrice > 0) existing.unitPrice = line.unitPrice;
    } else {
      poolMap.set(key, {
        remaining: Math.max(0, Number(line.actualQty || 0)),
        unitPrice: Math.max(0, Number(line.unitPrice || 0)),
      });
    }
  }

  // Sort customer items by priority: VIP first, then DP paid, then by id
  const sortedItems = [...items].sort((a, b) => {
    const aScore = (a.is_priority_customer ? 2 : 0) + (a.has_paid_dp ? 1 : 0);
    const bScore = (b.is_priority_customer ? 2 : 0) + (b.has_paid_dp ? 1 : 0);
    if (bScore !== aScore) return bScore - aScore;
    return a.id - b.id;
  });

  for (const item of sortedItems) {
    const current = nextState[item.id] || {
      id: item.id,
      order_item_id: item.order_item_id || item.id,
      status: (item.status as any) || 'WAITING_PURCHASE',
      allocated_qty: item.quantity,
      max_qty: item.quantity,
      actual_unit_price: Number(item.actual_price ?? item.estimated_price ?? 0) / (item.quantity || 1),
      estimated_unit_price: Number(item.estimated_price ?? 0) / (item.quantity || 1),
      kept_until: item.kept_until || null,
      variation: item.variation || null,
      size: item.size || null,
    };

    const existingDecision =
      current.decision ||
      item.decision ||
      (item.status === 'PURCHASED'
        ? 'BOUGHT'
        : item.status === 'UNAVAILABLE'
          ? item.purchase_notes === 'CANCEL_TO_STOCK'
            ? 'CANCELLED'
            : 'REJECTED'
          : 'IDLE');

    const isUnavailableDecision =
      existingDecision === 'REJECTED' || existingDecision === 'CANCELLED';

    const prodName = (item.product_name || 'Unnamed Product').trim().toLowerCase();
    const activeVar = (current.variation?.trim() || item.variation?.trim() || item.color?.trim() || 'Default').toLowerCase();
    const activeSize = (current.size?.trim() || item.size?.trim() || '-').toLowerCase();
    const key = `${prodName}__${activeVar}__${activeSize}`;

    const pool = poolMap.get(key);
    if (pool) {
      const alloc = Math.min(item.quantity, pool.remaining);
      pool.remaining = Math.max(0, pool.remaining - alloc);
      nextState[item.id] = {
        ...current,
        decision: existingDecision,
        allocated_qty: isUnavailableDecision ? 0 : alloc > 0 ? alloc : item.quantity,
        status:
          existingDecision === 'BOUGHT'
            ? 'PURCHASED'
            : isUnavailableDecision
              ? 'UNAVAILABLE'
              : 'SORTING',
        actual_unit_price: pool.unitPrice > 0 ? pool.unitPrice : current.actual_unit_price,
      };
    } else {
      nextState[item.id] = {
        ...current,
        decision: existingDecision,
        allocated_qty: isUnavailableDecision ? 0 : item.quantity,
        status:
          existingDecision === 'BOUGHT'
            ? 'PURCHASED'
            : isUnavailableDecision
              ? 'UNAVAILABLE'
              : 'SORTING',
      };
    }
  }

  return nextState;
}

