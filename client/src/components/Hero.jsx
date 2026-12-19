import React from 'react';
import SearchBox from './SearchBox';
import { Shield, Sparkles, Award } from 'lucide-react';

export default function Hero() {
  return (
    <section className="relative min-h-[560px] lg:min-h-[620px] flex items-center justify-center overflow-hidden bg-primary">
      <img
        src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1920&q=80"
        alt="Scenic open road travel panorama"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-60 scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-primary/95 via-primary/55 to-primary/45"></div>
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(circle at center, transparent 15%, rgba(11,31,51,0.72) 100%)' }}
      ></div>

      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-20 text-center flex flex-col items-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white text-xs font-semibold mb-6 shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-accent" />
          <span>Smart Centralized Travel Booking Platform</span>
        </div>

        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-tight max-w-4xl drop-shadow-md">
          Your journey, <span className="text-secondary">planned in one place.</span>
        </h1>

        <p className="mt-4 sm:mt-5 text-sm sm:text-lg text-slate-200 max-w-2xl font-normal leading-relaxed drop-shadow-sm">
          Discover destinations, compare travel options, and book your next adventure without the hassle.
        </p>

        <div className="mt-8 sm:mt-10 w-full max-w-5xl text-left">
          <SearchBox />
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs text-slate-200">
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Transparent INR Pricing</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Award className="w-4 h-4 text-secondary" />
            <span>Verified 4★ & 5★ Hotels</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-accent" />
            <span>Instant Booking Vouchers</span>
          </div>
        </div>
      </div>
    </section>
  );
}