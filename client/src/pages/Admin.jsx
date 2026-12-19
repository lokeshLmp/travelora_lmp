import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { packagesData } from '../data/packages';
import { formatCurrency } from '../utils/formatters';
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
} from 'lucide-react';

export default function Admin() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [packages, setPackages] = useState(() => storageService.getCustomPackages() || packagesData);
  const [bookings, setBookings] = useState(() => storageService.getBookings(user?.id));
  const [serverStats, setServerStats] = useState(null);
  const [dataSourceLabel, setDataSourceLabel] = useState('Local device records');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingPkgId, setEditingPkgId] = useState(null);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgDestination, setPkgDestination] = useState('Goa');
  const [pkgDuration, setPkgDuration] = useState('4 Days / 3 Nights');
  const [pkgPrice, setPkgPrice] = useState('14999');
  const [pkgCategory, setPkgCategory] = useState('Beach');
  const [pkgImage, setPkgImage] = useState('https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80');

  useEffect(() => {
    if (!isAdmin) return;
    setBookings(storageService.getBookings(user?.id));
    api
      .getAdminStats()
      .then((res) => {
        if (res?.stats) {
          setServerStats(res.stats);
          setDataSourceLabel(res.liveDb ? 'Live MongoDB database' : 'Backend demo data');
        }
      })
      .catch(() => {
        setServerStats(null);
        setDataSourceLabel('Local device records');
      });
  }, [isAdmin, user?.id]);

  const metrics = useMemo(() => {
    const localRevenue = bookings.reduce((sum, b) => sum + (Number(b.pricing?.total) || 0), 0);
    return {
      totalRevenue: serverStats ? serverStats.totalRevenue : localRevenue,
      totalBookings: serverStats ? serverStats.totalBookings : bookings.length,
      totalUsers: serverStats ? serverStats.totalUsers : (user ? 1 : 0),
      totalPackages: packages.length,
    };
  }, [serverStats, bookings, packages.length, user]);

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
              Package management and platform analytics are restricted to administrator accounts.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/login" className="btn-primary text-sm font-bold px-6">
              Sign In as Admin
            </Link>
            <Link to="/" className="btn-outline text-sm font-semibold px-6">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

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
          ? {
              ...p,
              title: pkgTitle.trim(),
              destination: pkgDestination.trim(),
              duration: pkgDuration.trim(),
              price: Math.round(numericPrice),
              category: pkgCategory,
              image: pkgImage.trim(),
            }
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
          { day: 1, title: 'Arrival & Welcome', description: 'Arrive and check in.', activities: ['Check-in', 'Welcome drink'] },
          { day: 2, title: 'Sightseeing Tour', description: 'Explore local sights.', activities: ['Guided tour'] },
        ],
      };
      nextPackages = [savedPkg, ...packages];
      setNotice(`Added "${savedPkg.title}".`);
    }

    setPackages(nextPackages);
    storageService.setCustomPackages(nextPackages);
    setIsModalOpen(false);
    try {
      await api.addAdminPackage(savedPkg);
    } catch {
      // Saved locally when backend is unavailable
    }
    window.setTimeout(() => setNotice(''), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const nextPackages = packages.filter((p) => p.id !== deleteTarget.id);
    setPackages(nextPackages);
    storageService.setCustomPackages(nextPackages);
    setNotice(`Removed "${deleteTarget.title}".`);
    const deletedId = deleteTarget.id;
    setDeleteTarget(null);
    try {
      await api.deleteAdminPackage(deletedId);
    } catch {
      // Removed locally when backend is unavailable
    }
    window.setTimeout(() => setNotice(''), 3500);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="bg-primary text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Control Panel · {dataSourceLabel}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Travelora Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Manage package inventory and inspect real booking counts and revenue totals.
          </p>
        </div>

        <button type="button" onClick={handleOpenAddModal} className="btn-accent text-xs font-bold gap-2 self-start sm:self-auto shadow-md">
          <Plus className="w-4 h-4" />
          <span>Add New Package</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold fade-in">
          ✓ {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="card-premium p-6 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Booking Revenue</span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{formatCurrency(metrics.totalRevenue)}</h3>
          <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" /> {dataSourceLabel}
          </p>
        </div>

        <div className="card-premium p-6 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Recorded Bookings</span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-secondary flex items-center justify-center">
              <Luggage className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{metrics.totalBookings}</h3>
          <p className="text-[11px] text-slate-500 font-semibold">
            {bookings.length} in current admin session
          </p>
        </div>

        <div className="card-premium p-6 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Registered Users</span>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{metrics.totalUsers}</h3>
          <p className="text-[11px] text-slate-500 font-semibold">
            {serverStats ? 'From database records' : 'Local signed-in count'}
          </p>
        </div>

        <div className="card-premium p-6 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Live Packages</span>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-accent flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-primary">{metrics.totalPackages}</h3>
          <p className="text-[11px] text-slate-500 font-semibold">
            Across {destinationBreakdown.length} destinations
          </p>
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
                  <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
                    {formatCurrency(pkg.price)}
                  </span>
                  <div className="w-full max-w-[56px] h-32 flex items-end">
                    <div
                      className="w-full bg-secondary hover:bg-primary transition-colors rounded-t-lg"
                      style={{ height: `${barPct}%` }}
                    ></div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-600 truncate max-w-[70px]">
                    {pkg.destination}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card-premium p-6 bg-white space-y-4">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
            Inventory by Destination
          </h2>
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

      <div className="card-premium p-5 sm:p-6 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Package Inventory Management</h2>
            <p className="text-xs text-slate-500">Add, edit, or remove packages available across Travelora.</p>
          </div>
          <button type="button" onClick={handleOpenAddModal} className="btn-secondary !py-2 !px-3.5 text-xs font-semibold gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            <span>New Package</span>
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
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-secondary font-semibold text-[11px]">
                      {pkg.category}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(pkg)}
                      aria-label={`Edit ${pkg.title}`}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(pkg)}
                      aria-label={`Delete ${pkg.title}`}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingPkgId ? 'Edit Package' : 'Create New Holiday Package'}
      >
        <form onSubmit={handleSavePackage} className="space-y-4 text-xs">
          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor="pkg-title" className="font-bold text-slate-700 block">Package Title</label>
            <input id="pkg-title" type="text" value={pkgTitle} onChange={(e) => setPkgTitle(e.target.value)} placeholder="e.g. Goa Luxury Getaway" className="input-field text-xs" required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pkg-dest" className="font-bold text-slate-700 block">Destination</label>
              <input id="pkg-dest" type="text" value={pkgDestination} onChange={(e) => setPkgDestination(e.target.value)} className="input-field text-xs" required />
            </div>
            <div className="space-y-1">
              <label htmlFor="pkg-dur" className="font-bold text-slate-700 block">Duration</label>
              <input id="pkg-dur" type="text" value={pkgDuration} onChange={(e) => setPkgDuration(e.target.value)} placeholder="4 Days / 3 Nights" className="input-field text-xs" required />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pkg-price" className="font-bold text-slate-700 block">Price per Person (₹)</label>
              <input id="pkg-price" type="number" min="1" value={pkgPrice} onChange={(e) => setPkgPrice(e.target.value)} className="input-field text-xs" required />
            </div>
            <div className="space-y-1">
              <label htmlFor="pkg-cat" className="font-bold text-slate-700 block">Category</label>
              <select id="pkg-cat" value={pkgCategory} onChange={(e) => setPkgCategory(e.target.value)} className="input-field text-xs">
                <option value="Beach">Beach</option>
                <option value="Mountains">Mountains</option>
                <option value="Nature">Nature</option>
                <option value="Heritage">Heritage</option>
                <option value="Adventure">Adventure</option>
                <option value="City">City</option>
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="pkg-img" className="font-bold text-slate-700 block">Image URL</label>
            <input id="pkg-img" type="url" value={pkgImage} onChange={(e) => setPkgImage(e.target.value)} className="input-field text-xs" required />
          </div>
          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
            <button type="button" onClick={() => setIsModalOpen(false)} className="btn-outline text-xs">Cancel</button>
            <button type="submit" className="btn-primary text-xs font-bold">{editingPkgId ? 'Update Package' : 'Publish Package'}</button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Package"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Remove <strong>{deleteTarget?.title}</strong> from the Travelora package catalog?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className="btn-outline text-xs">Cancel</button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="inline-flex items-center justify-center rounded-xl px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              Delete Package
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}