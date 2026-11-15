import React, { useMemo } from 'react';
import { MessageSquareText } from 'lucide-react';
import { money } from '~/lib/format';
import {
  parseProductPriceRules,
  findMatchingVariantPrice,
  calculateUnitServiceFee,
} from '~/lib/pricing-rules';
import { StatusBadge } from '~/components/StatusBadge';

interface PublicInvoiceOrdersTableProps {
  orders: any[];
  bankSettings?: any;
}

interface GroupedPublicInvoiceItem {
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

function groupPublicOrderItems(items: any[]): GroupedPublicInvoiceItem[] {
  if (!items || !items.length) return [];

  const grouped: GroupedPublicInvoiceItem[] = [];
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
    const rawUnitPrice = Number(
      item.unit_price_foreign ??
        item.unitPriceForeign ??
        item.target_price_idr ??
        item.targetPriceIdr ??
        0
    );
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
    const unitPrice = rawUnitPrice > 0 ? rawUnitPrice : resolvedSellPrice;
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
        'Ordered Item';
      grouped.push({
        id: String(item.id || Math.random()),
        isBundle: false,
        name: prodName,
        brand,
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

export function PublicInvoiceOrdersTable({
  orders,
  bankSettings,
}: PublicInvoiceOrdersTableProps) {
  if (!orders || orders.length === 0) return null;

  const thCls =
    'px-2.5 py-2 text-[10px] font-extrabold uppercase tracking-wider text-brand-700 border-b border-brand-200 whitespace-nowrap';

  // Group and sort orders by Event Name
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

    for (const g of groups) {
      g.links.sort((a, b) => {
        const numA = String(a.order?.order_number || a.order?.orderNumber || '');
        const numB = String(b.order?.order_number || b.order?.orderNumber || '');
        return numA.localeCompare(numB);
      });
    }

    return groups;
  }, [orders]);

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-black uppercase tracking-wider text-brand-900">
        Order Items & Breakdown (Rincian Pesanan)
      </h2>

      {/* Desktop Consolidated Financial Table Grouped by Event */}
      <div className="hidden md:block overflow-hidden rounded-2xl border border-brand-200/90 bg-white shadow-2xs">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="min-w-full border-collapse text-xs">
            <thead className="bg-brand-100/90">
              <tr>
                <th className={`${thCls} text-left`}>Order Number</th>
                <th className={`${thCls} text-left`}>Product Item</th>
                <th className={`${thCls} text-center`}>Qty</th>
                <th className={`${thCls} text-left`}>Fulfillment</th>
                <th className={`${thCls} text-right`}>Harga Item</th>
                <th className={`${thCls} text-right`}>Jastip Fee</th>
                <th className={`${thCls} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-200/70">
              {eventGroups.map((group) => {
                const feeMap = new Map<string, number>();
                let eventShippingTotal = 0;
                const customerNotesList: Array<{ orderNum: string; note: string }> = [];

                const eventRows: Array<{
                  orderNumber: string;
                  isOrderUnavailable: boolean;
                  row: GroupedPublicInvoiceItem;
                  unitPrice: number;
                  itemJastipFee: number;
                  itemDiscount: number;
                  itemTax: number;
                  lineTotal: number;
                }> = [];

                for (const link of group.links) {
                  const order = link.order || {};
                  const orderNumber =
                    order.order_number ||
                    order.orderNumber ||
                    `Order #${link.order_id}`;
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
                    ? bankSettings?.feeRulesReseller || bankSettings?.feeRules
                    : bankSettings?.feeRules;

                  const groupedItems = groupPublicOrderItems(order.items || []).sort(
                    (a, b) => a.name.localeCompare(b.name)
                  );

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

                    eventRows.push({
                      orderNumber,
                      isOrderUnavailable,
                      row: r,
                      unitPrice,
                      itemJastipFee,
                      itemDiscount,
                      itemTax,
                      lineTotal,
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
                    <tr className="bg-amber-200/85 border-y border-amber-300">
                      <td
                        colSpan={7}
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

                    {customerNotesList.map((cn, cIdx) => (
                      <tr
                        key={`note-${cIdx}`}
                        className="bg-amber-50/60 border-b border-amber-200/70"
                      >
                        <td colSpan={7} className="px-3 py-1.5 text-[11px]">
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
                          className={
                            isRowUnavail
                              ? 'bg-rose-50/40 text-rose-900'
                              : 'hover:bg-brand-50/50'
                          }
                        >
                          <td className="px-2.5 py-2 font-extrabold text-brand-900 whitespace-nowrap align-top">
                            <span
                              className={
                                isRowUnavail ? 'line-through text-rose-800' : ''
                              }
                            >
                              {orderNumber}
                            </span>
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
                                        it.variation || it.variant,
                                        it.size ? `Size: ${it.size}` : null,
                                        it.color,
                                      ]
                                        .filter(Boolean)
                                        .join(' • ');
                                      return (
                                        <div key={bIdx}>
                                          • {itName} {itSpec ? `(${itSpec})` : ''} x
                                          {it.quantity || 1}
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
                        </tr>
                      );
                    })}

                    {Array.from(feeMap.entries()).map(([feeName, feeAmt], fIdx) => (
                      <tr
                        key={`fee-${group.eventKey}-${fIdx}`}
                        className="bg-brand-50/40 text-[11px]"
                      >
                        <td
                          colSpan={6}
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
                          colSpan={6}
                          className="px-3 py-1.5 text-left font-bold text-sky-900 whitespace-nowrap"
                        >
                          Estimated Shipping (Ongkir)
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-black text-sky-900 whitespace-nowrap">
                          {money(eventShippingTotal)}
                        </td>
                      </tr>
                    )}

                    <tr className="bg-brand-50/90 border-t border-brand-200 text-brand-950 font-black">
                      <td
                        colSpan={6}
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

      {/* Mobile Screen Event-Grouped Cards (Complete Item Details Without Truncation) */}
      <div className="md:hidden space-y-4">
        {eventGroups.map((group) => {
          const feeMap = new Map<string, number>();
          let eventShippingTotal = 0;
          let eventItemsSubtotal = 0;
          let eventServiceFeeTotal = 0;

          const mobileRows: Array<{
            orderNumber: string;
            isOrderUnavailable: boolean;
            row: GroupedPublicInvoiceItem;
            unitPrice: number;
            itemJastipFee: number;
            lineTotal: number;
          }> = [];

          for (const link of group.links) {
            const order = link.order || {};
            const orderNumber =
              order.order_number || order.orderNumber || `Order #${link.order_id}`;
            const isOrderUnavailable =
              order.status === 'UNAVAILABLE' ||
              (Array.isArray(order.items) &&
                order.items.length > 0 &&
                order.items.every(
                  (it: any) =>
                    (it.fulfillment_status || it.fulfillmentStatus) ===
                    'UNAVAILABLE'
                ));

            const orderServiceFee = isOrderUnavailable
              ? 0
              : Number(order.service_fee ?? order.serviceFee ?? 0);
            const feeMode =
              order.service_fee_mode || order.serviceFeeMode || 'AUTO';
            const isReseller = feeMode === 'AUTO_RESELLER';
            const feeRules = isReseller
              ? bankSettings?.feeRulesReseller || bankSettings?.feeRules
              : bankSettings?.feeRules;

            const groupedItems = groupPublicOrderItems(order.items || []).sort(
              (a, b) => a.name.localeCompare(b.name)
            );

            const rawAutoFees = groupedItems.map((r) => {
              const isRowUnavail =
                isOrderUnavailable || r.fulfillmentStatus === 'UNAVAILABLE';
              if (isRowUnavail) return 0;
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
              const unitPrice = qty > 0 ? Math.round(r.totalSubtotal / qty) : 0;

              let itemJastipFee = 0;
              if (!isRowUnavail && orderServiceFee > 0) {
                if (sumRawAutoFee > 0) {
                  itemJastipFee = Math.round(
                    (rawAutoFees[idx] / sumRawAutoFee) * orderServiceFee
                  );
                } else {
                  itemJastipFee = Math.round(orderServiceFee / groupedItems.length);
                }
              }

              const lineTotal = isRowUnavail ? 0 : subtotal + itemJastipFee;
              eventItemsSubtotal += subtotal;
              eventServiceFeeTotal += itemJastipFee;

              mobileRows.push({
                orderNumber,
                isOrderUnavailable,
                row: r,
                unitPrice,
                itemJastipFee,
                lineTotal,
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

          mobileRows.sort((a, b) => {
            const nameCmp = a.row.name.localeCompare(b.row.name);
            if (nameCmp !== 0) return nameCmp;
            return a.orderNumber.localeCompare(b.orderNumber);
          });

          const extraFeeTotal = Array.from(feeMap.values()).reduce(
            (sum, v) => sum + v,
            0
          );
          const eventGrandTotal =
            eventItemsSubtotal +
            eventServiceFeeTotal +
            extraFeeTotal +
            eventShippingTotal;

          return (
            <div
              key={group.eventKey}
              className="overflow-hidden rounded-2xl border border-brand-200/90 bg-white shadow-2xs"
            >
              <div className="bg-amber-200/85 px-4 py-2.5 border-b border-amber-300 flex items-center justify-between text-xs">
                <span className="font-black text-brand-950 uppercase tracking-wide break-words">
                  {group.eventName}
                  {group.eventCode ? ` (${group.eventCode})` : ''}
                </span>
                <span className="font-black text-brand-950 shrink-0 ml-2">
                  {money(eventGrandTotal)}
                </span>
              </div>

              <div className="divide-y divide-brand-100">
                {mobileRows.map((mr) => {
                  const {
                    row,
                    orderNumber,
                    isOrderUnavailable,
                    unitPrice,
                    itemJastipFee,
                    lineTotal,
                  } = mr;
                  const isRowUnavail =
                    isOrderUnavailable || row.fulfillmentStatus === 'UNAVAILABLE';
                  const firstItem = row.items[0] || {};
                  const specs = [
                    row.brand,
                    firstItem.variant || firstItem.variation,
                    firstItem.size ? `Size: ${firstItem.size}` : null,
                    firstItem.color,
                  ]
                    .filter(Boolean)
                    .join(' • ');

                  return (
                    <div
                      key={`${orderNumber}-${row.id}`}
                      className={`p-3.5 text-xs space-y-1.5 ${
                        isRowUnavail ? 'bg-rose-50/30' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          {row.photoUrl ? (
                            <img
                              src={row.photoUrl}
                              alt=""
                              className="h-11 w-11 rounded-xl object-cover ring-1 ring-brand-100 shrink-0 mt-0.5"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-xl bg-brand-100/70 grid place-items-center text-brand-400 font-bold shrink-0 mt-0.5">
                              WTB
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <span className="inline-block rounded bg-brand-100 px-1.5 py-0.5 text-[9px] font-extrabold text-brand-700 mb-0.5">
                              {orderNumber}
                            </span>
                            <p
                              className={`font-extrabold break-words leading-snug ${
                                isRowUnavail
                                  ? 'line-through text-rose-800'
                                  : 'text-brand-950'
                              }`}
                            >
                              {row.name}
                            </p>
                            <p className="text-[11px] text-brand-500 break-words leading-snug mt-0.5">
                              {specs || '-'}
                            </p>
                            <p className="text-[10px] font-medium text-brand-600 mt-1">
                              {row.totalQty} × {money(unitPrice)}
                              {itemJastipFee > 0
                                ? ` (+ Jastip ${money(itemJastipFee)})`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          {isRowUnavail ? (
                            <div>
                              <span className="line-through text-[11px] text-rose-400 block">
                                {money(row.totalSubtotal)}
                              </span>
                              <span className="font-black text-rose-700">
                                {money(0)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-black text-brand-950">
                              {money(lineTotal)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(feeMap.size > 0 || eventShippingTotal > 0) && (
                <div className="border-t border-brand-100 bg-brand-50/40 p-3 text-xs space-y-1">
                  {Array.from(feeMap.entries()).map(([fName, fAmt], fIdx) => (
                    <div
                      key={fIdx}
                      className="flex items-center justify-between text-amber-800 text-[11px]"
                    >
                      <span>{fName}:</span>
                      <span className="font-semibold">{money(fAmt)}</span>
                    </div>
                  ))}
                  {eventShippingTotal > 0 && (
                    <div className="flex items-center justify-between text-sky-800 text-[11px]">
                      <span>Estimated Domestic Shipping (Ongkir):</span>
                      <span className="font-semibold">
                        {money(eventShippingTotal)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
