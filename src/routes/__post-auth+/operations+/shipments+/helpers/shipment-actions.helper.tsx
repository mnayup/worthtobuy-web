import React from 'react';
import { Eye, Split } from 'lucide-react';
import { getShipmentOrders, isShipmentFullyPaid, type Shipment } from '../types';

interface RenderShipmentRowActionsProps {
  row: Shipment;
  onOpenDetail: (row: Shipment) => void;
  onOpenSplit?: (row: Shipment) => void;
}

export function renderShipmentRowActions({
  row,
  onOpenDetail,
  onOpenSplit,
}: RenderShipmentRowActionsProps) {
  const isMultiOrder = getShipmentOrders(row).length > 1;
  const fullyPaid = isShipmentFullyPaid(row);
  const showSplit = isMultiOrder && !['DELIVERED', 'COMPLETED'].includes(row.status);

  return (
    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {showSplit && onOpenSplit && (
        <button
          type="button"
          disabled={!fullyPaid}
          onClick={() => {
            if (!fullyPaid) return;
            onOpenSplit(row);
          }}
          className={
            'inline-flex items-center justify-center px-2 py-1.5 h-8 min-w-[34px] rounded-xl border transition ' +
            (fullyPaid
              ? 'border-amber-200 bg-amber-50 text-amber-700 shadow-2xs hover:bg-amber-100 hover:border-amber-300 cursor-pointer'
              : 'border-slate-200 bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed')
          }
          title={
            fullyPaid
              ? 'Split Shipment into separate shipments'
              : 'Split Shipment tidak dapat diakses sebelum pembayaran Full Payment terverifikasi'
          }
          aria-label="Split Shipment"
        >
          <Split size={14} />
        </button>
      )}
      <button
        type="button"
        onClick={() => onOpenDetail(row)}
        className="inline-flex items-center justify-center px-2.5 py-1.5 h-8 min-w-[34px] rounded-xl border border-brand-200 bg-white text-brand-600 shadow-2xs hover:bg-brand-50 hover:text-brand-900 hover:border-brand-300 transition cursor-pointer"
        title="View Details & Process Shipment"
        aria-label="View Details & Process Shipment"
      >
        <Eye size={15} />
      </button>
    </div>
  );
}

