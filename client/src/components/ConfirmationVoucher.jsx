import React, { useState } from 'react';
import { formatCurrency, formatDate } from '../utils/formatters';
import {
  Check,
  Copy,
  Download,
  Printer,
  ArrowRight,
  Calendar,
  MapPin,
  Users,
  ShieldCheck,
  Receipt,
} from 'lucide-react';

export default function ConfirmationVoucher({
  booking,
  pricing,
  onDownload,
  onViewTrips,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyRef = async () => {
    try {
      await navigator.clipboard.writeText(booking.bookingId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 fade-in">
      <div
        id="printable-receipt"
        className="bg-white rounded-3xl border border-slate-200/90 shadow-card overflow-hidden"
      >
        {/* Top confirmation banner */}
        <div className="px-6 sm:px-10 pt-9 pb-8 text-center space-y-3 border-b border-dashed border-slate-200">
          <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
            <Check className="w-7 h-7 stroke-[2.5]" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold uppercase tracking-[0.14em]">
            <span>{booking.status || 'CONFIRMED'}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight">
            Your journey is confirmed
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Everything is reserved for your trip to <span className="font-semibold text-primary">{booking.destination}</span>. Your travel voucher is ready below.
          </p>

          <div className="pt-2 flex justify-center">
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-50 border border-slate-200/80">
              <div className="text-left">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 block">
                  Booking Reference
                </span>
                <span className="text-base sm:text-lg font-extrabold text-primary tracking-wide font-mono">
                  {booking.bookingId}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyRef}
                aria-label="Copy booking reference"
                className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:text-primary transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Key trip summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-slate-50/60 border-b border-slate-200/80 text-xs">
          <div className="p-4 sm:p-5 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <MapPin className="w-3 h-3 text-secondary" /> Destination
            </span>
            <p className="font-bold text-primary text-sm">{booking.destination}</p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Calendar className="w-3 h-3 text-secondary" /> Departure
            </span>
            <p className="font-bold text-primary text-sm">{formatDate(booking.travelDate)}</p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Users className="w-3 h-3 text-secondary" /> Travellers
            </span>
            <p className="font-bold text-primary text-sm">
              {booking.travellersCount} {booking.travellersCount > 1 ? 'Guests' : 'Guest'}
            </p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Receipt className="w-3 h-3 text-secondary" /> Total Amount
            </span>
            <p className="font-extrabold text-primary text-sm">{formatCurrency(pricing.total)}</p>
          </div>
        </div>

        {/* Details & price breakdown */}
        <div className="px-6 sm:px-10 py-7 space-y-6">
          <div className="space-y-3 text-xs sm:text-sm">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
              Itinerary & Guest Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 text-slate-600">
              <div><span className="font-semibold text-primary">Experience: </span>{booking.packageName}</div>
              <div><span className="font-semibold text-primary">Duration: </span>{booking.duration}</div>
              <div><span className="font-semibold text-primary">Accommodation: </span>{booking.roomTierName}</div>
              <div>
                <span className="font-semibold text-primary">Payment: </span>
                <span className="uppercase font-semibold text-emerald-700">
                  {booking.paymentMethod} · Simulated Checkout
                </span>
              </div>
              <div><span className="font-semibold text-primary">Lead Guest: </span>{booking.contact?.name}</div>
              <div className="break-all"><span className="font-semibold text-primary">Contact: </span>{booking.contact?.email} · {booking.contact?.phone}</div>
            </div>
          </div>

          {Array.isArray(booking.travellersList) && booking.travellersList.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-slate-100">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                Guest Manifest
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {booking.travellersList.map((t, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-2.5 text-slate-700"
                  >
                    <span className="font-semibold text-primary">{idx + 1}. {t.name}</span>
                    <span className="text-slate-500">Age {t.age} · {t.gender}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-4 border-t border-slate-100 text-xs sm:text-sm text-slate-600">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500 pb-1">
              Price Summary (INR)
            </h3>
            <div className="flex justify-between">
              <span>Package rate ({formatCurrency(pricing.basePrice)} × {pricing.travellerCount})</span>
              <span className="font-medium text-slate-800">{formatCurrency(pricing.baseSubtotal)}</span>
            </div>
            {pricing.roomCost > 0 && (
              <div className="flex justify-between">
                <span>Room upgrade</span>
                <span className="font-medium text-slate-800">+{formatCurrency(pricing.roomCost)}</span>
              </div>
            )}
            {pricing.insuranceCost > 0 && (
              <div className="flex justify-between">
                <span>Travel insurance</span>
                <span className="font-medium text-slate-800">+{formatCurrency(pricing.insuranceCost)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>GST (12%) & convenience fee</span>
              <span className="font-medium text-slate-800">+{formatCurrency((pricing.taxes || 0) + (pricing.serviceFee || 0))}</span>
            </div>
            {pricing.discount > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Promotional savings</span>
                <span>-{formatCurrency(pricing.discount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline text-base font-extrabold text-primary pt-3 border-t border-slate-200">
              <span>Total Amount</span>
              <span>{formatCurrency(pricing.total)}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-2xl bg-slate-50 border border-slate-100 p-3.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              Academic demonstration checkout — this is a simulated payment confirmation and no real funds were charged.
            </span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="no-print flex flex-col sm:flex-row items-center justify-center gap-3">
        <button type="button" onClick={onDownload} className="btn-outline w-full sm:w-auto text-xs font-semibold gap-2">
          <Download className="w-3.5 h-3.5" />
          <span>Download Voucher</span>
        </button>
        <button type="button" onClick={() => window.print()} className="btn-outline w-full sm:w-auto text-xs font-semibold gap-2">
          <Printer className="w-3.5 h-3.5" />
          <span>Print / Save PDF</span>
        </button>
        <button type="button" onClick={onViewTrips} className="btn-primary w-full sm:w-auto text-xs font-bold gap-2">
          <span>View My Trips</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
