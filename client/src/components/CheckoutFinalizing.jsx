import React from 'react';
import { Compass, ShieldCheck, Clock, RefreshCw, Luggage, Check } from 'lucide-react';

const PROCESSING_STAGES = [
  'Validating your itinerary',
  'Confirming your reservation',
  'Preparing your travel voucher',
];

export default function CheckoutFinalizing({
  phase = 'processing', // 'processing' | 'recovering' | 'pending'
  elapsedSeconds = 0,
  onCheckStatus,
  onViewTrips,
  checkingStatus = false,
}) {
  const activeStage = elapsedSeconds >= 6 ? 2 : elapsedSeconds >= 2 ? 1 : 0;

  if (phase === 'pending') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200/80 shadow-card p-8 sm:p-11 text-center space-y-6 fade-in"
      >
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center mx-auto">
          <Clock className="w-8 h-8 stroke-[1.75]" />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700">
            Confirmation In Progress
          </p>
          <h2 className="text-2xl font-extrabold text-primary tracking-tight">
            We&apos;re still confirming your booking
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            Your reservation request is being finalized. Please do not submit another booking so we can prevent duplicate reservations.
          </p>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 text-xs text-slate-600 flex items-start gap-2.5 text-left">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>
            This is a simulated checkout — no real money has been charged. Check your status below or visit My Trips in a moment.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onCheckStatus}
            disabled={checkingStatus}
            className="btn-primary w-full sm:w-auto text-xs font-bold gap-2 px-6"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            <span>{checkingStatus ? 'Checking status...' : 'Check Booking Status'}</span>
          </button>
          <button
            type="button"
            onClick={onViewTrips}
            className="btn-outline w-full sm:w-auto text-xs font-semibold gap-2 px-6"
          >
            <Luggage className="w-3.5 h-3.5" />
            <span>Go to My Trips</span>
          </button>
        </div>
      </div>
    );
  }

  const isRecovering = phase === 'recovering';

  return (
    <div
      role="status"
      aria-live="polite"
      className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200/80 shadow-card p-8 sm:p-12 text-center space-y-7 fade-in"
    >
      <div className="relative w-20 h-20 mx-auto">
        <div className="absolute inset-0 rounded-full border-2 border-slate-100" />
        <div
          className={`absolute inset-0 rounded-full border-2 border-transparent ${
            isRecovering ? 'border-t-amber-600 border-r-amber-300' : 'border-t-emerald-600 border-r-emerald-300'
          } animate-spin motion-reduce:animate-none`}
        />
        <div className="absolute inset-2.5 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center">
          <Compass className="w-7 h-7 text-primary stroke-[1.75]" />
        </div>
      </div>

      <div className="space-y-2">
        <p
          className={`text-[11px] font-bold uppercase tracking-[0.16em] ${
            isRecovering ? 'text-amber-700' : 'text-emerald-700'
          }`}
        >
          {isRecovering ? 'Checking Reservation Status' : 'Finalizing Your Journey'}
        </p>
        <h2 className="text-2xl font-extrabold text-primary tracking-tight">
          {isRecovering ? 'Verifying your booking' : 'Confirming your reservation'}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
          {isRecovering
            ? "Your booking is taking a little longer than expected. We're checking its status. Please don't submit another booking."
            : 'Please keep this page open for a moment while we finalize your itinerary and prepare your voucher.'}
        </p>
      </div>

      {!isRecovering && (
        <div className="max-w-xs mx-auto space-y-2.5 text-left">
          {PROCESSING_STAGES.map((label, idx) => {
            const done = idx < activeStage;
            const current = idx === activeStage;
            return (
              <div
                key={label}
                className={`flex items-center gap-3 text-xs transition-opacity duration-300 ${
                  done || current ? 'opacity-100' : 'opacity-40'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : current
                      ? 'bg-primary text-white'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {done ? (
                    <Check className="w-3 h-3 stroke-[3]" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  )}
                </span>
                <span className={done ? 'text-emerald-800 font-semibold' : current ? 'text-primary font-bold' : 'text-slate-500'}>
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
        <span>Your digital voucher will appear the moment your reservation is confirmed.</span>
      </div>
    </div>
  );
}
