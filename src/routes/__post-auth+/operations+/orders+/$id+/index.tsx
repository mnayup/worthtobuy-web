import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  Crown,
  FileText,
  Package,
  ReceiptText,
  RotateCcw,
  Truck,
  User,
} from 'lucide-react';
import { api, errorMessage } from '~/lib/api';
import { date, dateTime, money } from '~/lib/format';
import { StatusBadge } from '~/components/StatusBadge';

export default function OrderDetailRoute() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError('');
    api
      .get(`/orders/${id}`)
      .then((res) => {
        if (active) setOrder(res.data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-cherry-500" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="card p-8 text-center">
        <p className="font-bold text-cherry-600">{error || 'Order not found.'}</p>
        <Link to="/orders" className="btn-secondary mt-4 inline-flex">
          Back to Orders
        </Link>
      </div>
    );
  }

  const orderNumber = order.order_number || order.orderNumber || `Order #${order.id}`;
  const customer = order.customer || {};
  const period = order.period || {};
  const items: any[] = order.items || [];
  const invoiceLinks: any[] = order.invoice_links || order.invoiceLinks || [];
  const primaryInvoice = invoiceLinks[0]?.invoice;
  const primaryInvoiceId = invoiceLinks[0]?.invoice_id ?? invoiceLinks[0]?.invoiceId ?? primaryInvoice?.id;
  const payments: any[] = order.payments || [];
  const shipments: any[] = order.shipments || [];
  const refunds: any[] = order.refunds || [];

  const productSubtotal = Number(order.product_subtotal_idr ?? order.productSubtotalIdr ?? 0);
  const serviceFee = Number(order.service_fee ?? order.serviceFee ?? 0);
  const shippingCost = Number(
    order.customer_shipping ?? order.customerShipping ?? order.local_shipping ?? order.localShipping ?? 0
  );
  const additionalFeesRaw = order.additional_fees ?? order.additionalFees;
  const additionalFeesList: Array<{ name: string; amount: number }> = Array.isArray(additionalFeesRaw)
    ? additionalFeesRaw
        .filter((f: any) => Number(f.amount || 0) > 0)
        .map((f: any) => ({
          name: f.type === 'Other' ? f.customName || 'Other Fee' : f.type || 'Additional Fee',
          amount: Number(f.amount || 0),
        }))
    : Number(order.additional_fee ?? order.additionalFee ?? 0) > 0
      ? [{ name: 'Additional Fee', amount: Number(order.additional_fee ?? order.additionalFee) }]
      : [];
  const discount = Number(order.discount ?? 0);
  const totalBill = Number(order.total_bill ?? order.totalBill ?? 0);
  const paidAmount = Number(order.paid_amount ?? order.paidAmount ?? 0);
  const outstandingAmount = Number(order.outstanding_amount ?? order.outstandingAmount ?? 0);

  return (
    <div className="mx-auto max-w-[1120px] space-y-5 pb-16 animate-rise">
      {/* Top Header */}
      <div className="rounded-3xl border border-brand-200/80 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              to="/orders"
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-500 hover:text-brand-900 transition"
            >
              <ArrowLeft size={14} /> Back to Customer Orders
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-brand-950 font-mono">
                {orderNumber}
              </h1>
              <StatusBadge value={order.status} />
              {period.name && (
                <span className="pill text-[11px]">
                  {period.code ? `[${period.code}] ` : ''}
                  {period.name}
                </span>
              )}
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-medium text-brand-500">
              <span className="inline-flex items-center gap-1">
                <Calendar size={13} /> {dateTime(order.order_date || order.orderDate)}
              </span>
              {order.admin?.name && <span>Admin: {order.admin.name}</span>}
              {(order.due_date || order.dueDate) && (
                <span>Due: {date(order.due_date || order.dueDate)}</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {customer.id && (
              <Link
                to={`/customers/${customer.id}`}
                className="btn-secondary !py-2 !px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <User size={14} /> Customer 360°
              </Link>
            )}
            {primaryInvoiceId && (
              <Link
                to={`/invoices/${primaryInvoiceId}?from=orders`}
                className="btn-primary !py-2 !px-4 text-xs font-black inline-flex items-center gap-1.5"
              >
                <ReceiptText size={14} />
                <span>{primaryInvoice?.invoice_number || 'Open Invoice'}</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Customer Info + Financial Summary */}
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* Customer & Notes */}
          <section className="card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-brand-100 pb-3">
              <div className="flex items-center gap-2">
                <User size={17} className="text-cherry-500" />
                <h2 className="font-black text-brand-900 text-sm">Customer &amp; Shipping Info</h2>
              </div>
              {customer.segment === 'PRIORITY' && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                  <Crown size={12} /> VIP Priority
                </span>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand-400">
                  Customer Name
                </p>
                <p className="mt-0.5 font-bold text-brand-900">
                  {customer.full_name || customer.fullName || '-'}
                </p>
                <p className="text-brand-500">
                  {customer.customer_code || customer.customerCode || ''}
                  {customer.whatsapp ? ` • ${customer.whatsapp}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand-400">
                  Address / Courier
                </p>
                <p className="mt-0.5 font-medium text-brand-800">
                  {customer.address || '-'}
                  {customer.city ? `, ${customer.city}` : ''}
                </p>
                {(order.shipping_courier || order.shippingCourier || order.shipping_method) && (
                  <p className="text-brand-500 mt-0.5">
                    {order.shipping_method || 'MANUAL'}
                    {order.shipping_courier ? ` • ${order.shipping_courier}` : ''}
                    {order.shipping_service ? ` (${order.shipping_service})` : ''}
                  </p>
                )}
              </div>
            </div>
            {(order.customer_notes || order.customerNotes || order.internal_notes || order.internalNotes) && (
              <div className="grid gap-2 pt-2 border-t border-brand-100 text-xs">
                {(order.customer_notes || order.customerNotes) && (
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-3 py-2 text-amber-900">
                    <span className="font-bold">Customer Note: </span>
                    {order.customer_notes || order.customerNotes}
                  </div>
                )}
                {(order.internal_notes || order.internalNotes) && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700">
                    <span className="font-bold">Internal Note: </span>
                    {order.internal_notes || order.internalNotes}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Items Table */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-brand-100 bg-brand-50/40 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Package size={17} className="text-cherry-500" />
                <h2 className="font-black text-brand-900 text-sm">
                  Order Items ({items.length})
                </h2>
              </div>
            </div>
            <div className="overflow-x-auto scrollbar-thin">
              <table className="min-w-full divide-y divide-brand-100 text-xs">
                <thead className="table-head">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Product</th>
                    <th className="px-3 py-2.5 text-center">Qty</th>
                    <th className="px-3 py-2.5 text-right">Unit Price</th>
                    <th className="px-3 py-2.5 text-right">Subtotal</th>
                    <th className="px-3 py-2.5 text-left">Fulfillment</th>
                    <th className="px-3 py-2.5 text-left">Purchase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100 bg-white">
                  {items.length ? (
                    items.map((it: any) => {
                      const prodName =
                        it.product?.name ||
                        it.manual_product_name ||
                        it.manualProductName ||
                        'Custom Item';
                      const brand =
                        it.brand_name ||
                        it.brandName ||
                        it.product?.brand_name ||
                        it.product?.brandName ||
                        '-';
                      const specs = [
                        it.variation || it.variant,
                        it.size ? `Size: ${it.size}` : null,
                        it.color,
                      ]
                        .filter(Boolean)
                        .join(' • ');
                      const qty = Number(it.quantity || 1);
                      const unitPrice = Number(
                        it.unit_price_foreign ?? it.unitPriceForeign ?? it.target_price_idr ?? 0
                      );
                      const photo =
                        it.photo_url ||
                        it.photoUrl ||
                        it.product?.image_url ||
                        it.product?.imageUrl;

                      return (
                        <tr key={it.id} className="hover:bg-brand-50/40">
                          <td className="px-4 py-3">
                            <div className="flex items-start gap-2.5">
                              {photo && (
                                <img
                                  src={photo}
                                  alt=""
                                  className="h-9 w-9 rounded-lg object-cover ring-1 ring-brand-100 shrink-0"
                                />
                              )}
                              <div>
                                <p className="font-extrabold text-brand-900">{prodName}</p>
                                <p className="text-[11px] text-brand-500">
                                  {brand}
                                  {specs ? ` • ${specs}` : ''}
                                </p>
                                {it.bundle_name && (
                                  <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800">
                                    Bundle: {it.bundle_name}
                                  </span>
                                )}
                                {it.kept_until && (
                                  <p className="text-[10px] font-semibold text-purple-700 mt-0.5">
                                    Titip Simpan s/d {date(it.kept_until)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center font-bold text-brand-900">
                            {qty}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap text-brand-700">
                            {money(unitPrice)}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap font-black text-brand-950">
                            {money(unitPrice * qty)}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge value={it.fulfillment_status || it.fulfillmentStatus || 'PENDING'} />
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge value={it.purchase_status || it.purchaseStatus || 'PENDING'} />
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-brand-400">
                        No items in this order.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Sidebar: Financial Summary, Invoice, Shipments, Payments, Refunds */}
        <div className="space-y-5">
          <section className="card p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 border-b border-brand-100 pb-3">
              <FileText size={17} className="text-cherry-500" />
              <h2 className="font-black text-brand-900 text-sm">Order Summary</h2>
            </div>
            <div className="flex justify-between text-brand-600">
              <span>Product Subtotal</span>
              <span className="font-bold text-brand-900">{money(productSubtotal)}</span>
            </div>
            <div className="flex justify-between text-brand-600">
              <span>Service Fee ({order.service_fee_mode || 'AUTO'})</span>
              <span className="font-bold text-brand-900">{money(serviceFee)}</span>
            </div>
            {shippingCost > 0 && (
              <div className="flex justify-between text-sky-700">
                <span>Estimated Shipping</span>
                <span className="font-bold">{money(shippingCost)}</span>
              </div>
            )}
            {additionalFeesList.map((af, idx) => (
              <div key={idx} className="flex justify-between text-amber-800">
                <span>{af.name}</span>
                <span className="font-bold">{money(af.amount)}</span>
              </div>
            ))}
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-bold">- {money(discount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-brand-100 pt-2.5 text-sm font-black text-brand-950">
              <span>Total Bill</span>
              <span>{money(totalBill)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-bold">
              <span>Paid Amount</span>
              <span>{money(paidAmount)}</span>
            </div>
            <div className="flex justify-between text-cherry-700 font-black">
              <span>Outstanding Balance</span>
              <span>{money(outstandingAmount)}</span>
            </div>
          </section>

          {primaryInvoice && (
            <section className="card p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between border-b border-brand-100 pb-2.5">
                <span className="font-black text-brand-900 text-sm flex items-center gap-1.5">
                  <ReceiptText size={16} className="text-indigo-600" /> Linked Invoice
                </span>
                <StatusBadge value={primaryInvoice.status} />
              </div>
              <Link
                to={`/invoices/${primaryInvoice.id}?from=orders`}
                className="font-mono font-black text-indigo-700 hover:underline block"
              >
                {primaryInvoice.invoice_number}
              </Link>
              <div className="flex justify-between text-brand-600">
                <span>Invoice Total</span>
                <span className="font-bold text-brand-900">{money(primaryInvoice.total_bill)}</span>
              </div>
              <div className="flex justify-between text-brand-600">
                <span>Invoice Paid</span>
                <span className="font-bold text-emerald-700">{money(primaryInvoice.paid_amount)}</span>
              </div>
            </section>
          )}

          {shipments.length > 0 && (
            <section className="card p-5 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 border-b border-brand-100 pb-2.5">
                <Truck size={16} className="text-sky-600" />
                <h2 className="font-black text-brand-900 text-sm">Shipments ({shipments.length})</h2>
              </div>
              {shipments.map((s: any) => (
                <div key={s.id} className="rounded-xl border border-brand-100 bg-brand-50/40 p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-900">{s.courier || 'Courier'}</span>
                    <StatusBadge value={s.status} />
                  </div>
                  {s.tracking_number && (
                    <p className="font-mono text-[11px] text-brand-700">Resi: {s.tracking_number}</p>
                  )}
                  <p className="text-[11px] text-brand-500">
                    Shipping: {money(s.actual_shipping_cost ?? s.shipping_cost ?? 0)}
                  </p>
                </div>
              ))}
            </section>
          )}

          {payments.length > 0 && (
            <section className="card p-5 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 border-b border-brand-100 pb-2.5">
                <CreditCard size={16} className="text-emerald-600" />
                <h2 className="font-black text-brand-900 text-sm">Direct Payments ({payments.length})</h2>
              </div>
              {payments.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-brand-100 p-2.5">
                  <div>
                    <p className="font-bold text-brand-900">{p.payment_number}</p>
                    <p className="text-[10px] text-brand-500">{p.method} • {date(p.payment_date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-emerald-700">{money(p.amount)}</p>
                    <StatusBadge value={p.status} />
                  </div>
                </div>
              ))}
            </section>
          )}

          {refunds.length > 0 && (
            <section className="card p-5 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 border-b border-brand-100 pb-2.5">
                <RotateCcw size={16} className="text-amber-600" />
                <h2 className="font-black text-brand-900 text-sm">Refunds ({refunds.length})</h2>
              </div>
              {refunds.map((r: any) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl border border-brand-100 p-2.5">
                  <div>
                    <p className="font-bold text-brand-900">{r.refund_number}</p>
                    <p className="text-[10px] text-brand-500">{r.reason}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-amber-700">{money(r.amount)}</p>
                    <StatusBadge value={r.status} />
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
