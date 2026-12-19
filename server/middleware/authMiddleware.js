const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'travelora_super_secret_jwt_key_2026';

const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Not authorized: token missing' });
  }

  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized: token empty' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.demo && decoded.id) {
      req.user = {
        id: decoded.id,
        name: decoded.name || 'Demo User',
        email: decoded.email || '',
        role: decoded.role || 'user',
      };
      return next();
    }

    if (mongoose.connection.readyState === 1 && decoded.id) {
      const dbUser = await User.findById(decoded.id).select('-password');
      if (!dbUser) {
        return res.status(401).json({ success: false, message: 'Not authorized: user not found' });
      }
      req.user = dbUser;
      return next();
    }

    return res.status(401).json({ success: false, message: 'Not authorized: invalid session' });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Not authorized: token invalid or expired' });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Forbidden: Admin access required' });
};

module.exports = { protect, adminOnly, JWT_SECRET };