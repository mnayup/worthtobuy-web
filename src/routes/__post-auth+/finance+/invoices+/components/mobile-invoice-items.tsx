import React from 'react';
import { Calendar, Package, User } from 'lucide-react';
import { date, money } from '~/lib/format';

interface MobileInvoiceItemsProps {
  invoice: any;
  eventCodes: string;
  allOrderItems: any[];
}

export function MobileInvoiceItems({
  invoice,
  eventCodes,
  allOrderItems,
}: MobileInvoiceItemsProps) {
  return (
    <>
      {/* 3. Customer & Metadata Info */}
      <div className="px-4 py-2 text-[11px] bg-white">
        <div className="flex items-center justify-between pb-1.5 border-b border-brand-100">
          <span className="text-brand-500 font-semibold flex items-center gap-1">
            <User size={11} className="text-brand-400" /> Customer (Pelanggan):
          </span>
          <span className="font-extrabold text-brand-950 text-right">
            {invoice.customer?.fullName}
          </span>
        </div>
        <div className="flex items-center justify-between py-1.5 border-b border-brand-100">
          <span className="text-brand-500 font-semibold">WhatsApp:</span>
          <span className="font-bold text-brand-800 text-right">
            {invoice.customer?.whatsapp}
          </span>
        </div>
        {invoice.customer?.city && (
          <div className="flex items-center justify-between py-1.5 border-b border-brand-100">
            <span className="text-brand-500 font-semibold">Destination City (Kota):</span>
            <span className="font-bold text-brand-800 text-right">
              {invoice.customer?.city}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between py-1.5 border-b border-brand-100">
          <span className="text-brand-500 font-semibold">Event / Trip:</span>
          <span className="font-extrabold text-cherry-700 text-right">{eventCodes}</span>
        </div>
        <div className="flex items-center justify-between pt-1.5">
          <span className="text-brand-500 font-semibold flex items-center gap-1">
            <Calendar size={11} className="text-brand-400" /> Due Date (Jatuh Tempo):
          </span>
          <span className="font-black text-brand-950 text-right">
            {date(invoice.due_date || invoice.dueDate)}
          </span>
        </div>
      </div>

      {/* Perforation Divider 2 */}
      <div className="relative flex items-center justify-between bg-white py-0.5">
        <div
          className="h-4 w-4 rounded-full bg-brand-100 border border-brand-200 shadow-inner -ml-2"
        />
        <div className="flex-1 border-t border-dashed border-brand-300 mx-2" />
        <div
          className="h-4 w-4 rounded-full bg-brand-100 border border-brand-200 shadow-inner -mr-2"
        />
      </div>

      {/* 4. Compact Itemized Products List */}
      <div className="px-4 py-2 bg-white">
        <div className="flex items-center justify-between mb-1.5">
          <p
            className={
              'text-[10px] font-black uppercase tracking-wider text-brand-500 ' +
              'flex items-center gap-1'
            }
          >
            <Package size={11} className="text-brand-400" /> Item Details ({allOrderItems.length})
          </p>
          <span className="text-[9px] font-bold text-brand-500">
            {invoice.orders?.length || 0} Orders
          </span>
        </div>
        <div className="space-y-2.5">
          {(() => {
            const eventMap = new Map<string, any[]>();
            for (const item of allOrderItems) {
              const evName = item.periodName || item.periodCode || 'General Order';
              if (!eventMap.has(evName)) eventMap.set(evName, []);
              eventMap.get(evName)!.push(item);
            }
            const sortedEventKeys = Array.from(eventMap.keys()).sort((a, b) =>
              a.localeCompare(b)
            );

            return sortedEventKeys.map((evName) => {
              const evItems = [...(eventMap.get(evName) || [])].sort((a, b) => {
                const nameA = String(
                  a.product?.name || a.manual_product_name || a.manualProductName || ''
                );
                const nameB = String(
                  b.product?.name || b.manual_product_name || b.manualProductName || ''
                );
                return nameA.localeCompare(nameB);
              });

              return (
                <div key={evName} className="space-y-1.5">
                  <div className="rounded-md bg-amber-200/80 border border-amber-300 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-brand-950">
                    {evName}
                  </div>
                  {evItems.map((item: any, idx: number) => {
                    const subtitle =
                      [
                        item.orderNumber,
                        item.product?.brand_name ||
                          item.product?.brandName ||
                          item.brand_name ||
                          item.brandName,
                        item.variation || item.variant,
                        item.size ? `Size: ${item.size}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || '-';

                    const unitPrice = Number(
                      item.calculated_unit_price ??
                        item.unit_price_foreign ??
                        item.unitPriceForeign ??
                        item.target_price_idr ??
                        item.targetPriceIdr ??
                        0
                    );
                    const qty = Number(item.quantity || 1);
                    const subtotal = Number(
                      item.calculated_subtotal ?? unitPrice * qty
                    );

                    const isUnavailable = Boolean(
                      item.is_unavailable ??
                        (item.fulfillment_status === 'UNAVAILABLE' ||
                          item.fulfillmentStatus === 'UNAVAILABLE')
                    );

                    return (
                      <div
                        key={item.id || idx}
                        className={`flex items-start gap-2 rounded-lg p-2 border transition-colors ${
                          isUnavailable
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-brand-50/70 border-brand-200/80'
                        }`}
                      >
                        {item.photo_url ||
                        item.photoUrl ||
                        item.product?.image_url ||
                        item.product?.imageUrl ? (
                          <img
                            src={
                              item.photo_url ||
                              item.photoUrl ||
                              item.product?.image_url ||
                              item.product?.imageUrl
                            }
                            className="h-8 w-8 rounded-md object-cover ring-1 ring-brand-200 shrink-0 mt-0.5"
                            alt=""
                          />
                        ) : (
                          <div
                            className={
                              'grid h-8 w-8 place-items-center rounded-md bg-brand-200/70 ' +
                              'text-brand-600 text-[9px] font-bold shrink-0 mt-0.5'
                            }
                          >
                            Item
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p
                              className={`text-[11px] font-black break-words leading-tight ${
                                isUnavailable ? 'line-through text-rose-800' : 'text-brand-950'
                              }`}
                            >
                              {item.product?.name ||
                                item.manual_product_name ||
                                item.manualProductName ||
                                'Item Pesanan'}
                            </p>
                            {isUnavailable && (
                              <span className="rounded bg-rose-100 text-rose-700 px-1 py-0.2 text-[8px] font-black uppercase tracking-wider shrink-0">
                                Dibatalkan
                              </span>
                            )}
                          </div>
                          <p className="text-[9px] font-medium text-brand-500 break-words leading-snug mt-0.5">
                            {subtitle}
                          </p>
                          <div className="mt-0.5 flex items-center justify-between text-[10px]">
                            <span className="font-bold text-brand-600">
                              {qty}x {money(unitPrice)}
                            </span>
                            <span
                              className={`font-black ${
                                isUnavailable ? 'line-through text-rose-600' : 'text-brand-950'
                              }`}
                            >
                              {money(isUnavailable ? 0 : subtotal)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            });
          })()}
        </div>
      </div>

      {/* Perforation Divider 3 */}
      <div className="relative flex items-center justify-between bg-white py-0.5">
        <div
          className="h-4 w-4 rounded-full bg-brand-100 border border-brand-200 shadow-inner -ml-2"
        />
        <div className="flex-1 border-t border-dashed border-brand-300 mx-2" />
        <div
          className="h-4 w-4 rounded-full bg-brand-100 border border-brand-200 shadow-inner -mr-2"
        />
      </div>
    </>
  );
}
