import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  AlertCircle,
  Package,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react';
import { api, errorMessage } from '~/lib/api';
import { money } from '~/lib/format';
import { StatusBadge } from '~/components/StatusBadge';
import {
  isShipmentFullyPaid,
  getShipmentPendingPayments,
  getShipmentOutstandingAmount,
  getShipmentItems,
  getShipmentOrders,
  getShipmentOrderNumbers,
  type Shipment,
} from '../types';
import { ShipmentDetailPipeline } from './shipment-detail-pipeline';
import { ShipmentDetailItemsCard } from './shipment-detail-items-card';
import { ShipmentDetailLogistics } from './shipment-detail-logistics';
import { ShipmentDetailFooter } from './shipment-detail-footer';

interface ShipmentDetailModalProps {
  open: boolean;
  shipment: Shipment | null;
  onClose: () => void;
  onSaved: () => void;
  onOpenPack?: (shipment: Shipment) => void;
  onOpenSetTracking?: (shipment: Shipment) => void;
  onOpenConfirmDelivered?: (shipment: Shipment) => void;
  onOpenSplit?: (shipment: Shipment) => void;
}

export function ShipmentDetailModal({
  open,
  shipment,
  onClose,
  onSaved,
  onOpenPack,
  onOpenSetTracking,
  onOpenConfirmDelivered,
  onOpenSplit,
}: ShipmentDetailModalProps) {
  const [copiedResi, setCopiedResi] = useState(false);
  const [packingLoading, setPackingLoading] = useState(false);
  const [verifyingLoading, setVerifyingLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setCopiedResi(false);
      setSuccessMsg('');
      setError('');
    }
  }, [open, shipment]);

  if (!open || !shipment) return null;

  const currentStatus = shipment.status || 'WAITING_PACKING';
  const orders = getShipmentOrders(shipment);
  const items = getShipmentItems(shipment);
  const orderNumbers = getShipmentOrderNumbers(shipment);
  const isMerged = orders.length > 1;
  const totalItemsCount = items.reduce((acc, it) => acc + (it.quantity || 1), 0);
  const fullyPaid = isShipmentFullyPaid(shipment);
  const pendingPayments = getShipmentPendingPayments(shipment);
  const pendingTotal = pendingPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const outstandingAmount = getShipmentOutstandingAmount(shipment);
  const netUnpaidAfterPending = Math.max(0, outstandingAmount - pendingTotal);
  const canVerifyFullPayment =
    !fullyPaid &&
    (pendingPayments.length > 0
      ? netUnpaidAfterPending <= 0
      : outstandingAmount <= 0 && currentStatus === 'WAITING_VERIFICATION');

  const handleVerifyPayment = async (paymentIds?: number[], action: 'VERIFY' | 'REJECT' = 'VERIFY') => {
    if (!shipment) return;
    setVerifyingLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`/shipments/${shipment.id}/verify-payment`, {
        payment_ids: paymentIds,
        action,
      });
      setSuccessMsg(
        action === 'VERIFY'
          ? '✓ Pembayaran berhasil diverifikasi! Status pengiriman kini siap untuk Packing.'
          : 'Bukti pembayaran ditolak.'
      );
      onSaved();
      if (action === 'VERIFY') {
        setTimeout(() => {
          onClose();
        }, 700);
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setVerifyingLoading(false);
    }
  };

  const copyTracking = () => {
    const trackingNum = shipment?.tracking_number || shipment?.trackingNumber;
    if (!trackingNum) return;
    navigator.clipboard.writeText(trackingNum);
    setCopiedResi(true);
    setTimeout(() => setCopiedResi(false), 2000);
  };

  const handleMarkAsPacked = async () => {
    if (!shipment) return;
    if (!fullyPaid) {
      setError('Proses packing tidak dapat dilakukan karena pesanan belum lunas.');
      return;
    }
    setPackingLoading(true);
    setError('');
    try {
      await api.put(`/shipments/${shipment.id}`, { status: 'PACKED' });
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPackingLoading(false);
    }
  };

  const handleEditPackingRollback = async () => {
    if (!shipment) return;
    setPackingLoading(true);
    setError('');
    try {
      await api.put(`/shipments/${shipment.id}`, { status: 'WAITING_PACKING' });
      onSaved();
      onClose();
      onOpenPack?.({ ...shipment, status: 'WAITING_PACKING' });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPackingLoading(false);
    }
  };

  const cleanWaNumber = (shipment.customer?.whatsapp || '').replace(/[^0-9]/g, '');
  const waPrefix = cleanWaNumber.startsWith('0') ? `62${cleanWaNumber.slice(1)}` : cleanWaNumber;
  const custName = shipment.customer?.full_name || shipment.customer?.fullName || '';
  const orderNum = shipment.order?.order_number || shipment.order?.orderNumber || '';
  const waLink = cleanWaNumber
    ? `https://api.whatsapp.com/send/?phone=${waPrefix}&text=Halo%20kak%20${encodeURIComponent(
        custName
      )}%2C%20update%20pengiriman%20pesanan%20${orderNum}`
    : null;

  return createPortal(
    <div
      className={
        'fixed inset-0 z-[100] flex items-end justify-center ' +
        'bg-brand-900/50 backdrop-blur-sm sm:items-center sm:p-4 animate-in fade-in-0 duration-200'
      }
    >
      <div
        className={
          'w-full max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl ' +
          'bg-white shadow-2xl sm:rounded-3xl overflow-hidden border border-brand-100 ' +
          'animate-in zoom-in-95 duration-200'
        }
      >
        {/* Header */}
        <div
          className={
            'flex items-center justify-between border-b border-brand-100 px-6 py-4 ' +
            'bg-gradient-to-r from-brand-50/80 via-white to-brand-50/40'
          }
        >
          <div className="flex items-center gap-3">
            <div
              className={
                'flex h-11 w-11 items-center justify-center rounded-2xl ' +
                'bg-gradient-to-br from-indigo-500 to-brand-600 text-white ' +
                'shadow-md shadow-brand-600/20'
              }
            >
              <Package size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-black text-brand-900 text-lg tracking-tight">
                  {shipment.trackingNumber || shipment.tracking_number || 'Awaiting Tracking (Resi)'}
                </h2>
                <StatusBadge value={currentStatus} />
                {isMerged && (
                  <span className="rounded-full bg-purple-100 text-purple-800 font-extrabold px-2.5 py-0.5 text-[10px]">
                    Merged ({orders.length} Orders)
                  </span>
                )}
              </div>
              <p className="text-xs text-brand-500 font-medium">
                Order{' '}
                <strong className="font-bold text-brand-800">
                  {orderNumbers.join(', ') || '-'}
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
            className={
              'rounded-xl p-2 text-brand-400 hover:bg-brand-100/70 ' +
              'hover:text-brand-700 transition cursor-pointer'
            }
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div
              className={
                'rounded-2xl bg-cherry-50 border border-cherry-200/80 p-3.5 ' +
                'text-sm font-semibold text-cherry-700 flex items-center gap-2.5 shadow-xs'
              }
            >
              <AlertCircle size={18} className="shrink-0 text-cherry-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div
              className={
                'rounded-2xl bg-emerald-50 border border-emerald-200/90 p-3.5 ' +
                'text-sm font-bold text-emerald-800 flex items-center gap-2.5 shadow-xs'
              }
            >
              <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Step 1: Payment Verification Card on Shipment */}
          {(!fullyPaid || pendingPayments.length > 0) && (
            <div
              className={
                'rounded-2xl border p-4 space-y-3.5 shadow-xs ' +
                (canVerifyFullPayment
                  ? 'border-purple-200 bg-purple-50/70 text-purple-950'
                  : 'border-rose-200 bg-rose-50/90 text-rose-900')
              }
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-3">
                  {canVerifyFullPayment ? (
                    <ShieldCheck size={20} className="text-purple-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={20} className="text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-extrabold text-sm">
                      {canVerifyFullPayment
                        ? 'Tahap 1: Verifikasi Full Payment Sebelum Packing'
                        : 'Status Pembayaran: Belum Full Payment (Tahap Packing & Split Terkunci)'}
                    </p>
                    <p className="text-xs opacity-90 mt-1 leading-relaxed">
                      {canVerifyFullPayment
                        ? 'Customer telah mengunggah bukti pelunasan penuh. Silakan cek bukti bayar di bawah dan klik "Verifikasi Full Payment" untuk membuka tahap Packing, Input Resi, maupun Split Shipment.'
                        : 'Proses Packing, Input Resi, dan Split Shipment tidak dapat diakses sebelum pembayaran lunas dan terverifikasi penuh (termasuk jika ada pesanan menyusul yang ditambahkan ke invoice ini).'}
                    </p>
                  </div>
                </div>
                {outstandingAmount > 0 && (
                  <div className="rounded-xl bg-white/90 border border-current/15 px-3 py-1.5 text-right shrink-0">
                    <span className="text-[10px] uppercase font-bold opacity-70 block">
                      Sisa Tagihan Belum Terverifikasi
                    </span>
                    <span className="font-black text-sm">
                      {money(outstandingAmount)}
                    </span>
                  </div>
                )}
              </div>

              {pendingPayments.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-80">
                    Daftar Bukti Pembayaran Menunggu Verifikasi ({pendingPayments.length})
                  </p>
                  <div className="divide-y divide-brand-100 rounded-xl border border-brand-200/80 bg-white overflow-hidden">
                    {pendingPayments.map((pmt) => {
                      const proof = pmt.proof_url || pmt.proofUrl;
                      const resolvedProof = proof
                        ? proof.startsWith('http') || proof.startsWith('data:')
                          ? proof
                          : `${(api.defaults.baseURL || 'http://localhost:3100').replace(/\/+$/, '')}/${proof.replace(/^\/+/, '')}`
                        : null;
                      return (
                        <div
                          key={pmt.id}
                          className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-brand-800"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-brand-900 text-sm">
                                {money(Number(pmt.amount || 0))}
                              </span>
                              <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                                {pmt.method || 'TRANSFER'}
                              </span>
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                PENDING
                              </span>
                            </div>
                            {pmt.notes && (
                              <p className="text-[11px] text-brand-500">{pmt.notes}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {resolvedProof && (
                              <a
                                href={resolvedProof}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[11px] font-bold text-brand-700 hover:bg-brand-100 transition"
                              >
                                <ExternalLink size={12} />
                                <span>Lihat Bukti</span>
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={verifyingLoading}
                              onClick={() => handleVerifyPayment([pmt.id], 'VERIFY')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition cursor-pointer disabled:opacity-50"
                            >
                              {verifyingLoading ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={12} />
                              )}
                              <span>Verify</span>
                            </button>
                            <button
                              type="button"
                              disabled={verifyingLoading}
                              onClick={() => handleVerifyPayment([pmt.id], 'REJECT')}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 transition cursor-pointer disabled:opacity-50"
                            >
                              <XCircle size={12} />
                              <span>Reject</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <ShipmentDetailPipeline currentStatus={currentStatus} />

          <ShipmentDetailItemsCard
            items={items}
            totalItemsCount={totalItemsCount}
          />

          <ShipmentDetailLogistics
            shipment={shipment}
            waLink={waLink}
            copiedResi={copiedResi}
            onCopyTracking={copyTracking}
          />

          {shipment.notes && (
            <div
              className={
                'rounded-2xl border border-brand-100 bg-brand-50/30 p-3.5 ' +
                'text-xs text-brand-700'
              }
            >
              <span className="font-bold text-brand-900 block mb-1">Notes:</span>
              <p className="leading-relaxed whitespace-pre-wrap">{shipment.notes}</p>
            </div>
          )}
        </div>

        <ShipmentDetailFooter
          currentStatus={currentStatus}
          packingLoading={packingLoading}
          verifyingPayment={verifyingLoading}
          canVerifyFullPayment={canVerifyFullPayment}
          fullyPaid={fullyPaid}
          shipment={shipment}
          onClose={onClose}
          onVerifyPayment={() => handleVerifyPayment(undefined, 'VERIFY')}
          onOpenPack={onOpenPack}
          onEditPacking={handleEditPackingRollback}
          onOpenSetTracking={onOpenSetTracking}
          onOpenConfirmDelivered={onOpenConfirmDelivered}
          onOpenSplit={onOpenSplit}
        />
      </div>
    </div>,
    document.body
  );
}
