const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { JWT_SECRET } = require('../middleware/authMiddleware');

const ALLOWED_PAYMENT_METHODS = new Set(['upi', 'card', 'netbanking']);
const ALLOWED_DISCOUNTS = new Set([0, 500, 1000]);
const GST_RATE = 0.12;
const SERVICE_FEE = 350;

const generateBookingId = () => {
  const year = new Date().getFullYear();
  const randomNum = 10000 + crypto.randomInt(90000);
  return `TRV-${year}-${randomNum}`;
};

function normalizeField(v) {
  return v == null ? '' : String(v).trim().toLowerCase();
}

function computeRequestFingerprint(b) {
  const p = b.pricing || {};
  const canonical = [
    String(b.userId || 'guest-user').trim(),
    normalizeField(b.packageId),
    normalizeField(b.destination),
    normalizeField(b.travelDate),
    String(Number(b.travellersCount) || 0),
    normalizeField(b.roomTierName),
    normalizeField(b.paymentMethod),
    String(Math.round(Number(p.basePrice) || 0)),
    String(Math.round(Number(p.roomCost) || 0)),
    String(Math.round(Number(p.insuranceCost) || 0)),
    String(Math.round(Number(p.discount) || 0)),
    String(Math.round(Number(p.total) || 0)),
  ].join('|');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest();
}

function isMatchingIdempotentBooking(existing, candidate) {
  if (String(existing.userId || 'guest-user').trim() !== String(candidate.userId || 'guest-user').trim()) {
    return false;
  }
  return crypto.timingSafeEqual(computeRequestFingerprint(existing), computeRequestFingerprint(candidate));
}

function resolveOptionalUser(req) {
  if (req.userId) return { ok: true, userId: String(req.userId) };
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return { ok: true, userId: 'guest-user' };
  const token = header.slice(7).trim();
  if (!token) return { ok: false, message: 'Authentication token is missing.' };
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded || !decoded.id) return { ok: false, message: 'Your session could not be verified.' };
    return { ok: true, userId: String(decoded.id) };
  } catch {
    return { ok: false, message: 'Your session is invalid or has expired. Please sign in again.' };
  }
}

function computeAuthoritativePricing(pricing, travellersCount) {
  if (!pricing || typeof pricing !== 'object') {
    return { error: 'pricing details are required.' };
  }
  const basePrice = Math.round(Number(pricing.basePrice));
  const roomCost = Math.round(Number(pricing.roomCost) || 0);
  const insuranceCost = Math.round(Number(pricing.insuranceCost) || 0);
  const discount = Math.round(Number(pricing.discount) || 0);

  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    return { error: 'pricing.basePrice must be greater than zero.' };
  }
  if (roomCost < 0 || insuranceCost < 0 || discount < 0) {
    return { error: 'Pricing components cannot be negative.' };
  }
  if (!ALLOWED_DISCOUNTS.has(discount)) {
    return { error: 'Invalid promotional discount amount.' };
  }

  const baseSubtotal = basePrice * travellersCount;
  const subtotal = baseSubtotal + roomCost + insuranceCost;
  if (discount > subtotal) {
    return { error: 'Discount cannot exceed subtotal.' };
  }
  const taxes = Math.round(subtotal * GST_RATE);
  const serviceFee = SERVICE_FEE;
  const total = Math.max(0, subtotal + taxes + serviceFee - discount);

  return {
    pricing: {
      basePrice,
      travellerCount: travellersCount,
      baseSubtotal,
      roomCost,
      insuranceCost,
      subtotal,
      taxes,
      serviceFee,
      discount,
      total,
    },
  };
}

