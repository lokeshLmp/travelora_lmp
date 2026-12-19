const express = require('express');
const router = express.Router();
const { createBooking, getBookingById, getUserBookings } = require('../controllers/bookingController');
const { protect } = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimit');

const bookingLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: 'Too many booking requests. Please wait a moment and try again.',
});

router.post('/', bookingLimiter, createBooking);
router.get('/user/:userId', protect, getUserBookings);
router.get('/:id', protect, getBookingById);

module.exports = router;