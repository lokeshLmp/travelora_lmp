const mongoose = require('mongoose');
const Review = require('../models/Review');
const demoData = require('../data/demoData.json');

exports.getReviews = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const reviews = await Review.find().sort({ createdAt: -1 }).limit(100).lean();
      if (reviews && reviews.length > 0) {
        return res.json({ success: true, data: reviews });
      }
    }
    return res.json({ success: true, data: demoData.reviews });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load reviews.' });
  }
};

exports.createReview = async (req, res) => {
  try {
    const { name, rating, destination, comment } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 100) : '';
    const cleanDest = typeof destination === 'string' && destination.trim() ? destination.trim().slice(0, 100) : 'General Trip';
    const cleanComment = typeof comment === 'string' ? comment.trim().slice(0, 1000) : '';
    const numericRating = Number(rating);

    if (cleanName.length < 2 || cleanComment.length < 5 || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Name (min 2 chars), rating (1–5), and review comment (min 5 chars) are required.',
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Review submission is temporarily unavailable.',
      });
    }

    const reviewData = {
      name: cleanName,
      rating: Math.round(numericRating),
      destination: cleanDest,
      comment: cleanComment,
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    };

    const created = await Review.create(reviewData);
    return res.status(201).json({ success: true, data: created });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not submit review.' });
  }
};
