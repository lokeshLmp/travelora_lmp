const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { JWT_SECRET, isDemoAuthEnabled } = require('../middleware/authMiddleware');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const generateToken = (payload) =>
  jwt.sign(payload, JWT_SECRET, { algorithm: 'HS256', expiresIn: '30d' });

function safeStringEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Opt-in non-production traveler demo account (credentials must come from env vars, never source code).
// Demo administrator authentication does NOT exist in any environment.
function matchNonProductionDemoTraveler(cleanEmail, password) {
  if (!isDemoAuthEnabled()) return null;
  const demoEmail = (process.env.DEMO_USER_EMAIL || '').trim().toLowerCase();
  const demoPassword = process.env.DEMO_USER_PASSWORD || '';
  if (!demoEmail || !demoPassword) return null;
  if (safeStringEqual(cleanEmail, demoEmail) && safeStringEqual(String(password), demoPassword)) {
    return {
      id: 'usr-demo-traveler',
      name: 'Demo Traveler',
      email: demoEmail,
      role: 'user',
      phone: '',
      isDemo: true,
    };
  }
  return null;
}

exports.register = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (
      !name ||
      String(name).trim().length < 2 ||
      !EMAIL_RE.test(cleanEmail) ||
      !password ||
      String(password).length < 6
    ) {
      return res.status(400).json({
        success: false,
        message: 'Name, valid email, and password (minimum 6 characters) are required.',
      });
    }

    if (mongoose.connection.readyState === 1) {
      const userExists = await User.findOne({ email: cleanEmail }).select('_id');
      if (userExists) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email already exists. Please sign in instead.',
        });
      }
      const user = await User.create({
        name: String(name).trim(),
        email: cleanEmail,
        phone: String(phone || '').trim(),
        password: String(password),
        role: 'user', // Never allow client to self-assign admin role
        active: true,
      });
      return res.status(201).json({
        success: true,
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        },
        token: generateToken({ id: String(user._id), role: user.role }),
      });
    }

    if (!isDemoAuthEnabled()) {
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
      token: generateToken({
        id: demoUser.id,
        name: demoUser.name,
        email: demoUser.email,
        phone: demoUser.phone,
        role: 'user',
        demo: true,
      }),
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists. Please sign in instead.',
      });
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

    // 1. Authoritative MongoDB authentication
    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({ email: cleanEmail });
      if (user && user.active !== false && (await user.matchPassword(String(password)))) {
        return res.json({
          success: true,
          user: {
            id: String(user._id),
            name: user.name,
            email: user.email,
            phone: user.phone,
            role: user.role,
          },
          token: generateToken({ id: String(user._id), role: user.role }),
        });
      }

      // Optional non-production traveler demo login only when explicitly configured via env vars.
      // Never falls through to any hardcoded password or admin demo account.
      const demoTraveler = !user ? matchNonProductionDemoTraveler(cleanEmail, password) : null;
      if (demoTraveler) {
        return res.json({
          success: true,
          demoMode: true,
          user: demoTraveler,
          token: generateToken({ ...demoTraveler, role: 'user', demo: true }),
        });
      }

      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    // 2. Database disconnected: production ALWAYS fails closed with 503.
    const demoTraveler = matchNonProductionDemoTraveler(cleanEmail, password);
    if (demoTraveler) {
      return res.json({
        success: true,
        demoMode: true,
        user: demoTraveler,
        token: generateToken({ ...demoTraveler, role: 'user', demo: true }),
      });
    }

    return res.status(503).json({
      success: false,
      message: 'Authentication is temporarily unavailable because the database is disconnected. Please try again shortly.',
    });
  } catch {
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
    if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim().slice(0, 120);
    if (typeof phone === 'string') updates.phone = phone.trim().slice(0, 40);
    if (preferences && typeof preferences === 'object' && !Array.isArray(preferences)) {
      if (typeof preferences.budget === 'string') updates['preferences.budget'] = preferences.budget.trim().slice(0, 80);
      if (typeof preferences.destinationType === 'string') updates['preferences.destinationType'] = preferences.destinationType.trim().slice(0, 80);
      if (typeof preferences.travelStyle === 'string') updates['preferences.travelStyle'] = preferences.travelStyle.trim().slice(0, 80);
    }

    if (req.user && req.user._id) {
      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ success: false, message: 'Profile updates are temporarily unavailable.' });
      }
      const updated = await User.findByIdAndUpdate(
        req.user._id,
        { $set: updates },
        { new: true, runValidators: true }
      ).select('-password');
      if (!updated || updated.active === false) {
        return res.status(401).json({ success: false, message: 'Account no longer exists or is inactive.' });
      }
      return res.json({
        success: true,
        user: {
          id: String(updated._id),
          name: updated.name,
          email: updated.email,
          phone: updated.phone,
          role: updated.role,
          preferences: updated.preferences,
        },
      });
    }

    if (!isDemoAuthEnabled()) {
      return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
    }

    return res.json({
      success: true,
      localOnly: true,
      user: {
        id: req.userId,
        name: updates.name || req.user.name,
        email: req.user.email,
        phone: updates.phone !== undefined ? updates.phone : req.user.phone,
        role: 'user',
        isDemo: true,
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not update profile.' });
  }
};
