import { titleCase } from '~/lib/format';
import type { Option } from '~/types';

export interface ShipmentPayment {
  id: number;
  amount: number | string;
  method?: string | null;
  status: string;
  proofUrl?: string | null;
  proof_url?: string | null;
  paidAt?: string | null;
  paid_at?: string | null;
  notes?: string | null;
  paymentType?: string | null;
  payment_type?: string | null;
  invoiceId?: number | null;
  invoice_id?: number | null;
  orderId?: number | null;
  order_id?: number | null;
}

export interface ShipmentOrderItem {
  id: number;
  orderId?: number;
  order_id?: number;
  productId?: number | null;
  product_id?: number | null;
  manualProductName?: string | null;
  manual_product_name?: string | null;
  brandName?: string | null;
  brand_name?: string | null;
  variation?: string | null;
  size?: string | null;
  color?: string | null;
  quantity: number;
  sellingPriceIdr?: number | string | null;
  selling_price_idr?: number | string | null;
  serviceFeeIdr?: number | string | null;
  service_fee_idr?: number | string | null;
  fulfillmentStatus?: string;
  fulfillment_status?: string;
  purchaseStatus?: string;
  purchase_status?: string;
  photoUrl?: string | null;
  photo_url?: string | null;
  product?: {
    id: number;
    sku?: string;
    name: string;
    brandName?: string | null;
    brand_name?: string | null;
    imageUrl?: string | null;
    image_url?: string | null;
  } | null;
}

export interface ShippingCounter {
  id: number;
  name: string;
  courier: string;
  code?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  contact_person?: string | null;
  contactPerson?: string | null;
  is_active?: boolean;
  isActive?: boolean;
  notes?: string | null;
}

export interface Shipment {
  id: number;
  trackingNumber?: string | null;
  tracking_number?: string | null;
  orderId?: number;
  order_id?: number;
  customerId?: number;
  customer_id?: number;
  shippingCounterId?: number | null;
  shipping_counter_id?: number | null;
  shippingCounter?: ShippingCounter | null;
  shipping_counter?: ShippingCounter | null;
  address: string;
  courier: string;
  serviceType?: string | null;
  service_type?: string | null;
  weightKg?: number | null;
  weight_kg?: number | null;
  shippingCost?: number;
  shipping_cost?: number;
  actualShippingCost?: number | null;
  actual_shipping_cost?: number | null;
  shippingCostDifference?: number | null;
  shipping_cost_difference?: number | null;
  shippedAt?: string | null;
  shipped_at?: string | null;
  packedAt?: string | null;
  packed_at?: string | null;
  status: string;
  shippingMethod?: string | null;
  shipping_method?: string | null;
  shopeeUsername?: string | null;
  shopee_username?: string | null;
  shopeeOrderNo?: string | null;
  shopee_order_no?: string | null;
  shopeeVariant?: string | null;
  shopee_variant?: string | null;
  shopeeRefundAmount?: number | null;
  shopee_refund_amount?: number | null;
  proofBeforeUrl?: string | null;
  proof_before_url?: string | null;
  proofUrl?: string | null;
  proof_url?: string | null;
  notes?: string | null;
  customer?: {
    id?: number;
    customerCode?: string;
    customer_code?: string;
    fullName?: string;
    full_name?: string;
    whatsapp?: string;
    email?: string | null;
    address?: string | null;
  };
  order?: {
    id: number;
    orderNumber?: string;
    order_number?: string;
    status?: string;
    customerNotes?: string | null;
    customer_notes?: string | null;
    internalNotes?: string | null;
    internal_notes?: string | null;
    totalBill?: number;
    total_bill?: number;
    paidAmount?: number;
    paid_amount?: number;
    outstandingAmount?: number;
    outstanding_amount?: number;
    customerShipping?: number;
    customer_shipping?: number;
    shippingMethod?: string | null;
    shipping_method?: string | null;
    shippingCourier?: string | null;
    shipping_courier?: string | null;
    shippingService?: string | null;
    shipping_service?: string | null;
    shopeeOrderNo?: string | null;
    shopee_order_no?: string | null;
    shopeeVariant?: string | null;
    shopee_variant?: string | null;
    items?: ShipmentOrderItem[];
    payments?: ShipmentPayment[];
    invoiceLinks?: Array<{
      invoice?: {
        id: number;
        invoiceNumber?: string;
        invoice_number?: string;
        status: string;
        outstandingAmount?: number;
        outstanding_amount?: number;
        paidAmount?: number;
        paid_amount?: number;
        totalBill?: number;
        total_bill?: number;
        depositAmount?: number;
        deposit_amount?: number;
        payments?: ShipmentPayment[];
      };
    }>;
    invoice_links?: Array<{
      invoice?: {
        id: number;
        invoiceNumber?: string;
        invoice_number?: string;
        status: string;
        outstandingAmount?: number;
        outstanding_amount?: number;
        paidAmount?: number;
        paid_amount?: number;
        depositAmount?: number;
        deposit_amount?: number;
        totalBill?: number;
        total_bill?: number;
        payments?: ShipmentPayment[];
      };
    }>;
  };
  shipment_orders?: Array<{
    id: number;
    shipment_id?: number;
    order_id?: number;
    order?: Shipment['order'];
  }>;
  shipmentOrders?: Array<{
    id: number;
    shipment_id?: number;
    order_id?: number;
    order?: Shipment['order'];
  }>;
}

