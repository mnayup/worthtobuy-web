import { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { api, errorMessage } from '~/lib/api';

export interface ShippingPreferencesPayload {
  keepItem: boolean;
  shippingMethod: 'MANUAL' | 'SHOPEE';
  shippingCourier?: string;
  shippingService?: string;
  shopeeOrderNo?: string;
  shopeeVariant?: string;
  shopeeUsername?: string;
}

export function usePublicInvoice() {
  const { invoiceNumber } = useParams<{ invoiceNumber: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadInvoice = useCallback(async () => {
    if (!invoiceNumber) return;
    setLoading(true);
    try {
      const res = await api.get(`/public/invoices/${invoiceNumber}`);
      setData(res.data);
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [invoiceNumber]);

  useEffect(() => {
    loadInvoice();
  }, [loadInvoice]);

  const invoice = data?.invoice || null;
  const bankSettings = data?.bankSettings || {};
  const shipmentSettings = data?.shipmentSettings || {
    shopeeStoreUrl: bankSettings.shopeeStoreUrl || '',
    shopeeStoreName: bankSettings.shopeeStoreName || 'WORTHTOBUY Official Shopee',
    shopeeCheckoutInstruction: bankSettings.shopeeCheckoutInstruction || '',
  };
  const shippingCounters: Array<{ id: number; name: string; code?: string | null }> =
    data?.shippingCounters || [];

  const summary = invoice?.calculated_summary || invoice?.calculatedSummary;
  const totalBill = Number(
    summary?.total_bill ?? invoice?.total_bill ?? invoice?.totalBill ?? 0
  );
  const paidAmount = Number(
    summary?.paid_amount ?? invoice?.paid_amount ?? invoice?.paidAmount ?? 0
  );
  const outstandingAmount = Number(
    summary?.outstanding_amount ??
      invoice?.outstanding_amount ??
      invoice?.outstandingAmount ??
      0
  );
  const dpPercentValue = Number(
    summary?.dp_percent ?? invoice?.dp_percent ?? invoice?.dpPercent ?? 50
  );
  const isDpScheme =
    summary?.is_dp_scheme ??
    (invoice?.billing_model === 'DP' ||
      invoice?.billingModel === 'DP' ||
      Number(invoice?.dp_amount ?? invoice?.dpAmount ?? 0) > 0);
  const dpAmount = Number(
    summary?.dp_amount ?? invoice?.dp_amount ?? invoice?.dpAmount ?? 0
  );

  const currentStage: 'DP' | 'SETTLEMENT' | 'PAID' | 'FULL_UNPAID' = useMemo(() => {
    if (summary?.current_stage) return summary.current_stage;
    if (!invoice) return 'FULL_UNPAID';
    if ((outstandingAmount <= 0 && paidAmount > 0) || invoice?.status === 'PAID') return 'PAID';
    if (isDpScheme) return paidAmount > 0 ? 'SETTLEMENT' : 'DP';
    if (paidAmount > 0) return 'SETTLEMENT';
    return 'FULL_UNPAID';
  }, [summary?.current_stage, invoice, isDpScheme, outstandingAmount, paidAmount]);

  const payments = useMemo(() => {
    return (invoice?.payments || []).sort(
      (a: any, b: any) =>
        new Date(b.payment_date || b.paymentDate).getTime() -
        new Date(a.payment_date || a.paymentDate).getTime()
    );
  }, [invoice?.payments]);

  const pendingPayments = useMemo(() => {
    return payments.filter((p: any) => p.status === 'PENDING');
  }, [payments]);

  const pendingTotalAmount = useMemo(() => {
    return pendingPayments.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  }, [pendingPayments]);

  const remainingToUpload = useMemo(() => {
    return Math.max(0, outstandingAmount - pendingTotalAmount);
  }, [outstandingAmount, pendingTotalAmount]);

  const isOrdersWaitingSettlement = useMemo(() => {
    const list = invoice?.orders || [];
    return list.some((link: any) => link.order?.status === 'WAITING_SETTLEMENT');
  }, [invoice?.orders]);

  const hasPendingProof = pendingPayments.length > 0;
  const isFullyPaid =
    currentStage === 'PAID' || (outstandingAmount <= 0 && paidAmount > 0);
  const canUploadProof = !isFullyPaid && remainingToUpload > 0;

  const existingKeepItem = useMemo(() => {
    return (invoice?.orders || []).some((link: any) =>
      (link.order?.items || []).some((it: any) => it.kept_until || it.fulfillment_status === 'KEPT')
    );
  }, [invoice?.orders]);

  const existingKeptUntil = useMemo(() => {
    return (invoice?.orders || []).flatMap((link: any) =>
      (link.order?.items || []).map((it: any) => it.kept_until).filter(Boolean)
    )[0];
  }, [invoice?.orders]);

  const firstOrder = invoice?.orders?.[0]?.order;
  const firstShipment = firstOrder?.shipments?.[0];

  const savedShippingMethod = (invoice?.shipping_method ||
    invoice?.shippingMethod ||
    firstOrder?.shipping_method ||
    'MANUAL') as 'MANUAL' | 'SHOPEE';
  const savedShippingCourier =
    invoice?.shipping_courier ||
    invoice?.shippingCourier ||
    firstOrder?.shipping_courier ||
    (firstShipment?.shipping_method !== 'SHOPEE' ? firstShipment?.courier : '') ||
    'JNE';
  const savedShippingService =
    invoice?.shipping_service ||
    invoice?.shippingService ||
    firstOrder?.shipping_service ||
    (firstShipment?.shipping_method !== 'SHOPEE' ? firstShipment?.service_type : '') ||
    'Regular (REG)';
  const savedShopeeOrderNo =
    invoice?.shopee_order_no ||
    invoice?.shopeeOrderNo ||
    firstOrder?.shopee_order_no ||
    firstShipment?.shopee_order_no ||
    (firstShipment?.shipping_method === 'SHOPEE' ? firstShipment?.tracking_number : '') ||
    '';
  const savedShopeeVariant =
    invoice?.shopee_variant ||
    invoice?.shopeeVariant ||
    firstOrder?.shopee_variant ||
    firstShipment?.shopee_variant ||
    '';
  const shopeeUsername = invoice?.shopee_username || invoice?.shopeeUsername || '';

  const isShipmentLocked = useMemo(() => {
    return (invoice?.orders || []).some(
      (link: any) =>
        ['SHIPPED', 'COMPLETED', 'CANCELLED'].includes(link.order?.status) ||
        (link.order?.shipments || []).some((sh: any) =>
          ['PACKED', 'READY', 'HANDED_TO_COURIER', 'IN_TRANSIT', 'DELIVERED'].includes(sh.status)
        )
    );
  }, [invoice?.orders]);

  // Shared draft state between Shipping Card & Payment Upload Form
  const [draftPrefs, setDraftPrefs] = useState<ShippingPreferencesPayload>({
    keepItem: false,
    shippingMethod: 'MANUAL',
    shippingCourier: 'JNE',
    shippingService: 'Regular (REG)',
    shopeeOrderNo: '',
    shopeeVariant: '',
  });

  useEffect(() => {
    if (invoice) {
      setDraftPrefs({
        keepItem: existingKeepItem,
        shippingMethod: savedShippingMethod,
        shippingCourier: savedShippingCourier,
        shippingService: savedShippingService,
        shopeeOrderNo: savedShopeeOrderNo,
        shopeeVariant: savedShopeeVariant,
      });
    }
  }, [
    invoice?.id,
    existingKeepItem,
    savedShippingMethod,
    savedShippingCourier,
    savedShippingService,
    savedShopeeOrderNo,
    savedShopeeVariant,
  ]);

  const submitProof = async (formData: {
    amount: number;
    method: string;
    destinationAccount?: string;
    proofUrl: string;
    notes?: string;
  }) => {
    if (!invoiceNumber) return false;
    setSubmitting(true);
    setSuccessMsg('');
    setError('');
    try {
      const res = await api.post(`/public/invoices/${invoiceNumber}/payments`, {
        amount: formData.amount,
        method: formData.method,
        destination_account: formData.destinationAccount || null,
        proof_url: formData.proofUrl,
        notes: formData.notes || null,
        keep_item: draftPrefs.keepItem,
        shipping_method: draftPrefs.shippingMethod,
        shipping_courier: draftPrefs.shippingCourier || null,
        shipping_service: draftPrefs.shippingService || null,
        shopee_order_no: draftPrefs.shopeeOrderNo || null,
        shopee_variant: draftPrefs.shopeeVariant || null,
      });
      setSuccessMsg(
        res.data?.message ||
          'Payment proof uploaded successfully! Awaiting admin verification.'
      );
      await loadInvoice();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const updateShippingMethod = async (prefs: ShippingPreferencesPayload) => {
    if (!invoiceNumber) return false;
    try {
      await api.patch(`/public/invoices/${invoiceNumber}/shipping-method`, {
        keep_item: prefs.keepItem,
        shipping_method: prefs.shippingMethod,
        shipping_courier: prefs.shippingCourier || null,
        shipping_service: prefs.shippingService || null,
        shopee_order_no: prefs.shopeeOrderNo || null,
        shopee_variant: prefs.shopeeVariant || null,
        shopee_username: prefs.shopeeUsername || null,
      });
      await loadInvoice();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    }
  };

  return {
    invoiceNumber,
    invoice,
    bankSettings,
    shipmentSettings,
    shippingCounters,
    loading,
    submitting,
    error,
    setError,
    successMsg,
    setSuccessMsg,
    totalBill,
    paidAmount,
    outstandingAmount,
    pendingTotalAmount,
    remainingToUpload,
    dpAmount,
    dpPercentValue,
    isDpScheme,
    currentStage,
    payments,
    refunds: invoice?.refunds || [],
    pendingPayments,
    isOrdersWaitingSettlement,
    hasPendingProof,
    canUploadProof,
    loadInvoice,
    submitProof,
    existingKeepItem,
    existingKeptUntil,
    shippingMethod: savedShippingMethod,
    shippingCourier: savedShippingCourier,
    shippingService: savedShippingService,
    shopeeOrderNo: savedShopeeOrderNo,
    shopeeVariant: savedShopeeVariant,
    shopeeUsername,
    isShipmentLocked,
    draftPrefs,
    setDraftPrefs,
    updateShippingMethod,
  };
}
