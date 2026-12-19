import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { packagesData } from '../data/packages';
import BookingSummary from '../components/BookingSummary';
import LoadingSpinner from '../components/LoadingSpinner';
import { calculateBookingPrice, PROMO_CODES } from '../utils/priceCalculator';
import { formatCurrency, formatDate, getTodayLocalISO } from '../utils/formatters';
import { api } from '../services/api';
import { storageService } from '../services/storageService';
import { useAuth } from '../hooks/useAuth';
import confetti from 'canvas-confetti';
import {
  Calendar,
  Users,
  CheckCircle,
  CreditCard,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Smartphone,
  Landmark,
  Check,
  AlertCircle,
  Download,
  Printer,
  Edit3,
} from 'lucide-react';

const ROOM_TIERS = [
  { name: 'Standard Deluxe Room', cost: 0, desc: 'Included in package · Clean 4★ stay with breakfast' },
  { name: 'Premium Sea/Mountain View Room', cost: 2500, desc: '+₹2,500/person · Higher floor, scenic balcony & welcome fruit basket' },
  { name: 'Luxury Heritage Villa Suite', cost: 5000, desc: '+₹5,000/person · Private jacuzzi, butler assistance & premier dining' },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPI_REGEX = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;

function getDefaultTravelDate(paramDate) {
  const today = getTodayLocalISO();
  if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) && paramDate >= today) {
    return paramDate;
  }
  const d = new Date();
  d.setDate(d.getDate() + 14);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function Booking() {
  const [searchParams] = useSearchParams();
  const packageId = searchParams.get('packageId');
  const dateParam = searchParams.get('date');
  const travellersParam = searchParams.get('travellers');
  const navigate = useNavigate();
  const { user, isLocalSession } = useAuth();
  const today = getTodayLocalISO();

  const allPackages = storageService.getCustomPackages() || packagesData;
  const resolvedPkg = allPackages.find((p) => p.id === packageId) || allPackages[0];
  const [selectedPkg, setSelectedPkg] = useState(resolvedPkg);

  useEffect(() => {
    const nextPkg = (storageService.getCustomPackages() || packagesData).find((p) => p.id === packageId);
    if (nextPkg) setSelectedPkg(nextPkg);
  }, [packageId]);

  // 7-stage workflow: 1 Package/Room, 2 Dates & Guests, 3 Travellers, 4 Review, 5 Payment, 6 Processing, 7 Confirmed
  const [currentStep, setCurrentStep] = useState(1);

  const [travelDate, setTravelDate] = useState(() => getDefaultTravelDate(dateParam));
  const [travellersCount, setTravellersCount] = useState(() => {
    const n = Number(travellersParam);
    return n >= 1 && n <= 6 ? Math.floor(n) : 2;
  });
  const [roomTier, setRoomTier] = useState(0);
  const [roomTierName, setRoomTierName] = useState(ROOM_TIERS[0].name);
  const [includeInsurance, setIncludeInsurance] = useState(true);

  const [contactName, setContactName] = useState(user?.name || '');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [specialRequests, setSpecialRequests] = useState('');

  const [travellersList, setTravellersList] = useState(() => {
    const count = (() => {
      const n = Number(travellersParam);
      return n >= 1 && n <= 6 ? Math.floor(n) : 2;
    })();
    return Array.from({ length: count }, (_, i) => ({
      name: i === 0 ? (user?.name || '') : '',
      age: '',
      gender: i === 0 ? 'Male' : 'Female',
    }));
  });

  // Hydrate contact fields once when user loads from storage/login
  useEffect(() => {
    if (!user) return;
    setContactName((prev) => prev || user.name || '');
    setContactEmail((prev) => prev || user.email || '');
    setContactPhone((prev) => prev || user.phone || '');
    setTravellersList((prev) => {
      if (!prev.length || prev[0].name) return prev;
      const next = [...prev];
      next[0] = { ...next[0], name: user.name || '' };
      return next;
    });
  }, [user]);

  useEffect(() => {
    const count = Number(travellersCount);
    setTravellersList((prev) => {
      if (prev.length === count) return prev;
      if (prev.length < count) {
        return [
          ...prev,
          ...Array.from({ length: count - prev.length }, () => ({ name: '', age: '', gender: 'Male' })),
        ];
      }
      return prev.slice(0, count);
    });
  }, [travellersCount]);

  // Proactively wake up the Java booking service while the user completes Steps 1-4.
  useEffect(() => {
    api.warmUpBookingService();
  }, []);

  // Stable idempotency key prevents duplicate bookings on double-clicks or safe retries.
  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  // Smoothly return to top when switching steps inside the checkout wizard
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }, [currentStep]);

  // Promo code
  const [promoCode, setPromoCode] = useState('WELCOME500');
  const [appliedDiscount, setAppliedDiscount] = useState(500);
  const [promoSuccess, setPromoSuccess] = useState('Welcome discount (₹500 off) applied!');
  const [promoError, setPromoError] = useState('');

  // Simulated Payment State (NEVER sent to backend)
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [upiId, setUpiId] = useState('demo@okhdfcbank');
  const [cardNumber, setCardNumber] = useState('4532 0000 0000 8821');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('123');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  // Errors & Submission Status
  const [stepError, setStepError] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [bookingErrorCode, setBookingErrorCode] = useState('');
  const [createdBooking, setCreatedBooking] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (!isProcessing) {
      setElapsedSeconds(0);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isProcessing]);

  const priceCalc = calculateBookingPrice({
    basePrice: selectedPkg.price,
    travellerCount: travellersCount,
    roomUpgrade: roomTier,
    appliedDiscount,
    insuranceSelected: includeInsurance,
  });

  const handleApplyPromo = (rawCode) => {
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) {
      setPromoError('Please enter a promo code.');
      setPromoSuccess('');
      return;
    }
    const match = PROMO_CODES[code];
    if (match) {
      setPromoCode(code);
      setAppliedDiscount(match.amount);
      setPromoSuccess(`${match.label} applied!`);
      setPromoError('');
    } else {
      setPromoError('Invalid promo code. Try WELCOME500, TRAVEL500, or TRAVEL1000.');
      setPromoSuccess('');
    }
  };

  const handleClearPromo = () => {
    setPromoCode('');
    setAppliedDiscount(0);
    setPromoSuccess('');
    setPromoError('');
  };

  const handleTravellerChange = (index, field, value) => {
    setTravellersList((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const goToStep = (step) => {
    setStepError('');
    setCurrentStep(step);
  };

  const validateStep2 = () => {
    if (!travelDate || !/^\d{4}-\d{2}-\d{2}$/.test(travelDate)) {
      return 'Please select a valid departure date.';
    }
    if (travelDate < today) {
      return 'Travel date cannot be in the past. Please pick today or a future date.';
    }
    if (travellersCount < 1 || travellersCount > 6) {
      return 'Travellers count must be between 1 and 6.';
    }
    return '';
  };

  const validateStep3 = () => {
    if (contactName.trim().length < 2) {
      return 'Please enter the lead booker full name (at least 2 characters).';
    }
    if (!EMAIL_REGEX.test(contactEmail.trim())) {
      return 'Please enter a valid email address for the confirmation voucher.';
    }
    const phoneDigits = contactPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      return 'Please enter a valid phone number (10 to 15 digits).';
    }
    for (let i = 0; i < travellersList.length; i += 1) {
      const t = travellersList[i];
      if (!t.name || t.name.trim().length < 2) {
        return `Please enter Traveller ${i + 1}'s full name.`;
      }
      const ageNum = Number(t.age);
      if (t.age === '' || Number.isNaN(ageNum) || !Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
        return `Please enter a valid age (1–120) for Traveller ${i + 1}.`;
      }
    }
    return '';
  };

  const validateStep5 = () => {
    if (paymentMethod === 'upi') {
      if (!UPI_REGEX.test(upiId.trim())) {
        return 'Please enter a valid simulated UPI ID (e.g. demo@okhdfcbank).';
      }
    } else if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 19) {
        return 'Please enter a valid demo card number (13–19 digits). Do not use a real card.';
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        return 'Please enter expiry in MM/YY format.';
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        return 'Please enter a 3 or 4 digit demo CVV.';
      }
    } else if (paymentMethod === 'netbanking') {
      if (!selectedBank) {
        return 'Please select a banking partner.';
      }
    }
    return '';
  };

  const handleFinalPayment = async () => {
    if (submitLockRef.current || isProcessing) return;

    const paymentErr = validateStep5();
    if (paymentErr) {
      setBookingError(paymentErr);
      setBookingErrorCode('INVALID_PAYMENT');
      return;
    }

    submitLockRef.current = true;
    setBookingError('');
    setBookingErrorCode('');
    setIsProcessing(true);
    setCurrentStep(6);

    const activeUserId = user?.id || 'guest-user';

    // Deliberately excludes card numbers, expiry, CVV, and UPI IDs.
    const bookingPayload = {
      packageId: selectedPkg.id,
      packageName: selectedPkg.title,
      destination: selectedPkg.destination,
      duration: selectedPkg.duration,
      travelDate,
      travellersCount: Number(travellersCount),
      travellersList: travellersList.map((t) => ({
        name: t.name.trim(),
        age: String(t.age).trim(),
        gender: t.gender,
      })),
      roomTierName,
      contact: {
        name: contactName.trim(),
        email: contactEmail.trim(),
        phone: contactPhone.trim(),
        specialRequests: specialRequests.trim(),
      },
      pricing: priceCalc,
      paymentMethod,
      userId: activeUserId,
      clientRequestId: idempotencyKeyRef.current,
    };

    try {
      // No artificial delay: proceed as soon as the server confirms persistence.
      const saved = await api.createJavaBooking(bookingPayload);
      const confirmedPricing = saved.pricing && saved.pricing.total > 0 ? saved.pricing : priceCalc;
      const bookingData = {
        ...bookingPayload,
        ...saved,
        pricing: confirmedPricing,
        id: saved.bookingId,
      };
      storageService.saveBooking(bookingData, activeUserId);
      setCreatedBooking(bookingData);
      idempotencyKeyRef.current = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setCurrentStep(7);

      try {
        confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });
      } catch {}
    } catch (err) {
      setBookingError(err?.message || 'Booking could not be confirmed. Please try again.');
      setBookingErrorCode(err?.code || '');
      setCurrentStep(5);
    } finally {
      setIsProcessing(false);
      submitLockRef.current = false;
    }
  };

  const handleDownloadVoucher = () => {
    if (!createdBooking) return;
    const p = createdBooking.pricing || priceCalc;
    const lines = [
      'TRAVELORA — CONFIRMED BOOKING VOUCHER',
      '======================================',
      `Booking ID     : ${createdBooking.bookingId}`,
      `Status         : ${createdBooking.status || 'CONFIRMED'}`,
      `Package        : ${createdBooking.packageName}`,
      `Destination    : ${createdBooking.destination}`,
      `Duration       : ${createdBooking.duration}`,
      `Travel Date    : ${formatDate(createdBooking.travelDate)}`,
      `Room Tier      : ${createdBooking.roomTierName}`,
      `Travellers     : ${createdBooking.travellersCount}`,
      `Lead Contact   : ${createdBooking.contact?.name} | ${createdBooking.contact?.email} | ${createdBooking.contact?.phone}`,
      `Payment Method : ${(createdBooking.paymentMethod || paymentMethod).toUpperCase()} (Simulated Demo Payment)`,
      '',
      'PASSENGERS',
      '----------',
      ...(createdBooking.travellersList || []).map(
        (t, idx) => `${idx + 1}. ${t.name} (Age ${t.age}, ${t.gender})`
      ),
      '',
      'PRICE BREAKDOWN (INR)',
      '---------------------',
      `Base Package   : ${formatCurrency(p.baseSubtotal)}`,
      `Room Upgrade   : ${formatCurrency(p.roomCost || 0)}`,
      `Insurance      : ${formatCurrency(p.insuranceCost || 0)}`,
      `GST (12%)      : ${formatCurrency(p.taxes || 0)}`,
      `Service Fee    : ${formatCurrency(p.serviceFee || 0)}`,
      `Discount       : -${formatCurrency(p.discount || 0)}`,
      `TOTAL PAYABLE  : ${formatCurrency(p.total)}`,
      '',
      createdBooking._responseTimeMs ? `Server response time: ${createdBooking._responseTimeMs} ms` : '',
      'Note: Academic demonstration project — no real payment was charged.',
    ].filter(Boolean);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${createdBooking.bookingId || 'travelora-voucher'}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  const stepTitles = [
    { num: 1, label: 'Package' },
    { num: 2, label: 'Dates & Guests' },
    { num: 3, label: 'Travellers' },
    { num: 4, label: 'Review' },
    { num: 5, label: 'Payment' },
  ];

  const confirmedPricing = createdBooking?.pricing || null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {currentStep < 7 && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-secondary">
                Step-by-Step Checkout
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-primary">
                Book Your Experience
              </h1>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full self-start sm:self-auto">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Simulated Checkout · Real Backend Persistence</span>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5 sm:gap-4" aria-label="Booking progress">
            {stepTitles.map((step) => {
              const isPassed = currentStep > step.num;
              const isCurrent = currentStep === step.num;
              return (
                <button
                  key={step.num}
                  type="button"
                  disabled={!isPassed || isProcessing}
                  onClick={() => isPassed && goToStep(step.num)}
                  className={`flex flex-col items-center justify-center text-center p-2 sm:p-3 rounded-xl transition-all border ${
                    isCurrent
                      ? 'bg-secondary-light border-secondary text-secondary font-bold shadow-sm'
                      : isPassed
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold hover:bg-emerald-100 cursor-pointer'
                      : 'bg-white border-slate-100 text-slate-400 font-medium cursor-default'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                    {isPassed ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <span className="w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-bold bg-current/10">
                        {step.num}
                      </span>
                    )}
                    <span className="hidden sm:inline">{step.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {currentStep < 6 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-6">
            {currentStep === 1 && (
              <div className="card-premium p-5 sm:p-8 bg-white space-y-6 fade-in">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <span className="text-xs font-bold text-secondary uppercase">Step 1 of 5</span>
                  <h2 className="text-xl font-bold text-slate-900">Select Holiday Package & Room Style</h2>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row gap-4 items-center">
                  <img
                    src={selectedPkg.image}
                    alt={selectedPkg.title}
                    onError={(e) => {
                      e.target.src = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80';
                    }}
                    className="w-full sm:w-36 h-24 object-cover rounded-xl shrink-0 bg-slate-200"
                  />
                  <div className="flex-1 space-y-1 text-left w-full">
                    <span className="text-[11px] font-bold text-accent uppercase">{selectedPkg.destination}</span>
                    <h3 className="text-base font-bold text-slate-900">{selectedPkg.title}</h3>
                    <p className="text-xs text-slate-500">{selectedPkg.duration} · {selectedPkg.travelType}</p>
                    <p className="text-sm font-extrabold text-primary pt-1">
                      {formatCurrency(selectedPkg.price)}{' '}
                      <span className="text-xs font-normal text-slate-500">/ person</span>
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Choose Accommodation Tier
                  </span>
                  <div className="space-y-2.5">
                    {ROOM_TIERS.map((tier) => {
                      const selected = roomTier === tier.cost;
                      return (
                        <button
                          key={tier.name}
                          type="button"
                          onClick={() => {
                            setRoomTier(tier.cost);
                            setRoomTierName(tier.name);
                          }}
                          className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center justify-between gap-4 ${
                            selected
                              ? 'border-secondary bg-secondary-light/30'
                              : 'border-slate-100 hover:border-slate-200 bg-white'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <h4 className="text-sm font-bold text-slate-800">{tier.name}</h4>
                            <p className="text-xs text-slate-500">{tier.desc}</p>
                          </div>
                          <span className="text-xs font-bold text-primary shrink-0">
                            {tier.cost === 0 ? 'Included' : `+${formatCurrency(tier.cost)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 flex justify-end border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="btn-secondary text-sm font-bold gap-2 px-6"
                  >
                    <span>Continue to Dates & Guests</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="card-premium p-5 sm:p-8 bg-white space-y-6 fade-in">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <span className="text-xs font-bold text-secondary uppercase">Step 2 of 5</span>
                  <h2 className="text-xl font-bold text-slate-900">Choose Travel Dates & Number of Guests</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label htmlFor="booking-travel-date" className="text-xs font-bold text-slate-700 block">
                      Departure / Check-in Date *
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
                      <input
                        id="booking-travel-date"
                        type="date"
                        value={travelDate}
                        onChange={(e) => {
                          setTravelDate(e.target.value);
                          setStepError('');
                        }}
                        className="input-field pl-10"
                        min={today}
                        required
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">Past dates are disabled.</p>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="booking-travellers" className="text-xs font-bold text-slate-700 block">
                      Total Travellers *
                    </label>
                    <div className="relative">
                      <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary pointer-events-none" />
                      <select
                        id="booking-travellers"
                        value={travellersCount}
                        onChange={(e) => setTravellersCount(Number(e.target.value))}
                        className="input-field pl-10"
                      >
                        <option value="1">1 Person (Solo Explorer)</option>
                        <option value="2">2 Persons (Couple / Friends)</option>
                        <option value="3">3 Persons (Small Group)</option>
                        <option value="4">4 Persons (Family Group)</option>
                        <option value="5">5 Persons (Group Tour)</option>
                        <option value="6">6 Persons (Large Family)</option>
                      </select>
                    </div>
                    <p className="text-[11px] text-slate-500">Total recalculates instantly in INR.</p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="insurance"
                    checked={includeInsurance}
                    onChange={(e) => setIncludeInsurance(e.target.checked)}
                    className="mt-1 rounded text-secondary focus:ring-secondary w-4 h-4"
                  />
                  <label htmlFor="insurance" className="text-xs space-y-0.5 cursor-pointer">
                    <span className="font-bold text-slate-800 block">
                      Add Comprehensive Travel Insurance (+₹499 / person)
                    </span>
                    <span className="text-slate-600 block">
                      Covers flight delay, trip interruption, medical emergencies, and lost baggage claims.
                    </span>
                  </label>
                </div>

                {stepError && (
                  <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{stepError}</span>
                  </div>
                )}

                <div className="pt-4 flex items-center justify-between border-t border-slate-100">
                  <button type="button" onClick={() => goToStep(1)} className="btn-outline text-xs gap-1.5 font-semibold">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const err = validateStep2();
                      if (err) {
                        setStepError(err);
                        return;
                      }
                      goToStep(3);
                    }}
                    className="btn-secondary text-sm font-bold gap-2 px-6"
                  >
                    <span>Continue to Travellers</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div className="card-premium p-5 sm:p-8 bg-white space-y-6 fade-in">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <span className="text-xs font-bold text-secondary uppercase">Step 3 of 5</span>
                  <h2 className="text-xl font-bold text-slate-900">Lead Contact & Traveller Details</h2>
                  <p className="text-xs text-slate-500">All fields marked with * are required to issue your voucher.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="contact-name" className="text-xs font-bold text-slate-700 block">Full Name *</label>
                    <input
                      id="contact-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => { setContactName(e.target.value); setStepError(''); }}
                      placeholder="e.g. Aarav Sharma"
                      className="input-field"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="contact-email" className="text-xs font-bold text-slate-700 block">Email Address *</label>
                    <input
                      id="contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => { setContactEmail(e.target.value); setStepError(''); }}
                      placeholder="e.g. aarav@example.com"
                      className="input-field"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="contact-phone" className="text-xs font-bold text-slate-700 block">Phone / WhatsApp *</label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => { setContactPhone(e.target.value); setStepError(''); }}
                      placeholder="+91 98765 43210"
                      className="input-field"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Guest List ({travellersList.length} {travellersList.length > 1 ? 'Persons' : 'Person'})
                  </span>
                  <div className="space-y-3">
                    {travellersList.map((t, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label htmlFor={`traveller-name-${idx}`} className="text-[11px] font-bold text-slate-600 block">
                            Traveller {idx + 1} Name *
                          </label>
                          <input
                            id={`traveller-name-${idx}`}
                            type="text"
                            value={t.name}
                            onChange={(e) => { handleTravellerChange(idx, 'name', e.target.value); setStepError(''); }}
                            placeholder={`Passenger ${idx + 1} full name`}
                            className="input-field !py-2 text-xs"
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor={`traveller-age-${idx}`} className="text-[11px] font-bold text-slate-600 block">
                            Age *
                          </label>
                          <input
                            id={`traveller-age-${idx}`}
                            type="number"
                            min="1"
                            max="120"
                            value={t.age}
                            onChange={(e) => { handleTravellerChange(idx, 'age', e.target.value); setStepError(''); }}
                            placeholder="e.g. 28"
                            className="input-field !py-2 text-xs"
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor={`traveller-gender-${idx}`} className="text-[11px] font-bold text-slate-600 block">
                            Gender
                          </label>
                          <select
                            id={`traveller-gender-${idx}`}
                            value={t.gender}
                            onChange={(e) => handleTravellerChange(idx, 'gender', e.target.value)}
                            className="input-field !py-2 text-xs"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="special-requests" className="text-xs font-bold text-slate-700 block">
                    Special Requests (Optional)
                  </label>
                  <textarea
                    id="special-requests"
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="e.g. Vegetarian meals, early check-in, window seats..."
                    className="input-field text-xs"
                  />
                </div>

                {stepError && (
                  <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{stepError}</span>
                  </div>
                )}

                <div className="pt-4 flex items-center justify-between border-t border-slate-100">
                  <button type="button" onClick={() => goToStep(2)} className="btn-outline text-xs gap-1.5 font-semibold">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const err = validateStep3();
                      if (err) {
                        setStepError(err);
                        return;
                      }
                      goToStep(4);
                    }}
                    className="btn-secondary text-sm font-bold gap-2 px-6"
                  >
                    <span>Continue to Review</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            {currentStep === 4 && (
              <div className="card-premium p-5 sm:p-8 bg-white space-y-6 fade-in">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <span className="text-xs font-bold text-secondary uppercase">Step 4 of 5</span>
                  <h2 className="text-xl font-bold text-slate-900">Review Booking Details</h2>
                </div>

                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 uppercase block">Selected Package</span>
                      <p className="font-bold text-slate-900">{selectedPkg.title}</p>
                      <p className="text-xs text-slate-500">{selectedPkg.destination} · {selectedPkg.duration} · {roomTierName}</p>
                    </div>
                    <button type="button" onClick={() => goToStep(1)} className="text-xs font-bold text-secondary hover:underline inline-flex items-center gap-1 shrink-0">
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 flex-1">
                      <div>
                        <span className="text-[11px] font-bold text-slate-400 uppercase block">Departure</span>
                        <p className="font-bold text-slate-800">{formatDate(travelDate)}</p>
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-slate-400 uppercase block">Travellers</span>
                        <p className="font-bold text-slate-800">{travellersCount} {travellersCount > 1 ? 'Guests' : 'Guest'}</p>
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-slate-400 uppercase block">Insurance</span>
                        <p className="font-bold text-slate-800">{includeInsurance ? 'Included' : 'Not added'}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => goToStep(2)} className="text-xs font-bold text-secondary hover:underline inline-flex items-center gap-1 shrink-0">
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-2 flex-1 min-w-0">
                      <span className="text-[11px] font-bold text-slate-400 uppercase block">Lead Contact & Passengers</span>
                      <p className="font-semibold text-slate-800 break-words">
                        {contactName} · {contactEmail} · {contactPhone}
                      </p>
                      <ul className="space-y-1 text-xs text-slate-600">
                        {travellersList.map((t, i) => (
                          <li key={i}>{i + 1}. {t.name} ({t.age} yrs, {t.gender})</li>
                        ))}
                      </ul>
                      {specialRequests && (
                        <p className="text-xs text-slate-500 italic">Note: {specialRequests}</p>
                      )}
                    </div>
                    <button type="button" onClick={() => goToStep(3)} className="text-xs font-bold text-secondary hover:underline inline-flex items-center gap-1 shrink-0">
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-1">
                  <p className="font-bold">✓ Free Cancellation up to 48 Hours Before Trip</p>
                  <p>Check your final payable amount in the Price Breakdown panel before proceeding.</p>
                </div>

                <div className="pt-4 flex items-center justify-between border-t border-slate-100">
                  <button type="button" onClick={() => goToStep(3)} className="btn-outline text-xs gap-1.5 font-semibold">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button type="button" onClick={() => goToStep(5)} className="btn-accent text-sm font-bold gap-2 px-6 shadow-sm">
                    <span>Proceed to Payment</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {currentStep === 5 && (
              <div className="card-premium p-5 sm:p-8 bg-white space-y-6 fade-in">
                <div className="space-y-1 border-b border-slate-100 pb-4">
                  <span className="text-xs font-bold text-secondary uppercase">Step 5 of 5</span>
                  <h2 className="text-xl font-bold text-slate-900">Simulated Payment Gateway</h2>
                  <p className="text-xs text-slate-500">
                    This is a simulated payment flow for academic demonstration. <strong>No real money is charged.</strong> Do not enter real card credentials.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                    { id: 'card', label: 'Demo Card', icon: CreditCard },
                    { id: 'netbanking', label: 'Net Banking', icon: Landmark },
                  ].map((m) => {
                    const Icon = m.icon;
                    const isSelected = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => { setPaymentMethod(m.id); setBookingError(''); setBookingErrorCode(''); }}
                        className={`p-3.5 rounded-xl border-2 flex sm:flex-col items-center justify-center gap-2 sm:gap-1.5 text-xs font-bold transition-all ${
                          isSelected
                            ? 'border-secondary bg-secondary-light/40 text-secondary'
                            : 'border-slate-100 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'upi' && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <label htmlFor="upi-id" className="text-xs font-bold text-slate-700 block">
                      Simulated UPI ID (VPA)
                    </label>
                    <input
                      id="upi-id"
                      type="text"
                      value={upiId}
                      onChange={(e) => { setUpiId(e.target.value); setBookingError(''); }}
                      placeholder="demo@okhdfcbank"
                      className="input-field"
                    />
                    <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-500">
                      <span className="bg-white px-2.5 py-1 rounded border border-slate-200">GPay (Demo)</span>
                      <span className="bg-white px-2.5 py-1 rounded border border-slate-200">PhonePe (Demo)</span>
                      <span className="bg-white px-2.5 py-1 rounded border border-slate-200">Paytm (Demo)</span>
                    </div>
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      Use test values only. Card inputs are validated locally and are NEVER sent to or stored on any server.
                    </p>
                    <div className="space-y-1">
                      <label htmlFor="demo-card-num" className="text-xs font-bold text-slate-700 block">Demo Card Number</label>
                      <input
                        id="demo-card-num"
                        type="text"
                        autoComplete="off"
                        value={cardNumber}
                        onChange={(e) => { setCardNumber(e.target.value); setBookingError(''); }}
                        className="input-field"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="demo-card-exp" className="text-xs font-bold text-slate-700 block">Expiry (MM/YY)</label>
                        <input
                          id="demo-card-exp"
                          type="text"
                          autoComplete="off"
                          value={cardExpiry}
                          onChange={(e) => { setCardExpiry(e.target.value); setBookingError(''); }}
                          className="input-field"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="demo-card-cvv" className="text-xs font-bold text-slate-700 block">Demo CVV</label>
                        <input
                          id="demo-card-cvv"
                          type="password"
                          autoComplete="off"
                          value={cardCvv}
                          onChange={(e) => { setCardCvv(e.target.value); setBookingError(''); }}
                          className="input-field"
                          maxLength={4}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {paymentMethod === 'netbanking' && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <label htmlFor="bank-select" className="text-xs font-bold text-slate-700 block">Select Demo Banking Partner</label>
                    <select
                      id="bank-select"
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                      className="input-field"
                    >
                      <option>HDFC Bank</option>
                      <option>State Bank of India (SBI)</option>
                      <option>ICICI Bank</option>
                      <option>Axis Bank</option>
                      <option>Kotak Mahindra Bank</option>
                    </select>
                  </div>
                )}

                {isLocalSession && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                      You are signed in with an offline demo session. Sign in again against the live API so this booking links to your account in My Trips.
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="text-xs font-bold text-amber-900 underline shrink-0 self-start sm:self-auto"
                    >
                      Sign In
                    </button>
                  </div>
                )}

                {bookingError && (
                  <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm font-semibold text-red-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{bookingError}</span>
                    </div>
                    {bookingErrorCode === 'AUTH_INVALID' && (
                      <button
                        type="button"
                        onClick={() => navigate('/login')}
                        className="btn-outline !py-1.5 !px-3 text-xs font-bold !text-red-700 !border-red-300 hover:!bg-red-100 shrink-0 self-start sm:self-auto"
                      >
                        Sign In Again
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-slate-100">
                  <button type="button" onClick={() => goToStep(4)} className="btn-outline text-xs gap-1.5 font-semibold">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalPayment}
                    disabled={isProcessing}
                    className="btn-accent !py-3 !px-7 text-sm font-extrabold shadow-card gap-2"
                  >
                    <span>Confirm Simulated Payment ({formatCurrency(priceCalc.total)})</span>
                    <CheckCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-1 sticky top-24">
            <BookingSummary
              calculation={priceCalc}
              promoCode={promoCode}
              onApplyPromo={handleApplyPromo}
              onClearPromo={handleClearPromo}
              promoSuccess={promoSuccess}
              promoError={promoError}
            />
          </div>
        </div>
      )}

      {currentStep === 6 && (
        <div className="card-premium p-10 sm:p-12 bg-white max-w-xl mx-auto text-center space-y-4">
          <LoadingSpinner
            message={
              elapsedSeconds >= 6
                ? `Booking service is waking up on cloud hosting (${elapsedSeconds}s) — safe to wait, duplicates are prevented...`
                : elapsedSeconds >= 2
                ? 'Confirming reservation & saving booking ID...'
                : 'Connecting to booking service...'
            }
          />
          <p className="text-xs text-slate-500">
            Your confirmation voucher will only appear once the booking ID is saved in MongoDB.
          </p>
        </div>
      )}

      {currentStep === 7 && createdBooking && confirmedPricing && (
        <div className="max-w-3xl mx-auto space-y-8 fade-in">
          <div id="printable-receipt" className="card-premium p-6 sm:p-10 bg-white space-y-6 border border-slate-200">
            <div className="text-center space-y-3 pb-6 border-b border-slate-200">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>
              <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                Status: {createdBooking.status || 'CONFIRMED'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-primary">
                Booking Confirmed!
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Persisted with the Travelora booking service. Save or download your voucher below.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Booking ID</span>
                <p className="font-extrabold text-secondary text-sm break-all">{createdBooking.bookingId}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Destination</span>
                <p className="font-bold text-slate-800">{createdBooking.destination}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Travel Date</span>
                <p className="font-bold text-slate-800">{formatDate(createdBooking.travelDate)}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Payable</span>
                <p className="font-extrabold text-primary text-sm">{formatCurrency(confirmedPricing.total)}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <h4 className="font-bold text-slate-900 border-b border-slate-100 pb-2">
                Reservation Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-600">
                <div><span className="font-semibold text-slate-800">Package: </span>{createdBooking.packageName}</div>
                <div><span className="font-semibold text-slate-800">Duration: </span>{createdBooking.duration}</div>
                <div><span className="font-semibold text-slate-800">Lead Booker: </span>{createdBooking.contact?.name} ({createdBooking.contact?.phone})</div>
                <div><span className="font-semibold text-slate-800">Email: </span>{createdBooking.contact?.email}</div>
                <div><span className="font-semibold text-slate-800">Accommodation: </span>{createdBooking.roomTierName}</div>
                <div>
                  <span className="font-semibold text-slate-800">Payment: </span>
                  <span className="uppercase text-emerald-700 font-bold">{createdBooking.paymentMethod} · {createdBooking.paymentStatus || "SIMULATED_CONFIRMED"}</span>
                </div>
              </div>
            </div>

            {Array.isArray(createdBooking.travellersList) && createdBooking.travellersList.length > 0 && (
              <div className="space-y-2 text-xs">
                <h4 className="font-bold text-slate-900 border-b border-slate-100 pb-2">Passengers</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {createdBooking.travellersList.map((t, idx) => (
                    <div key={idx} className="bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 text-slate-700">
                      <span className="font-semibold">{idx + 1}. {t.name}</span> · Age {t.age} · {t.gender}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 text-xs space-y-1.5 text-slate-600">
              <div className="flex justify-between">
                <span>Base Package ({formatCurrency(confirmedPricing.basePrice)} × {confirmedPricing.travellerCount}):</span>
                <span>{formatCurrency(confirmedPricing.baseSubtotal)}</span>
              </div>
              {confirmedPricing.roomCost > 0 && (
                <div className="flex justify-between">
                  <span>Room Upgrade:</span>
                  <span>+{formatCurrency(confirmedPricing.roomCost)}</span>
                </div>
              )}
              {confirmedPricing.insuranceCost > 0 && (
                <div className="flex justify-between">
                  <span>Travel Insurance:</span>
                  <span>+{formatCurrency(confirmedPricing.insuranceCost)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>GST (12%) & Convenience Fee:</span>
                <span>+{formatCurrency((confirmedPricing.taxes || 0) + (confirmedPricing.serviceFee || 0))}</span>
              </div>
              {confirmedPricing.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Promo Discount:</span>
                  <span>-{formatCurrency(confirmedPricing.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-primary pt-2 border-t border-slate-200">
                <span>Net Total (Simulated Payment):</span>
                <span>{formatCurrency(confirmedPricing.total)}</span>
              </div>
            </div>

            <div className="pt-4 text-center text-[11px] text-slate-400 border-t border-slate-100 space-y-1">
              <p>TRAVELORA SMART BOOKING SYSTEM · CONFIRMED DIGITAL VOUCHER</p>
              {createdBooking._responseTimeMs > 0 && (
                <p>Verified server confirmation in {createdBooking._responseTimeMs} ms</p>
              )}
            </div>
          </div>

          <div className="no-print flex flex-col sm:flex-row items-center justify-center gap-3">
            <button type="button" onClick={handleDownloadVoucher} className="btn-outline w-full sm:w-auto text-xs font-semibold gap-2">
              <Download className="w-3.5 h-3.5" />
              <span>Download Voucher (.txt)</span>
            </button>
            <button type="button" onClick={() => window.print()} className="btn-outline w-full sm:w-auto text-xs font-semibold gap-2">
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button type="button" onClick={() => navigate('/my-trips')} className="btn-primary w-full sm:w-auto text-xs font-bold gap-2">
              <span>View My Trips</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}