export function getShipmentOrders(shipment?: Shipment | null): Array<NonNullable<Shipment['order']>> {
  if (!shipment) return [];
  const map = new Map<number, NonNullable<Shipment['order']>>();
  if (shipment.order && shipment.order.id) {
    map.set(shipment.order.id, shipment.order);
  }
  const links = shipment.shipment_orders || shipment.shipmentOrders || [];
  for (const link of links) {
    if (link.order && link.order.id) {
      map.set(link.order.id, link.order);
    }
  }
  return Array.from(map.values());
}

export function getShipmentItems(shipment?: Shipment | null): ShipmentOrderItem[] {
  const orders = getShipmentOrders(shipment);
  const rawItems =
    !orders.length && shipment?.order?.items
      ? shipment.order.items
      : orders.flatMap((o) => o.items || []);
  return rawItems.filter(
    (it) => (it.fulfillment_status || it.fulfillmentStatus) !== 'UNAVAILABLE'
  );
}

export function getShipmentOrderNumbers(shipment?: Shipment | null): string[] {
  const orders = getShipmentOrders(shipment);
  if (!orders.length && (shipment?.order?.order_number || shipment?.order?.orderNumber)) {
    return [shipment.order.order_number || shipment.order.orderNumber || ''];
  }
  return orders
    .map((o) => o.order_number || o.orderNumber)
    .filter(Boolean) as string[];
}

export function isSingleOrderFullyPaid(order?: Shipment['order'] | null): boolean {
  if (!order) return false;

  if (['CANCELLED'].includes(order.status || '')) {
    return false;
  }

  // If the order is linked to any active invoice, every active linked invoice MUST be verified full payment.
  // This ensures that if a new customer order ("menyusul") is added to the same invoice,
  // the invoice becomes PARTIAL / Not Full Payment again and blocks Packing, Resi, and Split Shipment.
  const invoiceLinks = order.invoice_links || order.invoiceLinks || [];
  const activeInvoices = invoiceLinks
    .map((link) => link?.invoice)
    .filter((inv): inv is NonNullable<typeof inv> => Boolean(inv) && inv!.status !== 'CANCELLED');

  if (activeInvoices.length > 0) {
    return activeInvoices.every((inv) => {
      const invOutstanding = Number(inv.outstanding_amount ?? inv.outstandingAmount ?? 0);
      const invTotal = Number(inv.total_bill ?? inv.totalBill ?? 0);
      const invPaid =
        Number(inv.paid_amount ?? inv.paidAmount ?? 0) +
        Number(inv.deposit_amount ?? inv.depositAmount ?? 0);
      return (
        ['PAID', 'OVERPAID', 'REFUND_DUE'].includes(inv.status) &&
        invOutstanding <= 0 &&
        (invTotal <= 0 || invPaid >= invTotal)
      );
    });
  }

  // Standalone order (not linked to an active invoice)
  if (['NEW', 'WAITING_DP', 'DP_RECEIVED'].includes(order.status || '')) {
    return false;
  }

  const totalBill = Number(order.total_bill ?? order.totalBill ?? 0);
  const paid = Number(order.paid_amount ?? order.paidAmount ?? 0);
  const outstanding = Number(order.outstanding_amount ?? order.outstandingAmount ?? 0);

  if (outstanding <= 0 && (totalBill <= 0 || paid >= totalBill)) {
    return true;
  }

  return false;
}

