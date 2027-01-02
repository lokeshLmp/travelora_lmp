// Gateway proxy from Node.js API to the authoritative Java Spring Boot booking engine.
//
//   Browser  ->  Node  /api/java/...   ->  Java  /api/java/...
//
// Preserves JWT verification, RBAC, booking ownership, rate limiting, and idempotency.
// Forwards PII-free timing headers (Server-Timing, X-Booking-Engine, X-Idempotent-Replay)
// and exposes /bookings/status/:clientRequestId for safe timeout recovery.
const express = require('express');
const { protect, resolveRequestAuth, isLiveDbAdmin, isWeakOrPlaceholderSecret } = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const BOOKING_TIMEOUT_MS = Number(process.env.JAVA_BOOKING_TIMEOUT_MS) || 90000;
const STATUS_TIMEOUT_MS = Number(process.env.JAVA_STATUS_TIMEOUT_MS) || 12000;
const HEALTH_TIMEOUT_MS = Number(process.env.JAVA_HEALTH_TIMEOUT_MS) || 8000;

const bookingLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: 'Too many booking attempts. Please wait a moment and try again.',
});

const statusLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: 'Too many status checks. Please wait a moment and try again.',
});

const javaBaseUrl = () =>
  (process.env.JAVA_BOOKING_SERVICE_URL || 'http://localhost:8081').replace(/\/+$/, '');

const INTERNAL_KEY_HEADER = 'X-Internal-Gateway-Key';
const REQUEST_ID_SAFE_RE = /^[A-Za-z0-9_-]{1,128}$/;
const MIN_GATEWAY_SECRET_LENGTH = 32;

const startupGatewaySecret = (process.env.INTERNAL_GATEWAY_SECRET || '').trim();
if (process.env.NODE_ENV === 'production' && isWeakOrPlaceholderSecret(startupGatewaySecret, MIN_GATEWAY_SECRET_LENGTH)) {
  throw new Error(
    '[Travelora Security] FATAL: INTERNAL_GATEWAY_SECRET must be set to a strong secret (minimum 32 characters) when NODE_ENV=production.'
  );
}

function gatewayHeaders(extra = {}) {
  const secret = (process.env.INTERNAL_GATEWAY_SECRET || '').trim();
  return secret ? { ...extra, [INTERNAL_KEY_HEADER]: secret } : { ...extra };
}

function copyTimingHeaders(upstream, res, elapsedMs) {
  res.set('X-Booking-Upstream-Ms', String(elapsedMs));
  for (const h of ['server-timing', 'x-booking-engine', 'x-idempotent-replay']) {
    const val = upstream.headers.get(h);
    if (val) res.set(h, val);
  }
}

async function tryReadJwtUser(req) {
  const auth = await resolveRequestAuth(req);
  if (!auth.provided) return { provided: false, user: null, error: null, status: 200 };
  if (!auth.ok) {
    return {
      provided: true,
      user: null,
      error: auth.error,
      status: auth.status || 401,
      message: auth.message,
    };
  }
  return {
    provided: true,
    user: {
      id: auth.userId,
      _id: auth.user._id,
      role: auth.user.role,
      active: auth.user.active,
      isDemo: Boolean(auth.user.isDemo),
    },
    error: null,
    status: 200,
  };
}

