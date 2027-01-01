import React, { useState, useEffect } from 'react';
import { formatCurrency } from '../utils/formatters';
import { ShieldCheck, Tag, X } from 'lucide-react';

export default function BookingSummary({
  calculation,
  promoCode = '',
  onApplyPromo,
  onClearPromo,
  promoError,
  promoSuccess,
}) {
  const {
    basePrice,
    travellerCount,
    baseSubtotal,
    roomCost,
    insuranceCost,
    taxes,
    serviceFee,
    discount,
    total,
  } = calculation;

  const [promoInput, setPromoInput] = useState(promoCode);

  useEffect(() => {
    setPromoInput(promoCode);
  }, [promoCode]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onApplyPromo) onApplyPromo(promoInput);
  };

  return (
    <div className="card-premium p-5 sm:p-6 bg-white space-y-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <h3 className="text-base font-bold text-slate-900">Price Breakdown</h3>
        <span className="text-[11px] font-semibold text-secondary bg-secondary-light px-2.5 py-0.5 rounded-full whitespace-nowrap">
          INR · Transparent
        </span>
      </div>

      <div className="space-y-3 text-xs sm:text-sm text-slate-600">
        <div className="flex justify-between items-center gap-2">
          <span>
            Package Rate ({formatCurrency(basePrice)} × {travellerCount} {travellerCount > 1 ? 'travellers' : 'traveller'})
          </span>
          <span className="font-semibold text-slate-800 shrink-0">{formatCurrency(baseSubtotal)}</span>
        </div>

        {roomCost > 0 && (
          <div className="flex justify-between items-center gap-2">
            <span>Room Upgrade</span>
            <span className="font-semibold text-slate-800 shrink-0">+{formatCurrency(roomCost)}</span>
          </div>
        )}

        {insuranceCost > 0 && (
          <div className="flex justify-between items-center gap-2">
            <span>Travel Insurance (₹499 × {travellerCount})</span>
            <span className="font-semibold text-slate-800 shrink-0">+{formatCurrency(insuranceCost)}</span>
          </div>
        )}

        <div className="flex justify-between items-center gap-2">
          <span>GST (12% on subtotal)</span>
          <span className="font-semibold text-slate-800 shrink-0">{formatCurrency(taxes)}</span>
        </div>

        <div className="flex justify-between items-center gap-2">
          <span>Platform Convenience Fee</span>
          <span className="font-semibold text-slate-800 shrink-0">{formatCurrency(serviceFee)}</span>
        </div>

        {discount > 0 && (
          <div className="flex justify-between items-center gap-2 text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1.5 rounded-lg">
            <span className="flex items-center gap-1.5 min-w-0">
              <Tag className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Promo{promoCode ? ` (${promoCode})` : ' Discount'}</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span>-{formatCurrency(discount)}</span>
              {onClearPromo && (
                <button
                  type="button"
                  onClick={onClearPromo}
                  aria-label="Remove promo code"
                  className="text-emerald-700 hover:text-emerald-900 p-0.5 rounded"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          </div>
        )}
      </div>

      {onApplyPromo && (
        <div className="pt-1">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              name="promo"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              aria-label="Promo code"
              placeholder="Try TRAVEL500 or TRAVEL1000"
              className="input-field !py-2 text-xs uppercase"
            />
            <button type="submit" className="btn-outline !py-2 !px-3.5 text-xs shrink-0 font-semibold">
              Apply
            </button>
          </form>
          {promoSuccess && (
            <p className="text-[11px] text-emerald-700 font-semibold mt-1.5">✓ {promoSuccess}</p>
          )}
          {promoError && (
            <p role="alert" className="text-[11px] text-red-600 font-semibold mt-1.5">✕ {promoError}</p>
          )}
        </div>
      )}

      <div className="pt-4 border-t border-slate-200">
        <div className="flex justify-between items-baseline gap-2">
          <div>
            <span className="text-xs text-slate-500 block font-medium">Final Total Payable</span>
            <span className="text-[11px] text-emerald-600 font-semibold">All taxes & fees included</span>
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight">
            {formatCurrency(total)}
          </span>
        </div>
      </div>

      <div className="pt-1 flex items-start gap-2 text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100">
        <ShieldCheck className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
        <span>Simulated checkout · No real money is charged. Your travel voucher is issued immediately upon confirmation.</span>
      </div>
    </div>
  );
}