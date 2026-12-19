import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { storageService } from '../services/storageService';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { formatCurrency, formatDate } from '../utils/formatters';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import {
  Calendar,
  MapPin,
  FileText,
  Trash2,
  Download,
  Printer,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export default function MyTrips() {
  const navigate = useNavigate();
  const { user, isLocalSession } = useAuth();
  const activeUserId = user?.id || 'guest-user';

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncWarning, setSyncWarning] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [voucherBooking, setVoucherBooking] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setSyncWarning('');
    const localBookings = storageService.getBookings(activeUserId);
    setBookings(localBookings);

    // Anonymous or static-site demo sessions cannot query protected server records.
    if (!user || isLocalSession) {
      setSyncWarning(
        !user
          ? 'Sign in to view your synced bookings across devices. Showing guest bookings saved on this browser.'
          : 'You are using a local demo session. Connect to the live API to sync server bookings.'
      );
      setLoading(false);
      return;
    }

    try {
      const remote = await api.getJavaUserBookings(activeUserId);
      if (Array.isArray(remote)) {
        const merged = storageService.mergeBookings(remote, activeUserId);
        setBookings(merged);
      }
    } catch (err) {
      if (err?.status === 401) {
        setSyncWarning('Your session expired. Please sign in again to sync your server bookings.');
      } else if (localBookings.length > 0) {
        setSyncWarning('Showing bookings saved on this device (live booking service is currently unreachable).');
      } else {
        setSyncWarning(err?.message || 'Could not reach the live booking service. Bookings made while connected will appear here.');
      }
    } finally {
      setLoading(false);
    }
  }, [activeUserId, user, isLocalSession]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    const targetId = cancelTarget.bookingId || cancelTarget.id;
    const updated = storageService.cancelBooking(targetId, activeUserId);
    setBookings(updated);
    setCancelTarget(null);
  };

  const handleDownloadVoucher = (trip) => {
    const p = trip.pricing || {};
    const lines = [
      'TRAVELORA — BOOKING VOUCHER',
      '===========================',
      `Booking ID     : ${trip.bookingId || trip.id}`,
      `Status         : ${trip.status || 'CONFIRMED'}`,
      `Package        : ${trip.packageName || 'Holiday Package'}`,
      `Destination    : ${trip.destination || ''}`,
      `Duration       : ${trip.duration || ''}`,
      `Travel Date    : ${formatDate(trip.travelDate)}`,
      `Room Tier      : ${trip.roomTierName || 'Standard Deluxe Room'}`,
      `Travellers     : ${trip.travellersCount || 1}`,
      `Lead Booker    : ${trip.contact?.name || 'Guest'} (${trip.contact?.email || ''}, ${trip.contact?.phone || ''})`,
      `Payment Method : ${(trip.paymentMethod || 'upi').toUpperCase()} (Simulated)`,
      `Total Payable  : ${formatCurrency(p.total || 0)}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${trip.bookingId || trip.id || 'travelora-voucher'}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const filteredBookings = bookings.filter((b) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'upcoming') return b.status === 'UPCOMING' || b.status === 'CONFIRMED';
    if (activeTab === 'completed') return b.status === 'COMPLETED';
    if (activeTab === 'cancelled') return b.status === 'CANCELLED';
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="bg-primary text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="relative z-10 max-w-2xl space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-secondary">
            Reservation Management
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            My Travel Bookings
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            {user ? `Showing trips for ${user.email}.` : 'Showing trips saved for this guest session. Sign in to keep accounts separated.'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadBookings}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {syncWarning && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{syncWarning}</span>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto">
        {[
          { id: 'all', label: 'All Trips' },
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'completed', label: 'Completed' },
          { id: 'cancelled', label: 'Cancelled' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-600 hover:text-primary hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && bookings.length === 0 ? (
        <LoadingSpinner message="Loading your trips..." />
      ) : filteredBookings.length > 0 ? (
        <div className="space-y-4">
          {filteredBookings.map((trip) => {
            const tripId = trip.bookingId || trip.id;
            const isCancelled = trip.status === 'CANCELLED';
            const isCompleted = trip.status === 'COMPLETED';

            return (
              <div
                key={tripId}
                className="card-premium p-5 sm:p-6 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-slate-200/80"
              >
                <div className="space-y-3 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-secondary bg-secondary-light px-2.5 py-1 rounded-lg">
                      {tripId}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                        isCancelled
                          ? 'bg-rose-50 text-rose-600'
                          : isCompleted
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {trip.status || 'CONFIRMED'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{trip.packageName}</h3>
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-secondary" />
                        {trip.destination}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-secondary" />
                        Travel Date: {formatDate(trip.travelDate)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                    <div><span className="text-slate-400">Guests: </span><span className="font-semibold">{trip.travellersCount || 1}</span></div>
                    <div><span className="text-slate-400">Stay: </span><span className="font-semibold">{trip.roomTierName || 'Standard Deluxe Room'}</span></div>
                    <div><span className="text-slate-400">Lead Booker: </span><span className="font-semibold">{trip.contact?.name || 'Guest'}</span></div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end justify-between gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                  <div className="text-left lg:text-right">
                    <span className="text-[11px] text-slate-400 block font-medium">Total Payable</span>
                    <span className="text-xl font-extrabold text-primary">
                      {formatCurrency(trip.pricing?.total || 0)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVoucherBooking(trip)}
                      className="btn-outline !py-2 text-xs font-semibold gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Voucher</span>
                    </button>

                    {!isCancelled && !isCompleted && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(trip)}
                        className="btn-outline !py-2 !text-rose-600 hover:!bg-rose-50 !border-rose-200 text-xs font-semibold gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="No Bookings Found"
          description={
            activeTab === 'all'
              ? 'You have not booked any trips yet. Explore our curated holiday packages and create your first booking!'
              : `No ${activeTab} trips found for this account.`
          }
          actionText="Browse Packages"
          onAction={() => navigate('/packages')}
        />
      )}

      {/* Printable Voucher Modal */}
      <Modal
        isOpen={Boolean(voucherBooking)}
        onClose={() => setVoucherBooking(null)}
        title="Booking Voucher"
        maxWidth="max-w-2xl"
      >
        {voucherBooking && (
          <div className="space-y-5">
            <div id="printable-receipt" className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4 text-xs sm:text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-secondary">TRAVELORA VOUCHER</p>
                  <h4 className="text-lg font-extrabold text-primary">{voucherBooking.packageName}</h4>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                  {voucherBooking.status || 'CONFIRMED'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-slate-400 block">Booking ID</span><strong className="text-secondary">{voucherBooking.bookingId || voucherBooking.id}</strong></div>
                <div><span className="text-slate-400 block">Destination</span><strong>{voucherBooking.destination}</strong></div>
                <div><span className="text-slate-400 block">Travel Date</span><strong>{formatDate(voucherBooking.travelDate)}</strong></div>
                <div><span className="text-slate-400 block">Travellers</span><strong>{voucherBooking.travellersCount || 1} Guests</strong></div>
                <div><span className="text-slate-400 block">Room Tier</span><strong>{voucherBooking.roomTierName || 'Standard Deluxe Room'}</strong></div>
                <div><span className="text-slate-400 block">Payment Status</span><strong className="uppercase">{voucherBooking.paymentMethod || 'upi'} · {voucherBooking.paymentStatus || 'SIMULATED_CONFIRMED'}</strong></div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-xs space-y-1">
                <p><strong>Lead Booker:</strong> {voucherBooking.contact?.name || 'Guest'} · {voucherBooking.contact?.email || ''} · {voucherBooking.contact?.phone || ''}</p>
                {Array.isArray(voucherBooking.travellersList) && voucherBooking.travellersList.length > 0 && (
                  <p className="text-slate-600">
                    <strong>Passengers:</strong>{' '}
                    {voucherBooking.travellersList.map((t) => `${t.name} (${t.age})`).join(', ')}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
                <span className="text-xs font-semibold text-slate-600">Total Amount (INR, inclusive of GST & fee)</span>
                <span className="text-xl font-extrabold text-primary">{formatCurrency(voucherBooking.pricing?.total || 0)}</span>
              </div>
            </div>

            <div className="no-print flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => handleDownloadVoucher(voucherBooking)} className="btn-outline text-xs gap-1.5 font-semibold">
                <Download className="w-3.5 h-3.5" /> Download (.txt)
              </button>
              <button type="button" onClick={() => window.print()} className="btn-primary text-xs gap-1.5 font-bold">
                <Printer className="w-3.5 h-3.5" /> Print / PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Booking"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Are you sure you want to cancel{' '}
            <strong>{cancelTarget?.packageName}</strong> ({cancelTarget?.bookingId || cancelTarget?.id}) locally?
          </p>
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-3">
            Note: Cancellation updates your local trip status immediately. No real payment refund is processed in simulated demo mode.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCancelTarget(null)} className="btn-outline text-xs">
              Keep Booking
            </button>
            <button
              type="button"
              onClick={handleConfirmCancel}
              className="inline-flex items-center justify-center rounded-xl px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              Confirm Cancel
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}