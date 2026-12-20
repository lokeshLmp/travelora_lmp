const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { JWT_SECRET } = require('../middleware/authMiddleware');

const generateToken = (payload) => jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });

exports.register = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!name || String(name).trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !password || String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Name, valid email, and password (minimum 6 characters) are required.',
      });
    }

    if (mongoose.connection.readyState === 1) {
      const userExists = await User.findOne({ email: cleanEmail });
      if (userExists) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists. Please sign in instead.' });
      }
      const user = await User.create({
        name: String(name).trim(),
        email: cleanEmail,
        phone: String(phone || '').trim(),
        password: String(password),
        role: 'user', // Never allow client to self-assign admin role
      });
      return res.status(201).json({
        success: true,
        user: { id: String(user._id), name: user.name, email: user.email, phone: user.phone, role: user.role },
        token: generateToken({ id: String(user._id), role: user.role }),
      });
    }

    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        message: 'Registration is temporarily unavailable because the database is disconnected. Please try again shortly.',
      });
    }

    const demoUser = {
      id: `usr-${Date.now()}`,
      name: String(name).trim(),
      email: cleanEmail,
      phone: String(phone || '').trim(),
      role: 'user',
      isDemo: true,
    };
    return res.status(201).json({
      success: true,
      demoMode: true,
      user: demoUser,
      token: generateToken({ ...demoUser, demo: true }),
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists. Please sign in instead.' });
    }
    return res.status(500).json({ success: false, message: 'Registration failed.' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password.' });
    }

    // 1. Real MongoDB user takes priority
    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({ email: cleanEmail });
      if (user && (await user.matchPassword(String(password)))) {
        return res.json({
          success: true,
          user: { id: String(user._id), name: user.name, email: user.email, phone: user.phone, role: user.role },
          token: generateToken({ id: String(user._id), role: user.role }),
        });
      }
    }

    // 2. Documented academic demo accounts (issued cryptographically signed JWTs)
    if (cleanEmail === 'admin@travelora.com' && password === 'admin123') {
      const adminUser = {
        id: 'usr-admin',
        name: 'Travelora Admin',
        email: cleanEmail,
        role: 'admin',
        phone: '+91 98765 43210',
        isDemo: true,
      };
      return res.json({
        success: true,
        demoMode: true,
        user: adminUser,
        token: generateToken({ ...adminUser, demo: true }),
      });
    }
    if (cleanEmail === 'user@travelora.com' && password === 'travelora123') {
      const demoUser = {
        id: 'usr-demo-traveler',
        name: 'Aarav Sharma',
        email: cleanEmail,
        role: 'user',
        phone: '+91 98765 01234',
        isDemo: true,
      };
      return res.json({
        success: true,
        demoMode: true,
        user: demoUser,
        token: generateToken({ ...demoUser, demo: true }),
      });
    }

    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Login failed.' });
  }
};

exports.getMe = async (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.userId,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone || '',
      role: req.user.role || 'user',
      isDemo: Boolean(req.user.isDemo),
      preferences: req.user.preferences || undefined,
    },
  });
};

exports.updateProfile = async (req, res) => {
  try {
    const { name, phone, preferences } = req.body || {};
    const updates = {};
    if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim();
    if (typeof phone === 'string') updates.phone = phone.trim();
    if (preferences && typeof preferences === 'object') updates.preferences = preferences;

    if (mongoose.connection.readyState === 1 && req.user && req.user._id) {
      const updated = await User.findByIdAndUpdate(req.user._id, updates, { new: true }).select('-password');
      if (updated) {
        return res.json({
          success: true,
          user: {
            id: String(updated._id),
            name: updated.name,
            email: updated.email,
            phone: updated.phone,
            role: updated.role,
          },
        });
      }
    }

    return res.json({
      success: true,
      localOnly: true,
      user: {
        id: req.userId,
        name: updates.name || req.user.name,
        email: req.user.email,
        phone: updates.phone !== undefined ? updates.phone : req.user.phone,
        role: req.user.role,
        isDemo: Boolean(req.user.isDemo),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Could not update profile.' });
  }
};