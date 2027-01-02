const express = require('express');
const router = express.Router();
const { getReviews, createReview } = require('../controllers/reviewController');
const { createRateLimiter } = require('../middleware/rateLimit');

const reviewLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many review submissions. Please wait a few minutes and try again.',
});

router.get('/', getReviews);
router.post('/', reviewLimiter, createReview);

module.exports = router;
