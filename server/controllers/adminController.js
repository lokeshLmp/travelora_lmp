const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Package = require('../models/Package');
const User = require('../models/User');
const demoData = require('../data/demoData.json');

exports.getDashboardStats = async (req, res) => {
  try {
    const liveDb = mongoose.connection.readyState === 1;
    let totalBookings = 0;
    let totalUsers = 0;
    let totalPackages = demoData.packages.length;
    let totalRevenue = 0;

    if (liveDb) {
      const [dbBookings, dbUsersCount, dbPackagesCount] = await Promise.all([
        Booking.find({}, { 'pricing.total': 1 }).lean(),
        User.countDocuments(),
        Package.countDocuments(),
      ]);
      totalBookings = dbBookings.length;
      totalRevenue = dbBookings.reduce((sum, b) => sum + (Number(b.pricing?.total) || 0), 0);
      totalUsers = dbUsersCount;
      if (dbPackagesCount > 0) totalPackages = dbPackagesCount;
    }

    return res.json({
      success: true,
      liveDb,
      stats: { totalRevenue, totalBookings, totalUsers, totalPackages },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not load dashboard statistics.' });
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