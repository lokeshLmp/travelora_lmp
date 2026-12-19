import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import HotelCard from '../components/HotelCard';
import EmptyState from '../components/EmptyState';
import { hotelsData } from '../data/hotels';
import { formatCurrency, formatDate } from '../utils/formatters';
import { Search, Filter, RefreshCw, Calendar, Users } from 'lucide-react';

export default function Hotels() {
  const [searchParams, setSearchParams] = useSearchParams();
  const destParam = searchParams.get('destination') || '';
  const checkInParam = searchParams.get('checkIn') || '';
  const guestsParam = searchParams.get('guests') || '';

  const [searchQuery, setSearchQuery] = useState(destParam);
  const [selectedDestination, setSelectedDestination] = useState(destParam || 'All');
  const [maxPrice, setMaxPrice] = useState(40000);
  const [minRating, setMinRating] = useState(0);
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('popular');

  useEffect(() => {
    const d = searchParams.get('destination') || '';
    setSearchQuery(d);
    setSelectedDestination(d || 'All');
  }, [searchParams]);

  const destinationsList = ['All', 'Goa', 'Kashmir', 'Kerala', 'Manali', 'Rajasthan', 'Dubai'];
  const allAmenities = ['Free WiFi', 'Infinity Pool', 'Ayurvedic Spa', 'Beachfront', 'Mountain View', 'Fine Dining'];

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const filteredHotels = useMemo(() => {
    return hotelsData
      .filter((hotel) => {
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const matches =
            hotel.name.toLowerCase().includes(q) ||
            hotel.location.toLowerCase().includes(q) ||
            hotel.destination.toLowerCase().includes(q);
          if (!matches) return false;
        }
        if (selectedDestination !== 'All' && hotel.destination.toLowerCase() !== selectedDestination.toLowerCase()) {
          return false;
        }
        if (hotel.pricePerNight > maxPrice) return false;
        if (minRating > 0 && hotel.rating < minRating) return false;
        if (selectedAmenities.length > 0) {
          const hasAll = selectedAmenities.every((a) =>
            hotel.amenities.some((ha) => ha.toLowerCase().includes(a.toLowerCase()))
          );
          if (!hasAll) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-low') return a.pricePerNight - b.pricePerNight;
        if (sortBy === 'price-high') return b.pricePerNight - a.pricePerNight;
        return b.rating - a.rating;
      });
  }, [searchQuery, selectedDestination, maxPrice, minRating, selectedAmenities, sortBy]);

  const handleReset = () => {
    setSearchQuery('');
    setSelectedDestination('All');
    setMaxPrice(40000);
    setMinRating(0);
    setSelectedAmenities([]);
    setSortBy('popular');
    setSearchParams({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="bg-primary text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Handpicked Stays & Resorts
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Luxury Hotels & Vacation Stays
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            From palace suites in Udaipur to snow chalets in Gulmarg and beach resorts in Goa.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <div className="lg:col-span-1 space-y-5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              aria-label="Search hotels"
              placeholder="Search hotel name or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field pl-10"
            />
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-subtle space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-secondary" />
                <h3 className="text-sm font-bold text-slate-800">Filter Hotels</h3>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-semibold text-slate-500 hover:text-secondary flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="hotel-dest-filter" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Destination
              </label>
              <select
                id="hotel-dest-filter"
                value={selectedDestination}
                onChange={(e) => setSelectedDestination(e.target.value)}
                className="input-field !py-2 text-xs font-semibold"
              >
                {destinationsList.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Locations' : d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex justify-between items-center text-xs">
                <label htmlFor="hotel-max-price" className="font-bold text-slate-500 uppercase tracking-wider">
                  Max Per Night
                </label>
                <span className="font-bold text-primary">{formatCurrency(maxPrice)}</span>
              </div>
              <input
                id="hotel-max-price"
                type="range"
                min="0"
                max="40000"
                step="1000"
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-secondary"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label htmlFor="hotel-rating-filter" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Rating
              </label>
              <select
                id="hotel-rating-filter"
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="input-field !py-2 text-xs font-semibold"
              >
                <option value="0">All Ratings</option>
                <option value="4.7">4.7★ & Above</option>
                <option value="4.8">4.8★ & Above</option>
                <option value="4.9">4.9★ & Above</option>
              </select>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label htmlFor="hotel-sort-filter" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Sort By
              </label>
              <select
                id="hotel-sort-filter"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="input-field !py-2 text-xs font-semibold"
              >
                <option value="popular">Top Rated</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
              </select>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Popular Amenities
              </span>
              <div className="space-y-1.5">
                {allAmenities.map((amenity) => {
                  const checked = selectedAmenities.includes(amenity);
                  return (
                    <label
                      key={amenity}
                      className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAmenity(amenity)}
                        className="rounded text-secondary focus:ring-secondary w-3.5 h-3.5"
                      />
                      <span>{amenity}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Showing <span className="font-bold text-slate-800">{filteredHotels.length}</span> luxury properties
            </p>
            {(checkInParam || guestsParam) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {checkInParam && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-light text-secondary font-semibold">
                    <Calendar className="w-3 h-3" /> Check-in: {formatDate(checkInParam)}
                  </span>
                )}
                {guestsParam && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    <Users className="w-3 h-3" /> {guestsParam} {Number(guestsParam) === 1 ? 'Guest' : 'Guests'}
                  </span>
                )}
              </div>
            )}
          </div>

          {filteredHotels.length > 0 ? (
            <div className="space-y-5">
              {filteredHotels.map((hotel) => (
                <HotelCard key={hotel.id} hotel={hotel} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No Hotels Found"
              description="No hotels match your filters. Try clearing amenities or expanding your price limit."
              actionText="Reset Filters"
              onAction={handleReset}
            />
          )}
        </div>
      </div>
    </div>
  );
}