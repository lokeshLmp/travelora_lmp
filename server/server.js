const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const errorHandler = require('./middleware/errorHandler');

// Load server/.env no matter which folder the server is started from.
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();

const app = express();
app.set('trust proxy', 1);

const clientDist = path.join(__dirname, '../client/dist');
const hasClientBuild = fs.existsSync(path.join(clientDist, 'index.html'));
if (!hasClientBuild) {
  app.get('/', (req, res) => {
    res.send('Travelora backend is running successfully!');
  });
}

const PORT = process.env.PORT || 5000;
const MONGO_URI =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  'mongodb://127.0.0.1:27017/travelora';

// Respect CORS_ALLOWED_ORIGINS (comma-separated). Never allow wildcard CORS in production.
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter((o) => Boolean(o) && o !== '*');
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && allowedOrigins.length === 0) {
  console.warn('[Travelora Security] CORS_ALLOWED_ORIGINS is not set in production; cross-origin requests are restricted to same-origin only.');
}

app.use(
  cors({
    origin: allowedOrigins.length > 0
      ? (origin, cb) => {
          if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
          const err = new Error('Origin not allowed by CORS');
          err.status = 403;
          return cb(err);
        }
      : (isProduction ? false : true),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    exposedHeaders: ['X-Booking-Upstream-Ms', 'Server-Timing', 'X-Booking-Engine', 'X-Idempotent-Replay'],
  })
);
app.use(express.json({ limit: '1mb' }));

// Health Check API (distinguishes process, database, and booking service when ?deep=1)
app.get('/api/health', async (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  const payload = {
    status: 'online',
    process: 'UP',
    database: dbUp ? 'UP' : 'DOWN',
    system: 'TRAVELORA API',
    time: new Date().toISOString(),
    demoMode: !dbUp,
  };

  if (req.query.deep === '1') {
    const javaBase = (process.env.JAVA_BOOKING_SERVICE_URL || '').replace(/\/+$/, '');
    if (!javaBase) {
      payload.bookingService = 'NOT_CONFIGURED';
    } else {
      const start = Date.now();
      try {
        const up = await fetch(`${javaBase}/api/java/health`, { signal: AbortSignal.timeout(5000) });
        payload.bookingService = up.ok ? 'UP' : 'DOWN';
        payload.bookingServiceLatencyMs = Date.now() - start;
      } catch {
        payload.bookingService = 'DOWN';
        payload.bookingServiceLatencyMs = Date.now() - start;
      }
    }
  }

  return res.json(payload);
});

// Register Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/destinations', require('./routes/destinations'));
app.use('/api/packages', require('./routes/packages'));
app.use('/api/hotels', require('./routes/hotels'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/java', require('./routes/javaBookings'));

// Unknown API routes return JSON instead of HTML
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});

if (hasClientBuild) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

const startServer = async () => {
  try {
    mongoose.set('strictQuery', false);
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 20,
      minPoolSize: 2,
    });
    console.log('[Travelora] ✓ Connected to MongoDB successfully.');
  } catch (err) {
    const reason = String((err && err.message) || err).replace(/mongodb(\+srv)?:\/\/\S+/gi, '[hidden connection string]');
    console.log('[Travelora] ℹ Could not connect to MongoDB (' + reason + '). Running in Academic Demo Mode with local datasets.');
    if (/[<>]/.test(process.env.MONGODB_URI || '')) {
      console.log('[Travelora] ⚠ MONGODB_URI still contains a placeholder such as <username>. Replace the whole placeholder, including < and >.');
    }
  }

  app.listen(PORT, () => {
    console.log(`[Travelora Server] Running at http://localhost:${PORT}`);
  });
};

startServer();