const mongoose = require('mongoose');
const Review = require('../models/Review');
const demoData = require('../data/demoData.json');

const NAME_MIN = 2;
const NAME_MAX = 100;
const DEST_MIN = 2;
const DEST_MAX = 100;
const COMMENT_MIN = 5;
const COMMENT_MAX = 1000;

function parseStrictRating(raw) {
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw >= 1 && raw <= 5 ? raw : null;
  }
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    const n = Number(raw.trim());
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  }
  return null;
}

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
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'Invalid review payload.' });
    }

    const { name, rating, destination, comment } = req.body;

    if (typeof name !== 'string' || typeof comment !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Name and review comment must be text values.',
      });
    }

    const cleanName = name.trim();
    const cleanComment = comment.trim();
    if (cleanName.length < NAME_MIN || cleanName.length > NAME_MAX) {
      return res.status(400).json({
        success: false,
        message: `Name must be between ${NAME_MIN} and ${NAME_MAX} characters.`,
      });
    }
    if (cleanComment.length < COMMENT_MIN || cleanComment.length > COMMENT_MAX) {
      return res.status(400).json({
        success: false,
        message: `Comment must be between ${COMMENT_MIN} and ${COMMENT_MAX} characters.`,
      });
    }

    let cleanDest = 'General Trip';
    if (destination !== undefined) {
      if (typeof destination !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Destination must be a text value.',
        });
      }
      const trimmedDest = destination.trim();
      if (trimmedDest.length > 0) {
        if (trimmedDest.length < DEST_MIN || trimmedDest.length > DEST_MAX) {
          return res.status(400).json({
            success: false,
            message: `Destination must be between ${DEST_MIN} and ${DEST_MAX} characters.`,
          });
        }
        cleanDest = trimmedDest;
      }
    }

    const parsedRating = parseStrictRating(rating);
    if (parsedRating === null) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be an integer between 1 and 5.',
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Review submission is temporarily unavailable.',
      });
    }

    // Explicitly allowlisted fields only — unexpected properties are never persisted.
    const reviewData = {
      name: cleanName,
      rating: parsedRating,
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