exports.createBooking = async (req, res) => {
  try {
    const {
      packageId,
      packageName,
      destination,
      duration,
      travelDate,
      travellersCount,
      travellersList,
      roomTierName,
      contact,
      pricing,
      paymentMethod,
      userId,
      clientRequestId,
    } = req.body || {};

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        code: 'DATABASE_UNAVAILABLE',
        message: 'The booking database is not currently connected. Your booking was not persisted.',
      });
    }

    const authOwner = resolveOptionalUser(req);
    if (!authOwner.ok) {
      return res.status(401).json({ success: false, code: 'AUTH_INVALID', message: authOwner.message });
    }

    const idempKey = typeof clientRequestId === 'string' && clientRequestId.trim()
      ? clientRequestId.trim().slice(0, 128)
      : undefined;

    const count = Number(travellersCount);
    if (!destination || !travelDate || !Number.isInteger(count) || count < 1 || count > 50) {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking data: destination, travelDate, and valid travellersCount (1–50) are required.',
      });
    }
    const todayIso = new Date().toISOString().split('T')[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(travelDate)) || String(travelDate) < todayIso) {
      return res.status(400).json({
        success: false,
        message: 'travelDate must be a valid date today or in the future (YYYY-MM-DD).',
      });
    }
    if (!contact || !contact.name || !contact.email || !contact.phone) {
      return res.status(400).json({
        success: false,
        message: 'Lead passenger contact details are required.',
      });
    }

    const method = String(paymentMethod || 'upi').toLowerCase();
    if (!ALLOWED_PAYMENT_METHODS.has(method)) {
      return res.status(400).json({
        success: false,
        message: 'paymentMethod must be one of: upi, card, netbanking.',
      });
    }

    const pricingResult = computeAuthoritativePricing(pricing, count);
    if (pricingResult.error) {
      return res.status(400).json({ success: false, message: pricingResult.error });
    }

    const resolvedUserId = authOwner.userId;

    const bookingData = {
      bookingId: generateBookingId(),
      userId: String(resolvedUserId),
      ...(idempKey ? { clientRequestId: idempKey } : {}),
      packageId: packageId || 'custom-pkg',
      packageName: packageName || 'Custom Travel Package',
      destination: String(destination).trim(),
      duration: duration || '4 Days / 3 Nights',
      travelDate: String(travelDate),
      travellersCount: count,
      travellersList: Array.isArray(travellersList) ? travellersList : [],
      roomTierName: roomTierName || 'Standard Deluxe Room',
      contact: {
        name: String(contact.name).trim(),
        email: String(contact.email).trim(),
        phone: String(contact.phone).trim(),
        specialRequests: String(contact.specialRequests || '').trim(),
      },
      pricing: pricingResult.pricing,
      paymentMethod: method,
      paymentStatus: 'SIMULATED_CONFIRMED',
      status: 'CONFIRMED',
      createdAt: new Date(),
    };

    req._validatedBookingData = bookingData;
    const created = await Booking.create(bookingData);
    return res.status(201).json({
      success: true,
      bookingId: created.bookingId,
      status: created.status,
      booking: created,
    });
  } catch (error) {
    if (error && error.code === 11000) {
      const candidate = req._validatedBookingData;
      const idempKey = candidate?.clientRequestId;
      if (idempKey) {
        const existing = await Booking.findOne({ clientRequestId: idempKey }).catch(() => null);
        if (existing) {
          if (!isMatchingIdempotentBooking(existing, candidate)) {
            return res.status(409).json({
              success: false,
              code: 'IDEMPOTENCY_KEY_CONFLICT',
              message: 'This booking request key has already been used for a different reservation.',
            });
          }
          return res.status(200).json({
            success: true,
            idempotentReplay: true,
            bookingId: existing.bookingId,
            status: existing.status,
            booking: existing,
          });
        }
      }
      return res.status(409).json({
        success: false,
        code: 'IDEMPOTENCY_KEY_CONFLICT',
        message: 'This booking request key has already been used for a different reservation.',
      });
    }
    console.error('[Travelora Booking] createBooking error:', error && (error.name || 'Error'));
    return res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: 'Could not save booking.',
    });
  }
};

exports.getBookingById = async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const booking = await Booking.findOne({ bookingId: id });
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    // Enforce ownership: only the booking owner or an admin may view private booking details.
    if (req.user.role !== 'admin' && String(booking.userId) !== req.userId) {
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this booking.' });
    }
    return res.json({ success: true, data: booking });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not fetch booking.' });
  }
};

exports.getUserBookings = async (req, res) => {
  try {
    const { userId } = req.params;
    if (req.user.role !== 'admin' && String(userId) !== req.userId) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own bookings.' });
    }
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const bookings = await Booking.find({ userId }).sort({ createdAt: -1 });
    return res.json({ success: true, data: bookings });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not fetch user bookings.' });
  }
};