import React, { useMemo, useState } from 'react';
import { MessageSquareText, Pencil, Check, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { date, money, titleCase } from '~/lib/format';
import { StatusBadge } from '~/components/StatusBadge';
import {
  parseProductPriceRules,
  findMatchingVariantPrice,
  calculateUnitServiceFee,
} from '~/lib/pricing-rules';
import { ConfirmDialog } from '~/components/ConfirmDialog';

interface InvoiceA4OrdersTableProps {
  orders: any[];
  settings?: any;
  canEdit?: boolean;
  isEditing?: boolean;
  onToggleEdit?: () => void;
  deletingItemId?: number | null;
  onDeleteItem?: (itemId: number, itemName?: string) => Promise<void>;
}

interface GroupedInvoiceItem {
  id: string;
  isBundle: boolean;
  bundleName?: string;
  name: string;
  brand: string;
  photoUrl?: string;
  totalQty: number;
  totalSubtotal: number;
  fulfillmentStatus?: string;
  items: any[];
}

function groupOrderItems(items: any[]): GroupedInvoiceItem[] {
  if (!items || !items.length) return [];

  const grouped: GroupedInvoiceItem[] = [];
  const bundleBucketMap = new Map<string, any[]>();

  for (const item of items) {
    const bundleName = (item.bundle_name || item.bundleName || '').trim();
    const productId = String(
      item.product_id ??
        item.productId ??
        item.product?.id ??
        item.manual_product_name ??
        item.manualProductName ??
        ''
    );
    const bundleKey = bundleName ? `${productId}___${bundleName}` : '';
    const qty = Number(item.quantity || 1);
    const explicitUnitPrice =
      item.unit_price_foreign ??
      item.unitPriceForeign ??
      item.target_price_idr ??
      item.targetPriceIdr;
    const hasExplicitPrice =
      explicitUnitPrice !== undefined &&
      explicitUnitPrice !== null &&
      explicitUnitPrice !== '';
    const prodSellingPrice = Number(
      item.product?.selling_price ?? item.product?.sellingPrice ?? 0
    );
    const prodRules = parseProductPriceRules(
      item.product?.variant_prices || item.product?.variantPrices
    );
    const resolvedSellPrice = findMatchingVariantPrice(
      prodRules,
      item.variation || item.variant || '',
      item.size || '',
      prodSellingPrice
    );
    const unitPrice = hasExplicitPrice ? Number(explicitUnitPrice) : resolvedSellPrice;
    const subtotal = unitPrice * qty;
    const photo =
      item.photo_url ||
      item.photoUrl ||
      item.product?.image_url ||
      item.product?.imageUrl;
    const brand =
      item.product?.brand_name ||
      item.product?.brandName ||
      item.brand_name ||
      item.brandName ||
      '';

    if (bundleKey) {
      if (!bundleBucketMap.has(bundleKey)) {
        bundleBucketMap.set(bundleKey, []);
      }
      bundleBucketMap.get(bundleKey)!.push({
        ...item,
        _qty: qty,
        _unitPrice: unitPrice,
        _subtotal: subtotal,
        _photo: photo,
        _brand: brand,
        _bundleName: bundleName,
      });
    } else {
      const prodName =
        item.product?.name ||
        item.manual_product_name ||
        item.manualProductName ||
        'Custom Item';
      grouped.push({
        id: String(item.id || Math.random()),
        isBundle: false,
        name: prodName,
        brand: brand || '-',
        photoUrl: photo,
        totalQty: qty,
        totalSubtotal: subtotal,
        fulfillmentStatus: item.fulfillment_status || item.fulfillmentStatus,
        items: [item],
      });
    }
  }

  for (const [bundleKey, bucketItems] of bundleBucketMap.entries()) {
    const firstItem = bucketItems[0];
    const rawProduct = firstItem.product;
    const priceRules = parseProductPriceRules(
      rawProduct?.variant_prices || rawProduct?.variantPrices
    );
    const matchedRule = (priceRules.bundleRules || []).find(
      (b) =>
        (b.name || '').trim().toLowerCase() ===
        firstItem._bundleName.toLowerCase()
    );
    const packCapacity =
      matchedRule && matchedRule.minQty > 0 ? matchedRule.minQty : 3;

    let currentPackItems: any[] = [];
    let currentPackPcs = 0;
    let packIndex = 1;

    for (const it of bucketItems) {
      let remainingQty = it._qty;
      while (remainingQty > 0) {
        const spaceInPack = packCapacity - currentPackPcs;
        const take = Math.min(remainingQty, spaceInPack);

        currentPackItems.push({
          ...it,
          quantity: take,
        });
        currentPackPcs += take;
        remainingQty -= take;

        if (currentPackPcs >= packCapacity) {
          const packSubtotal = currentPackItems.reduce(
            (sum, x) => sum + Number(x._unitPrice || 0) * Number(x.quantity || 1),
            0
          );
          grouped.push({
            id: `bundle-${bundleKey}-pack-${packIndex}-${firstItem.id}`,
            isBundle: true,
            bundleName: firstItem._bundleName,
            name: firstItem._bundleName,
            brand: firstItem._brand || '-',
            photoUrl: firstItem._photo,
            totalQty: currentPackPcs,
            totalSubtotal: packSubtotal,
            fulfillmentStatus:
              firstItem.fulfillment_status || firstItem.fulfillmentStatus,
            items: currentPackItems,
          });
          currentPackItems = [];
          currentPackPcs = 0;
          packIndex++;
        }
      }
    }

    if (currentPackItems.length > 0) {
      const packSubtotal = currentPackItems.reduce(
        (sum, x) => sum + Number(x._unitPrice || 0) * Number(x.quantity || 1),
        0
      );
      grouped.push({
        id: `bundle-${bundleKey}-pack-${packIndex}-${firstItem.id}`,
        isBundle: true,
        bundleName: firstItem._bundleName,
        name: firstItem._bundleName,
        brand: firstItem._brand || '-',
        photoUrl: firstItem._photo,
        totalQty: currentPackPcs,
        totalSubtotal: packSubtotal,
        fulfillmentStatus:
          firstItem.fulfillment_status || firstItem.fulfillmentStatus,
        items: currentPackItems,
      });
    }
  }

  return grouped;
}

export function InvoiceA4OrdersTable({
  orders,
  settings,
  canEdit = false,
  isEditing = false,
  onToggleEdit,
  deletingItemId,
  onDeleteItem,
}: InvoiceA4OrdersTableProps) {
  const [confirmDelete, setConfirmDelete] = useState<{
    id: number;
    name: string;
    orderNumber: string;
  } | null>(null);

  const thCls =
    'px-2.5 py-2 print:px-1.5 print:py-1.5 text-[10px] print:text-[9px] font-extrabold uppercase tracking-wider text-brand-700 border-b border-brand-200 whitespace-nowrap';

  // Build product signature map across the entire invoice to detect duplicate items
  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const link of orders || []) {
      const ord = link.order || {};
      for (const it of ord.items || []) {
        const prodName = String(
          it.product?.name || it.manual_product_name || it.manualProductName || ''
        )
          .trim()
          .toLowerCase();
        const variant = String(it.variation || it.variant || '')
          .trim()
          .toLowerCase();
        const size = String(it.size || '')
          .trim()
          .toLowerCase();
        const key = `${prodName}|${variant}|${size}`;
        if (prodName) {
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
    }
    const dupes = new Set<string>();
    for (const [k, c] of counts.entries()) {
      if (c > 1) dupes.add(k);
    }
    return dupes;
  }, [orders]);

  // Group and sort orders by Event Name (Period)
  const eventGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        eventKey: string;
        eventName: string;
        eventCode: string;
        links: any[];
      }
    >();

    for (const link of orders || []) {
      const order = link.order || {};
      const periodName = order.period?.name || 'General Order';
      const periodCode = order.period?.code || '';
      const eventKey = `${periodName}___${periodCode}`;

      if (!map.has(eventKey)) {
        map.set(eventKey, {
          eventKey,
          eventName: periodName,
          eventCode: periodCode,
          links: [],
        });
      }
      map.get(eventKey)!.links.push(link);
    }

    const groups = Array.from(map.values()).sort((a, b) =>
      a.eventName.localeCompare(b.eventName)
    );

    // Sort orders inside each event by order_number, and items will be sorted by product name
    for (const g of groups) {
      g.links.sort((a, b) => {
        const numA = String(a.order?.order_number || a.order?.orderNumber || '');
        const numB = String(b.order?.order_number || b.order?.orderNumber || '');
        return numA.localeCompare(numB);
      });
    }

    return groups;
  }, [orders]);

  const colCount = isEditing ? 8 : 7;

  return (
    <div className="space-y-2.5">
      {/* Top Action Bar for Integrated Item Edit */}
      {canEdit && onToggleEdit && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50/70 px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs text-brand-700">
            {duplicateKeys.size > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 border border-amber-300 px-2.5 py-1 text-[11px] font-extrabold text-amber-900">
                <AlertTriangle size={13} className="text-amber-700 shrink-0" />
                Terdeteksi item produk serupa/ganda di invoice ini. Cek tabel di bawah.
              </span>
            ) : (
              <span className="font-semibold text-brand-600">
                Kelola daftar item pesanan langsung dari invoice (sebelum pembayaran DP).
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleEdit}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition shadow-2xs ${
              isEditing
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-white text-brand-900 border border-brand-300 hover:bg-brand-100'
            }`}
          >
            {isEditing ? (
              <>
                <Check size={14} /> Selesai Edit Item
              </>
            ) : (
              <>
                <Pencil size={13} className="text-cherry-600" /> Edit / Hapus Item Pesanan
              </>
            )}
          </button>
        </div>
      )}

      {/* Unified Consolidated Financial Table Grouped by Event */}
      <div className="overflow-hidden print:overflow-visible rounded-xl border border-brand-300 bg-white shadow-2xs print:shadow-none">
        <div className="overflow-x-auto print:overflow-visible scrollbar-thin">
          <table className="min-w-full border-collapse text-xs print:text-[10px]">
            <thead className="bg-brand-100/90">
              <tr>
                <th className={`${thCls} text-left`}>Order Number</th>
                <th className={`${thCls} text-left`}>Product Item</th>
                <th className={`${thCls} text-center`}>Qty</th>
                <th className={`${thCls} text-left`}>Fulfillment</th>
                <th className={`${thCls} text-right`}>Harga Item</th>
                <th className={`${thCls} text-right`}>Jastip Fee</th>
                <th className={`${thCls} text-right`}>Total</th>
                {isEditing && (
                  <th className={`${thCls} text-center no-print`}>Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-200/70">
              {eventGroups.map((group) => {
                // Collect rows & fees for this Event
                const feeMap = new Map<string, number>();
                let eventShippingTotal = 0;
                const customerNotesList: Array<{ orderNum: string; note: string }> = [];

                const eventRows: Array<{
                  link: any;
                  order: any;
                  orderNumber: string;
                  orderDate: any;
                  isOrderUnavailable: boolean;
                  row: GroupedInvoiceItem;
                  unitPrice: number;
                  itemJastipFee: number;
                  itemDiscount: number;
                  itemTax: number;
                  lineTotal: number;
                  isDuplicate: boolean;
                }> = [];

                for (const link of group.links) {
                  const order = link.order || {};
                  const orderNumber =
                    order.order_number ||
                    order.orderNumber ||
                    `Order #${order.id || link.order_id}`;
                  const orderDate = order.order_date || order.orderDate;
                  const isOrderUnavailable =
                    order.status === 'UNAVAILABLE' ||
                    (Array.isArray(order.items) &&
                      order.items.length > 0 &&
                      order.items.every(
                        (it: any) =>
                          (it.fulfillment_status || it.fulfillmentStatus) ===
                          'UNAVAILABLE'
                      ));

                  const cNote = order.customer_notes || order.customerNotes;
                  if (cNote) {
                    customerNotesList.push({ orderNum: orderNumber, note: cNote });
                  }

                  const orderServiceFee = isOrderUnavailable
                    ? 0
                    : Number(order.service_fee ?? order.serviceFee ?? 0);
                  const orderDiscount = isOrderUnavailable
                    ? 0
                    : Number(order.discount ?? 0);
                  const feeMode =
                    order.service_fee_mode || order.serviceFeeMode || 'AUTO';
                  const isReseller = feeMode === 'AUTO_RESELLER';
                  const feeRules = isReseller
                    ? settings?.feeRulesReseller || settings?.feeRules
                    : settings?.feeRules;

                  // Group items and sort by product name
                  const groupedItems = groupOrderItems(order.items || []).sort(
                    (a, b) => a.name.localeCompare(b.name)
                  );

                  // Calculate raw auto jastip fees per row so they sum cleanly to orderServiceFee
                  const rawAutoFees = groupedItems.map((r) => {
                    const isRowUnavail =
                      isOrderUnavailable || r.fulfillmentStatus === 'UNAVAILABLE';
                    if (isRowUnavail) return 0;
                    if (r.isBundle) {
                      return r.items.reduce((s: number, it: any) => {
                        const uPrice = Number(it._unitPrice || it.unit_price_foreign || 0);
                        const q = Number(it.quantity || 1);
                        return s + calculateUnitServiceFee(uPrice, feeRules) * q;
                      }, 0);
                    }
                    const uPrice =
                      r.totalQty > 0 ? Math.round(r.totalSubtotal / r.totalQty) : 0;
                    return calculateUnitServiceFee(uPrice, feeRules) * r.totalQty;
                  });

                  const sumRawAutoFee = rawAutoFees.reduce((a, b) => a + b, 0);

                  groupedItems.forEach((r, idx) => {
                    const isRowUnavail =
                      isOrderUnavailable || r.fulfillmentStatus === 'UNAVAILABLE';
                    const qty = r.totalQty;
                    const subtotal = isRowUnavail ? 0 : r.totalSubtotal;
                    const unitPrice =
                      qty > 0 ? Math.round(r.totalSubtotal / qty) : 0;

                    let itemJastipFee = 0;
                    if (!isRowUnavail && orderServiceFee > 0) {
                      if (sumRawAutoFee > 0) {
                        if (Math.abs(sumRawAutoFee - orderServiceFee) <= 10) {
                          itemJastipFee = rawAutoFees[idx];
                        } else {
                          itemJastipFee = Math.round(
                            (rawAutoFees[idx] / sumRawAutoFee) * orderServiceFee
                          );
                        }
                      } else {
                        itemJastipFee = Math.round(
                          orderServiceFee / groupedItems.length
                        );
                      }
                    }

                    const itemDiscount =
                      !isRowUnavail && idx === 0 ? orderDiscount : 0;
                    const itemTax = 0;
                    const lineTotal = isRowUnavail
                      ? 0
                      : Math.max(0, subtotal + itemJastipFee - itemDiscount + itemTax);

                    // Check if any underlying item is duplicate
                    const isDuplicate = r.items.some((it: any) => {
                      const pName = String(
                        it.product?.name ||
                          it.manual_product_name ||
                          it.manualProductName ||
                          ''
                      )
                        .trim()
                        .toLowerCase();
                      const v = String(it.variation || it.variant || '')
                        .trim()
                        .toLowerCase();
                      const s = String(it.size || '')
                        .trim()
                        .toLowerCase();
                      return duplicateKeys.has(`${pName}|${v}|${s}`);
                    });

                    eventRows.push({
                      link,
                      order,
                      orderNumber,
                      orderDate,
                      isOrderUnavailable,
                      row: r,
                      unitPrice,
                      itemJastipFee,
                      itemDiscount,
                      itemTax,
                      lineTotal,
                      isDuplicate,
                    });
                  });

                  if (!isOrderUnavailable) {
                    const ship = Number(
                      order.customer_shipping ??
                        order.customerShipping ??
                        order.local_shipping ??
                        order.localShipping ??
                        0
                    );
                    eventShippingTotal += ship;

                    const rawAdditionalFees =
                      order.additional_fees ?? order.additionalFees;
                    const additionalFeesList: any[] = Array.isArray(rawAdditionalFees)
                      ? rawAdditionalFees
                      : Number(order.additional_fee ?? order.additionalFee ?? 0) > 0
                        ? [
                            {
                              type: 'Additional Surcharge',
                              amount: Number(
                                order.additional_fee ?? order.additionalFee
                              ),
                            },
                          ]
                        : [];

                    for (const af of additionalFeesList) {
                      const feeName =
                        af.type === 'Other'
                          ? af.customName || 'Other Additional Fee'
                          : af.type;
                      const amt = Number(af.amount || 0);
                      if (amt > 0) {
                        feeMap.set(feeName, (feeMap.get(feeName) || 0) + amt);
                      }
                    }
                  }
                }

                // Sort event rows by Product Name then Order Number so duplicate items appear right next to each other!
                eventRows.sort((a, b) => {
                  const nameCmp = a.row.name.localeCompare(b.row.name);
                  if (nameCmp !== 0) return nameCmp;
                  return a.orderNumber.localeCompare(b.orderNumber);
                });

                const eventItemsTotal = eventRows.reduce(
                  (sum, er) => sum + er.lineTotal,
                  0
                );
                const eventExtraFeesTotal = Array.from(feeMap.values()).reduce(
                  (sum, v) => sum + v,
                  0
                );
                const eventGrandTotal =
                  eventItemsTotal + eventExtraFeesTotal + eventShippingTotal;

                return (
                  <React.Fragment key={group.eventKey}>
                    {/* Event Headline Banner Row */}
                    <tr className="bg-amber-200/85 border-y border-amber-300">
                      <td
                        colSpan={colCount}
                        className="px-3 py-1.5 font-black text-brand-950 uppercase tracking-wide text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span>
                            {group.eventName}
                            {group.eventCode ? (
                              <span className="ml-2 font-bold text-brand-700 text-[10px]">
                                ({group.eventCode})
                              </span>
                            ) : null}
                          </span>
                          <span className="text-[10px] font-bold text-brand-700">
                            {eventRows.length} Item(s)
                          </span>
                        </div>
                      </td>
                    </tr>

                    {/* Customer Notes inside Event if any */}
                    {customerNotesList.map((cn, cIdx) => (
                      <tr
                        key={`note-${cIdx}`}
                        className="bg-amber-50/60 border-b border-amber-200/70"
                      >
                        <td colSpan={colCount} className="px-3 py-1.5 text-[11px]">
                          <div className="flex items-center gap-1.5 text-amber-900">
                            <MessageSquareText
                              size={13}
                              className="text-amber-600 shrink-0"
                            />
                            <span className="font-bold">
                              Note ({cn.orderNum}):
                            </span>
                            <span>{cn.note}</span>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {/* Product Item Rows for this Event */}
                    {eventRows.map((er) => {
                      const {
                        row,
                        orderNumber,
                        isOrderUnavailable,
                        unitPrice,
                        itemJastipFee,
                        itemDiscount,
                        itemTax,
                        lineTotal,
                        isDuplicate,
                      } = er;
                      const isRowUnavail =
                        isOrderUnavailable ||
                        row.fulfillmentStatus === 'UNAVAILABLE';
                      const firstItem = row.items[0];
                      const specs = [
                        firstItem?.variation || firstItem?.variant,
                        firstItem?.size ? `Size: ${firstItem.size}` : null,
                        firstItem?.color,
                      ]
                        .filter(Boolean)
                        .join(' • ');

                      return (
                        <tr
                          key={`${orderNumber}-${row.id}`}
                          className={`transition-colors ${
                            isRowUnavail
                              ? 'bg-rose-50/40 text-rose-900'
                              : isDuplicate && isEditing
                                ? 'bg-amber-50/70 hover:bg-amber-100/60'
                                : 'hover:bg-brand-50/50'
                          }`}
                        >
                          <td className="px-2.5 py-2 font-extrabold text-brand-900 whitespace-nowrap align-top">
                            <div className="flex flex-col">
                              <span
                                className={
                                  isRowUnavail ? 'line-through text-rose-800' : ''
                                }
                              >
                                {orderNumber}
                              </span>
                              {isDuplicate && (
                                <span className="no-print mt-0.5 inline-flex w-fit items-center rounded bg-amber-100 border border-amber-300 px-1.5 py-0.2 text-[9px] font-black text-amber-900">
                                  Duplikat?
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-2.5 py-2 align-top">
                            <div className="flex items-start gap-2">
                              {row.photoUrl && (
                                <img
                                  src={row.photoUrl}
                                  className="h-7 w-7 rounded-md object-cover ring-1 ring-brand-100 shrink-0 mt-0.5"
                                  alt=""
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p
                                    className={`font-extrabold break-words ${
                                      isRowUnavail
                                        ? 'line-through text-rose-800'
                                        : 'text-brand-950'
                                    }`}
                                  >
                                    {row.name}
                                    {specs ? ` – ${specs}` : ''}
                                  </p>
                                  {row.isBundle && (
                                    <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.2 text-[9px] font-black uppercase tracking-wider shrink-0">
                                      Bundle Promo
                                    </span>
                                  )}
                                </div>
                                {row.brand && (
                                  <p className="text-[10px] font-semibold text-brand-500 mt-0.5">
                                    {row.brand}
                                  </p>
                                )}
                                {row.isBundle && (
                                  <div className="mt-1 space-y-0.5 text-[10px] text-brand-600">
                                    {row.items.map((it: any, bIdx: number) => {
                                      const itName =
                                        it.product?.name ||
                                        it.manual_product_name ||
                                        it.manualProductName ||
                                        'Item';
                                      const itSpec = [
                                        it.product?.brand_name || it.brand_name,
                                        it.variation || it.variant,
                                        it.size ? `Size: ${it.size}` : null,
                                        it.color,
                                      ]
                                        .filter(Boolean)
                                        .join(' • ');
                                      return (
                                        <div
                                          key={bIdx}
                                          className="flex items-center justify-between gap-2"
                                        >
                                          <span>
                                            • {itName}{' '}
                                            {itSpec ? `(${itSpec})` : ''} x
                                            {it.quantity || 1}
                                          </span>
                                          {isEditing && onDeleteItem && it.id && (
                                            <button
                                              type="button"
                                              disabled={deletingItemId === it.id}
                                              onClick={() =>
                                                setConfirmDelete({
                                                  id: it.id,
                                                  name: `${itName} (${itSpec || 'Bundle'})`,
                                                  orderNumber,
                                                })
                                              }
                                              className="no-print text-rose-600 hover:text-rose-800 font-bold text-[10px] underline"
                                            >
                                              Hapus
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-2.5 py-2 text-center font-bold align-top">
                            {row.totalQty}
                          </td>

                          <td className="px-2.5 py-2 align-top">
                            <StatusBadge
                              value={
                                isOrderUnavailable
                                  ? 'UNAVAILABLE'
                                  : row.fulfillmentStatus || 'AVAILABLE'
                              }
                            />
                          </td>

                          <td className="px-2.5 py-2 text-right whitespace-nowrap align-top">
                            <span
                              className={
                                isRowUnavail ? 'line-through text-rose-400' : ''
                              }
                            >
                              {money(unitPrice)}
                            </span>
                          </td>

                          <td className="px-2.5 py-2 text-right whitespace-nowrap font-medium text-brand-800 align-top">
                            {money(itemJastipFee)}
                          </td>

                          <td className="px-2.5 py-2 text-right whitespace-nowrap font-black text-brand-950 align-top">
                            {isRowUnavail ? (
                              <span className="text-rose-700">{money(0)}</span>
                            ) : (
                              money(lineTotal)
                            )}
                          </td>

                          {isEditing && (
                            <td className="px-2.5 py-2 text-center align-top no-print">
                              {!row.isBundle && firstItem?.id && (
                                <button
                                  type="button"
                                  disabled={deletingItemId === firstItem.id}
                                  onClick={() =>
                                    setConfirmDelete({
                                      id: firstItem.id,
                                      name: `${row.name}${specs ? ` (${specs})` : ''}`,
                                      orderNumber,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2 py-1 text-[10px] font-black text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                                  title="Hapus item ini dari pesanan & invoice"
                                >
                                  {deletingItemId === firstItem.id ? (
                                    <Loader2 size={12} className="animate-spin" />
                                  ) : (
                                    <Trash2 size={12} />
                                  )}
                                  <span>Hapus</span>
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {/* Additional Fees & Shipping Rows for this Event (if any) */}
                    {Array.from(feeMap.entries()).map(([feeName, feeAmt], fIdx) => (
                      <tr
                        key={`fee-${group.eventKey}-${fIdx}`}
                        className="bg-brand-50/40 text-[11px]"
                      >
                        <td
                          colSpan={colCount - 1}
                          className="px-3 py-1.5 text-left font-bold text-amber-900 whitespace-nowrap"
                        >
                          {feeName}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-black text-amber-900 whitespace-nowrap">
                          {money(feeAmt)}
                        </td>
                      </tr>
                    ))}

                    {eventShippingTotal > 0 && (
                      <tr className="bg-brand-50/40 text-[11px]">
                        <td
                          colSpan={colCount - 1}
                          className="px-3 py-1.5 text-left font-bold text-sky-900 whitespace-nowrap"
                        >
                          Estimated Shipping (Ongkir)
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-black text-sky-900 whitespace-nowrap">
                          {money(eventShippingTotal)}
                        </td>
                      </tr>
                    )}

                    {/* Subtotal Row for this Event */}
                    <tr className="bg-brand-50/90 border-t border-brand-200 text-brand-950 font-black">
                      <td
                        colSpan={colCount - 1}
                        className="px-3 py-2 text-left uppercase text-xs tracking-wide whitespace-nowrap"
                      >
                        Total {group.eventName}
                      </td>
                      <td className="px-2.5 py-2 text-right font-black text-xs text-brand-950 whitespace-nowrap">
                        {money(eventGrandTotal)}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Dialog for Deleting Order Item */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Hapus Item dari Invoice & Order?"
        message={
          confirmDelete
            ? `Apakah Anda yakin ingin menghapus "${confirmDelete.name}" pada pesanan ${confirmDelete.orderNumber}? Item ini juga akan terhapus permanen dari daftar Customer Orders, total tagihan akan dihitung ulang, dan status invoice akan dikembalikan ke Issued.`
            : ''
        }
        loading={Boolean(deletingItemId)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete || !onDeleteItem) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          await onDeleteItem(target.id, target.name);
        }}
      />
    </div>
  );
}
