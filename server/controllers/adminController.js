const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Package = require('../models/Package');
const User = require('../models/User');
const demoData = require('../data/demoData.json');

const ALLOWED_STATUSES = new Set(['CONFIRMED', 'UPCOMING', 'COMPLETED', 'CANCELLED']);
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function sanitizeStringArray(val, maxItems = 30, maxLen = 200) {
  if (!Array.isArray(val)) return undefined;
  return val
    .filter((v) => typeof v === 'string' && v.trim())
    .slice(0, maxItems)
    .map((v) => v.trim().slice(0, maxLen));
}

function sanitizePackagePayload(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const title = typeof src.title === 'string' ? src.title.trim().slice(0, 150) : '';
  const destination = typeof src.destination === 'string' ? src.destination.trim().slice(0, 100) : '';
  const price = Number(src.price);
  if (title.length < 3 || !destination || !Number.isFinite(price) || price <= 0) {
    return { error: 'Valid title (min 3 chars), destination, and positive price are required.' };
  }

  const pkg = {
    id: typeof src.id === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(src.id.trim())
      ? src.id.trim()
      : `pkg-${Date.now()}`,
    title,
    destination,
    duration: typeof src.duration === 'string' && src.duration.trim() ? src.duration.trim().slice(0, 80) : '4 Days / 3 Nights',
    price: Math.round(price),
    category: typeof src.category === 'string' && src.category.trim() ? src.category.trim().slice(0, 60) : 'Holiday',
    image: typeof src.image === 'string' && /^https?:\/\//i.test(src.image.trim())
      ? src.image.trim().slice(0, 500)
      : 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80',
  };

  if (typeof src.subtitle === 'string') pkg.subtitle = src.subtitle.trim().slice(0, 200);
  if (typeof src.country === 'string' && src.country.trim()) pkg.country = src.country.trim().slice(0, 80);
  if (typeof src.travelType === 'string' && src.travelType.trim()) pkg.travelType = src.travelType.trim().slice(0, 80);
  if (typeof src.accommodation === 'string' && src.accommodation.trim()) pkg.accommodation = src.accommodation.trim().slice(0, 120);
  if (typeof src.meals === 'string' && src.meals.trim()) pkg.meals = src.meals.trim().slice(0, 120);
  if (typeof src.transport === 'string' && src.transport.trim()) pkg.transport = src.transport.trim().slice(0, 120);

  if (src.rating !== undefined) {
    const r = Number(src.rating);
    if (Number.isFinite(r) && r >= 0 && r <= 5) pkg.rating = r;
  }
  if (src.reviewCount !== undefined) {
    const rc = Number(src.reviewCount);
    if (Number.isFinite(rc) && rc >= 0) pkg.reviewCount = Math.round(rc);
  }

  for (const key of ['includes', 'inclusions', 'exclusions']) {
    const arr = sanitizeStringArray(src[key]);
    if (arr) pkg[key] = arr;
  }

  if (Array.isArray(src.itinerary)) {
    pkg.itinerary = src.itinerary.slice(0, 30).map((item, idx) => ({
      day: Number.isFinite(Number(item?.day)) ? Math.round(Number(item.day)) : idx + 1,
      title: typeof item?.title === 'string' ? item.title.trim().slice(0, 120) : '',
      description: typeof item?.description === 'string' ? item.description.trim().slice(0, 600) : '',
      activities: sanitizeStringArray(item?.activities, 15, 120) || [],
    }));
  }

  return { pkg };
}

async function checkBookingServiceQuick() {
  const base = (process.env.JAVA_BOOKING_SERVICE_URL || '').replace(/\/+$/, '');
  if (!base) return 'NOT_CONFIGURED';
  try {
    const r = await fetch(`${base}/api/java/health`, { signal: AbortSignal.timeout(4000) });
    return r.ok ? 'UP' : 'DOWN';
  } catch {
    return 'DOWN';
  }
}

