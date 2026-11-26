import React from 'react';
import { PackageCheck, Truck, CheckCircle2, Clock, Split, ShieldCheck, Loader2 } from 'lucide-react';
import { getShipmentOrders, type Shipment } from '../types';

interface ShipmentDetailFooterProps {
  currentStatus: string;
  packingLoading: boolean;
  verifyingPayment?: boolean;
  canVerifyFullPayment?: boolean;
  fullyPaid: boolean;
  shipment: Shipment;
  onClose: () => void;
  onVerifyPayment?: () => void;
  onOpenPack?: (shipment: Shipment) => void;
  onEditPacking?: () => void;
  onOpenSetTracking?: (shipment: Shipment) => void;
  onOpenConfirmDelivered?: (shipment: Shipment) => void;
  onOpenSplit?: (shipment: Shipment) => void;
}

export function ShipmentDetailFooter({
  currentStatus,
  packingLoading,
  verifyingPayment = false,
  canVerifyFullPayment = false,
  fullyPaid,
  shipment,
  onClose,
  onVerifyPayment,
  onOpenPack,
  onEditPacking,
  onOpenSetTracking,
  onOpenConfirmDelivered,
  onOpenSplit,
}: ShipmentDetailFooterProps) {
  const isMultiOrder = getShipmentOrders(shipment).length > 1;

  return (
    <div
      className={
        'flex flex-wrap items-center justify-between gap-3 border-t ' +
        'border-brand-100 px-6 py-4 bg-brand-50/30'
      }
    >
      <button
        type="button"
        onClick={onClose}
        className="btn-secondary !py-2.5 !px-4 text-xs font-bold cursor-pointer"
      >
        Close
      </button>

      <div className="flex flex-wrap items-center gap-2">
        {/* Split shipment option for merged multi-order shipments (locked if not verified full payment) */}
        {!['DELIVERED', 'COMPLETED'].includes(currentStatus) && isMultiOrder && onOpenSplit && (
          <button
            type="button"
            disabled={!fullyPaid}
            onClick={() => {
              if (!fullyPaid) return;
              onClose();
              onOpenSplit(shipment);
            }}
            className={
              'btn-secondary !py-2.5 !px-3.5 text-xs font-bold flex items-center gap-1.5 ' +
              (fullyPaid
                ? '!border-amber-300 !bg-amber-50 !text-amber-800 hover:!bg-amber-100 cursor-pointer'
                : '!border-slate-200 !bg-slate-100 !text-slate-400 opacity-60 cursor-not-allowed')
            }
            title={
              fullyPaid
                ? 'Split merged orders into separate shipments'
                : 'Split Shipment tidak dapat diakses sebelum pembayaran Full Payment terverifikasi'
            }
          >
            <Split size={15} className={fullyPaid ? 'text-amber-600' : 'text-slate-400'} />
            <span>Split Shipment</span>
          </button>
        )}

        {/* Step 1: Verify Full Payment on Shipment */}
        {(currentStatus === 'WAITING_VERIFICATION' || (!fullyPaid && canVerifyFullPayment)) &&
          onVerifyPayment && (
            <button
              type="button"
              onClick={onVerifyPayment}
              disabled={verifyingPayment || !canVerifyFullPayment}
              className={
                'btn-primary !bg-purple-600 hover:!bg-purple-700 !py-2.5 !px-5 ' +
                'text-xs font-bold flex items-center gap-1.5 shadow-md shadow-purple-600/25 ' +
                (verifyingPayment || !canVerifyFullPayment
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer')
              }
              title={
                canVerifyFullPayment
                  ? 'Verifikasi Full Payment agar pesanan dapat lanjut ke tahap Packing'
                  : 'Total bukti bayar belum mencukupi tagihan penuh (Full Payment)'
              }
            >
              {verifyingPayment ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>Verifikasi Full Payment</span>
                </>
              )}
            </button>
          )}

        {/* Step 2: WAITING_PACKING (or locked while WAITING_VERIFICATION) */}
        {(currentStatus === 'WAITING_PACKING' || currentStatus === 'WAITING_VERIFICATION') && (
          <button
            type="button"
            onClick={() => {
              if (!fullyPaid || currentStatus === 'WAITING_VERIFICATION') return;
              onClose();
              onOpenPack?.(shipment);
            }}
            disabled={packingLoading || !fullyPaid || currentStatus === 'WAITING_VERIFICATION'}
            className={
              'btn-primary !bg-amber-600 hover:!bg-amber-700 !py-2.5 !px-5 ' +
              'text-xs font-bold flex items-center gap-1.5 shadow-md shadow-amber-600/25 ' +
              (!fullyPaid || currentStatus === 'WAITING_VERIFICATION'
                ? 'opacity-50 cursor-not-allowed'
                : 'cursor-pointer')
            }
            title={
              !fullyPaid || currentStatus === 'WAITING_VERIFICATION'
                ? 'Tahap Packing terkunci: Verifikasi Full Payment terlebih dahulu'
                : 'Mulai proses packing & cetak label'
            }
          >
            <PackageCheck size={16} />
            <span>Pack & Cetak Label</span>
          </button>
        )}

        {/* If PACKED or READY */}
        {(currentStatus === 'PACKED' || currentStatus === 'READY') && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPack?.(shipment);
              }}
              className="btn-secondary !py-2.5 !px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Lihat atau cetak ulang label pengiriman"
            >
              <PackageCheck size={16} className="text-brand-600" />
              <span>Cetak Label</span>
            </button>
            {onEditPacking && (
              <button
                type="button"
                disabled={packingLoading}
                onClick={onEditPacking}
                className="btn-secondary !border-sky-300 !bg-sky-50 hover:!bg-sky-100 !text-sky-800 !py-2.5 !px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Rollback status ke Awaiting Pack untuk edit foto sebelum/setelah packing, kurir, atau resi"
              >
                <span>{packingLoading ? 'Memproses...' : 'Edit Packing (Awaiting Pack)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!fullyPaid) return;
                onClose();
                onOpenSetTracking?.(shipment);
              }}
              disabled={!fullyPaid}
              className={
                'btn-primary !py-2.5 !px-5 text-xs font-bold flex items-center ' +
                'gap-1.5 cursor-pointer ' +
                (!fullyPaid
                  ? '!bg-slate-200 !text-slate-400 !border-transparent opacity-60 cursor-not-allowed'
                  : '!bg-indigo-600 hover:!bg-indigo-700 shadow-md shadow-indigo-600/30')
              }
              title={
                !fullyPaid
                  ? 'Cannot set resi: Order must be Full Payment first'
                  : 'Set Tracking Number & Actual Ongkir'
              }
            >
              <Truck size={16} />
              Input Resi & Ongkir
            </button>
          </>
        )}

        {/* If WAITING_SETTLEMENT */}
        {currentStatus === 'WAITING_SETTLEMENT' && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSetTracking?.(shipment);
            }}
            className={
              'btn-secondary !bg-orange-50 !border-orange-300 !text-orange-800 ' +
              'hover:!bg-orange-100 !py-2.5 !px-4 text-xs font-bold flex items-center ' +
              'gap-1.5 cursor-pointer'
            }
          >
            <Clock size={16} className="text-orange-600" />
            <span>Update Resi / Ongkir</span>
          </button>
        )}

        {/* If IN_TRANSIT or HANDED_TO_COURIER */}
        {(currentStatus === 'IN_TRANSIT' || currentStatus === 'HANDED_TO_COURIER') && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSetTracking?.(shipment);
              }}
              className="btn-secondary !py-2.5 !px-3.5 text-xs font-bold cursor-pointer"
              title="Update Resi / Courier if needed"
            >
              Edit Resi
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenConfirmDelivered?.(shipment);
              }}
              className={
                'btn-primary !bg-emerald-600 hover:!bg-emerald-700 !py-2.5 !px-5 ' +
                'text-xs font-bold flex items-center gap-1.5 cursor-pointer ' +
                'shadow-md shadow-emerald-600/30'
              }
            >
              <CheckCircle2 size={16} />
              Konfirmasi Sampai (Delivered)
            </button>
          </>
        )}
      </div>
    </div>
  );
}
