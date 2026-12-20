import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { storageService } from '../services/storageService';
import { User, Sliders, Heart, Save, CheckCircle2, AlertCircle, LogIn } from 'lucide-react';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Profile() {
  const { user, updateProfile } = useAuth();
  const scopeId = user?.id || 'guest-user';

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferences, setPreferences] = useState(() => storageService.getPreferences(scopeId));
  const [savedSuccess, setSavedSuccess] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
    setPreferences(storageService.getPreferences(scopeId));
  }, [user, scopeId]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="card-premium p-8 sm:p-10 bg-white text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-secondary-light text-secondary flex items-center justify-center mx-auto">
            <LogIn className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-primary">Sign In to View Your Profile</h1>
            <p className="text-sm text-slate-500">
              Your personal details, saved travel preferences, and account-specific bookings stay private to your signed-in account.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/login" state={{ from: '/profile' }} className="btn-primary text-sm font-bold px-6">
              Log In
            </Link>
            <Link to="/signup" state={{ from: '/profile' }} className="btn-outline text-sm font-semibold px-6">
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSavedSuccess('');

    if (name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && (digits.length < 10 || digits.length > 15)) {
      setError('Please enter a valid phone number (10–15 digits).');
      return;
    }

    setSaving(true);
    const res = await updateProfile({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      preferences,
    });
    setSaving(false);

    if (!res.success) {
      setError(res.message || 'Could not update profile.');
      return;
    }
    storageService.setPreferences(preferences, scopeId);
    setSavedSuccess(
      res.localOnly
        ? 'Profile and travel preferences saved locally on this device.'
        : 'Profile and travel preferences updated successfully!'
    );
    window.setTimeout(() => setSavedSuccess(''), 3500);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="bg-primary text-white rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-secondary text-white font-extrabold text-2xl flex items-center justify-center shadow-sm shrink-0">
            {(name || user.email || 'U').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-3xl font-extrabold text-white truncate">{name || user.email}</h1>
            <p className="text-xs sm:text-sm text-slate-300 truncate">{email} · <span className="capitalize">{user.role || 'Member'}</span></p>
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedSuccess}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2 fade-in">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-8">
        <div className="card-premium p-6 sm:p-8 bg-white space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <User className="w-4 h-4 text-secondary" />
              Personal Information
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="text-xs font-bold text-slate-700 block">Full Name</label>
              <input id="profile-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field" required />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="profile-email" className="text-xs font-bold text-slate-700 block">Email Address</label>
              <input id="profile-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" required />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="profile-phone" className="text-xs font-bold text-slate-700 block">Phone / WhatsApp</label>
              <input id="profile-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field" placeholder="+91 98765 43210" />
            </div>
          </div>
        </div>

        <div className="card-premium p-6 sm:p-8 bg-white space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-secondary" />
              Travel Preferences & Personalization
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Saved specifically to your account.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pref-budget" className="text-xs font-bold text-slate-700 block">Preferred Budget Range</label>
              <select
                id="pref-budget"
                value={preferences.budget}
                onChange={(e) => setPreferences({ ...preferences, budget: e.target.value })}
                className="input-field"
              >
                <option value="Under ₹20,000">Under ₹20,000 (Budget Friendly)</option>
                <option value="₹20,000 - ₹50,000">₹20,000 - ₹50,000 (Standard)</option>
                <option value="₹50,000+">₹50,000+ (Luxury / Premium)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-dest" className="text-xs font-bold text-slate-700 block">Preferred Destination Type</label>
              <select
                id="pref-dest"
                value={preferences.destinationType}
                onChange={(e) => setPreferences({ ...preferences, destinationType: e.target.value })}
                className="input-field"
              >
                <option value="Beach & Nature">Beach & Nature</option>
                <option value="Snow & Mountains">Snow & Mountains</option>
                <option value="Heritage & Palaces">Heritage & Palaces</option>
                <option value="International City">International City</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-style" className="text-xs font-bold text-slate-700 block">Travel Style</label>
              <select
                id="pref-style"
                value={preferences.travelStyle}
                onChange={(e) => setPreferences({ ...preferences, travelStyle: e.target.value })}
                className="input-field"
              >
                <option value="Comfort & Luxury">Comfort & Luxury</option>
                <option value="Adventure & Backpacking">Adventure & Backpacking</option>
                <option value="Family Friendly">Family Friendly</option>
                <option value="Romantic Getaways">Romantic Getaways</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/wishlist" className="btn-outline text-xs gap-1.5 font-semibold">
            <Heart className="w-3.5 h-3.5 text-red-500" />
            <span>View Saved Wishlist</span>
          </Link>
          <button type="submit" disabled={saving} className="btn-primary text-xs font-bold gap-2 px-6">
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}