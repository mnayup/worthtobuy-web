import React from 'react';
import { ShoppingBag, ExternalLink, Truck, Info } from 'lucide-react';
import type { ShipmentSettings } from '../types';

interface Props {
  shipment: ShipmentSettings;
  setShipment: React.Dispatch<React.SetStateAction<ShipmentSettings>>;
}

export function SettingsShipmentSection({ shipment, setShipment }: Props) {
  return (
    <div className="card space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-orange-500 text-white shadow-sm">
            <Truck size={20} />
          </div>
          <div>
            <h2 className="text-base font-black text-brand-950">
              Shipment &amp; Shopee Checkout Settings
            </h2>
            <p className="text-xs text-brand-500">
              Atur tautan Toko / Etalase Shopee dan informasi pengiriman yang tampil pada halaman publik Invoice pelanggan.
            </p>
          </div>
        </div>
        {shipment.shopeeStoreUrl && (
          <a
            href={shipment.shopeeStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700 hover:bg-orange-100 transition"
          >
            <ShoppingBag size={14} />
            <span>Test Buka Link Shopee</span>
            <ExternalLink size={12} />
          </a>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">
            Link Toko / Etalase Checkout Shopee (Toko Shopee Link) <span className="text-rose-500">*</span>
          </label>
          <input
            type="url"
            className="input"
            placeholder="https://shopee.co.id/worthtobuy..."
            value={shipment.shopeeStoreUrl || ''}
            onChange={(e) =>
              setShipment((prev) => ({ ...prev, shopeeStoreUrl: e.target.value }))
            }
          />
          <p className="mt-1 text-xs text-brand-500">
            Tautan ini akan ditampilkan ketika pelanggan memilih metode pengiriman <strong>Kirim via Shopee</strong> pada halaman invoice publik.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label className="label">Nama Toko / Judul Tombol Link Shopee</label>
          <input
            type="text"
            className="input"
            placeholder="WORTHTOBUY Official Shopee"
            value={shipment.shopeeStoreName || ''}
            onChange={(e) =>
              setShipment((prev) => ({ ...prev, shopeeStoreName: e.target.value }))
            }
          />
        </div>

        <div className="sm:col-span-2">
          <label className="label">Instruksi Checkout Shopee untuk Pelanggan</label>
          <textarea
            rows={3}
            className="input min-h-20"
            placeholder="Silakan klik link Toko Shopee di bawah ini untuk melakukan checkout agar mendapatkan promo Gratis Ongkir Shopee..."
            value={shipment.shopeeCheckoutInstruction || ''}
            onChange={(e) =>
              setShipment((prev) => ({
                ...prev,
                shopeeCheckoutInstruction: e.target.value,
              }))
            }
          />
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3">
        <Info size={18} className="text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 space-y-1 leading-relaxed">
          <p className="font-bold">Cara Kerja Integrasi Pengiriman Invoice Publik &amp; Proses Packing:</p>
          <p>
            Saat pelanggan memilih <strong>Kirim via Shopee</strong> di halaman publik Invoice, mereka akan melihat link Toko Shopee di atas dan dapat langsung mengisi <strong>No. Pesanan Shopee</strong> serta <strong>Variant Etalase (Opsional)</strong>. Data tersebut otomatis masuk ke bagian <em>No. Pesanan Shopee (Resi) &amp; Nominal Refund</em> pada modal <strong>Packing &amp; Shipping Label (Proses Packing)</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
