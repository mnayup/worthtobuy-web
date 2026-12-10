import React, { useState, useEffect, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { X, PackageCheck, MapPin, Image, AlertCircle, CheckCircle, Truck, ShoppingBag, RotateCcw } from 'lucide-react';
import { api, errorMessage } from '~/lib/api';
import { FileUploadInput } from '~/components/FileUploadInput';
import { SearchableSelect } from '~/components/SearchableSelect';
import type { Option } from '~/types';
import {
  isShipmentFullyPaid,
  getShipmentItems,
  getShipmentOrderNumbers,
  getShipmentOrders,
  type Shipment,
  type ShippingCounter,
} from '../types';
import { ShippingLabelPreview } from './shipping-label-preview';
import type { LabelItem } from '../helpers/shipping-label-printer.helper';

interface PackingModalProps {
  open: boolean;
  shipment: Shipment | null;
  onClose: () => void;
  onSaved: () => void;
}

export function PackingModal({
  open,
  shipment,
  onClose,
  onSaved,
}: PackingModalProps) {
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [proofBeforeUrl, setProofBeforeUrl] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [courier, setCourier] = useState('JNE');
  const [customCourier, setCustomCourier] = useState('');
  const [serviceType, setServiceType] = useState('Regular (REG)');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [shopeeVariant, setShopeeVariant] = useState('');
  const [shopeeRefundAmount, setShopeeRefundAmount] = useState('');
  const [shippingCounters, setShippingCounters] = useState<ShippingCounter[]>([]);
  const [shippingCounterId, setShippingCounterId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingShopee, setSavingShopee] = useState(false);
  const [shopeeSavedMsg, setShopeeSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      api
        .get('/shipping-counters?limit=200')
        .then((res) => {
          const items = res.data?.data || res.data || [];
          setShippingCounters(items);
        })
        .catch(() => {});
    }
  }, [open]);

  useEffect(() => {
    if (open && shipment) {
      const orders = getShipmentOrders(shipment);
      const firstOrd = orders[0] || shipment.order;
      setAddress(shipment.address || shipment.customer?.address || '');
      setNotes(shipment.notes || '');
      setProofBeforeUrl(shipment.proof_before_url || shipment.proofBeforeUrl || '');
      setProofUrl(shipment.proof_url || shipment.proofUrl || '');
      const initialCourier =
        shipment.courier ||
        firstOrd?.shipping_courier ||
        firstOrd?.shippingCourier ||
        ((shipment.shipping_method || shipment.shippingMethod || firstOrd?.shipping_method) === 'SHOPEE'
          ? 'Shopee (Checkout Shopee)'
          : 'JNE');
      setCourier(initialCourier);
      setServiceType(
        shipment.service_type ||
          shipment.serviceType ||
          firstOrd?.shipping_service ||
          firstOrd?.shippingService ||
          'Regular (REG)'
      );
      setTrackingNumber(
        shipment.tracking_number ||
          shipment.trackingNumber ||
          shipment.shopee_order_no ||
          shipment.shopeeOrderNo ||
          firstOrd?.shopee_order_no ||
          firstOrd?.shopeeOrderNo ||
          ''
      );
      setShopeeVariant(
        shipment.shopee_variant ||
          shipment.shopeeVariant ||
          firstOrd?.shopee_variant ||
          firstOrd?.shopeeVariant ||
          ''
      );
      const rawShopeeRefund = shipment.shopee_refund_amount ?? shipment.shopeeRefundAmount;
      setShopeeRefundAmount(
        rawShopeeRefund !== null && rawShopeeRefund !== undefined ? String(rawShopeeRefund) : ''
      );
      const rawCounterId = shipment.shipping_counter_id ?? shipment.shippingCounterId;
      setShippingCounterId(rawCounterId ? Number(rawCounterId) : null);
      setShopeeSavedMsg('');
      setError('');
    }
  }, [open, shipment]);

  if (!open || !shipment) return null;

  const labelItems: LabelItem[] = getShipmentItems(shipment).map((item) => ({
    name: item.product?.name || item.manual_product_name || item.manualProductName || 'Item',
    variant: item.variation || null,
    size: item.size || null,
    color: item.color || null,
    quantity: Number(item.quantity || 1),
  }));

  const fullyPaid = isShipmentFullyPaid(shipment);
  const effectiveCourier = courier === 'Other' ? customCourier.trim() : courier;
  const isShopee = effectiveCourier.toLowerCase().includes('shopee');
  const totalBill = getShipmentOrders(shipment).reduce(
    (sum, ord) => sum + Number(ord?.total_bill ?? ord?.totalBill ?? 0),
    0
  );

  const defaultCouriers = [
    'JNE',
    'J&T Express',
    'SiCepat',
    'Shopee (Checkout Shopee)',
    'Paxel',
    'Lion Parcel',
    'Anteraja',
    'POS Indonesia',
    'TIKI',
    'Ninja Xpress',
    'GoSend',
    'GrabExpress',
  ];

  const courierOptions: Option[] = [
    ...(shippingCounters.length > 0
      ? shippingCounters.map((sc) => ({
          label: `${sc.name}${sc.code && sc.code !== sc.name ? ` (${sc.code})` : ''}`,
          value: sc.name,
        }))
      : defaultCouriers.map((c) => ({ label: c, value: c }))),
    ...(courier &&
    courier !== 'Other' &&
    !shippingCounters.some((c) => c.name === courier) &&
    !defaultCouriers.includes(courier)
      ? [{ label: courier, value: courier }]
      : []),
    { label: 'Other / Custom...', value: 'Other' },
  ];

  const handleSaveShopeeData = async () => {
    if (!shipment) return;
    setSavingShopee(true);
    setError('');
    setShopeeSavedMsg('');
    try {
      await api.put(`/shipments/${shipment.id}`, {
        courier: effectiveCourier,
        shippingMethod: 'SHOPEE',
        shipping_method: 'SHOPEE',
        trackingNumber: trackingNumber.trim() || null,
        tracking_number: trackingNumber.trim() || null,
        shopeeOrderNo: trackingNumber.trim() || null,
        shopee_order_no: trackingNumber.trim() || null,
        shopeeVariant: shopeeVariant.trim() || null,
        shopee_variant: shopeeVariant.trim() || null,
        shopeeRefundAmount: Number(shopeeRefundAmount || 0),
        shopee_refund_amount: Number(shopeeRefundAmount || 0),
        shippingCounterId: shippingCounterId || null,
        shipping_counter_id: shippingCounterId || null,
        serviceType: serviceType.trim() || 'Checkout Shopee',
        notes: notes.trim() || null,
      });
      setShopeeSavedMsg('✓ No. Pesanan Shopee, Variant Etalase & Nominal Refund berhasil disimpan!');
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSavingShopee(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!shipment) return;

    if (!fullyPaid) {
      setError('Pesanan belum lunas. Proses packing hanya dapat dilakukan jika pesanan lunas.');
      return;
    }

    if (!isShopee && (!address.trim() || address.trim() === '-')) {
      setError('Alamat pengiriman wajib diisi lengkap sebelum memproses packing.');
      return;
    }

    if (!effectiveCourier) {
      setError('Silakan pilih kurir / ekspedisi pengiriman.');
      return;
    }

    if (!proofBeforeUrl.trim()) {
      setError('Wajib mengunggah foto bukti barang sebelum packing.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await api.put(`/shipments/${shipment.id}`, {
        address: isShopee ? (address.trim() || '-') : address.trim(),
        courier: effectiveCourier,
        shippingMethod: isShopee ? 'SHOPEE' : 'MANUAL',
        shipping_method: isShopee ? 'SHOPEE' : 'MANUAL',
        ...(isShopee && trackingNumber.trim()
          ? {
              trackingNumber: trackingNumber.trim(),
              tracking_number: trackingNumber.trim(),
              shopeeOrderNo: trackingNumber.trim(),
              shopee_order_no: trackingNumber.trim(),
            }
          : {}),
        shopeeVariant: isShopee ? shopeeVariant.trim() || null : null,
        shopee_variant: isShopee ? shopeeVariant.trim() || null : null,
        shopeeRefundAmount: isShopee ? Number(shopeeRefundAmount || 0) : null,
        shopee_refund_amount: isShopee ? Number(shopeeRefundAmount || 0) : null,
        shippingCounterId: shippingCounterId || null,
        shipping_counter_id: shippingCounterId || null,
        serviceType: serviceType.trim() || null,
        notes: notes.trim() || null,
        proofBeforeUrl: proofBeforeUrl.trim(),
        proofUrl: proofUrl.trim() || null,
        status: 'PACKED',
        packedAt: new Date().toISOString(),
      });
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const outerCls =
    'fixed inset-0 z-[100] flex items-end justify-center ' +
    'bg-brand-900/50 backdrop-blur-sm sm:items-center sm:p-4';
  const modalCls =
    'w-full max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl bg-white ' +
    'shadow-2xl sm:rounded-3xl overflow-hidden border border-brand-100 ' +
    'animate-in fade-in-0 zoom-in-95 duration-200';
  const headerCls =
    'flex items-center justify-between border-b border-brand-100 px-6 py-4 ' +
    'bg-gradient-to-r from-amber-50/80 via-white to-amber-50/40';

  return createPortal(
    <div className={outerCls}>
      <div className={modalCls}>
        {/* Header */}
        <div className={headerCls}>
          <div className="flex items-center gap-3">
            <div
              className={
                'flex h-11 w-11 items-center justify-center rounded-2xl ' +
                'bg-amber-500 text-white shadow-md shadow-amber-500/25'
              }
            >
              <PackageCheck size={22} />
            </div>
            <div>
              <h2 className="font-black text-brand-900 text-lg tracking-tight">
                Packing & Shipping Label (Proses Packing)
              </h2>
              <p className="text-xs text-brand-500 font-medium">
                Order{' '}
                <strong className="font-bold text-brand-800">
                  {getShipmentOrderNumbers(shipment).join(', ') || '-'}
                </strong>{' '}
                • Customer{' '}
                <strong className="font-bold text-brand-800">
                  {shipment.customer?.fullName || shipment.customer?.full_name || '-'}
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-brand-400 hover:bg-brand-100
              hover:text-brand-700 transition cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div
              className="rounded-2xl bg-cherry-50 border border-cherry-200/80 p-3.5
                text-sm font-semibold text-cherry-700 flex items-center gap-2.5 shadow-xs"
            >
              <AlertCircle size={18} className="shrink-0 text-cherry-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Address & Courier Selection */}
          <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <label
                className={
                  'text-xs font-black text-brand-900 flex items-center ' +
                  'gap-1.5 uppercase tracking-wider'
                }
              >
                <MapPin size={14} className="text-amber-600" />
                1. Alamat Pengiriman & Kurir Ekspedisi
              </label>
              <span className="text-[11px] text-brand-500 font-medium">
                Pilih ekspedisi & pastikan alamat lengkap
              </span>
            </div>

            {/* Courier & Service Selection */}
            <div className="grid gap-3 sm:grid-cols-2 bg-white rounded-xl p-3 border border-brand-200/80 shadow-2xs">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-brand-700 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Truck size={13} className="text-indigo-600" />
                    Ekspedisi / Kurir <span className="text-cherry-500">*</span>
                  </span>
                  {shippingCounters.length > 0 && (
                    <span className="text-[9px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded">
                      Master Data
                    </span>
                  )}
                </label>
                <SearchableSelect
                  value={courier}
                  placeholder="Cari atau pilih ekspedisi..."
                  options={courierOptions}
                  onChange={(val) => {
                    const strVal = String(val || '');
                    setCourier(strVal);
                    const found = shippingCounters.find((c) => c.name === strVal);
                    setShippingCounterId(found ? found.id : null);
                  }}
                />
                {courier === 'Other' && (
                  <input
                    type="text"
                    required
                    className="input !h-8 text-xs mt-1"
                    placeholder="Ketik nama ekspedisi custom..."
                    value={customCourier}
                    onChange={(e) => setCustomCourier(e.target.value)}
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-brand-700">Layanan / Service Type</label>
                <SearchableSelect
                  value={serviceType}
                  placeholder="Cari atau ketik layanan..."
                  options={[
                    { label: 'Regular (REG)', value: 'Regular (REG)' },
                    { label: 'Next Day / Express (YES / BEST)', value: 'Next Day / Express (YES / BEST)' },
                    { label: 'Cargo / JTR', value: 'Cargo / JTR' },
                    { label: 'Same Day', value: 'Same Day' },
                    { label: 'Instant', value: 'Instant' },
                    { label: 'Economy (ECO)', value: 'Economy (ECO)' },
                  ]}
                  onChange={(val) => setServiceType(String(val || ''))}
                  allowCustom={true}
                />
              </div>
            </div>

            {/* Shopee Order Number (Resi) & Refund Nominal Input (Can Save Before Packing) */}
            {isShopee && (
              <div className="rounded-xl border border-orange-300 bg-gradient-to-r from-orange-50 via-amber-50/50 to-orange-50 p-3.5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <label className="text-xs font-black text-orange-950 flex items-center gap-1.5">
                    <RotateCcw size={13} className="text-orange-600" />
                    No. Pesanan Shopee (Resi) &amp; Nominal Refund (Bisa Disimpan Sebelum Packing)
                  </label>
                  <span className="text-[10px] font-extrabold text-orange-800 bg-orange-200/80 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <ShoppingBag size={10} /> Kirim via Shopee
                  </span>
                </div>

                <p className="text-[11px] text-orange-900 leading-relaxed font-medium">
                  Masukkan Nomor Pesanan / Resi Shopee dan nominal dana yang harus di-refund ke customer. Anda dapat langsung menyimpan data ini meskipun belum klik tombol Selesai Packing.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-orange-900 block mb-1">
                      No. Pesanan Shopee / Resi
                    </label>
                    <input
                      type="text"
                      className="input !h-9 text-xs font-bold !border-orange-300 focus:!border-orange-500 bg-white"
                      placeholder="Contoh: 241025ABCDEF / SPXID012345"
                      value={trackingNumber}
                      onChange={(e) => {
                        setTrackingNumber(e.target.value);
                        setShopeeSavedMsg('');
                      }}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-orange-900 block mb-1">
                      Variant Etalase (Opsional)
                    </label>
                    <input
                      type="text"
                      className="input !h-9 text-xs font-bold !border-orange-300 focus:!border-orange-500 bg-white"
                      placeholder="Contoh: Etalase 50k / Varian Nominal"
                      value={shopeeVariant}
                      onChange={(e) => {
                        setShopeeVariant(e.target.value);
                        setShopeeSavedMsg('');
                      }}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-orange-900 block mb-1">
                      Total Refund Shopee (IDR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-orange-800">
                        Rp
                      </span>
                      <input
                        type="number"
                        min="0"
                        className="input !h-9 !pl-8 text-xs font-bold !border-orange-300 focus:!border-orange-500 bg-white"
                        placeholder="0"
                        value={shopeeRefundAmount}
                        onChange={(e) => {
                          setShopeeRefundAmount(e.target.value);
                          setShopeeSavedMsg('');
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {totalBill > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShopeeRefundAmount(String(totalBill));
                          setShopeeSavedMsg('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-orange-300 bg-white hover:bg-orange-100/70 text-[11px] font-bold text-orange-900 transition shrink-0 cursor-pointer"
                        title="Isi nominal sebesar total tagihan pesanan"
                      >
                        Total Pesanan (Rp{totalBill.toLocaleString('id-ID')})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShopeeRefundAmount('0');
                        setShopeeSavedMsg('');
                      }}
                      className="px-2 py-1.5 rounded-lg border border-orange-300 bg-white hover:bg-orange-100/70 text-[11px] font-bold text-orange-800 transition shrink-0 cursor-pointer"
                    >
                      Rp 0
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={savingShopee}
                    onClick={handleSaveShopeeData}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle size={13} />
                    <span>
                      {savingShopee
                        ? 'Menyimpan...'
                        : 'Simpan No. Pesanan & Refund Shopee'}
                    </span>
                  </button>
                </div>

                {shopeeSavedMsg && (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700">
                    {shopeeSavedMsg}
                  </div>
                )}
              </div>
            )}

            {!isShopee && (
              <textarea
                rows={2}
                className="input !h-auto py-2 text-xs leading-relaxed"
                placeholder="Alamat lengkap tujuan pengiriman (Nama Jalan, No. Rumah, RT/RW, Kota, Kode Pos)..."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                className="input !h-8 text-xs flex-1"
                placeholder="Catatan packing (misal: bungkus bubble tebal, label fragile)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Section 2: Label Generator & Preview */}
          <div className="rounded-2xl border border-brand-200 bg-white p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-brand-100 pb-2">
              <label
                className={
                  'text-xs font-black text-brand-900 flex items-center ' +
                  'gap-1.5 uppercase tracking-wider'
                }
              >
                <PackageCheck size={14} className="text-indigo-600" />
                2. Buat & Cetak Label Pengiriman
              </label>
              <span
                className={
                  'text-[11px] text-indigo-700 font-semibold bg-indigo-50 ' +
                  'px-2 py-0.5 rounded-md'
                }
              >
                10x15 cm Thermal & A4 Support
              </span>
            </div>
            <ShippingLabelPreview
              orderNumber={getShipmentOrderNumbers(shipment).join(', ') || '-'}
              shipmentId={shipment.id}
              recipientName={
                shipment.customer?.fullName || shipment.customer?.full_name || 'Customer'
              }
              recipientPhone={shipment.customer?.whatsapp || '-'}
              recipientAddress={address}
              courier={effectiveCourier}
              serviceType={serviceType}
              items={labelItems}
              notes={notes}
              isShopee={isShopee}
            />
          </div>

          {/* Section 3: Evidence Before & After Packing Upload */}
          <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-4 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label
                  className={
                    'text-xs font-black text-brand-900 flex items-center ' +
                    'gap-1.5 uppercase tracking-wider'
                  }
                >
                  <Image size={14} className="text-emerald-600" />
                  3. Foto Bukti Sebelum Packing (Evidence Before Packing)
                </label>
                <span
                  className={
                    'text-[11px] font-bold text-amber-700 bg-amber-100/70 ' +
                    'px-2 py-0.5 rounded'
                  }
                >
                  Wajib Upload
                </span>
              </div>
              <FileUploadInput
                allowedType="image"
                entityType="shipments"
                enableCamera
                value={proofBeforeUrl}
                onChange={(url) => setProofBeforeUrl(url || '')}
                placeholder="Upload foto kondisi barang pesanan sebelum dipacking..."
              />
              <p className="text-[11px] text-brand-500 font-medium">
                Upload foto kondisi barang pesanan sebelum dimasukkan ke dalam paket / kardus.
              </p>
            </div>

            <div className="space-y-3 pt-3 border-t border-brand-200/70">
              <div className="flex items-center justify-between">
                <label
                  className={
                    'text-xs font-black text-brand-900 flex items-center ' +
                    'gap-1.5 uppercase tracking-wider'
                  }
                >
                  <Image size={14} className="text-indigo-600" />
                  4. Foto Bukti Setelah Packing &amp; Resi (Evidence After Packing)
                </label>
                <span className="text-[11px] font-semibold text-brand-500">
                  Foto paket siap kirim
                </span>
              </div>
              <FileUploadInput
                allowedType="image"
                entityType="shipments"
                enableCamera
                value={proofUrl}
                onChange={(url) => setProofUrl(url || '')}
                placeholder="Upload foto paket tersegel setelah dipacking / dengan label..."
              />
              <p className="text-[11px] text-brand-500 font-medium">
                Upload foto paket setelah selesai dipacking dan ditempel label pengiriman.
              </p>
            </div>
          </div>

          {/* Modal Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-brand-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn-secondary !py-2.5 !px-5 text-xs font-bold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !fullyPaid || !proofBeforeUrl.trim()}
              className={
                'btn-primary !bg-amber-600 hover:!bg-amber-700 !py-2.5 !px-6 ' +
                'text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-600/25 ' +
                (saving || !fullyPaid || !proofBeforeUrl.trim()
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer')
              }
            >
              {saving ? (
                <>
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Menyimpan Packing...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={16} />
                  <span>Selesai Packing & Siap Kirim</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
