// Proxy from the Node.js API to the Java Spring Boot booking service.
//
//   Browser  ->  Node  /api/java/...   ->  Java  /api/java/...
//
// Enforces authentication & booking ownership on read endpoints, passes through
// idempotency keys, logs only method/path/status/latency (ZERO PII or URLs).
const express = require('express');
const jwt = require('jsonwebtoken');
const { protect, JWT_SECRET } = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const BOOKING_TIMEOUT_MS = Number(process.env.JAVA_BOOKING_TIMEOUT_MS) || 60000;
const HEALTH_TIMEOUT_MS = Number(process.env.JAVA_HEALTH_TIMEOUT_MS) || 8000;

const bookingLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: 'Too many booking attempts. Please wait a moment and try again.',
});

const javaBaseUrl = () =>
  (process.env.JAVA_BOOKING_SERVICE_URL || 'http://localhost:8081').replace(/\/+$/, '');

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
    res.set('X-Booking-Upstream-Ms', String(elapsedMs));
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
      message: timedOut
        ? 'The booking service took too long to respond (cloud hosting may be starting up). Please retry safely — duplicate bookings are prevented.'
        : 'The booking service is currently unreachable. Please try again shortly.',
    });
  }
}

// Create booking (guest checkout allowed; if a valid Bearer JWT is sent, userId is pinned to the token owner).
router.post('/bookings', bookingLimiter, (req, res) => {
  const payload = { ...(req.body || {}) };
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(header.slice(7).trim(), JWT_SECRET);
      if (decoded && decoded.id) payload.userId = String(decoded.id);
    } catch {
      // Ignore expired/invalid token on public guest checkout only if no strict auth required;
      // userId remains guest-user so users cannot spoof another account's ID.
      payload.userId = 'guest-user';
    }
  } else {
    payload.userId = 'guest-user';
  }

  const idemHeader = req.headers['idempotency-key'];
  if (!payload.clientRequestId && typeof idemHeader === 'string' && idemHeader.trim()) {
    payload.clientRequestId = idemHeader.trim().slice(0, 128);
  }

  return forward(res, '/api/java/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }, BOOKING_TIMEOUT_MS);
});

// All bookings of one user (protected + ownership check; declared BEFORE /bookings/:bookingId)
router.get('/bookings/user/:userId', protect, (req, res) => {
  if (req.user.role !== 'admin' && String(req.params.userId) !== req.userId) {
    return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own bookings.' });
  }
  return forward(res, `/api/java/bookings/user/${encodeURIComponent(req.params.userId)}`, {}, 25000);
});

// Single booking by ID (protected + ownership check on response body)
router.get('/bookings/:bookingId', protect, async (req, res) => {
  const startedAt = Date.now();
  const javaPath = `/api/java/bookings/${encodeURIComponent(req.params.bookingId)}`;
  try {
    const upstream = await fetch(`${javaBaseUrl()}${javaPath}`, {
      signal: AbortSignal.timeout(25000),
    });
    const text = await upstream.text();
    const elapsedMs = Date.now() - startedAt;
    console.log(`[Java Proxy] GET ${javaPath} -> ${upstream.status} (${elapsedMs}ms)`);
    res.set('X-Booking-Upstream-Ms', String(elapsedMs));

    if (upstream.ok) {
      let parsed = null;
      try { parsed = JSON.parse(text); } catch {}
      if (parsed && req.user.role !== 'admin' && String(parsed.userId) !== req.userId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this booking.' });
      }
    }
    res.status(upstream.status);
    res.type(upstream.headers.get('content-type') || 'application/json');
    return res.send(text);
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return res.status(timedOut ? 504 : 502).json({
      success: false,
      message: timedOut
        ? 'The booking service took too long to respond.'
        : 'The booking service is currently unreachable.',
    });
  }
});

// Fast health checks (never block for 60s)
router.get('/health', (req, res) => forward(res, '/api/java/health', {}, HEALTH_TIMEOUT_MS));
router.get('/health/db', (req, res) => forward(res, '/api/java/health/db', {}, HEALTH_TIMEOUT_MS));

module.exports = router;