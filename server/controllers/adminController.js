const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Package = require('../models/Package');
const User = require('../models/User');
const demoData = require('../data/demoData.json');

const ALLOWED_STATUSES = new Set(['CONFIRMED', 'UPCOMING', 'COMPLETED', 'CANCELLED']);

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
    let totalBookings = 0;
    let confirmedBookings = 0;
    let cancelledBookings = 0;
    let totalUsers = 0;
    let totalPackages = demoData.packages.length;
    let totalRevenue = 0;

    if (liveDb) {
      const [dbBookings, dbUsersCount, dbPackagesCount] = await Promise.all([
        Booking.find({}, { 'pricing.total': 1, status: 1 }).lean(),
        User.countDocuments(),
        Package.countDocuments(),
      ]);
      totalBookings = dbBookings.length;
      for (const b of dbBookings) {
        if (b.status === 'CANCELLED') cancelledBookings += 1;
        else {
          confirmedBookings += 1;
          totalRevenue += Number(b.pricing?.total) || 0;
        }
      }
      totalUsers = dbUsersCount;
      if (dbPackagesCount > 0) totalPackages = dbPackagesCount;
    }

    const bookingServiceStatus = await checkBookingServiceQuick();

    return res.json({
      success: true,
      liveDb,
      bookingServiceStatus,
      stats: {
        totalRevenue,
        totalBookings,
        confirmedBookings,
        cancelledBookings,
        totalUsers,
        totalPackages,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not load dashboard statistics.' });
  }
};

exports.getAdminUsers = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, liveDb: false, users: [], total: 0 });
    }
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const filter = search
      ? {
          $or: [
            { name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
            { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      User.find(filter, { password: 0 }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);

    return res.json({ success: true, liveDb: true, users, total, page, limit });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not load users.' });
  }
};

exports.getAdminBookings = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, liveDb: false, bookings: [], total: 0 });
    }
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim().toUpperCase();
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const filter = {};
    if (status && status !== 'ALL' && ALLOWED_STATUSES.has(status)) {
      filter.status = status;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'i');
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
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not load bookings.' });
  }
};

exports.updateBookingStatus = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const status = String(req.body?.status || '').trim().toUpperCase();
    if (!ALLOWED_STATUSES.has(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Allowed: CONFIRMED, UPCOMING, COMPLETED, CANCELLED.' });
    }
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'Database unavailable.' });
    }
    const updated = await Booking.findOneAndUpdate({ bookingId }, { status }, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    return res.json({ success: true, booking: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not update booking status.' });
  }
};

exports.addPackage = async (req, res) => {
  try {
    const pkgData = req.body || {};
    if (!pkgData.title || !pkgData.destination || !pkgData.price || Number(pkgData.price) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid title, destination, and positive price are required.' });
    }
    if (mongoose.connection.readyState === 1) {
      const created = await Package.findOneAndUpdate(
        { id: pkgData.id || `pkg-${Date.now()}` },
        { ...pkgData, price: Number(pkgData.price) },
        { upsert: true, new: true }
      );
      return res.status(201).json({ success: true, data: created });
    }
    return res.status(201).json({ success: true, demoMode: true, data: pkgData });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not save package.' });
  }
};

exports.deletePackage = async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      await Package.findOneAndDelete({ id });
    }
    return res.json({ success: true, message: 'Package deleted successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not delete package.' });
  }
};