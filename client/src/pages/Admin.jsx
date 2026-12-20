import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { packagesData } from '../data/packages';
import { formatCurrency, formatDate } from '../utils/formatters';
import { storageService } from '../services/storageService';
import { api } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import {
  ShieldCheck,
  TrendingUp,
  Users,
  Luggage,
  IndianRupee,
  Plus,
  Edit2,
  Trash2,
  Sparkles,
  BarChart3,
  Lock,
  AlertCircle,
  RefreshCw,
  Search,
  Eye,
  Database,
  Server,
} from 'lucide-react';

const STATUS_STYLES = {
  CONFIRMED: 'bg-emerald-50 text-emerald-700',
  UPCOMING: 'bg-blue-50 text-secondary',
  COMPLETED: 'bg-slate-100 text-slate-700',
  CANCELLED: 'bg-rose-50 text-rose-600',
};

export default function Admin() {
  const { user, isLocalSession, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [activeTab, setActiveTab] = useState('overview');
  const [packages, setPackages] = useState(() => storageService.getCustomPackages() || packagesData);
  const [serverStats, setServerStats] = useState(null);
  const [bookingServiceStatus, setBookingServiceStatus] = useState('UNKNOWN');
  const [liveDb, setLiveDb] = useState(false);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [notice, setNotice] = useState('');

  // Live Bookings Management
  const [adminBookings, setAdminBookings] = useState([]);
  const [bookingsTotal, setBookingsTotal] = useState(0);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [selectedBooking, setSelectedBooking] = useState(null);

  // Live Users Management
  const [adminUsers, setAdminUsers] = useState([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [userSearch, setUserSearch] = useState('');

  // Package Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingPkgId, setEditingPkgId] = useState(null);
  const [formError, setFormError] = useState('');
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgDestination, setPkgDestination] = useState('Goa');
  const [pkgDuration, setPkgDuration] = useState('4 Days / 3 Nights');
  const [pkgPrice, setPkgPrice] = useState('14999');
  const [pkgCategory, setPkgCategory] = useState('Beach');
  const [pkgImage, setPkgImage] = useState('https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80');

  const fetchOverview = useCallback(async () => {
    if (!isAdmin || isLocalSession) return;
    setLoading(true);
    setApiError('');
    try {
      const res = await api.getAdminStats();
      if (res?.stats) {
        setServerStats(res.stats);
        setLiveDb(Boolean(res.liveDb));
        setBookingServiceStatus(res.bookingServiceStatus || 'UNKNOWN');
      }
    } catch (err) {
      setApiError(err?.message || 'Could not load admin statistics.');
      if (err?.status === 401) logout();
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isLocalSession, logout]);

  const fetchBookings = useCallback(async () => {
    if (!isAdmin || isLocalSession) return;
    setLoading(true);
    setApiError('');
    try {
      const params = {};
      if (bookingSearch.trim()) params.search = bookingSearch.trim();
      if (bookingStatusFilter !== 'ALL') params.status = bookingStatusFilter;
      const res = await api.getAdminBookings(params);
      setAdminBookings(Array.isArray(res?.bookings) ? res.bookings : []);
      setBookingsTotal(Number(res?.total) || 0);
    } catch (err) {
      setApiError(err?.message || 'Could not load bookings.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isLocalSession, bookingSearch, bookingStatusFilter]);

  const fetchUsers = useCallback(async () => {
    if (!isAdmin || isLocalSession) return;
    setLoading(true);
    setApiError('');
    try {
      const params = {};
      if (userSearch.trim()) params.search = userSearch.trim();
      const res = await api.getAdminUsers(params);
      setAdminUsers(Array.isArray(res?.users) ? res.users : []);
      setUsersTotal(Number(res?.total) || 0);
    } catch (err) {
      setApiError(err?.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isLocalSession, userSearch]);

  useEffect(() => {
    if (!isAdmin || isLocalSession) return;
    fetchOverview();
  }, [isAdmin, isLocalSession, fetchOverview]);

  useEffect(() => {
    if (activeTab === 'bookings') fetchBookings();
    if (activeTab === 'users') fetchUsers();
  }, [activeTab, fetchBookings, fetchUsers]);

  const destinationBreakdown = useMemo(() => {
    const counts = new Map();
    for (const pkg of packages) {
      counts.set(pkg.destination, (counts.get(pkg.destination) || 0) + 1);
    }
    const colors = ['bg-secondary', 'bg-emerald-500', 'bg-accent', 'bg-purple-500', 'bg-amber-500', 'bg-slate-600'];
    const total = packages.length || 1;
    return Array.from(counts.entries()).map(([name, count], idx) => ({
      name,
      count,
      percent: Math.round((count / total) * 100),
      color: colors[idx % colors.length],
    }));
  }, [packages]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="card-premium p-8 sm:p-10 bg-white text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-primary flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-primary">Admin Access Required</h1>
            <p className="text-sm text-slate-500">
              Platform analytics, user management, and booking administration require an authorized administrator account.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/login" state={{ from: '/admin' }} className="btn-primary text-sm font-bold px-6">Sign In as Admin</Link>
            <Link to="/" className="btn-outline text-sm font-semibold px-6">Back to Home</Link>
          </div>
        </div>
      </div>
    );
  }

  const handleStatusChange = async (bookingId, nextStatus) => {
    setApiError('');
    try {
      const res = await api.updateAdminBookingStatus(bookingId, nextStatus);
      setAdminBookings((prev) =>
        prev.map((b) => (b.bookingId === bookingId ? { ...b, status: res.booking.status } : b))
      );
      if (selectedBooking?.bookingId === bookingId) {
        setSelectedBooking({ ...selectedBooking, status: res.booking.status });
      }
      setNotice(`Booking ${bookingId} marked as ${nextStatus}.`);
      fetchOverview();
      window.setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      setApiError(err?.message || 'Could not update booking status.');
    }
  };

  const handleOpenAddModal = () => {
    setEditingPkgId(null);
    setFormError('');
    setPkgTitle('');
    setPkgDestination('Goa');
    setPkgDuration('4 Days / 3 Nights');
    setPkgPrice('15000');
    setPkgCategory('Beach');
    setPkgImage('https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (pkg) => {
    setEditingPkgId(pkg.id);
    setFormError('');
    setPkgTitle(pkg.title);
    setPkgDestination(pkg.destination);
    setPkgDuration(pkg.duration);
    setPkgPrice(String(pkg.price));
    setPkgCategory(pkg.category);
    setPkgImage(pkg.image);
    setIsModalOpen(true);
  };

  const handleSavePackage = async (e) => {
    e.preventDefault();
    setFormError('');
    const numericPrice = Number(pkgPrice);
    if (pkgTitle.trim().length < 3) {
      setFormError('Package title must be at least 3 characters.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormError('Price per person must be greater than ₹0.');
      return;
    }

    let nextPackages;
    let savedPkg;
    if (editingPkgId) {
      nextPackages = packages.map((p) =>
        p.id === editingPkgId
          ? { ...p, title: pkgTitle.trim(), destination: pkgDestination.trim(), duration: pkgDuration.trim(), price: Math.round(numericPrice), category: pkgCategory, image: pkgImage.trim() }
          : p
      );
      savedPkg = nextPackages.find((p) => p.id === editingPkgId);
      setNotice(`Updated "${savedPkg.title}".`);
    } else {
      savedPkg = {
        id: `pkg-${Date.now()}`,
        title: pkgTitle.trim(),
        subtitle: `Curated ${pkgDestination.trim()} holiday tour`,
        destination: pkgDestination.trim(),
        country: 'India',
        duration: pkgDuration.trim(),
        daysCount: 4,
        nightsCount: 3,
        price: Math.round(numericPrice),
        rating: 4.8,
        reviewCount: 0,
        category: pkgCategory,
        travelType: `${pkgCategory} Holiday`,
        image: pkgImage.trim(),
        featured: false,
        badge: 'New Package',
        includes: ['Hotel', 'Breakfast', 'Cab', 'Sightseeing'],
        inclusions: ['Accommodation', 'Breakfast', 'Private Cab', 'Sightseeing'],
        exclusions: ['Airfare', 'Personal expenses'],
        accommodation: '4-Star Resort',
        meals: 'Daily Breakfast',
        transport: 'Private AC Cab',
        itinerary: [
          { day: 1, title: 'Arrival & Welcome', description: 'Arrive and check in.', activities: ['Check-in'] },
        ],
      };
      nextPackages = [savedPkg, ...packages];
      setNotice(`Added "${savedPkg.title}".`);
    }

    setPackages(nextPackages);
    storageService.setCustomPackages(nextPackages);
    setIsModalOpen(false);
    try {
      if (!isLocalSession) await api.addAdminPackage(savedPkg);
    } catch (err) {
      setApiError(err?.message || 'Saved locally; backend sync failed.');
    }
    window.setTimeout(() => setNotice(''), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const nextPackages = packages.filter((p) => p.id !== deleteTarget.id);
    setPackages(nextPackages);
    storageService.setCustomPackages(nextPackages);
    const deletedId = deleteTarget.id;
    setNotice(`Removed "${deleteTarget.title}".`);
    setDeleteTarget(null);
    try {
      if (!isLocalSession) await api.deleteAdminPackage(deletedId);
    } catch (err) {
      setApiError(err?.message || 'Removed locally; backend sync failed.');
    }
    window.setTimeout(() => setNotice(''), 3500);
  };
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="bg-primary text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Console</span>
            </span>
            {!isLocalSession && (
              <>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${liveDb ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200'}`}>
                  <Database className="w-3 h-3" /> MongoDB: {liveDb ? 'UP' : 'DOWN'}
                </span>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${bookingServiceStatus === 'UP' ? 'bg-emerald-500/20 text-emerald-200' : 'bg-rose-500/25 text-rose-200'}`}>
                  <Server className="w-3 h-3" /> Java Service: {bookingServiceStatus}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Travelora Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Real-time bookings, user accounts, service health, and package inventory management.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={loading || isLocalSession}
            onClick={() => { fetchOverview(); if (activeTab === 'bookings') fetchBookings(); if (activeTab === 'users') fetchUsers(); }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button type="button" onClick={handleOpenAddModal} className="btn-accent text-xs font-bold gap-2 shadow-md">
            <Plus className="w-4 h-4" />
            <span>Add Package</span>
          </button>
        </div>
      </div>

      {isLocalSession && (
        <div role="alert" className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Local Demo Session Detected — Backend API Not Connected</p>
            <p className="text-xs text-amber-800">
              Your frontend could not reach the live backend API during sign-in (common when hosted on a static site without <code className="bg-amber-100 px-1 rounded">VITE_API_BASE_URL</code>). Live database users and bookings require signing in against the Node.js Web Service.
            </p>
          </div>
        </div>
      )}

      {apiError && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold fade-in">
          ✓ {notice}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'bookings', label: `Bookings (${serverStats?.totalBookings ?? bookingsTotal})` },
          { id: 'users', label: `Users (${serverStats?.totalUsers ?? usersTotal})` },
          { id: 'packages', label: `Packages (${packages.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
              activeTab === tab.id ? 'bg-primary text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <div className="card-premium p-6 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Active Revenue</span>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><IndianRupee className="w-5 h-5" /></div>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{formatCurrency(serverStats?.totalRevenue ?? 0)}</h3>
              <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> {liveDb ? 'Live MongoDB (excl. cancelled)' : 'Connect API for live total'}
              </p>
            </div>

            <div className="card-premium p-6 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Bookings</span>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-secondary flex items-center justify-center"><Luggage className="w-5 h-5" /></div>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{serverStats?.totalBookings ?? 0}</h3>
              <p className="text-[11px] text-slate-500 font-semibold">
                {serverStats ? `${serverStats.confirmedBookings ?? 0} active · ${serverStats.cancelledBookings ?? 0} cancelled` : 'From live database'}
              </p>
            </div>

            <div className="card-premium p-6 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Registered Users</span>
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center"><Users className="w-5 h-5" /></div>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{serverStats?.totalUsers ?? 0}</h3>
              <p className="text-[11px] text-slate-500 font-semibold">{liveDb ? 'MongoDB accounts' : 'Offline session'}</p>
            </div>

            <div className="card-premium p-6 bg-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Live Packages</span>
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-accent flex items-center justify-center"><Sparkles className="w-5 h-5" /></div>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{packages.length}</h3>
              <p className="text-[11px] text-slate-500 font-semibold">Across {destinationBreakdown.length} destinations</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 card-premium p-6 bg-white space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-secondary" />
                  <h2 className="text-base font-bold text-slate-900">Package Pricing Overview (INR)</h2>
                </div>
                <span className="text-xs font-semibold text-slate-400">Inventory snapshot</span>
              </div>
              <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-6 px-1 overflow-x-auto">
                {packages.slice(0, 8).map((pkg) => {
                  const maxP = Math.max(...packages.map((p) => Number(p.price) || 1), 1);
                  const barPct = Math.max(12, Math.round(((Number(pkg.price) || 0) / maxP) * 100));
                  return (
                    <div key={pkg.id} className="flex-1 min-w-[48px] flex flex-col items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">{formatCurrency(pkg.price)}</span>
                      <div className="w-full max-w-[56px] h-32 flex items-end">
                        <div className="w-full bg-secondary hover:bg-primary transition-colors rounded-t-lg" style={{ height: `${barPct}%` }}></div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 truncate max-w-[70px]">{pkg.destination}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card-premium p-6 bg-white space-y-4">
              <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">Inventory by Destination</h2>
              <div className="space-y-3 text-xs">
                {destinationBreakdown.map((item) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span className="text-slate-700">{item.name}</span>
                      <span className="text-slate-500">{item.count} ({item.percent}%)</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full ${item.color}`} style={{ width: `${item.percent}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOOKINGS TAB */}
      {activeTab === 'bookings' && (
        <div className="card-premium p-5 sm:p-6 bg-white space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Booking Management</h2>
              <p className="text-xs text-slate-500">{bookingsTotal} bookings in MongoDB</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchBookings()}
                  placeholder="Search ID, email, destination..."
                  className="input-field !py-1.5 pl-8 text-xs w-52"
                />
              </div>
              <select
                value={bookingStatusFilter}
                onChange={(e) => setBookingStatusFilter(e.target.value)}
                className="input-field !py-1.5 text-xs w-36"
              >
                <option value="ALL">All Statuses</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="UPCOMING">Upcoming</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <button type="button" onClick={fetchBookings} className="btn-secondary !py-1.5 !px-3 text-xs font-semibold">Apply</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-y border-slate-100">
                <tr>
                  <th className="py-3 px-4">Booking ID</th>
                  <th className="py-3 px-4">Package / Destination</th>
                  <th className="py-3 px-4">Lead Traveler</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      {loading ? 'Loading bookings...' : 'No bookings match your current filter.'}
                    </td>
                  </tr>
                ) : (
                  adminBookings.map((b) => (
                    <tr key={b.bookingId} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-bold text-secondary whitespace-nowrap">{b.bookingId}</td>
                      <td className="py-3 px-4"><p className="font-bold text-slate-900">{b.packageName}</p><p className="text-slate-500">{b.destination}</p></td>
                      <td className="py-3 px-4"><p className="font-semibold text-slate-800">{b.contact?.name}</p><p className="text-slate-500">{b.contact?.email}</p></td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDate(b.travelDate)}</td>
                      <td className="py-3 px-4 font-bold text-primary whitespace-nowrap">{formatCurrency(b.pricing?.total || 0)}</td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Status for ${b.bookingId}`}
                          value={b.status || 'CONFIRMED'}
                          onChange={(e) => handleStatusChange(b.bookingId, e.target.value)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold border border-transparent cursor-pointer ${STATUS_STYLES[b.status] || 'bg-slate-100 text-slate-700'}`}
                        >
                          <option value="CONFIRMED">CONFIRMED</option>
                          <option value="UPCOMING">UPCOMING</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => setSelectedBooking(b)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold">
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* USERS TAB */}
      {activeTab === 'users' && (
        <div className="card-premium p-5 sm:p-6 bg-white space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Registered Users</h2>
              <p className="text-xs text-slate-500">{usersTotal} accounts in MongoDB (passwords never exposed)</p>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchUsers()}
                  placeholder="Search name or email..."
                  className="input-field !py-1.5 pl-8 text-xs w-52"
                />
              </div>
              <button type="button" onClick={fetchUsers} className="btn-secondary !py-1.5 !px-3 text-xs font-semibold">Search</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[600px]">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-y border-slate-100">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      {loading ? 'Loading users...' : 'No registered users found.'}
                    </td>
                  </tr>
                ) : (
                  adminUsers.map((u) => (
                    <tr key={u._id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-bold text-slate-900">{u.name}</td>
                      <td className="py-3 px-4 text-slate-600">{u.email}</td>
                      <td className="py-3 px-4 text-slate-500">{u.phone || '—'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-md font-bold text-[11px] uppercase ${u.role === 'admin' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>
                          {u.role || 'user'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{u.createdAt ? formatDate(u.createdAt) : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PACKAGES TAB */}
      {activeTab === 'packages' && (
        <div className="card-premium p-5 sm:p-6 bg-white space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Package Inventory Management</h2>
              <p className="text-xs text-slate-500">Add, edit, or remove packages available across Travelora.</p>
            </div>
            <button type="button" onClick={handleOpenAddModal} className="btn-secondary !py-2 !px-3.5 text-xs font-semibold gap-1.5">
              <Plus className="w-3.5 h-3.5" /><span>New Package</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-y border-slate-100">
                <tr>
                  <th className="py-3 px-4">Package</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {packages.map((pkg) => (
                  <tr key={pkg.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900 flex items-center gap-2.5">
                      <img src={pkg.image} alt={pkg.title} className="w-9 h-9 rounded-lg object-cover bg-slate-100 shrink-0" />
                      <span className="truncate max-w-[200px]">{pkg.title}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{pkg.destination}</td>
                    <td className="py-3.5 px-4 text-slate-600">{pkg.duration}</td>
                    <td className="py-3.5 px-4 font-bold text-primary">{formatCurrency(pkg.price)}</td>
                    <td className="py-3.5 px-4"><span className="px-2 py-0.5 rounded-md bg-blue-50 text-secondary font-semibold text-[11px]">{pkg.category}</span></td>
                    <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => handleOpenEditModal(pkg)} aria-label={`Edit ${pkg.title}`} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => setDeleteTarget(pkg)} aria-label={`Delete ${pkg.title}`} className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Booking Details Modal */}
      <Modal isOpen={Boolean(selectedBooking)} onClose={() => setSelectedBooking(null)} title={`Booking ${selectedBooking?.bookingId || ''}`} maxWidth="max-w-xl">
        {selectedBooking && (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-100 text-xs">
              <div><span className="text-slate-400 block">Package</span><strong>{selectedBooking.packageName}</strong></div>
              <div><span className="text-slate-400 block">Destination</span><strong>{selectedBooking.destination}</strong></div>
              <div><span className="text-slate-400 block">Travel Date</span><strong>{formatDate(selectedBooking.travelDate)}</strong></div>
              <div><span className="text-slate-400 block">Total</span><strong className="text-primary">{formatCurrency(selectedBooking.pricing?.total || 0)}</strong></div>
              <div><span className="text-slate-400 block">Payment</span><strong className="uppercase">{selectedBooking.paymentMethod || 'upi'} · {selectedBooking.paymentStatus || 'SIMULATED_CONFIRMED'}</strong></div>
              <div><span className="text-slate-400 block">Room Tier</span><strong>{selectedBooking.roomTierName}</strong></div>
            </div>
            <div className="text-xs space-y-1">
              <p><strong>Lead Booker:</strong> {selectedBooking.contact?.name} · {selectedBooking.contact?.email} · {selectedBooking.contact?.phone}</p>
              {selectedBooking.contact?.specialRequests && <p className="text-slate-500"><strong>Notes:</strong> {selectedBooking.contact.specialRequests}</p>}
            </div>
            {Array.isArray(selectedBooking.travellersList) && selectedBooking.travellersList.length > 0 && (
              <div className="text-xs space-y-1">
                <p className="font-bold text-slate-700">Passengers ({selectedBooking.travellersList.length})</p>
                <ul className="space-y-1 text-slate-600">
                  {selectedBooking.travellersList.map((t, i) => <li key={i}>{i + 1}. {t.name} (Age {t.age}, {t.gender})</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Package Add/Edit Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingPkgId ? 'Edit Package' : 'Create New Holiday Package'}>
        <form onSubmit={handleSavePackage} className="space-y-4 text-xs">
          {formError && <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{formError}</span></div>}
          <div className="space-y-1"><label htmlFor="pkg-title" className="font-bold text-slate-700 block">Package Title</label><input id="pkg-title" type="text" value={pkgTitle} onChange={(e) => setPkgTitle(e.target.value)} className="input-field text-xs" required /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1"><label htmlFor="pkg-dest" className="font-bold text-slate-700 block">Destination</label><input id="pkg-dest" type="text" value={pkgDestination} onChange={(e) => setPkgDestination(e.target.value)} className="input-field text-xs" required /></div>
            <div className="space-y-1"><label htmlFor="pkg-dur" className="font-bold text-slate-700 block">Duration</label><input id="pkg-dur" type="text" value={pkgDuration} onChange={(e) => setPkgDuration(e.target.value)} className="input-field text-xs" required /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1"><label htmlFor="pkg-price" className="font-bold text-slate-700 block">Price per Person (₹)</label><input id="pkg-price" type="number" min="1" value={pkgPrice} onChange={(e) => setPkgPrice(e.target.value)} className="input-field text-xs" required /></div>
            <div className="space-y-1"><label htmlFor="pkg-cat" className="font-bold text-slate-700 block">Category</label><select id="pkg-cat" value={pkgCategory} onChange={(e) => setPkgCategory(e.target.value)} className="input-field text-xs"><option value="Beach">Beach</option><option value="Mountains">Mountains</option><option value="Nature">Nature</option><option value="Heritage">Heritage</option><option value="Adventure">Adventure</option><option value="City">City</option></select></div>
          </div>
          <div className="space-y-1"><label htmlFor="pkg-img" className="font-bold text-slate-700 block">Image URL</label><input id="pkg-img" type="url" value={pkgImage} onChange={(e) => setPkgImage(e.target.value)} className="input-field text-xs" required /></div>
          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
            <button type="button" onClick={() => setIsModalOpen(false)} className="btn-outline text-xs">Cancel</button>
            <button type="submit" className="btn-primary text-xs font-bold">{editingPkgId ? 'Update Package' : 'Publish Package'}</button>
          </div>
        </form>
      </Modal>

      {/* Delete Package Modal */}
      <Modal isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Delete Package">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Remove <strong>{deleteTarget?.title}</strong> from the Travelora package catalog?</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className="btn-outline text-xs">Cancel</button>
            <button type="button" onClick={handleConfirmDelete} className="inline-flex items-center justify-center rounded-xl px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Delete Package</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}