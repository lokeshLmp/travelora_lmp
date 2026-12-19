const express = require('express');
const router = express.Router();
const {
  getDashboardStats,
  getAdminUsers,
  getAdminBookings,
  updateBookingStatus,
  addPackage,
  deletePackage,
} = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/stats', protect, adminOnly, getDashboardStats);
router.get('/users', protect, adminOnly, getAdminUsers);
router.get('/bookings', protect, adminOnly, getAdminBookings);
router.patch('/bookings/:bookingId/status', protect, adminOnly, updateBookingStatus);
router.post('/packages', protect, adminOnly, addPackage);
router.delete('/packages/:id', protect, adminOnly, deletePackage);

module.exports = router;