export function isShipmentFullyPaid(shipment?: Shipment | null): boolean {
  if (!shipment) return false;
  if (shipment.status === 'WAITING_VERIFICATION') return false;
  const orders = getShipmentOrders(shipment);
  if (!orders.length) return false;
  return orders.every((ord) => isSingleOrderFullyPaid(ord));
}

export function getShipmentPendingPayments(shipment?: Shipment | null): ShipmentPayment[] {
  if (!shipment) return [];
  const map = new Map<number, ShipmentPayment>();
  const orders = getShipmentOrders(shipment);
  for (const ord of orders) {
    for (const p of ord.payments || []) {
      if (p && p.id && p.status === 'PENDING') {
        map.set(p.id, p);
      }
    }
    const invoiceLinks = ord.invoice_links || ord.invoiceLinks || [];
    for (const link of invoiceLinks) {
      for (const p of link?.invoice?.payments || []) {
        if (p && p.id && p.status === 'PENDING') {
          map.set(p.id, p);
        }
      }
    }
  }
  return Array.from(map.values());
}

export function getShipmentOutstandingAmount(shipment?: Shipment | null): number {
  if (!shipment) return 0;
  const orders = getShipmentOrders(shipment);
  const invoiceMap = new Map<number, number>();
  let fallbackOrderOutstanding = 0;

  for (const ord of orders) {
    const invoiceLinks = ord.invoice_links || ord.invoiceLinks || [];
    const activeInvs = invoiceLinks
      .map((l) => l?.invoice)
      .filter((inv): inv is NonNullable<typeof inv> => Boolean(inv) && inv!.status !== 'CANCELLED');
    if (activeInvs.length > 0) {
      for (const inv of activeInvs) {
        invoiceMap.set(
          inv.id,
          Math.max(0, Number(inv.outstanding_amount ?? inv.outstandingAmount ?? 0))
        );
      }
    } else {
      fallbackOrderOutstanding += Math.max(
        0,
        Number(ord.outstanding_amount ?? ord.outstandingAmount ?? 0)
      );
    }
  }

  if (invoiceMap.size > 0) {
    let totalInvOut = 0;
    for (const val of invoiceMap.values()) totalInvOut += val;
    return totalInvOut + fallbackOrderOutstanding;
  }
  return fallbackOrderOutstanding;
}

export function getOrderDisplayTotal(order?: Shipment['order'] | null): number {
  if (!order) return 0;
  const bill = Number(order.total_bill ?? order.totalBill ?? 0);
  if (bill > 0) return bill;
  const items = order.items || [];
  const itemsTotal = items.reduce((sum, it) => {
    const qty = Number(it.quantity || 1);
    const price = Number(it.selling_price_idr ?? it.sellingPriceIdr ?? 0);
    const fee = Number(it.service_fee_idr ?? it.serviceFeeIdr ?? 0);
    return sum + (price + fee) * qty;
  }, 0);
  const ship = Number(order.customer_shipping ?? order.customerShipping ?? 0);
  return itemsTotal + ship;
}

export const shipmentStatuses = [
  'WAITING_VERIFICATION',
  'WAITING_PACKING',
  'PACKED',
  'READY',
  'HANDED_TO_COURIER',
  'IN_TRANSIT',
  'WAITING_SETTLEMENT',
  'DELIVERED',
  'FAILED',
  'RETURNED',
];

export const shipmentStatusOptions: Option[] = shipmentStatuses.map((value) => ({
  value,
  label: titleCase(value),
}));


