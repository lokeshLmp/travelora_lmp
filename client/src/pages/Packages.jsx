import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import PackageCard from '../components/PackageCard';
import FilterBar from '../components/FilterBar';
import EmptyState from '../components/EmptyState';
import { packagesData } from '../data/packages';
import { storageService } from '../services/storageService';
import { formatDate } from '../utils/formatters';
import { Search, Calendar, Users } from 'lucide-react';

const MAX_PACKAGE_PRICE = 100000;

export default function Packages() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [allPackages] = useState(() => storageService.getCustomPackages() || packagesData);

  const [searchQuery, setSearchQuery] = useState(
    searchParams.get('search') || searchParams.get('destination') || ''
  );
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'All');
  const [maxPrice, setMaxPrice] = useState(() => {
    const p = Number(searchParams.get('maxPrice'));
    return p > 0 ? Math.min(p, MAX_PACKAGE_PRICE) : MAX_PACKAGE_PRICE;
  });
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('popular');

  const selectedDate = searchParams.get('date') || '';
  const selectedTravellers = searchParams.get('travellers') || '';

  // Keep filter state synchronized whenever URL search params change (e.g. Navbar search or Back/Forward).
  useEffect(() => {
    setSearchQuery(searchParams.get('search') || searchParams.get('destination') || '');
    setSelectedCategory(searchParams.get('category') || 'All');
    const mp = Number(searchParams.get('maxPrice'));
    setMaxPrice(mp > 0 ? Math.min(mp, MAX_PACKAGE_PRICE) : MAX_PACKAGE_PRICE);
  }, [searchParams]);

  const categories = ['All', 'Beach', 'Mountains', 'Nature', 'Heritage', 'Adventure', 'City'];

  const filteredPackages = useMemo(() => {
    return allPackages
      .filter((pkg) => {
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const matches =
            pkg.title.toLowerCase().includes(q) ||
            pkg.destination.toLowerCase().includes(q) ||
            (pkg.country || '').toLowerCase().includes(q) ||
            (pkg.travelType || '').toLowerCase().includes(q) ||
            pkg.category.toLowerCase().includes(q);
          if (!matches) return false;
        }
        if (selectedCategory !== 'All' && pkg.category.toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
        if (pkg.price > maxPrice) return false;
        if (minRating > 0 && pkg.rating < minRating) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-low') return a.price - b.price;
        if (sortBy === 'price-high') return b.price - a.price;
        return b.rating - a.rating;
      });
  }, [allPackages, searchQuery, selectedCategory, maxPrice, minRating, sortBy]);

  const handleReset = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setMaxPrice(MAX_PACKAGE_PRICE);
    setMinRating(0);
    setSortBy('popular');
    setSearchParams({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="bg-primary text-white rounded-3xl p-6 sm:p-10 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-accent">
            Curated Holiday Itineraries
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Explore All Travel Packages
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Compare all-inclusive packages with transparent INR price breakdowns, vetted hotels, and verified local drivers.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <div className="lg:col-span-1 space-y-5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              aria-label="Search packages"
              placeholder="Search packages..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field pl-10"
            />
          </div>

          <FilterBar
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            minPrice={10000}
            maxPrice={maxPrice}
            priceLimit={MAX_PACKAGE_PRICE}
            onPriceChange={setMaxPrice}
            minRating={minRating}
            onRatingChange={setMinRating}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onReset={handleReset}
          />
        </div>

        <div className="lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Showing <span className="font-bold text-slate-800">{filteredPackages.length}</span> verified holiday packages
            </p>
            {(selectedDate || selectedTravellers) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {selectedDate && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-light text-secondary font-semibold">
                    <Calendar className="w-3 h-3" /> {formatDate(selectedDate)}
                  </span>
                )}
                {selectedTravellers && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    <Users className="w-3 h-3" /> {selectedTravellers} {Number(selectedTravellers) === 1 ? 'Traveller' : 'Travellers'}
                  </span>
                )}
              </div>
            )}
          </div>

          {filteredPackages.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredPackages.map((pkg) => (
                <PackageCard key={pkg.id} pkg={pkg} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No Packages Found"
              description="No holiday packages match your specified filters. Try widening your budget or clearing filters."
              actionText="Reset Filters"
              onAction={handleReset}
            />
          )}
        </div>
      </div>
    </div>
  );
}