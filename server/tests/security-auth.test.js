// Consolidated Authentication, JWT, RBAC & Adversarial Security Test Suite.
// Zero external test dependencies; runs against an isolated temporary MongoDB database.
// Safe to run locally: NEVER touches production services or real customer records.
//
// Usage: node server/tests/security-auth.test.js

const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const SERVER_DIR = path.resolve(__dirname, '..');
const AUTH_MW_PATH = path.join(SERVER_DIR, 'middleware', 'authMiddleware.js');
const User = require(path.join(SERVER_DIR, 'models', 'User'));
const Package = require(path.join(SERVER_DIR, 'models', 'Package'));
const Booking = require(path.join(SERVER_DIR, 'models', 'Booking'));
const Review = require(path.join(SERVER_DIR, 'models', 'Review'));

const STRONG_SECRET = crypto.randomBytes(32).toString('hex');
const STRONG_GATEWAY_SECRET = crypto.randomBytes(32).toString('hex');
const WRONG_SECRET = crypto.randomBytes(32).toString('hex');
const TEMP_DB_NAME = `travelora_sec_test_${Date.now()}`;
const MONGO_BASE = process.env.TEST_MONGO_BASE_URI || 'mongodb://127.0.0.1:27017';
const MONGO_URI = `${MONGO_BASE}/${TEMP_DB_NAME}`;

// Randomly generated ephemeral test passwords (never hardcoded credentials)
const USER_PASS = `Usr-${crypto.randomBytes(9).toString('hex')}`;
const ADMIN_PASS = `Adm-${crypto.randomBytes(9).toString('hex')}`;
const SECOND_PASS = `Bob-${crypto.randomBytes(9).toString('hex')}`;
const DEMO_DEV_EMAIL = 'dev-traveler@example.test';
const DEMO_DEV_PASS = `Dev-${crypto.randomBytes(9).toString('hex')}`;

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

function testAuthMiddlewareThrows(envOverrides) {
  const env = { ...process.env, ...envOverrides };
  // Delete keys explicitly set to null
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === null) delete env[k];
  }
  try {
    execFileSync(process.execPath, ['-e', `require(${JSON.stringify(AUTH_MW_PATH)})`], {
      env,
      stdio: 'pipe',
      timeout: 5000,
    });
    return { threw: false };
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

async function waitForHealth(baseUrl, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${baseUrl} did not become healthy within ${timeoutMs}ms`);
}

async function req(baseUrl, method, urlPath, { body, token, headers } = {}) {
  const h = { ...(headers || {}) };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

function makeAlgNoneToken(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`;
}

function futureDate(days = 10) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().split('T')[0];
}

