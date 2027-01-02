// G5 Security Hardening Verification Suite (LOW-01 through LOW-05).
// Zero external dependencies; uses isolated temporary MongoDB database & ephemeral ports.
// Safe to run locally: NEVER touches production services or real customer records.
//
// Usage: node server/tests/security-g5.test.js

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const SERVER_DIR = path.resolve(__dirname, '..');
const AUTH_MW_PATH = path.join(SERVER_DIR, 'middleware', 'authMiddleware.js');
const JAVA_ROUTES_PATH = path.join(SERVER_DIR, 'routes', 'javaBookings.js');
const { isLiveDbAdmin } = require(AUTH_MW_PATH);
const User = require(path.join(SERVER_DIR, 'models', 'User'));
const Destination = require(path.join(SERVER_DIR, 'models', 'Destination'));
const Package = require(path.join(SERVER_DIR, 'models', 'Package'));
const Hotel = require(path.join(SERVER_DIR, 'models', 'Hotel'));
const Review = require(path.join(SERVER_DIR, 'models', 'Review'));
const Booking = require(path.join(SERVER_DIR, 'models', 'Booking'));

const STRONG_JWT = crypto.randomBytes(32).toString('hex');
const STRONG_GW = crypto.randomBytes(32).toString('hex');
const SHORT_RANDOM_32 = crypto.randomBytes(16).toString('hex'); // exactly 32 hex chars
const TEMP_DB = `travelora_g5_test_${Date.now()}`;
const MONGO_URI = `${process.env.TEST_MONGO_BASE_URI || 'mongodb://127.0.0.1:27017'}/${TEMP_DB}`;
const PASS = `G5-${crypto.randomBytes(9).toString('hex')}`;

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    failures.push({ name, error: err && err.message ? err.message : String(err) });
    console.log(`FAIL: ${name} -> ${err && err.message ? err.message : err}`);
  }
}

function loadModuleInSubprocess(modulePath, envOverrides) {
  const env = { ...process.env, ...envOverrides };
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === null) delete env[k];
  }
  try {
    execFileSync(process.execPath, ['-e', `require(${JSON.stringify(modulePath)})`], {
      env,
      stdio: 'pipe',
      timeout: 5000,
    });
    return { threw: false, stderr: '' };
  } catch (err) {
    return { threw: true, stderr: String(err.stderr || '') };
  }
}

function startServer(port, envOverrides) {
  const env = {
    ...process.env,
    PORT: String(port),
    CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
    ...envOverrides,
  };
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === null) delete env[k];
  }
  const child = spawn(process.execPath, [path.join(SERVER_DIR, 'server.js')], {
    cwd: SERVER_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (d) => { logs += d.toString(); });
  child.stderr.on('data', (d) => { logs += d.toString(); });
  return { child, getLogs: () => logs };
}

