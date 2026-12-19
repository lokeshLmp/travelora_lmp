const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

const configuredSecret = (process.env.JWT_SECRET || '').trim();
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !configuredSecret) {
  throw new Error(
    '[Travelora Security] FATAL: JWT_SECRET environment variable must be set when NODE_ENV=production.'
  );
}

// Local development / test fallback only (never reachable in production).
const JWT_SECRET = configuredSecret || 'travelora_local_dev_only_jwt_secret';

const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }

  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.demo && decoded.id) {
      req.user = {
        id: String(decoded.id),
        name: decoded.name || 'Demo User',
        email: decoded.email || '',
        phone: decoded.phone || '',
        role: decoded.role || 'user',
        isDemo: true,
      };
      req.userId = String(decoded.id);
      return next();
    }

    if (mongoose.connection.readyState === 1 && decoded.id) {
      const dbUser = await User.findById(decoded.id).select('-password');
      if (!dbUser) {
        return res.status(401).json({ success: false, message: 'Account no longer exists. Please sign in again.' });
      }
      req.user = dbUser;
      req.userId = String(dbUser._id);
      return next();
    }

    return res.status(401).json({ success: false, message: 'Session could not be verified. Please sign in again.' });
  } catch (err) {
    const expired = err && err.name === 'TokenExpiredError';
    return res.status(401).json({
      success: false,
      message: expired ? 'Your session has expired. Please sign in again.' : 'Invalid authentication token.',
    });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Forbidden: Administrator access required.' });
};

module.exports = { protect, adminOnly, JWT_SECRET };