async function run() {
  console.log('=== Travelora Security & Auth Remediation Suite ===');

  // --- PART A: Production JWT_SECRET fail-closed checks ---
  await test('A1: Production startup fails when JWT_SECRET is missing', () => {
    const r = testAuthMiddlewareThrows({ NODE_ENV: 'production', JWT_SECRET: null });
    assert.strictEqual(r.threw, true);
    assert.match(r.stderr, /JWT_SECRET/);
  });

  await test('A2: Production startup fails when JWT_SECRET is too short (<32 chars)', () => {
    const r = testAuthMiddlewareThrows({ NODE_ENV: 'production', JWT_SECRET: 'short_secret_12345' });
    assert.strictEqual(r.threw, true);
    assert.match(r.stderr, /JWT_SECRET/);
  });

  await test('A3: Production startup fails when JWT_SECRET is an old or new placeholder', () => {
    for (const p of ['replace_with_a_long_random_secret', 'replace_with_a_long_random_secret_min_32_chars', 'replace_with_anything_custom_32_characters_long']) {
      const r = testAuthMiddlewareThrows({ NODE_ENV: 'production', JWT_SECRET: p });
      assert.strictEqual(r.threw, true, `Expected rejection for placeholder ${p}`);
    }
  });

  await test('A4: Production startup succeeds with strong 32+ char JWT_SECRET', () => {
    const r = testAuthMiddlewareThrows({ NODE_ENV: 'production', JWT_SECRET: STRONG_SECRET });
    assert.strictEqual(r.threw, false);
  });

  // --- PART B: Production server with isolated temp MongoDB ---
  await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  const prodPort = 5191;
  const prodUrl = `http://127.0.0.1:${prodPort}`;
  const prodSrv = startServer(prodPort, {
    NODE_ENV: 'production',
    MONGODB_URI: MONGO_URI,
    JWT_SECRET: STRONG_SECRET,
    INTERNAL_GATEWAY_SECRET: STRONG_GATEWAY_SECRET,
    JAVA_BOOKING_SERVICE_URL: 'http://127.0.0.1:59999', // unreachable stub for fast failure
    ALLOW_DEMO_AUTH: 'true', // must STILL be ignored in production!
    DEMO_USER_EMAIL: DEMO_DEV_EMAIL,
    DEMO_USER_PASSWORD: DEMO_DEV_PASS,
  });

  try {
    const health = await waitForHealth(prodUrl);
    assert.strictEqual(health.database, 'UP', 'Expected isolated MongoDB UP');

    let aliceToken = '';
    let aliceId = '';
    let bobToken = '';
    let adminToken = '';
    let adminId = '';
    let createdBookingId = '';

    await test('B1: Valid registration creates DB user (role=user) and returns HS256 JWT', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/register', {
        body: { name: 'Alice Tester', email: 'alice@example.test', phone: '9999900001', password: USER_PASS },
      });
      assert.strictEqual(r.status, 201);
      assert.strictEqual(r.json.success, true);
      assert.strictEqual(r.json.user.role, 'user');
      assert.ok(r.json.token);
      aliceToken = r.json.token;
      aliceId = r.json.user.id;
      const dbUser = await User.findById(aliceId);
      assert.ok(dbUser && dbUser.password !== USER_PASS && dbUser.password.startsWith('$2'));
    });

    await test('B2: Duplicate email registration returns 409', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/register', {
        body: { name: 'Alice Dup', email: 'alice@example.test', password: USER_PASS },
      });
      assert.strictEqual(r.status, 409);
    });

    await test('B3: Role escalation on registration (role=admin) is blocked', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/register', {
        body: { name: 'Bob Escalate', email: 'bob@example.test', password: SECOND_PASS, role: 'admin' },
      });
      assert.strictEqual(r.status, 201);
      assert.strictEqual(r.json.user.role, 'user');
      const dbBob = await User.findById(r.json.user.id);
      assert.strictEqual(dbBob.role, 'user');
      bobToken = r.json.token;
    });

    await test('B4: Invalid registration details rejected with 400', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/register', {
        body: { name: 'X', email: 'not-an-email', password: '123' },
      });
      assert.strictEqual(r.status, 400);
    });

    await test('B5: Valid DB login returns 200 and HS256 JWT', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'alice@example.test', password: USER_PASS },
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.success, true);
      assert.strictEqual(r.json.user.email, 'alice@example.test');
      const decodedHeader = JSON.parse(Buffer.from(r.json.token.split('.')[0], 'base64url').toString('utf8'));
      assert.strictEqual(decodedHeader.alg, 'HS256');
    });

    await test('B6: Wrong password and unknown email return identical generic 401', async () => {
      const r1 = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'alice@example.test', password: 'wrong-password' },
      });
      const r2 = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'nobody@example.test', password: 'wrong-password' },
      });
      assert.strictEqual(r1.status, 401);
      assert.strictEqual(r2.status, 401);
      assert.strictEqual(r1.json.message, r2.json.message);
    });

    await test('B7: Compromised hardcoded admin credentials rejected in production', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'admin' + '@travelora.com', password: 'admin' + '123' },
      });
      assert.strictEqual(r.status, 401);
      assert.strictEqual(Boolean(r.json && r.json.token), false);
    });

    await test('B8: Compromised hardcoded traveler credentials rejected in production', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'user' + '@travelora.com', password: 'travelora' + '123' },
      });
      assert.strictEqual(r.status, 401);
      assert.strictEqual(Boolean(r.json && r.json.token), false);
    });

    await test('B9: Even with ALLOW_DEMO_AUTH=true env, production rejects demo login', async () => {
      const r = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: DEMO_DEV_EMAIL, password: DEMO_DEV_PASS },
      });
      assert.strictEqual(r.status, 401);
    });

    await test('B10: Profile update persists allowed fields and blocks role/active escalation', async () => {
      const r = await req(prodUrl, 'PUT', '/api/auth/profile', {
        token: aliceToken,
        body: {
          name: 'Alice Updated',
          phone: '9999911111',
          role: 'admin',
          active: false,
          preferences: { budget: 'Luxury', $ne: 'x' },
        },
      });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.user.name, 'Alice Updated');
      assert.strictEqual(r.json.user.role, 'user');
      const dbAlice = await User.findById(aliceId).lean();
      assert.strictEqual(dbAlice.role, 'user');
      assert.strictEqual(dbAlice.active, true);
      assert.strictEqual(dbAlice.preferences.budget, 'Luxury');
      assert.strictEqual(dbAlice.preferences.$ne, undefined);
    });

    // JWT adversarial tests
    await test('B11: Invalid signature JWT rejected (401)', async () => {
      const badSig = jwt.sign({ id: aliceId, role: 'user' }, WRONG_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(prodUrl, 'GET', '/api/auth/me', { token: badSig });
      assert.strictEqual(r.status, 401);
    });

    await test('B12: Expired JWT rejected (401)', async () => {
      const expired = jwt.sign({ id: aliceId, role: 'user' }, STRONG_SECRET, { algorithm: 'HS256', expiresIn: '-10s' });
      const r = await req(prodUrl, 'GET', '/api/auth/me', { token: expired });
      assert.strictEqual(r.status, 401);
    });

    await test('B13: Malformed JWT rejected (401)', async () => {
      const r = await req(prodUrl, 'GET', '/api/auth/me', { token: 'not.a.valid.jwt' });
      assert.strictEqual(r.status, 401);
    });

    await test('B14: alg=none unsigned JWT rejected (401)', async () => {
      const noneTok = makeAlgNoneToken({ id: aliceId, role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 });
      const r = await req(prodUrl, 'GET', '/api/admin/stats', { token: noneTok });
      assert.strictEqual(r.status, 401);
    });

    await test('B15: JWT missing id claim rejected (401)', async () => {
      const tok = jwt.sign({ role: 'user' }, STRONG_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(prodUrl, 'GET', '/api/auth/me', { token: tok });
      assert.strictEqual(r.status, 401);
    });

    await test('B16: JWT with invalid role claim rejected (401)', async () => {
      const tok = jwt.sign({ id: aliceId, role: 'superadmin' }, STRONG_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(prodUrl, 'GET', '/api/auth/me', { token: tok });
      assert.strictEqual(r.status, 401);
    });

    await test('B17: JWT missing exp claim rejected (401)', async () => {
      const tok = jwt.sign({ id: aliceId, role: 'user' }, STRONG_SECRET, { algorithm: 'HS256' });
      const r = await req(prodUrl, 'GET', '/api/auth/me', { token: tok });
      assert.strictEqual(r.status, 401);
    });

    await test('B18: Signed demo admin JWT rejected across auth, admin, and booking paths in production', async () => {
      const demoAdminTok = jwt.sign(
        { id: 'usr-admin-forged', role: 'admin', demo: true },
        STRONG_SECRET,
        { algorithm: 'HS256', expiresIn: '1h' }
      );
      for (const [m, p, b] of [
        ['GET', '/api/auth/me'],
        ['GET', '/api/admin/stats'],
        ['GET', '/api/admin/users'],
        ['GET', '/api/admin/bookings'],
        ['POST', '/api/bookings', { destination: 'Goa' }],
        ['POST', '/api/java/bookings', { destination: 'Goa' }],
        ['GET', '/api/java/bookings/status/abcdef0123456789'],
      ]) {
        const r = await req(prodUrl, m, p, { token: demoAdminTok, body: b });
        assert.strictEqual(r.status, 401, `Expected 401 on ${m} ${p}, got ${r.status}`);
      }
    });

    await test('B19: Signed demo user JWT rejected on protected & booking endpoints in production', async () => {
      const demoUserTok = jwt.sign(
        { id: 'usr-demo-traveler', role: 'user', demo: true },
        STRONG_SECRET,
        { algorithm: 'HS256', expiresIn: '1h' }
      );
      for (const [m, p] of [
        ['GET', '/api/auth/me'],
        ['POST', '/api/bookings'],
        ['POST', '/api/java/bookings'],
      ]) {
        const r = await req(prodUrl, m, p, { token: demoUserTok, body: m === 'POST' ? {} : undefined });
        assert.strictEqual(r.status, 401, `Expected 401 on ${m} ${p}, got ${r.status}`);
      }
    });

    await test('B20: Unauthenticated requests rejected (401) on all protected & admin endpoints', async () => {
      for (const [m, p] of [
        ['GET', '/api/auth/me'],
        ['PUT', '/api/auth/profile'],
        ['GET', '/api/admin/stats'],
        ['GET', '/api/admin/users'],
        ['GET', '/api/admin/bookings'],
        ['PATCH', '/api/admin/bookings/TRV-2027-10001/status'],
        ['POST', '/api/admin/packages'],
        ['DELETE', '/api/admin/packages/pkg-1'],
        ['GET', `/api/bookings/user/${aliceId}`],
        ['GET', '/api/bookings/TRV-2027-10001'],
        ['GET', `/api/java/bookings/user/${aliceId}`],
        ['GET', '/api/java/bookings/TRV-2027-10001'],
      ]) {
        const r = await req(prodUrl, m, p);
        assert.strictEqual(r.status, 401, `Expected 401 on ${m} ${p}, got ${r.status}`);
      }
    });

    await test('B21: Normal DB user blocked (403) on ALL admin endpoints', async () => {
      for (const [m, p, b] of [
        ['GET', '/api/admin/stats'],
        ['GET', '/api/admin/users'],
        ['GET', '/api/admin/bookings'],
        ['PATCH', '/api/admin/bookings/TRV-2027-10001/status', { status: 'CANCELLED' }],
        ['POST', '/api/admin/packages', { title: 'Hacked', destination: 'Goa', price: 100 }],
        ['DELETE', '/api/admin/packages/pkg-1'],
      ]) {
        const r = await req(prodUrl, m, p, { token: aliceToken, body: b });
        assert.strictEqual(r.status, 403, `Expected 403 on ${m} ${p}, got ${r.status}`);
      }
    });

    await test('B22: Forged JWT claiming role=admin for a real non-admin DB user is blocked (403)', async () => {
      const forgedAdminClaim = jwt.sign({ id: aliceId, role: 'admin' }, STRONG_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(prodUrl, 'GET', '/api/admin/stats', { token: forgedAdminClaim });
      assert.strictEqual(r.status, 403);
    });

    // Seed real DB-backed admin account directly in isolated test DB
    const realAdmin = await User.create({
      name: 'DB Admin',
      email: 'real-admin@example.test',
      password: ADMIN_PASS,
      role: 'admin',
      active: true,
    });
    adminId = String(realAdmin._id);

    await test('B23: Real DB admin login + admin endpoints succeed without leaking password hashes', async () => {
      const login = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'real-admin@example.test', password: ADMIN_PASS },
      });
      assert.strictEqual(login.status, 200);
      assert.strictEqual(login.json.user.role, 'admin');
      adminToken = login.json.token;

      const stats = await req(prodUrl, 'GET', '/api/admin/stats', { token: adminToken });
      assert.strictEqual(stats.status, 200);
      assert.strictEqual(stats.json.success, true);

      const users = await req(prodUrl, 'GET', '/api/admin/users', { token: adminToken });
      assert.strictEqual(users.status, 200);
      assert.ok(users.json.users.length >= 3);
      for (const u of users.json.users) {
        assert.strictEqual(u.password, undefined, 'Password hash leaked in /api/admin/users!');
      }
    });

    await test('B24: Admin package creation allowlists fields & rejects mass assignment', async () => {
      const r = await req(prodUrl, 'POST', '/api/admin/packages', {
        token: adminToken,
        body: {
          id: 'pkg-sec-test-1',
          title: 'Security Test Escape',
          destination: 'Goa',
          price: 15000,
          injectedField: 'should-not-exist',
        },
      });
      assert.strictEqual(r.status, 201);
      const rawDoc = await Package.collection.findOne({ id: 'pkg-sec-test-1' });
      assert.ok(rawDoc);
      assert.strictEqual(rawDoc.injectedField, undefined);

      const del1 = await req(prodUrl, 'DELETE', '/api/admin/packages/pkg-sec-test-1', { token: adminToken });
      assert.strictEqual(del1.status, 200);
      const del2 = await req(prodUrl, 'DELETE', '/api/admin/packages/pkg-sec-test-1', { token: adminToken });
      assert.strictEqual(del2.status, 404);
    });

    await test('B25: Booking CRUD, ownership isolation & admin status update regression', async () => {
      const create = await req(prodUrl, 'POST', '/api/bookings', {
        token: aliceToken,
        body: {
          packageId: 'pkg-goa-1',
          packageName: 'Goa Test Package',
          destination: 'Goa',
          travelDate: futureDate(14),
          travellersCount: 2,
          roomTierName: 'Standard',
          paymentMethod: 'upi',
          contact: { name: 'Alice Tester', email: 'alice@example.test', phone: '9999900001' },
          pricing: { basePrice: 10000, roomCost: 0, insuranceCost: 0, discount: 0 },
          clientRequestId: `sec-test-req-${Date.now()}`,
        },
      });
      assert.strictEqual(create.status, 201);
      createdBookingId = create.json.bookingId;
      assert.ok(createdBookingId);

      // Owner can read
      const ownRead = await req(prodUrl, 'GET', `/api/bookings/${createdBookingId}`, { token: aliceToken });
      assert.strictEqual(ownRead.status, 200);

      // Another user blocked
      const bobRead = await req(prodUrl, 'GET', `/api/bookings/${createdBookingId}`, { token: bobToken });
      assert.strictEqual(bobRead.status, 403);

      // Real DB admin can read & update status
      const admRead = await req(prodUrl, 'GET', `/api/bookings/${createdBookingId}`, { token: adminToken });
      assert.strictEqual(admRead.status, 200);

      const admPatch = await req(prodUrl, 'PATCH', `/api/admin/bookings/${createdBookingId}/status`, {
        token: adminToken,
        body: { status: 'UPCOMING' },
      });
      assert.strictEqual(admPatch.status, 200);
      assert.strictEqual(admPatch.json.booking.status, 'UPCOMING');
    });

    await test('B26: Review validation rejects out-of-range rating and accepts valid review', async () => {
      const bad = await req(prodUrl, 'POST', '/api/reviews', {
        body: { name: 'Tester', rating: 99, comment: 'Too high rating!' },
      });
      assert.strictEqual(bad.status, 400);

      const ok = await req(prodUrl, 'POST', '/api/reviews', {
        body: { name: 'Tester', rating: 5, destination: 'Goa', comment: 'Great safe booking flow!' },
      });
      assert.strictEqual(ok.status, 201);
    });

    await test('B27: Disabled DB account loses login and existing JWT access immediately', async () => {
      const tempUser = await User.create({
        name: 'To Disable',
        email: 'disable@example.test',
        password: USER_PASS,
        role: 'admin',
        active: true,
      });
      const loginOk = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'disable@example.test', password: USER_PASS },
      });
      assert.strictEqual(loginOk.status, 200);
      const tok = loginOk.json.token;

      await User.findByIdAndUpdate(tempUser._id, { $set: { active: false } });

      const meAfter = await req(prodUrl, 'GET', '/api/auth/me', { token: tok });
      assert.strictEqual(meAfter.status, 401);
      const adminAfter = await req(prodUrl, 'GET', '/api/admin/stats', { token: tok });
      assert.strictEqual(adminAfter.status, 401);
      const loginAfter = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'disable@example.test', password: USER_PASS },
      });
      assert.strictEqual(loginAfter.status, 401);
    });

    await test('B28: Deleted DB account with previously valid JWT loses access immediately', async () => {
      const tempUser = await User.create({
        name: 'To Delete',
        email: 'delete@example.test',
        password: USER_PASS,
        role: 'admin',
        active: true,
      });
      const loginOk = await req(prodUrl, 'POST', '/api/auth/login', {
        body: { email: 'delete@example.test', password: USER_PASS },
      });
      assert.strictEqual(loginOk.status, 200);
      const tok = loginOk.json.token;

      await User.findByIdAndDelete(tempUser._id);

      const meAfter = await req(prodUrl, 'GET', '/api/auth/me', { token: tok });
      assert.strictEqual(meAfter.status, 401);
      const adminAfter = await req(prodUrl, 'GET', '/api/admin/stats', { token: tok });
      assert.strictEqual(adminAfter.status, 401);
    });
  } finally {
    prodSrv.child.kill('SIGTERM');
    await mongoose.connection.dropDatabase().catch(() => {});
    await mongoose.disconnect().catch(() => {});
  }

  // --- PART C: Production DB disconnected (must fail closed with 503) ---
  const downPort = 5192;
  const downUrl = `http://127.0.0.1:${downPort}`;
  const downSrv = startServer(downPort, {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://127.0.0.1:59998/nonexistent_db',
    JWT_SECRET: STRONG_SECRET,
    INTERNAL_GATEWAY_SECRET: STRONG_GATEWAY_SECRET,
    ALLOW_DEMO_AUTH: 'true',
    DEMO_USER_EMAIL: DEMO_DEV_EMAIL,
    DEMO_USER_PASSWORD: DEMO_DEV_PASS,
  });

  try {
    const h = await waitForHealth(downUrl, 12000);
    assert.strictEqual(h.database, 'DOWN');

    await test('C1: Production register with DB down fails closed (503)', async () => {
      const r = await req(downUrl, 'POST', '/api/auth/register', {
        body: { name: 'Offline Test', email: 'off@example.test', password: USER_PASS },
      });
      assert.strictEqual(r.status, 503);
    });

    await test('C2: Production login with DB down fails closed (503), even with demo env vars', async () => {
      const r = await req(downUrl, 'POST', '/api/auth/login', {
        body: { email: DEMO_DEV_EMAIL, password: DEMO_DEV_PASS },
      });
      assert.strictEqual(r.status, 503);
    });

    await test('C3: Production protected route with DB down returns 503', async () => {
      const tok = jwt.sign({ id: '507f1f77bcf86cd799439011', role: 'user' }, STRONG_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(downUrl, 'GET', '/api/auth/me', { token: tok });
      assert.strictEqual(r.status, 503);
    });

    await test('C4: Production review submission with DB down fails closed (503)', async () => {
      const r = await req(downUrl, 'POST', '/api/reviews', {
        body: { name: 'Offline Reviewer', rating: 5, comment: 'Should not fake 201.' },
      });
      assert.strictEqual(r.status, 503);
    });
  } finally {
    downSrv.child.kill('SIGTERM');
  }

  // --- PART D: Non-production opt-in demo traveler mode ---
  const devPort = 5193;
  const devUrl = `http://127.0.0.1:${devPort}`;
  const devSrv = startServer(devPort, {
    NODE_ENV: 'development',
    MONGODB_URI: 'mongodb://127.0.0.1:59998/nonexistent_db',
    JWT_SECRET: STRONG_SECRET,
    ALLOW_DEMO_AUTH: 'true',
    DEMO_USER_EMAIL: DEMO_DEV_EMAIL,
    DEMO_USER_PASSWORD: DEMO_DEV_PASS,
  });

  try {
    await waitForHealth(devUrl, 12000);

    await test('D1: Opt-in dev demo traveler works with role=user and CANNOT access admin', async () => {
      const login = await req(devUrl, 'POST', '/api/auth/login', {
        body: { email: DEMO_DEV_EMAIL, password: DEMO_DEV_PASS },
      });
      assert.strictEqual(login.status, 200);
      assert.strictEqual(login.json.demoMode, true);
      assert.strictEqual(login.json.user.role, 'user');

      const adm = await req(devUrl, 'GET', '/api/admin/stats', { token: login.json.token });
      assert.strictEqual(adm.status, 403);
    });

    await test('D2: Hardcoded demo admin credentials rejected EVEN in dev mode', async () => {
      const r = await req(devUrl, 'POST', '/api/auth/login', {
        body: { email: 'admin' + '@travelora.com', password: 'admin' + '123' },
      });
      assert.strictEqual(r.status, 503);
      assert.strictEqual(Boolean(r.json && r.json.token), false);
    });

    await test('D3: Demo JWT with role=admin rejected EVEN in dev mode with ALLOW_DEMO_AUTH=true', async () => {
      const tok = jwt.sign({ id: 'usr-admin', role: 'admin', demo: true }, STRONG_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
      const r = await req(devUrl, 'GET', '/api/admin/stats', { token: tok });
      assert.strictEqual(r.status, 401);
    });
  } finally {
    devSrv.child.kill('SIGTERM');
  }

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    for (const f of failures) console.error(`  - ${f.name}: ${f.error}`);
    process.exit(1);
  }
  process.exit(0);
}

run().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