async function waitForHealth(baseUrl, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${baseUrl} did not become healthy`);
}

async function req(baseUrl, method, urlPath, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text, headers: res.headers };
}

async function run() {
  console.log('=== Travelora G5 Hardening Suite (LOW-01 through LOW-05) ===');

  // --- LOW-01: JWT_SECRET placeholder validation ---
  await test('L1-1: Production rejects missing, empty, whitespace, and short JWT_SECRET', () => {
    for (const val of [null, '', '   ', 'too_short_1234567890']) {
      const r = loadModuleInSubprocess(AUTH_MW_PATH, { NODE_ENV: 'production', JWT_SECRET: val });
      assert.strictEqual(r.threw, true);
      assert.doesNotMatch(r.stderr, /too_short_1234567890/);
    }
  });

  await test('L1-2: Production rejects old, new 46-char, and generic placeholder JWT_SECRET values', () => {
    for (const val of [
      'replace_with_a_long_random_secret',
      'replace_with_a_long_random_secret_min_32_chars',
      'replace-with-a-very-long-random-secret-value',
      'changeme_please_replace_this_secret_value',
    ]) {
      const r = loadModuleInSubprocess(AUTH_MW_PATH, { NODE_ENV: 'production', JWT_SECRET: val });
      assert.strictEqual(r.threw, true, `Expected rejection for ${val}`);
      assert.strictEqual(r.stderr.includes(val), false, 'Secret must never appear in error output');
    }
  });

  await test('L1-3: Production accepts valid random 32-char and 64-char JWT_SECRET values', () => {
    assert.strictEqual(loadModuleInSubprocess(AUTH_MW_PATH, { NODE_ENV: 'production', JWT_SECRET: SHORT_RANDOM_32 }).threw, false);
    assert.strictEqual(loadModuleInSubprocess(AUTH_MW_PATH, { NODE_ENV: 'production', JWT_SECRET: STRONG_JWT }).threw, false);
  });

  await test('L1-4: Development mode allows omitted JWT_SECRET', () => {
    assert.strictEqual(loadModuleInSubprocess(AUTH_MW_PATH, { NODE_ENV: 'development', JWT_SECRET: null }).threw, false);
  });

  // --- LOW-04: INTERNAL_GATEWAY_SECRET startup validation ---
  await test('L4-1: Production rejects missing, empty, whitespace, short, and placeholder INTERNAL_GATEWAY_SECRET', () => {
    for (const val of [
      null,
      '',
      '   ',
      'short_gateway_key',
      'replace_with_a_long_random_internal_secret',
      'replace_with_a_long_random_secret_min_32_chars',
    ]) {
      const r = loadModuleInSubprocess(JAVA_ROUTES_PATH, {
        NODE_ENV: 'production',
        JWT_SECRET: STRONG_JWT,
        INTERNAL_GATEWAY_SECRET: val,
      });
      assert.strictEqual(r.threw, true, `Expected failure for gateway secret: ${val}`);
      if (val && val.trim().length > 3) {
        assert.strictEqual(r.stderr.includes(val.trim()), false, 'Gateway secret must never appear in error output');
      }
    }
  });

  await test('L4-2: Production accepts valid random 32-char and 64-char INTERNAL_GATEWAY_SECRET values', () => {
    assert.strictEqual(loadModuleInSubprocess(JAVA_ROUTES_PATH, {
      NODE_ENV: 'production',
      JWT_SECRET: STRONG_JWT,
      INTERNAL_GATEWAY_SECRET: SHORT_RANDOM_32,
    }).threw, false);
    assert.strictEqual(loadModuleInSubprocess(JAVA_ROUTES_PATH, {
      NODE_ENV: 'production',
      JWT_SECRET: STRONG_JWT,
      INTERNAL_GATEWAY_SECRET: STRONG_GW,
    }).threw, false);
  });

  await test('L4-3: Development mode allows omitted INTERNAL_GATEWAY_SECRET', () => {
    assert.strictEqual(loadModuleInSubprocess(JAVA_ROUTES_PATH, {
      NODE_ENV: 'development',
      JWT_SECRET: null,
      INTERNAL_GATEWAY_SECRET: null,
    }).threw, false);
  });

  // --- LOW-05: Centralized isLiveDbAdmin unit checks ---
  await test('L5-1: isLiveDbAdmin enforces _id, non-demo, active, and role=admin', () => {
    const validId = new mongoose.Types.ObjectId();
    assert.strictEqual(isLiveDbAdmin({ _id: validId, role: 'admin', active: true, isDemo: false }), true);
    assert.strictEqual(isLiveDbAdmin({ _id: validId, role: 'admin' }), true); // legacy doc without active/isDemo
    assert.strictEqual(isLiveDbAdmin(null), false);
    assert.strictEqual(isLiveDbAdmin(undefined), false);
    assert.strictEqual(isLiveDbAdmin({ _id: validId, role: 'user', active: true }), false);
    assert.strictEqual(isLiveDbAdmin({ _id: validId, role: 'admin', isDemo: true, active: true }), false);
    assert.strictEqual(isLiveDbAdmin({ id: 'usr-admin', role: 'admin', active: true }), false); // missing _id
    assert.strictEqual(isLiveDbAdmin({ _id: validId, role: 'admin', active: false }), false);
  });

  // --- Start stub upstream Java server to verify X-Internal-Gateway-Key forwarding ---
  let capturedGatewayHeader = null;
  const stubJava = http.createServer((reqIn, resOut) => {
    capturedGatewayHeader = reqIn.headers['x-internal-gateway-key'] || null;
    resOut.writeHead(200, { 'Content-Type': 'application/json' });
    if (reqIn.url.startsWith('/api/java/bookings/user/')) {
      return resOut.end(JSON.stringify([]));
    }
    resOut.end(JSON.stringify({ status: 'UP' }));
  });
  await new Promise((r) => stubJava.listen(0, '127.0.0.1', r));
  const stubJavaPort = stubJava.address().port;

  // --- Start live production Node server with isolated temp MongoDB ---
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });

  // Seed 120 docs per catalog collection to verify .limit(100)
  await Destination.insertMany(Array.from({ length: 120 }, (_, i) => ({
    id: `dest-${i}`, name: `Dest ${i}`, country: 'India', category: 'Beach',
    description: 'Test destination', startingPrice: 1000 + i, image: 'https://example.com/d.jpg',
  })));
  await Package.insertMany(Array.from({ length: 120 }, (_, i) => ({
    id: `pkg-${i}`, title: `Pkg ${i}`, destination: i % 2 === 0 ? 'Goa' : 'Kerala',
    duration: '3D/2N', price: 5000 + i * 100, category: 'Beach', image: 'https://example.com/p.jpg',
  })));
  await Hotel.insertMany(Array.from({ length: 120 }, (_, i) => ({
    id: `htl-${i}`, name: `Hotel ${i}`, destination: 'Goa', location: 'North Goa',
    pricePerNight: 2000 + i * 50, rating: i % 2 === 0 ? 4.5 : 3.5, image: 'https://example.com/h.jpg',
  })));

  const port = 5195;
  const baseUrl = `http://127.0.0.1:${port}`;
  const srv = startServer(port, {
    NODE_ENV: 'production',
    MONGODB_URI: MONGO_URI,
    JWT_SECRET: STRONG_JWT,
    INTERNAL_GATEWAY_SECRET: STRONG_GW,
    JAVA_BOOKING_SERVICE_URL: `http://127.0.0.1:${stubJavaPort}`,
  });

  try {
    await waitForHealth(baseUrl);

    // --- LOW-02: Public catalog validation & limits ---
    await test('L2-1: Valid catalog queries and regex metacharacters succeed safely', async () => {
      assert.strictEqual((await req(baseUrl, 'GET', '/api/destinations?category=Beach')).status, 200);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/packages?search=Goa&minPrice=5000&maxPrice=10000')).status, 200);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/packages?search=(a+)+%24%5E.*')).status, 200);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/hotels?destination=Goa&minPrice=2000&maxPrice=5000&rating=4')).status, 200);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/hotels?search=%5Btest%5D%3F*')).status, 200);
    });

    await test('L2-2: Repeated/array and object query parameters return 400 (never 500)', async () => {
      assert.strictEqual((await req(baseUrl, 'GET', '/api/destinations?category=a&category=b')).status, 400);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/packages?search=a&search=b')).status, 400);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/packages?destination[$ne]=x')).status, 400);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/hotels?search=a&search=b')).status, 400);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/hotels?destination[$gt]=a')).status, 400);
    });

    await test('L2-3: Oversized (>100 chars) query strings rejected with 400', async () => {
      const longStr = 'a'.repeat(101);
      assert.strictEqual((await req(baseUrl, 'GET', `/api/destinations?category=${longStr}`)).status, 400);
      assert.strictEqual((await req(baseUrl, 'GET', `/api/packages?search=${longStr}`)).status, 400);
      assert.strictEqual((await req(baseUrl, 'GET', `/api/hotels?search=${longStr}`)).status, 400);
    });

    await test('L2-4: Invalid, infinite, negative, and out-of-range numeric filters return 400', async () => {
      for (const p of [
        '/api/packages?maxPrice=abc',
        '/api/packages?maxPrice=Infinity',
        '/api/packages?minPrice=-10',
        '/api/packages?minPrice=20000&maxPrice=5000',
        '/api/hotels?maxPrice=notnum',
        '/api/hotels?minPrice=-Infinity',
        '/api/hotels?rating=6',
        '/api/hotels?rating=-1',
        '/api/hotels?minPrice=9000&maxPrice=1000',
      ]) {
        const r = await req(baseUrl, 'GET', p);
        assert.strictEqual(r.status, 400, `Expected 400 for ${p}, got ${r.status}`);
      }
    });

    await test('L2-5: Catalog list endpoints enforce max 100 returned database documents', async () => {
      const d = await req(baseUrl, 'GET', '/api/destinations');
      const p = await req(baseUrl, 'GET', '/api/packages');
      const h = await req(baseUrl, 'GET', '/api/hotels');
      assert.strictEqual(d.json.data.length, 100);
      assert.strictEqual(p.json.data.length, 100);
      assert.strictEqual(h.json.data.length, 100);
    });

    // --- LOW-04 runtime forwarding check ---
    await test('L4-4: Configured Node gateway forwards X-Internal-Gateway-Key and never logs it', async () => {
      const user = await User.create({ name: 'GW User', email: 'gw@example.test', password: PASS, role: 'user', active: true });
      const tok = jwt.sign({ id: String(user._id), role: 'user' }, STRONG_JWT, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(baseUrl, 'GET', `/api/java/bookings/user/${user._id}`, { token: tok });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(capturedGatewayHeader, STRONG_GW);
      assert.strictEqual(srv.getLogs().includes(STRONG_GW), false, 'Gateway secret leaked in server logs!');
      assert.strictEqual(srv.getLogs().includes(STRONG_JWT), false, 'JWT secret leaked in server logs!');
    });

    // --- LOW-05 live HTTP admin override checks ---
    await test('L5-2: Booking/Java admin overrides honor live DB admin and deny revoked/demo/other users', async () => {
      const alice = await User.create({ name: 'Alice G5', email: 'alice-g5@example.test', password: PASS, role: 'user', active: true });
      const bob = await User.create({ name: 'Bob G5', email: 'bob-g5@example.test', password: PASS, role: 'admin', active: true });
      const aliceTok = jwt.sign({ id: String(alice._id), role: 'user' }, STRONG_JWT, { algorithm: 'HS256', expiresIn: '1h' });
      const bobTok = jwt.sign({ id: String(bob._id), role: 'admin' }, STRONG_JWT, { algorithm: 'HS256', expiresIn: '1h' });

      // Live DB admin can view Alice's bookings on both Node & Java proxy
      assert.strictEqual((await req(baseUrl, 'GET', `/api/bookings/user/${alice._id}`, { token: bobTok })).status, 200);
      assert.strictEqual((await req(baseUrl, 'GET', `/api/java/bookings/user/${alice._id}`, { token: bobTok })).status, 200);

      // Revoke Bob's admin role in DB while keeping his old role=admin JWT
      await User.findByIdAndUpdate(bob._id, { $set: { role: 'user' } });
      assert.strictEqual((await req(baseUrl, 'GET', `/api/bookings/user/${alice._id}`, { token: bobTok })).status, 403);
      assert.strictEqual((await req(baseUrl, 'GET', `/api/java/bookings/user/${alice._id}`, { token: bobTok })).status, 403);

      // Owner retains access
      assert.strictEqual((await req(baseUrl, 'GET', `/api/bookings/user/${alice._id}`, { token: aliceTok })).status, 200);
    });

    // --- LOW-03: Review strict validation & rate limiting ---
    await test('L3-1: Review validation rejects invalid ratings, non-strings, oversized fields, and malformed bodies', async () => {
      const badPayloads = [
        [],
        { name: 'Ok', rating: 0, comment: 'Valid comment here' },
        { name: 'Ok', rating: 6, comment: 'Valid comment here' },
        { name: 'Ok', rating: 4.5, comment: 'Valid comment here' },
        { name: 'Ok', rating: true, comment: 'Valid comment here' },
        { name: 'Ok', rating: [5], comment: 'Valid comment here' },
        { name: 'Ok', rating: '4.2', comment: 'Valid comment here' },
        { name: 123, rating: 5, comment: 'Valid comment here' },
        { name: 'Ok', rating: 5, comment: ['bad'] },
        { name: 'Ok', rating: 5, destination: 99, comment: 'Valid comment here' },
        { name: 'A'.repeat(101), rating: 5, comment: 'Valid comment here' },
        { name: 'Ok', rating: 5, destination: 'D'.repeat(101), comment: 'Valid comment here' },
        { name: 'Ok', rating: 5, comment: 'C'.repeat(1001) },
        { name: 'O', rating: 5, comment: 'Valid comment here' },
        { name: 'Ok', rating: 5, comment: 'Hi' },
      ];
      const { createReview } = require(path.join(SERVER_DIR, 'controllers', 'reviewController'));
      for (const body of badPayloads) {
        let code = 200;
        const mockRes = { status(c) { code = c; return this; }, json() { return this; } };
        await createReview({ body }, mockRes);
        assert.strictEqual(code, 400, `Expected 400 for ${JSON.stringify(body).slice(0, 80)}, got ${code}`);
      }
    });

    await test('L3-2: Valid review strips unexpected fields and GET /api/reviews remains unrestricted', async () => {
      const r = await req(baseUrl, 'POST', '/api/reviews', {
        body: { name: 'Valid Tester', rating: 5, destination: 'Goa', comment: 'Really smooth booking!', injected: 'evil' },
      });
      assert.strictEqual(r.status, 201);
      const doc = await Review.collection.findOne({ name: 'Valid Tester' });
      assert.ok(doc);
      assert.strictEqual(doc.injected, undefined);
      assert.strictEqual((await req(baseUrl, 'GET', '/api/reviews')).status, 200);
    });

    await test('L3-3: Review POST rate limiter returns 429 after 10 attempts (GET unaffected)', async () => {
      // Check a real HTTP 400 bad payload also reaches validation, then exhaust remaining slots (max 10/15m).
      const httpBad = await req(baseUrl, 'POST', '/api/reviews', { body: { name: 'A'.repeat(101), rating: 5, comment: 'Too long name.' } });
      assert.strictEqual(httpBad.status, 400);
      // Send up to 12 more to reliably hit threshold (max 10/15m).
      let got429 = false;
      let retryAfter = null;
      for (let i = 0; i < 12; i++) {
        const r = await req(baseUrl, 'POST', '/api/reviews', {
          body: { name: 'Rate Test', rating: 4, destination: 'Goa', comment: 'Testing rate limiter now.' },
        });
        if (r.status === 429) {
          got429 = true;
          retryAfter = r.headers.get('retry-after');
          break;
        }
      }
      assert.strictEqual(got429, true, 'Expected HTTP 429 after exceeding 10 review submissions');
      assert.ok(retryAfter, 'Expected Retry-After header on 429');
      assert.strictEqual((await req(baseUrl, 'GET', '/api/reviews')).status, 200);
    });
  } finally {
    srv.child.kill('SIGTERM');
    stubJava.close();
    await mongoose.connection.dropDatabase().catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }

  // --- DB-down test for review 503 ---
  const downPort = 5196;
  const downUrl = `http://127.0.0.1:${downPort}`;
  const downSrv = startServer(downPort, {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://127.0.0.1:59998/nonexistent_db',
    JWT_SECRET: STRONG_JWT,
    INTERNAL_GATEWAY_SECRET: STRONG_GW,
  });
  try {
    await waitForHealth(downUrl);
    await test('L3-4: Review POST returns 503 when database is disconnected', async () => {
      const r = await req(downUrl, 'POST', '/api/reviews', {
        body: { name: 'Offline User', rating: 5, comment: 'Database is down right now.' },
      });
      assert.strictEqual(r.status, 503);
    });
  } finally {
    downSrv.child.kill('SIGTERM');
  }

  console.log(`\nG5 SUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    for (const f of failures) console.error(`  - ${f.name}: ${f.error}`);
    process.exit(1);
  }
  process.exit(0);
}

run().catch((err) => {
  console.error('Fatal G5 test error:', err);
  process.exit(1);
});
