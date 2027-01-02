const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

const DEV_FALLBACK_SECRET = 'travelora_local_dev_only_jwt_secret';
const PLACEHOLDER_SECRETS = new Set([
  DEV_FALLBACK_SECRET,
  'replace_with_a_long_random_secret',
  'replace_with_a_long_random_secret_min_32_chars',
  'replace_with_a_long_random_internal_secret',
  'your_jwt_secret',
  'your-jwt-secret',
  'your_secret_here',
  'changeme',
  'change_me',
  'secret',
  'test_secret',
]);
const PLACEHOLDER_PREFIXES = ['replace_with_', 'replace-with-', 'changeme', 'change_me'];
const MIN_PROD_JWT_SECRET_LENGTH = 32;
const ALLOWED_ROLES = new Set(['user', 'admin']);
const ALLOWED_JWT_ALGORITHMS = ['HS256'];

function isWeakOrPlaceholderSecret(value, minLength = MIN_PROD_JWT_SECRET_LENGTH) {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length < minLength) return true;
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_SECRETS.has(lower)) return true;
  return PLACEHOLDER_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

const configuredSecret = (process.env.JWT_SECRET || '').trim();
const isProduction = () => process.env.NODE_ENV === 'production';

// Strict opt-in non-production demo mode. Always false when NODE_ENV=production.
const isDemoAuthEnabled = () => !isProduction() && process.env.ALLOW_DEMO_AUTH === 'true';

if (isProduction() && isWeakOrPlaceholderSecret(configuredSecret, MIN_PROD_JWT_SECRET_LENGTH)) {
  throw new Error(
    '[Travelora Security] FATAL: JWT_SECRET must be set to a strong secret (minimum 32 characters) when NODE_ENV=production.'
  );
}

// Local development / test fallback only (never reachable in production).
const JWT_SECRET = configuredSecret || DEV_FALLBACK_SECRET;

function extractBearerToken(req) {
  const header = (req && req.headers && req.headers.authorization) || '';
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return { provided: false, token: null };
  }
  const token = header.slice(7).trim();
  return { provided: true, token: token || null };
}

/**
 * Cryptographically verifies a JWT (HS256 only, expiration required, valid id & role claims)
 * and resolves the authoritative user record from MongoDB.
 *
 * - Demo tokens (decoded.demo truthy) are ALWAYS rejected in production and whenever
 *   ALLOW_DEMO_AUTH !== 'true'. Even in opt-in dev/test mode, demo tokens can never carry 'admin'.
 * - Non-demo tokens ALWAYS require a live MongoDB user with active !== false, and the
 *   authoritative role is always read from MongoDB (never trusted from the JWT payload).
 */
async function verifyAndLoadUser(token) {
  if (typeof token !== 'string' || !token.trim()) {
    return { ok: false, error: 'MISSING', message: 'Authentication required. Please sign in.' };
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET, { algorithms: ALLOWED_JWT_ALGORITHMS });
  } catch (err) {
    const expired = err && err.name === 'TokenExpiredError';
    return {
      ok: false,
      error: expired ? 'EXPIRED' : 'INVALID',
      message: expired
        ? 'Your session has expired. Please sign in again.'
        : 'Invalid authentication token.',
    };
  }

  if (!decoded || typeof decoded !== 'object') {
    return { ok: false, error: 'INVALID', message: 'Invalid authentication token.' };
  }

  if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
    return { ok: false, error: 'INVALID', message: 'Invalid authentication token.' };
  }

  if (typeof decoded.id !== 'string' || !decoded.id.trim()) {
    return { ok: false, error: 'INVALID', message: 'Invalid authentication token.' };
  }

  if (typeof decoded.role !== 'string' || !ALLOWED_ROLES.has(decoded.role)) {
    return { ok: false, error: 'INVALID', message: 'Invalid authentication token.' };
  }

  // Reject demo JWTs unconditionally in production and whenever demo auth is disabled.
  if (decoded.demo) {
    if (!isDemoAuthEnabled() || decoded.role === 'admin') {
      return { ok: false, error: 'DEMO_FORBIDDEN', message: 'Invalid authentication token.' };
    }
    const demoUser = {
      id: String(decoded.id).trim(),
      name: typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : 'Demo User',
      email: typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '',
      phone: typeof decoded.phone === 'string' ? decoded.phone.trim() : '',
      role: 'user', // Demo tokens can never hold administrator privileges.
      active: true,
      isDemo: true,
    };
    return { ok: true, user: demoUser, userId: demoUser.id };
  }

  if (mongoose.connection.readyState !== 1) {
    return {
      ok: false,
      error: 'DB_UNAVAILABLE',
      status: 503,
      message: 'Authentication service is temporarily unavailable. Please try again shortly.',
    };
  }

  if (!mongoose.Types.ObjectId.isValid(decoded.id)) {
    return { ok: false, error: 'INVALID', message: 'Invalid authentication token.' };
  }

  const dbUser = await User.findById(decoded.id).select('-password');
  if (!dbUser || dbUser.active === false) {
    return {
      ok: false,
      error: 'ACCOUNT_INVALID',
      message: 'Account no longer exists or is inactive. Please sign in again.',
    };
  }

  if (!ALLOWED_ROLES.has(dbUser.role)) {
    return {
      ok: false,
      error: 'INVALID',
      message: 'Session could not be verified. Please sign in again.',
    };
  }

  return { ok: true, user: dbUser, userId: String(dbUser._id) };
}

/**
 * Resolves optional Bearer authentication (for endpoints that allow guest checkout
 * while strictly validating any Authorization header that IS supplied).
 */
async function resolveRequestAuth(req) {
  const { provided, token } = extractBearerToken(req);
  if (!provided) {
    return { provided: false, ok: true, user: null, userId: null, error: null, status: 200 };
  }
  if (!token) {
    return {
      provided: true,
      ok: false,
      user: null,
      userId: null,
      error: 'MISSING',
      status: 401,
      message: 'Authentication token is missing.',
    };
  }
  const result = await verifyAndLoadUser(token);
  if (!result.ok) {
    return {
      provided: true,
      ok: false,
      user: null,
      userId: null,
      error: result.error,
      status: result.status || 401,
      message: result.message,
    };
  }
  return {
    provided: true,
    ok: true,
    user: result.user,
    userId: result.userId,
    error: null,
    status: 200,
  };
}

const protect = async (req, res, next) => {
  const { provided, token } = extractBearerToken(req);
  if (!provided || !token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }

  try {
    const result = await verifyAndLoadUser(token);
    if (!result.ok) {
      return res.status(result.status || 401).json({ success: false, message: result.message });
    }
    req.user = result.user;
    req.userId = result.userId;
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid authentication token.' });
  }
};

// Centralized check ensuring administrator privileges come only from a live, active MongoDB user.
function isLiveDbAdmin(user) {
  return Boolean(
    user &&
    typeof user === 'object' &&
    user._id &&
    user.isDemo !== true &&
    user.active !== false &&
    user.role === 'admin'
  );
}

// Administrator authorization strictly requires a live, active, database-backed admin account.
const adminOnly = (req, res, next) => {
  if (isLiveDbAdmin(req.user)) {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Forbidden: Administrator access required.' });
};

module.exports = {
  protect,
  adminOnly,
  isLiveDbAdmin,
  isWeakOrPlaceholderSecret,
  verifyAndLoadUser,
  resolveRequestAuth,
  isDemoAuthEnabled,
  JWT_SECRET,
  ALLOWED_ROLES,
  ALLOWED_JWT_ALGORITHMS,
  MIN_PROD_JWT_SECRET_LENGTH,
};
