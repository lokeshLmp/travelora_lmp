import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Calendar, Users, IndianRupee, Search, Plane, Hotel, Compass } from 'lucide-react';
import { getTodayLocalISO } from '../utils/formatters';

export default function SearchBox({ initialTab = 'packages', compact = false }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const navigate = useNavigate();
  const today = getTodayLocalISO();

  const [pkgDestination, setPkgDestination] = useState('');
  const [pkgDate, setPkgDate] = useState('');
  const [pkgTravellers, setPkgTravellers] = useState('2');
  const [pkgBudget, setPkgBudget] = useState('100000');

  const [hotelLocation, setHotelLocation] = useState('');
  const [hotelCheckIn, setHotelCheckIn] = useState('');
  const [hotelGuests, setHotelGuests] = useState('2');

  const [flightFrom, setFlightFrom] = useState('New Delhi');
  const [flightTo, setFlightTo] = useState('Goa');
  const [flightDate, setFlightDate] = useState('');

  const handlePackageSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (pkgDestination) params.set('destination', pkgDestination);
    if (pkgDate) params.set('date', pkgDate);
    if (pkgTravellers) params.set('travellers', pkgTravellers);
    if (pkgBudget) params.set('maxPrice', pkgBudget);
    navigate(`/packages?${params.toString()}`);
  };

  const handleHotelSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (hotelLocation) params.set('destination', hotelLocation);
    if (hotelCheckIn) params.set('checkIn', hotelCheckIn);
    if (hotelGuests) params.set('guests', hotelGuests);
    navigate(`/hotels?${params.toString()}`);
  };

  const handleFlightSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (flightTo) params.set('destination', flightTo);
    if (flightFrom.trim()) params.set('from', flightFrom.trim());
    if (flightDate) params.set('date', flightDate);
    navigate(`/packages?${params.toString()}`);
  };

  return (
    <div className={`w-full bg-white rounded-3xl shadow-card border border-slate-100/90 ${compact ? 'p-4' : 'p-4 sm:p-6'}`}>
      <div
        role="tablist"
        aria-label="Search type"
        className="flex items-center gap-2 border-b border-slate-100 pb-4 mb-4 overflow-x-auto"
      >
        {[
          { id: 'packages', label: 'Packages', icon: Compass },
          { id: 'hotels', label: 'Hotels', icon: Hotel },
          { id: 'flights', label: 'Flights & Combos', mobileLabel: 'Flights', icon: Plane },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                isActive ? 'bg-primary text-white shadow-sm' : 'text-slate-600 hover:text-primary hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.mobileLabel ? (<><span className="sm:hidden">{tab.mobileLabel}</span><span className="hidden sm:inline">{tab.label}</span></>) : (<span>{tab.label}</span>)}
            </button>
          );
        })}
      </div>

      {activeTab === 'packages' && (
        <form onSubmit={handlePackageSearch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="space-y-1 lg:col-span-3">
            <label htmlFor="search-pkg-dest" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Destination
            </label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <select
                id="search-pkg-dest"
                value={pkgDestination}
                onChange={(e) => setPkgDestination(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm font-medium"
              >
                <option value="">All Destinations</option>
                <option value="Goa">Goa, India</option>
                <option value="Kashmir">Kashmir Valley, India</option>
                <option value="Kerala">Kerala Backwaters, India</option>
                <option value="Manali">Manali Mountains, India</option>
                <option value="Rajasthan">Rajasthan Heritage, India</option>
                <option value="Dubai">Dubai, UAE</option>
              </select>
            </div>
          </div>

          <div className="space-y-1 lg:col-span-3">
            <label htmlFor="search-pkg-date" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Travel Date
            </label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <input
                id="search-pkg-date"
                type="date"
                min={today}
                value={pkgDate}
                onChange={(e) => setPkgDate(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm font-medium"
              />
            </div>
          </div>

          <div className="space-y-1 lg:col-span-2">
            <label htmlFor="search-pkg-travellers" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Travellers
            </label>
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <select
                id="search-pkg-travellers"
                value={pkgTravellers}
                onChange={(e) => setPkgTravellers(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm font-medium"
              >
                <option value="1">1 Solo</option>
                <option value="2">2 Guests</option>
                <option value="3">3 Guests</option>
                <option value="4">4 Guests</option>
                <option value="5">5 Guests</option>
                <option value="6">6 Guests</option>
              </select>
            </div>
          </div>

          <div className="space-y-1 lg:col-span-2">
            <label htmlFor="search-pkg-budget" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Budget
            </label>
            <div className="relative">
              <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <select
                id="search-pkg-budget"
                value={pkgBudget}
                onChange={(e) => setPkgBudget(e.target.value)}
                className="input-field pl-8 text-xs sm:text-sm font-medium"
              >
                <option value="20000">Up to ₹20,000</option>
                <option value="35000">Up to ₹35,000</option>
                <option value="50000">Up to ₹50,000</option>
                <option value="100000">All Budgets</option>
              </select>
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <button type="submit" className="btn-accent w-full !py-2.5 text-sm font-bold gap-1.5 shadow-sm whitespace-nowrap">
              <Search className="w-4 h-4" />
              <span>Search Trips</span>
            </button>
          </div>
        </form>
      )}

      {activeTab === 'hotels' && (
        <form onSubmit={handleHotelSearch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="space-y-1 lg:col-span-4">
            <label htmlFor="search-hotel-loc" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Destination / City
            </label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <select
                id="search-hotel-loc"
                value={hotelLocation}
                onChange={(e) => setHotelLocation(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm font-medium"
              >
                <option value="">All Cities / Regions</option>
                <option value="Goa">Goa (Beaches & Resorts)</option>
                <option value="Kashmir">Kashmir (Gulmarg / Srinagar)</option>
                <option value="Kerala">Kerala (Kumarakom / Alleppey)</option>
                <option value="Manali">Manali (Riverside Chalets)</option>
                <option value="Rajasthan">Rajasthan (Udaipur / Jaipur)</option>
                <option value="Dubai">Dubai (Marina & Palm)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1 lg:col-span-3">
            <label htmlFor="search-hotel-checkin" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Check-in Date
            </label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <input
                id="search-hotel-checkin"
                type="date"
                min={today}
                value={hotelCheckIn}
                onChange={(e) => setHotelCheckIn(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm font-medium"
              />
            </div>
          </div>

          <div className="space-y-1 lg:col-span-3">
            <label htmlFor="search-hotel-guests" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Guests & Rooms
            </label>
            <div className="relative">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
              <select
                id="search-hotel-guests"
                value={hotelGuests}
                onChange={(e) => setHotelGuests(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm font-medium"
              >
                <option value="1">1 Guest · 1 Room</option>
                <option value="2">2 Guests · 1 Room</option>
                <option value="4">4 Guests · 2 Rooms</option>
              </select>
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <button type="submit" className="btn-secondary w-full !py-2.5 text-sm font-bold gap-1.5 shadow-sm whitespace-nowrap">
              <Search className="w-4 h-4" />
              <span>Find Hotels</span>
            </button>
          </div>
        </form>
      )}

      {activeTab === 'flights' && (
        <form onSubmit={handleFlightSearch} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="space-y-1 lg:col-span-4">
            <label htmlFor="search-flight-from" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Origin City
            </label>
            <input
              id="search-flight-from"
              type="text"
              value={flightFrom}
              onChange={(e) => setFlightFrom(e.target.value)}
              className="input-field text-xs sm:text-sm font-medium"
              placeholder="e.g. New Delhi, Mumbai"
            />
          </div>

          <div className="space-y-1 lg:col-span-3">
            <label htmlFor="search-flight-to" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Flying To
            </label>
            <select
              id="search-flight-to"
              value={flightTo}
              onChange={(e) => setFlightTo(e.target.value)}
              className="input-field text-xs sm:text-sm font-medium"
            >
              <option value="Goa">Goa (GOI / GOX)</option>
              <option value="Kashmir">Srinagar, Kashmir (SXR)</option>
              <option value="Kerala">Kochi, Kerala (COK)</option>
              <option value="Manali">Kullu / Manali (KUU)</option>
              <option value="Dubai">Dubai, UAE (DXB)</option>
              <option value="Rajasthan">Jaipur / Udaipur (JAI/UDR)</option>
            </select>
          </div>

          <div className="space-y-1 lg:col-span-3">
            <label htmlFor="search-flight-date" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Departure
            </label>
            <input
              id="search-flight-date"
              type="date"
              min={today}
              value={flightDate}
              onChange={(e) => setFlightDate(e.target.value)}
              className="input-field text-xs sm:text-sm font-medium"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <button type="submit" className="btn-primary w-full !py-2.5 text-sm font-bold gap-1.5 shadow-sm whitespace-nowrap">
              <Search className="w-4 h-4" />
              <span>Find Combos</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}