import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck,
  ShoppingBag,
  Check,
  Lock,
  Loader2,
  Info,
  Package,
  Archive,
  ExternalLink,
  Hash,
  Layers,
} from 'lucide-react';
import type { ShippingPreferencesPayload } from '../hooks/use-public-invoice';

const DEFAULT_COURIERS = [
  'JNE',
  'J&T Express',
  'SiCepat',
  'Paxel',
  'Lion Parcel',
  'Anteraja',
  'POS Indonesia',
  'TIKI',
  'Ninja Xpress',
  'GoSend',
  'GrabExpress',
];

const COMMON_SERVICE_SUGGESTIONS = [
  'Regular (REG)',
  'Next Day / Express (YES / BEST)',
  'Cargo / JTR',
  'Economy (ECO)',
  'Same Day',
  'Instant',
];

interface PublicInvoiceShippingMethodCardProps {
  invoiceNumber?: string;
  savedKeepItem: boolean;
  existingKeptUntil?: string | null;
  savedMethod: 'MANUAL' | 'SHOPEE';
  savedCourier: string;
  savedService: string;
  savedShopeeOrderNo: string;
  savedShopeeVariant: string;
  draftPrefs: ShippingPreferencesPayload;
  onChangeDraftPrefs: React.Dispatch<React.SetStateAction<ShippingPreferencesPayload>>;
  shipmentSettings?: {
    shopeeStoreUrl?: string;
    shopeeStoreName?: string;
    shopeeCheckoutInstruction?: string;
  };
  shippingCounters?: Array<{ id: number; name: string; code?: string | null }>;
  isLocked?: boolean;
  onSavePreferences: (prefs: ShippingPreferencesPayload) => Promise<boolean>;
}