async function forward(res, javaPath, options = {}, timeoutMs = BOOKING_TIMEOUT_MS) {
  const startedAt = Date.now();
  try {
    const upstream = await fetch(`${javaBaseUrl()}${javaPath}`, {
      ...options,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await upstream.text();
    const elapsedMs = Date.now() - startedAt;
    console.log(`[Java Proxy] ${options.method || 'GET'} ${javaPath} -> ${upstream.status} (${elapsedMs}ms)`);
    copyTimingHeaders(upstream, res, elapsedMs);
    res.status(upstream.status);
    res.type(upstream.headers.get('content-type') || 'application/json');
    return res.send(body);
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error(
      `[Java Proxy] ${options.method || 'GET'} ${javaPath} failed (${elapsedMs}ms):`,
      err && ((err.cause && err.cause.code) || err.code || err.name)
    );
    return res.status(timedOut ? 504 : 502).json({
      success: false,
      code: timedOut ? 'JAVA_TIMEOUT' : 'JAVA_UNREACHABLE',
      message: timedOut
        ? "Your booking is taking a little longer than expected. We're checking its status — please don't submit another booking."
        : "We couldn't complete your reservation right now. No booking was confirmed. Please try again shortly.",
    });
  }
}

// Create booking (guest checkout allowed; if a Bearer JWT is sent, it MUST be valid and pins userId).
router.post('/bookings', bookingLimiter, async (req, res) => {
  const payload = { ...(req.body || {}) };
  const auth = await tryReadJwtUser(req);
  if (auth.provided) {
    if (!auth.user) {
      return res.status(auth.status || 401).json({
        success: false,
        code: auth.status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_INVALID',
        message: auth.error === 'EXPIRED'
          ? 'Your session has expired. Please sign in again before confirming your booking.'
          : (auth.message || 'Your session could not be verified. Please sign in again before confirming your booking.'),
      });
    }
    payload.userId = auth.user.id;
  } else {
    payload.userId = 'guest-user';
  }

  const idemHeader = req.headers['idempotency-key'];
  if (!payload.clientRequestId && typeof idemHeader === 'string' && idemHeader.trim()) {
    payload.clientRequestId = idemHeader.trim().slice(0, 128);
  }

  return forward(res, '/api/java/bookings', {
    method: 'POST',
    headers: gatewayHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  }, BOOKING_TIMEOUT_MS);
});

// Safe timeout/interruption recovery endpoint (declared BEFORE /bookings/:bookingId).
router.get('/bookings/status/:clientRequestId', statusLimiter, async (req, res) => {
  const rawKey = String(req.params.clientRequestId || '').trim();
  if (!REQUEST_ID_SAFE_RE.test(rawKey)) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_REQUEST_ID',
      message: 'Please provide a valid booking reference key.',
    });
  }

  const auth = await tryReadJwtUser(req);
  if (auth.provided && !auth.user) {
    return res.status(auth.status || 401).json({
      success: false,
      code: auth.status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_INVALID',
      message: auth.message || 'Your session has expired. Please sign in again to check your booking status.',
    });
  }

  // Unauthenticated guest recovery requires strong key entropy (e.g. UUID) to avoid guessing.
  if (!auth.user && rawKey.length < 16) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_REQUEST_ID',
      message: 'Please sign in or provide a valid booking recovery key.',
    });
  }

  const startedAt = Date.now();
  const javaPath = `/api/java/bookings/by-request/${encodeURIComponent(rawKey)}`;
  try {
    const upstream = await fetch(`${javaBaseUrl()}${javaPath}`, {
      headers: gatewayHeaders(),
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });
    const elapsedMs = Date.now() - startedAt;
    copyTimingHeaders(upstream, res, elapsedMs);

    if (upstream.status === 404) {
      return res.json({ found: false, state: 'NOT_FOUND' });
    }
    if (!upstream.ok) {
      return res.status(503).json({
        found: false,
        state: 'PENDING_CHECK',
        code: 'STATUS_CHECK_PENDING',
        message: "We're still verifying your reservation status. Please wait a moment and check again.",
      });
    }

    const booking = await upstream.json();
    const ownerId = String(booking?.userId || 'guest-user');
    // Enforce ownership: signed-in users & admins can see their own bookings; guest bookings allow recovery by their unique idempotency key.
    if (ownerId !== 'guest-user') {
      if (!auth.user || (!isLiveDbAdmin(auth.user) && auth.user.id !== ownerId)) {
        return res.status(403).json({
          success: false,
          code: 'AUTH_FORBIDDEN',
          message: 'You do not have permission to view this booking.',
        });
      }
    }

    console.log(`[Java Proxy] GET /api/java/bookings/by-request/[key] -> 200 (${elapsedMs}ms)`);
    return res.json({
      found: true,
      state: booking?.status || 'CONFIRMED',
      booking,
    });
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    console.error(
      `[Java Proxy] GET /api/java/bookings/by-request/[key] failed (${elapsedMs}ms):`,
      err && ((err.cause && err.cause.code) || err.code || err.name)
    );
    return res.status(503).json({
      found: false,
      state: 'PENDING_CHECK',
      code: 'STATUS_CHECK_PENDING',
      message: "We're still verifying your reservation status. Please wait a moment and check again.",
    });
  }
});

// All bookings of one user (protected + ownership check; declared BEFORE /bookings/:bookingId)
router.get('/bookings/user/:userId', protect, (req, res) => {
  if (!isLiveDbAdmin(req.user) && String(req.params.userId) !== req.userId) {
    return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own bookings.' });
  }
  return forward(res, `/api/java/bookings/user/${encodeURIComponent(req.params.userId)}`, { headers: gatewayHeaders() }, 25000);
});

// Single booking by ID (protected + ownership check on response body)
router.get('/bookings/:bookingId', protect, async (req, res) => {
  const startedAt = Date.now();
  const javaPath = `/api/java/bookings/${encodeURIComponent(req.params.bookingId)}`;
  try {
    const upstream = await fetch(`${javaBaseUrl()}${javaPath}`, {
      headers: gatewayHeaders(),
      signal: AbortSignal.timeout(25000),
    });
    const text = await upstream.text();
    const elapsedMs = Date.now() - startedAt;
    console.log(`[Java Proxy] GET ${javaPath} -> ${upstream.status} (${elapsedMs}ms)`);
    copyTimingHeaders(upstream, res, elapsedMs);

    if (upstream.ok) {
      let parsed = null;
      try { parsed = JSON.parse(text); } catch {}
      if (!parsed || typeof parsed !== 'object') {
        return res.status(502).json({ success: false, code: 'UPSTREAM_INVALID', message: 'Unable to load your reservation right now.' });
      }
      if (!isLiveDbAdmin(req.user) && String(parsed.userId) !== req.userId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this booking.' });
      }
    }
    res.status(upstream.status);
    res.type(upstream.headers.get('content-type') || 'application/json');
    return res.send(text);
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error(
      `[Java Proxy] GET ${javaPath} failed (${elapsedMs}ms):`,
      err && ((err.cause && err.cause.code) || err.code || err.name)
    );
    return res.status(timedOut ? 504 : 502).json({
      success: false,
      code: timedOut ? 'JAVA_TIMEOUT' : 'JAVA_UNREACHABLE',
      message: timedOut
        ? 'Your trip details are taking a little longer than expected. Please try again.'
        : 'Unable to load your reservation right now. Please try again shortly.',
    });
  }
});

// Lightweight health checks (fast timeouts; never block checkout).
router.get('/health', (req, res) => forward(res, '/api/java/health', {}, HEALTH_TIMEOUT_MS));
router.get('/health/db', (req, res) => forward(res, '/api/java/health/db', {}, HEALTH_TIMEOUT_MS));

module.exports = router;
