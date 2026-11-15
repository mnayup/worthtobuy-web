import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Truck, ExternalLink, MapPin, Info } from 'lucide-react';

export default function PublicCekOngkirRoute() {
  const [searchParams] = useSearchParams();
  const fromInvoice = searchParams.get('invoice') || '';

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {fromInvoice ? (
          <Link
            to={`/invoice/${encodeURIComponent(fromInvoice)}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-800 transition shadow-xs"
          >
            <ArrowLeft size={14} /> Kembali ke Invoice ({fromInvoice})
          </Link>
        ) : (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:text-brand-900 transition"
          >
            <ArrowLeft size={14} /> Kembali ke WORTHTOBUY
          </Link>
        )}

        <a
          href="https://berdu.id/cek-ongkir"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-cherry-200 bg-cherry-50 px-3.5 py-2 text-xs font-black text-cherry-700 hover:bg-cherry-100 transition shadow-2xs"
        >
          <span>Buka Langsung di Berdu.id/cek-ongkir</span>
          <ExternalLink size={13} />
        </a>
      </div>

      <div className="rounded-3xl border border-brand-200 bg-white p-5 sm:p-7 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-brand-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-cherry-600 text-white shadow-sm">
              <Truck size={22} />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-brand-950 uppercase tracking-wide">
                Cek Estimasi Ongkos Kirim (Cek Ongkir)
              </h1>
              <p className="text-xs text-brand-500 mt-0.5">
                Cek tarif ekspedisi pengiriman dari Warehouse WORTHTOBUY ke kecamatan tujuan Anda.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
            <MapPin size={15} className="text-emerald-600 shrink-0" />
            <span>Asal Pengiriman: <strong>Sidoarjo / Surabaya, Jawa Timur</strong></span>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
          <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-bold">Panduan Cek Ongkir:</p>
            <p>
              Masukkan <strong>Kota / Kecamatan Asal: Sidoarjo (atau Surabaya)</strong> dan <strong>Kecamatan Tujuan Anda</strong> pada kalkulator di bawah ini, lalu catat nama Ekspedisi &amp; Layanan (contoh: <em>JNE - REG</em>, <em>J&amp;T - EZ</em>, <em>SiCepat - BEST</em>, <em>JTR / Cargo</em>) untuk dipilih pada halaman Invoice Anda. Jika kalkulator di bawah tidak tampil di perangkat Anda, klik tombol{' '}
              <a
                href="https://berdu.id/cek-ongkir"
                target="_blank"
                rel="noopener noreferrer"
                className="font-black underline text-cherry-700 hover:text-cherry-800"
              >
                https://berdu.id/cek-ongkir
              </a>.
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-brand-200 bg-brand-50/30">
          <iframe
            src="https://berdu.id/cek-ongkir"
            title="Cek Ongkir Berdu"
            className="w-full h-[680px] border-0 bg-white"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>
    </div>
  );
}