export function PublicInvoiceShippingMethodCard({
  invoiceNumber = '',
  savedKeepItem,
  existingKeptUntil,
  savedMethod,
  savedCourier,
  savedService,
  savedShopeeOrderNo,
  savedShopeeVariant,
  draftPrefs,
  onChangeDraftPrefs,
  shipmentSettings,
  shippingCounters = [],
  isLocked = false,
  onSavePreferences,
}: PublicInvoiceShippingMethodCardProps) {
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const courierList = useMemo(() => {
    const names =
      shippingCounters.length > 0
        ? shippingCounters
            .map((sc) => sc.name)
            .filter((n) => !n.toLowerCase().includes('shopee'))
        : DEFAULT_COURIERS;
    return Array.from(new Set([...names, ...DEFAULT_COURIERS]));
  }, [shippingCounters]);

  const isCustomCourier =
    Boolean(draftPrefs.shippingCourier) &&
    !courierList.includes(draftPrefs.shippingCourier || '');
  const [customMode, setCustomMode] = useState(false);
  const showCustomCourierInput = customMode || isCustomCourier;

  const isShopee = draftPrefs.shippingMethod === 'SHOPEE';

  const hasChanged =
    draftPrefs.keepItem !== savedKeepItem ||
    draftPrefs.shippingMethod !== savedMethod ||
    (draftPrefs.shippingMethod === 'MANUAL' &&
      ((draftPrefs.shippingCourier || 'JNE') !== (savedCourier || 'JNE') ||
        (draftPrefs.shippingService || '') !== (savedService || ''))) ||
    (draftPrefs.shippingMethod === 'SHOPEE' &&
      ((draftPrefs.shopeeOrderNo || '') !== (savedShopeeOrderNo || '') ||
        (draftPrefs.shopeeVariant || '') !== (savedShopeeVariant || '')));

  const handleSave = async () => {
    setErrorMsg('');
    if (draftPrefs.shippingMethod === 'MANUAL' && !draftPrefs.shippingCourier?.trim()) {
      setErrorMsg('Silakan pilih atau isi nama Ekspedisi / Kurir pengiriman.');
      return;
    }
    setSaving(true);
    const ok = await onSavePreferences(draftPrefs);
    setSaving(false);
    if (ok) {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    }
  };

  const shopeeStoreUrl = shipmentSettings?.shopeeStoreUrl?.trim() || 'https://shopee.co.id';
  const shopeeStoreName =
    shipmentSettings?.shopeeStoreName?.trim() || 'Toko Shopee WORTHTOBUY';
  const shopeeInstruction =
    shipmentSettings?.shopeeCheckoutInstruction?.trim() ||
    'Silakan klik link Toko Shopee di bawah ini untuk melakukan checkout agar mendapatkan promo Gratis Ongkir Shopee, kemudian masukkan Nomor Pesanan Shopee beserta Varian Etalase yang Anda pilih.';

  if (isLocked) {
    const isSavedShopee = savedMethod === 'SHOPEE';
    return (
      <div className="rounded-3xl border border-brand-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-900 text-white font-black text-xs">
              🚚
            </span>
            <h2 className="text-sm font-black text-brand-950 uppercase tracking-wider">
              Pilihan Pengiriman &amp; Metode Ekspedisi
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] bg-brand-100 text-brand-700 font-bold px-2.5 py-1 rounded-lg">
            <Lock size={11} /> Hanya Lihat
          </span>
        </div>

        {/* 1. Delivery or Storage Option Summary */}
        <div className="rounded-2xl border border-brand-200/90 bg-brand-50/50 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {savedKeepItem ? (
              <Archive size={18} className="text-indigo-600 shrink-0" />
            ) : (
              <Package size={18} className="text-brand-600 shrink-0" />
            )}
            <div>
              <p className="text-xs font-bold text-brand-900">
                Pilihan Pengiriman / Titip Simpan:{' '}
                <span className="font-black text-indigo-700">
                  {savedKeepItem
                    ? 'Titip Simpan (Keep 1 Month)'
                    : 'Kirim Langsung (Direct Shipment)'}
                </span>
              </p>
              <p className="text-[10px] text-brand-500">
                {savedKeepItem
                  ? `Barang dititip simpan s/d ${new Date(
                      existingKeptUntil || Date.now() + 30 * 86400000
                    ).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}`
                  : 'Barang dikirim langsung setelah pesanan selesai diproses.'}
              </p>
            </div>
          </div>
        </div>

        {/* 2. Shipment Method Summary */}
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isSavedShopee
              ? 'border-orange-200 bg-gradient-to-r from-orange-50 via-amber-50/40 to-orange-50 text-orange-950'
              : 'border-brand-200 bg-brand-50/40 text-brand-900'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`grid h-10 w-10 place-items-center rounded-xl shrink-0 ${
                isSavedShopee ? 'bg-orange-500 text-white shadow-xs' : 'bg-brand-900 text-white'
              }`}
            >
              {isSavedShopee ? <ShoppingBag size={20} /> : <Truck size={20} />}
            </div>
            <div>
              <p className="text-xs font-black">
                {isSavedShopee
                  ? 'Kirim via Shopee (Checkout Shopee)'
                  : `Manual Shipment — ${savedCourier || 'JNE'}${
                      savedService ? ` (${savedService})` : ''
                    }`}
              </p>
              {isSavedShopee && (savedShopeeOrderNo || savedShopeeVariant) && (
                <p className="text-[11px] font-bold text-orange-800 mt-0.5">
                  No. Pesanan Shopee: {savedShopeeOrderNo || '-'}
                  {savedShopeeVariant ? ` • Variant Etalase: ${savedShopeeVariant}` : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-brand-200/90 bg-white p-5 sm:p-7 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-brand-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-cherry-600 text-white font-black text-xs">
            📦
          </span>
          <div>
            <h2 className="text-sm font-black text-brand-950 uppercase tracking-wider">
              Pengaturan Pengiriman &amp; Titip Simpan
            </h2>
            <p className="text-xs text-brand-500 mt-0.5">
              Pilih opsi penyimpanan/pengiriman serta metode ekspedisi untuk pesanan Anda:
            </p>
          </div>
        </div>

        {savedSuccess && (
          <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full animate-in fade-in">
            <Check size={13} /> Pilihan tersimpan!
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-cherry-200 bg-cherry-50 p-3 text-xs font-bold text-cherry-700">
          {errorMsg}
        </div>
      )}

      {/* PART 1: Pilihan Pengiriman / Titip Simpan (Delivery or Storage Option) * */}
      <div className="rounded-2xl border border-brand-200/90 bg-brand-50/40 p-4 space-y-3">
        <div>
          <label className="block text-xs font-black text-brand-900">
            1. Pilihan Pengiriman / Titip Simpan (Delivery or Storage Option) <span className="text-cherry-600">*</span>
          </label>
          <p className="text-[11px] text-brand-600 mt-0.5">
            Pilih apakah barang ingin langsung dikirim ke alamat Anda setelah tiba, atau dititip simpan di warehouse kami terlebih dahulu:
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onChangeDraftPrefs((prev) => ({ ...prev, keepItem: false }))
            }
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition cursor-pointer ${
              !draftPrefs.keepItem
                ? 'border-brand-900 bg-brand-900 text-white shadow-sm'
                : 'border-brand-200 bg-white text-brand-800 hover:bg-brand-50'
            }`}
          >
            <Package size={18} className="shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-black">Kirim Langsung (Direct Shipment)</p>
              <p
                className={`text-[10px] mt-0.5 leading-relaxed ${
                  !draftPrefs.keepItem ? 'text-brand-200' : 'text-brand-500'
                }`}
              >
                Barang segera dikemas &amp; dikirim ke alamat setelah pembelanjaan tiba.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeDraftPrefs((prev) => ({ ...prev, keepItem: true }))
            }
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition cursor-pointer ${
              draftPrefs.keepItem
                ? 'border-brand-900 bg-brand-900 text-white shadow-sm'
                : 'border-brand-200 bg-white text-brand-800 hover:bg-brand-50'
            }`}
          >
            <Archive size={18} className="shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-black">Titip Simpan (Keep 1 Month)</p>
              <p
                className={`text-[10px] mt-0.5 leading-relaxed ${
                  draftPrefs.keepItem ? 'text-brand-200' : 'text-brand-500'
                }`}
              >
                Disimpan aman di warehouse kami selama 1 bulan gratis sejak pembayaran pertama.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* PART 2: Pilih Metode Pengiriman (Shipment Method) */}
      <div className="space-y-3.5">
        <div>
          <label className="block text-xs font-black text-brand-900">
            2. Pilih Metode Pengiriman (Shipment Method) <span className="text-cherry-600">*</span>
          </label>
          <p className="text-[11px] text-brand-600 mt-0.5">
            Tentukan metode ekspedisi pengiriman untuk pesanan Anda:
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Option 1: Manual Shipment */}
          <button
            type="button"
            onClick={() => {
              onChangeDraftPrefs((prev) => ({
                ...prev,
                shippingMethod: 'MANUAL',
                shippingCourier: prev.shippingCourier || 'JNE',
                shippingService: prev.shippingService || 'Regular (REG)',
              }));
              setErrorMsg('');
            }}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
              !isShopee
                ? 'border-brand-900 bg-brand-900 text-white shadow-md shadow-brand-950/15'
                : 'border-brand-200 bg-white text-brand-800 hover:bg-brand-50 hover:border-brand-300'
            }`}
          >
            <div
              className={`grid h-9 w-9 place-items-center rounded-xl shrink-0 mt-0.5 ${
                !isShopee ? 'bg-white/15 text-white' : 'bg-brand-100 text-brand-700'
              }`}
            >
              <Truck size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-black">Manual Shipment (Reguler)</p>
              </div>
              <p
                className={`text-[11px] mt-1 leading-relaxed ${
                  !isShopee ? 'text-brand-200' : 'text-brand-500'
                }`}
              >
                Pengiriman standar via ekspedisi (JNE, J&amp;T, SiCepat, Lion Parcel, dll) langsung ke alamat Anda.
              </p>
            </div>
          </button>

          {/* Option 2: Kirim via Shopee */}
          <button
            type="button"
            onClick={() => {
              onChangeDraftPrefs((prev) => ({
                ...prev,
                shippingMethod: 'SHOPEE',
              }));
              setErrorMsg('');
            }}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
              isShopee
                ? 'border-orange-500 bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-md shadow-orange-500/20'
                : 'border-brand-200 bg-white text-brand-800 hover:bg-orange-50/50 hover:border-orange-300'
            }`}
          >
            <div
              className={`grid h-9 w-9 place-items-center rounded-xl shrink-0 mt-0.5 ${
                isShopee ? 'bg-white/20 text-white' : 'bg-orange-100 text-orange-600'
              }`}
            >
              <ShoppingBag size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-black">Kirim via Shopee</p>
                <span
                  className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                    isShopee ? 'bg-white/20 text-white' : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  Gratis Ongkir / Voucher
                </span>
              </div>
              <p
                className={`text-[11px] mt-1 leading-relaxed ${
                  isShopee ? 'text-orange-100' : 'text-brand-500'
                }`}
              >
                Checkout melalui toko Shopee kami untuk memanfaatkan voucher gratis ongkir Shopee.
              </p>
            </div>
          </button>
        </div>

        {/* Manual Shipment Details: Courier Dropdown, Layanan Input, and Cek Ongkir Info */}
        {!isShopee && (
          <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4 space-y-4 animate-in fade-in-50 duration-200">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-brand-800 mb-1">
                  Pilih Ekspedisi / Kurir (Shipment Courier) <span className="text-cherry-600">*</span>
                </label>
                <select
                  className="w-full rounded-xl border border-brand-200 bg-white py-2 px-3 text-xs font-bold text-brand-950 focus:border-brand-500 focus:outline-none"
                  value={
                    showCustomCourierInput
                      ? '__OTHER__'
                      : draftPrefs.shippingCourier || 'JNE'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__OTHER__') {
                      setCustomMode(true);
                      onChangeDraftPrefs((prev) => ({
                        ...prev,
                        shippingCourier: '',
                      }));
                    } else {
                      setCustomMode(false);
                      onChangeDraftPrefs((prev) => ({
                        ...prev,
                        shippingCourier: val,
                      }));
                    }
                  }}
                >
                  {courierList.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__OTHER__">Lainnya / Ketik Manual...</option>
                </select>

                {showCustomCourierInput && (
                  <input
                    type="text"
                    className="mt-2 w-full rounded-xl border border-brand-200 bg-white py-2 px-3 text-xs font-bold text-brand-950 focus:border-brand-500 focus:outline-none"
                    placeholder="Ketik nama kurir / ekspedisi..."
                    value={draftPrefs.shippingCourier || ''}
                    onChange={(e) =>
                      onChangeDraftPrefs((prev) => ({
                        ...prev,
                        shippingCourier: e.target.value,
                      }))
                    }
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-800 mb-1">
                  Layanan / Service Type
                </label>
                <input
                  type="text"
                  list="public-invoice-service-suggestions"
                  className="w-full rounded-xl border border-brand-200 bg-white py-2 px-3 text-xs font-bold text-brand-950 focus:border-brand-500 focus:outline-none"
                  placeholder="Contoh: Regular (REG), YES, Cargo / JTR..."
                  value={draftPrefs.shippingService || ''}
                  onChange={(e) =>
                    onChangeDraftPrefs((prev) => ({
                      ...prev,
                      shippingService: e.target.value,
                    }))
                  }
                />
                <datalist id="public-invoice-service-suggestions">
                  {COMMON_SERVICE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {COMMON_SERVICE_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        onChangeDraftPrefs((prev) => ({
                          ...prev,
                          shippingService: s,
                        }))
                      }
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border transition cursor-pointer ${
                        draftPrefs.shippingService === s
                          ? 'bg-brand-900 text-white border-brand-900'
                          : 'bg-white text-brand-700 border-brand-200 hover:bg-brand-100'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Cek Ongkir Information Box */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Info size={16} className="text-indigo-600 shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-950 space-y-0.5">
                  <p className="font-black">Ingin Cek Estimasi Ongkos Kirim (Ongkir)?</p>
                  <p className="text-[11px] text-indigo-800 leading-relaxed">
                    Anda dapat mengecek tarif pengiriman ke kecamatan tujuan Anda melalui halaman Cek Ongkir kami atau langsung mengakses{' '}
                    <a
                      href="https://berdu.id/cek-ongkir"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-black underline text-indigo-700 hover:text-indigo-900"
                    >
                      https://berdu.id/cek-ongkir
                    </a>
                    .
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to={
                    invoiceNumber
                      ? `/cek-ongkir?invoice=${encodeURIComponent(invoiceNumber)}`
                      : '/cek-ongkir'
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-indigo-700 transition shadow-2xs"
                >
                  <Truck size={12} />
                  <span>Halaman Cek Ongkir</span>
                </Link>
                <a
                  href="https://berdu.id/cek-ongkir"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 transition"
                >
                  <span>Berdu.id</span>
                  <ExternalLink size={11} />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Kirim via Shopee Details: Link to Shopee + No. Pesanan Shopee & Variant Etalase */}
        {isShopee && (
          <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50/60 p-4 space-y-4 animate-in fade-in-50 duration-200 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-orange-200/70 pb-3.5">
              <div className="flex items-start gap-3">
                <div className="grid h-8 w-8 place-items-center rounded-xl bg-orange-500 text-white shrink-0 mt-0.5 shadow-xs">
                  <ShoppingBag size={17} />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-black text-orange-950 uppercase tracking-wide">
                    Informasi &amp; Link Checkout Shopee
                  </h4>
                  <p className="text-xs text-orange-900 leading-relaxed">
                    {shopeeInstruction}
                  </p>
                </div>
              </div>

              {shopeeStoreUrl && (
                <a
                  href={shopeeStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 px-3.5 py-2 text-xs font-black text-white shadow-sm transition shrink-0"
                >
                  <ShoppingBag size={14} />
                  <span>{shopeeStoreName}</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>

            {shopeeStoreUrl && (
              <div className="rounded-xl bg-white/80 border border-orange-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="text-orange-900 font-semibold truncate">
                  Link Shopee:{' '}
                  <a
                    href={shopeeStoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-black text-orange-700 underline hover:text-orange-900"
                  >
                    {shopeeStoreUrl}
                  </a>
                </span>
              </div>
            )}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-orange-950 flex items-center gap-1.5 mb-1">
                  <Hash size={13} className="text-orange-600" />
                  <span>No. Pesanan Shopee (Order Number / Resi)</span>
                </label>
                <input
                  type="text"
                  className="w-full rounded-xl border border-orange-300 bg-white py-2 px-3 text-xs font-bold text-brand-950 focus:border-orange-500 focus:outline-none"
                  placeholder="Contoh: 241115ABCDEFGH / SPXID012345"
                  value={draftPrefs.shopeeOrderNo || ''}
                  onChange={(e) =>
                    onChangeDraftPrefs((prev) => ({
                      ...prev,
                      shopeeOrderNo: e.target.value,
                    }))
                  }
                />
                <p className="text-[10px] text-orange-800 mt-1">
                  Masukkan nomor pesanan setelah Anda checkout di Shopee.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-orange-950 flex items-center gap-1.5 mb-1">
                  <Layers size={13} className="text-orange-600" />
                  <span>Variant Etalase (Opsional)</span>
                </label>
                <input
                  type="text"
                  className="w-full rounded-xl border border-orange-300 bg-white py-2 px-3 text-xs font-bold text-brand-950 focus:border-orange-500 focus:outline-none"
                  placeholder="Contoh: Etalase 50k / Varian Nominal Rp 50.000"
                  value={draftPrefs.shopeeVariant || ''}
                  onChange={(e) =>
                    onChangeDraftPrefs((prev) => ({
                      ...prev,
                      shopeeVariant: e.target.value,
                    }))
                  }
                />
                <p className="text-[10px] text-orange-800 mt-1">
                  Opsional: isi nama varian etalase yang Anda pilih saat checkout.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-brand-100">
        <p className="text-[11px] text-brand-500">
          Pilihan di atas juga otomatis tersimpan saat Anda mengirim bukti pembayaran di bawah.
        </p>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !hasChanged}
          className="btn-primary !bg-brand-900 hover:!bg-brand-800 disabled:opacity-50 !py-2 !px-4 text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <>
              <Check size={13} />
              <span>Simpan Pengaturan Pengiriman</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
