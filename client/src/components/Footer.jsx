import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Mail, Phone, MapPin, ShieldCheck, Globe } from 'lucide-react';
import DemoBadge from './DemoBadge';
import Modal from './Modal';

const LEGAL_CONTENT = {
  privacy: {
    title: 'Privacy Policy',
    body: 'Travelora respects your privacy. This application uses simulated payment processing and stores preferences locally in your browser when running without a connected backend. Never enter real credit or debit card credentials on the simulated checkout page.',
  },
  terms: {
    title: 'Terms of Service',
    body: 'Travelora is an academic smart travel booking project. All bookings created in simulated payment mode do not charge real money. Bookings confirmed through the Java Spring Boot service are stored with a unique TRV booking ID.',
  },
  security: {
    title: 'Security Information',
    body: 'Database credentials and tokens are kept server-side via environment variables and never exposed to browsers. Card inputs in the simulated payment step are validated client-side only and are never transmitted or persisted to the backend.',
  },
};

export default function Footer() {
  const [legalKey, setLegalKey] = useState(null);
  const activeLegal = legalKey ? LEGAL_CONTENT[legalKey] : null;

  return (
    <footer className="bg-primary text-white pt-16 pb-10 border-t border-primary-light/50 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-slate-700/60">
          <div className="sm:col-span-2 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center text-white shadow-sm">
                <Compass className="w-5 h-5 text-white" />
              </div>
              <span className="text-2xl font-bold tracking-tight text-white">TRAVELORA</span>
            </Link>
            <p className="text-slate-200 text-sm font-medium leading-relaxed max-w-sm">
              Plan less. Travel more.
            </p>
            <p className="text-slate-400 text-xs leading-relaxed max-w-md">
              A centralized smart travel platform designed to simplify destination discovery, curated package bookings, luxury hotels, and seamless reservation management.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <DemoBadge />
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <Globe className="w-3.5 h-3.5 text-secondary" />
                India & International (INR)
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Explore</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/destinations" className="hover:text-white transition-colors">Popular Destinations</Link></li>
              <li><Link to="/packages" className="hover:text-white transition-colors">Featured Packages</Link></li>
              <li><Link to="/hotels" className="hover:text-white transition-colors">Luxury Resorts & Hotels</Link></li>
              <li><Link to="/my-trips" className="hover:text-white transition-colors">My Bookings</Link></li>
              <li><Link to="/wishlist" className="hover:text-white transition-colors">Saved Wishlist</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Top Locations</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/destinations/dest-1" className="hover:text-white transition-colors">Goa Beaches</Link></li>
              <li><Link to="/destinations/dest-2" className="hover:text-white transition-colors">Kashmir Valley</Link></li>
              <li><Link to="/destinations/dest-3" className="hover:text-white transition-colors">Kerala Backwaters</Link></li>
              <li><Link to="/destinations/dest-4" className="hover:text-white transition-colors">Manali Mountains</Link></li>
              <li><Link to="/destinations/dest-5" className="hover:text-white transition-colors">Royal Rajasthan</Link></li>
              <li><Link to="/destinations/dest-6" className="hover:text-white transition-colors">Dubai Grandeur</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Support & Admin</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-secondary shrink-0" />
                <a href="mailto:support@travelora.com" className="hover:text-white transition-colors">
                  support@travelora.com
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-secondary shrink-0" />
                <span>+91 1800-425-TRV</span>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-secondary shrink-0" />
                <span>New Delhi, India</span>
              </li>
              <li className="pt-2">
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-emerald-400 transition-colors border border-slate-700"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>
            © {new Date().getFullYear()} TRAVELORA Technologies Ltd. Built by{' '}
            <span className="text-slate-200 font-semibold">lokesh_LMP</span>.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <button type="button" onClick={() => setLegalKey('privacy')} className="hover:text-white transition-colors">
              Privacy Policy
            </button>
            <button type="button" onClick={() => setLegalKey('terms')} className="hover:text-white transition-colors">
              Terms of Service
            </button>
            <button type="button" onClick={() => setLegalKey('security')} className="hover:text-white transition-colors">
              Security
            </button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={Boolean(activeLegal)}
        onClose={() => setLegalKey(null)}
        title={activeLegal?.title || ''}
      >
        <p className="text-sm text-slate-600 leading-relaxed">{activeLegal?.body}</p>
        <div className="pt-5 flex justify-end">
          <button type="button" onClick={() => setLegalKey(null)} className="btn-primary text-xs">
            Got it
          </button>
        </div>
      </Modal>
    </footer>
  );
}