exports.getDashboardStats = async (req, res) => {
  try {
    const liveDb = mongoose.connection.readyState === 1;
    if (!liveDb) {
      return res.status(503).json({ success: false, liveDb: false, message: 'Database unavailable.' });
    }

    const [bookingAgg, dbUsersCount, dbPackagesCount] = await Promise.all([
      Booking.aggregate([
        {
          $group: {
            _id: null,
            totalBookings: { $sum: 1 },
            cancelledBookings: {
              $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] },
            },
            confirmedBookings: {
              $sum: { $cond: [{ $ne: ['$status', 'CANCELLED'] }, 1, 0] },
            },
            totalRevenue: {
              $sum: {
                $cond: [
                  { $ne: ['$status', 'CANCELLED'] },
                  { $ifNull: ['$pricing.total', 0] },
                  0,
                ],
              },
            },
          },
        },
      ]),
      User.countDocuments(),
      Package.countDocuments(),
    ]);

    const agg = bookingAgg[0] || {};
    const bookingServiceStatus = await checkBookingServiceQuick();

    return res.json({
      success: true,
      liveDb: true,
      bookingServiceStatus,
      stats: {
        totalRevenue: Number(agg.totalRevenue) || 0,
        totalBookings: Number(agg.totalBookings) || 0,
        confirmedBookings: Number(agg.confirmedBookings) || 0,
        cancelledBookings: Number(agg.cancelledBookings) || 0,
        totalUsers: dbUsersCount,
        totalPackages: dbPackagesCount > 0 ? dbPackagesCount : demoData.packages.length,
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load dashboard statistics.' });
  }
};

exports.getAdminUsers = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, liveDb: false, message: 'Database unavailable.' });
    }
    const search = String(req.query.search || '').trim().slice(0, 100);
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const filter = search
      ? {
          $or: [
            { name: new RegExp(escapeRegex(search), 'i') },
            { email: new RegExp(escapeRegex(search), 'i') },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      User.find(filter, { password: 0, __v: 0 }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);

    return res.json({ success: true, liveDb: true, users, total, page, limit });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load users.' });
  }
};

exports.getAdminBookings = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, liveDb: false, message: 'Database unavailable.' });
    }
    const search = String(req.query.search || '').trim().slice(0, 100);
    const status = String(req.query.status || '').trim().toUpperCase();
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const filter = {};
    if (status && status !== 'ALL' && ALLOWED_STATUSES.has(status)) {
      filter.status = status;
    }
    if (search) {
      const re = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { bookingId: re },
        { destination: re },
        { packageName: re },
        { 'contact.name': re },
        { 'contact.email': re },
      ];
    }

    const [bookings, total] = await Promise.all([
      Booking.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Booking.countDocuments(filter),
    ]);

    return res.json({ success: true, liveDb: true, bookings, total, page, limit });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load bookings.' });
  }
};

exports.updateBookingStatus = async (req, res) => {
  try {
    const bookingId = String(req.params.bookingId || '').trim();
    if (!bookingId || bookingId.length > 64) {
      return res.status(400).json({ success: false, message: 'Invalid bookingId.' });
    }
    const status = String(req.body?.status || '').trim().toUpperCase();
    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Allowed: CONFIRMED, UPCOMING, COMPLETED, CANCELLED.' });
    }
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const updated = await Booking.findOneAndUpdate(
      { bookingId },
      { $set: { status } },
      { new: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    return res.json({ success: true, booking: updated });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not update booking status.' });
  }
};

exports.addPackage = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const { pkg, error } = sanitizePackagePayload(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    const created = await Package.findOneAndUpdate(
      { id: pkg.id },
      { $set: pkg },
      { upsert: true, new: true, runValidators: true }
    );
    return res.status(201).json({ success: true, data: created });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not save package.' });
  }
};

exports.deletePackage = async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 80) {
      return res.status(400).json({ success: false, message: 'Invalid package ID.' });
    }
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const deleted = await Package.findOneAndDelete({ id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Package not found.' });
    }
    return res.json({ success: true, message: 'Package deleted successfully' });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not delete package.' });
  }
};
