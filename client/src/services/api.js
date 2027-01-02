import { destinationsData } from '../data/destinations';
import { packagesData } from '../data/packages';
import { hotelsData } from '../data/hotels';
import { reviewsData } from '../data/reviews';
import { storageService } from './storageService';

// Empty by default: the React app calls the same server it was loaded from (Vite proxy in
// development, the Node server in production). Set VITE_API_BASE_URL only if the API lives elsewhere.
const API_BASE = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')}/api`;

function authHeaders() {
  const token = storageService.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function classifyAuthNetworkError(err, actionLabel) {
  if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
    return {
      success: false,
      code: 'AUTH_TIMEOUT',
      message: `The authentication server took too long to respond while ${actionLabel}. Please try again in a moment.`,
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      success: false,
      code: 'NETWORK_OFFLINE',
      message: 'You appear to be offline. Please check your internet connection and try again.',
    };
  }
  return {
    success: false,
    code: 'AUTH_UNREACHABLE',
    message: 'Unable to reach the authentication server right now. Please try again shortly.',
  };
}

function createTypedError(message, code, status = 0) {
  const err = new Error(message);
  err.code = code;
  if (status) err.status = status;
  return err;
}

function classifyBookingHttpError(status, data) {
  const details = Array.isArray(data?.details) && data.details.length ? ` (${data.details.join('; ')})` : '';
  const serverMsg = typeof data?.message === 'string' ? data.message.trim() : '';
  const serverCode = typeof data?.code === 'string' ? data.code : '';

  if (status === 401 || status === 403 || serverCode === 'AUTH_INVALID') {
    return createTypedError(
      serverMsg || 'Your session has expired. Please sign in again to continue.',
      'AUTH_INVALID',
      status
    );
  }
  if (status === 400 || status === 422) {
    return createTypedError(
      `${serverMsg || 'Please review your trip and traveller details and try again.'}${details}`,
      'INVALID_BOOKING',
      status
    );
  }
  if (status === 409 || serverCode === 'DUPLICATE_BOOKING' || serverCode === 'IDEMPOTENCY_KEY_CONFLICT') {
    return createTypedError(
      serverCode === 'IDEMPOTENCY_KEY_CONFLICT'
        ? 'This booking request conflicts with an existing reservation. Please start a fresh checkout or check My Trips.'
        : 'A reservation matching this request is already being finalized. Please check My Trips before trying again.',
      serverCode === 'IDEMPOTENCY_KEY_CONFLICT' ? 'IDEMPOTENCY_KEY_CONFLICT' : 'DUPLICATE_BOOKING',
      status
    );
  }
  if (status === 429) {
    return createTypedError(
      'Too many booking requests right now. Please wait a moment and try again.',
      'RATE_LIMITED',
      status
    );
  }
  if (status === 404) {
    return createTypedError(
      "We couldn't complete your booking right now. Please try again shortly.",
      'ENDPOINT_NOT_FOUND',
      status
    );
  }
  if (status === 504 || serverCode === 'JAVA_TIMEOUT') {
    return createTypedError(
      "Your booking is taking a little longer than expected. We're checking its status. Please don't submit another booking.",
      'JAVA_TIMEOUT',
      status
    );
  }
  if (status === 502 || serverCode === 'JAVA_UNREACHABLE') {
    return createTypedError(
      "We couldn't reach our reservation system right now. No booking was confirmed. Please try again shortly.",
      'JAVA_UNREACHABLE',
      status
    );
  }
  if (status === 503 || serverCode === 'DATABASE_UNAVAILABLE') {
    return createTypedError(
      'Reservations are temporarily paused. No booking was confirmed. Please try again shortly.',
      'DATABASE_UNAVAILABLE',
      status
    );
  }
  return createTypedError(
    serverMsg ? `${serverMsg}${details}` : "We couldn't confirm your booking right now. Please try again shortly.",
    'SERVER_ERROR',
    status
  );
}

// Helper to check if server is reachable
export const checkServerHealth = async () => {
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(2500) });
    return res.ok;
  } catch {
    return false;
  }
};

export const api = {
  // Destinations
  getDestinations: async (category = '') => {
    try {
      const url = category ? `${API_BASE}/destinations?category=${encodeURIComponent(category)}` : `${API_BASE}/destinations`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      if (category && category !== 'All') {
        return destinationsData.filter((d) => d.category.toLowerCase() === category.toLowerCase());
      }
      return destinationsData;
    }
  },

  getDestinationById: async (id) => {
    try {
      const res = await fetch(`${API_BASE}/destinations/${encodeURIComponent(id)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      return destinationsData.find((d) => d.id === id) || null;
    }
  },

  // Packages
  getPackages: async (filters = {}) => {
    try {
      const query = new URLSearchParams(filters).toString();
      const res = await fetch(`${API_BASE}/packages${query ? `?${query}` : ''}`);
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      const source = storageService.getCustomPackages() || packagesData;
      let filtered = [...source];
      if (filters.destination) {
        filtered = filtered.filter((p) => p.destination.toLowerCase().includes(filters.destination.toLowerCase()));
      }
      if (filters.category && filters.category !== 'All') {
        filtered = filtered.filter((p) => p.category.toLowerCase() === filters.category.toLowerCase());
      }
      if (filters.maxPrice) {
        filtered = filtered.filter((p) => p.price <= Number(filters.maxPrice));
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        filtered = filtered.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.destination.toLowerCase().includes(q) ||
            p.travelType.toLowerCase().includes(q)
        );
      }
      return filtered;
    }
  },

  getPackageById: async (id) => {
    try {
      const res = await fetch(`${API_BASE}/packages/${encodeURIComponent(id)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      const source = storageService.getCustomPackages() || packagesData;
      return source.find((p) => p.id === id) || null;
    }
  },

  // Hotels
  getHotels: async (filters = {}) => {
    try {
      const query = new URLSearchParams(filters).toString();
      const res = await fetch(`${API_BASE}/hotels${query ? `?${query}` : ''}`);
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      let filtered = [...hotelsData];
      if (filters.destination) {
        filtered = filtered.filter((h) => h.destination.toLowerCase().includes(filters.destination.toLowerCase()));
      }
      if (filters.maxPrice) {
        filtered = filtered.filter((h) => h.pricePerNight <= Number(filters.maxPrice));
      }
      if (filters.rating) {
        filtered = filtered.filter((h) => h.rating >= Number(filters.rating));
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        filtered = filtered.filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            h.location.toLowerCase().includes(q) ||
            h.destination.toLowerCase().includes(q)
        );
      }
      return filtered;
    }
  },

  getHotelById: async (id) => {
    try {
      const res = await fetch(`${API_BASE}/hotels/${encodeURIComponent(id)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      return hotelsData.find((h) => h.id === id) || null;
    }
  },

  // Quietly prepares the reservation engine while the traveller completes Steps 1-4.
  // Throttled per tab so we never poll aggressively.
  warmUpBookingService: () => {
    try {
      const last = Number(sessionStorage.getItem('travelora_java_warmup_ts') || 0);
      if (Date.now() - last < 3 * 60 * 1000) return;
      sessionStorage.setItem('travelora_java_warmup_ts', String(Date.now()));
      fetch(`${API_BASE}/java/health`, { signal: AbortSignal.timeout(25000) }).catch(() => {});
    } catch {}
  },

  // ---- Java Spring Boot booking service (via the Node server: /api/java/...) ----
  // Never fall back to a fake success: if the booking was not saved, throw a real error.
  createJavaBooking: async (bookingPayload) => {
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let res;
    try {
      const headers = { 'Content-Type': 'application/json', ...authHeaders() };
      if (bookingPayload?.clientRequestId) {
        headers['Idempotency-Key'] = String(bookingPayload.clientRequestId);
      }
      // 45s primary attempt; on timeout, the checkout state machine automatically
      // enters RECOVERING and checks booking status by idempotency key so no duplicate is created.
      res = await fetch(`${API_BASE}/java/bookings`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bookingPayload),
        signal: AbortSignal.timeout(45000),
      });
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw createTypedError(
          "Your booking is taking a little longer than expected. We're checking its status. Please don't submit another booking.",
          'JAVA_TIMEOUT'
        );
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw createTypedError(
          'You appear to be offline. Please check your internet connection and try again.',
          'NETWORK_OFFLINE'
        );
      }
      throw createTypedError(
        "We couldn't confirm your reservation right now. Please check your connection and try again.",
        'API_UNREACHABLE'
      );
    }

    const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime);
    const contentType = res.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      throw classifyBookingHttpError(res.status, data);
    }
    if (!contentType.includes('application/json') || !data || !data.bookingId) {
      throw createTypedError(
        "We couldn't confirm your reservation right now. Please try again shortly.",
        'UNEXPECTED_RESPONSE',
        res.status
      );
    }
    return { ...data, _responseTimeMs: elapsedMs };
  },

  // Authoritative status recovery lookup using the original idempotency key.
  checkBookingStatus: async (clientRequestId) => {
    const key = String(clientRequestId || '').trim();
    if (!key) return { found: false, state: 'NOT_FOUND' };
    try {
      const res = await fetch(`${API_BASE}/java/bookings/status/${encodeURIComponent(key)}`, {
        headers: authHeaders(),
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 401 || res.status === 403) {
        return { found: false, state: 'AUTH_INVALID' };
      }
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        return data;
      }
      return { found: false, state: 'PENDING_CHECK' };
    } catch {
      return { found: false, state: 'PENDING_CHECK' };
    }
  },

  getJavaBooking: async (bookingId) => {
    const res = await fetch(`${API_BASE}/java/bookings/${encodeURIComponent(bookingId)}`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(res.status === 404 ? 'Booking not found.' : 'Could not load the booking.');
    return res.json();
  },

  getJavaUserBookings: async (userId) => {
    let res;
    try {
      res = await fetch(`${API_BASE}/java/bookings/user/${encodeURIComponent(userId)}`, {
        headers: authHeaders(),
        signal: AbortSignal.timeout(30000),
      });
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw createTypedError('Your trips are taking a little longer to load. Please refresh in a moment.', 'JAVA_TIMEOUT');
      }
      throw createTypedError("We couldn't refresh your trips right now. Please try again shortly.", 'API_UNREACHABLE');
    }
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
    if (!res.ok) {
      throw classifyBookingHttpError(res.status, data);
    }
    if (!contentType.includes('application/json') || !Array.isArray(data)) {
      throw createTypedError("We couldn't load your latest trips right now. Please try again shortly.", 'UNEXPECTED_RESPONSE', res.status);
    }
    return data;
  },

  // Node Bookings (kept for compatibility, never returns fake success)
  createBooking: async (bookingPayload) => {
    const res = await fetch(`${API_BASE}/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(bookingPayload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.message || `Booking failed (HTTP ${res.status}).`);
    }
    if (data?.booking || data?.bookingId) {
      storageService.saveBooking(data.booking || data, bookingPayload.userId);
    }
    return data;
  },

  // Auth: strictly require real backend verification — never create fake offline sessions.
  login: async (credentials) => {
    const email = (credentials.email || '').trim().toLowerCase();
    const password = credentials.password || '';
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(30000),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return { success: false, status: res.status, code: 'AUTH_UNAVAILABLE', message: 'Authentication service is unavailable. Please try again shortly.' };
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          code: res.status === 429 ? 'RATE_LIMITED' : res.status >= 500 ? 'SERVER_ERROR' : 'INVALID_CREDENTIALS',
          message:
            data?.message ||
            (res.status === 429
              ? 'Too many login attempts. Please wait a few minutes and try again.'
              : res.status >= 500
                ? 'The authentication server encountered an error. Please try again shortly.'
                : 'Invalid email or password.'),
        };
      }
      if (!data?.success || !data.user || typeof data.token !== 'string' || !data.token.trim()) {
        return { success: false, code: 'INVALID_SESSION', message: 'The authentication server returned an invalid session response. Please try again.' };
      }
      return data;
    } catch (err) {
      return classifyAuthNetworkError(err, 'signing you in');
    }
  },

  register: async (userData) => {
    const payload = {
      name: (userData.name || '').trim(),
      email: (userData.email || '').trim().toLowerCase(),
      phone: (userData.phone || '').trim(),
      password: userData.password || '',
    };
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return { success: false, status: res.status, code: 'AUTH_UNAVAILABLE', message: 'Registration service is unavailable. Please try again shortly.' };
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          success: false,
          status: res.status,
          code: res.status === 409 ? 'DUPLICATE_EMAIL' : res.status === 429 ? 'RATE_LIMITED' : res.status === 503 ? 'DATABASE_UNAVAILABLE' : res.status >= 500 ? 'SERVER_ERROR' : 'INVALID_REGISTRATION',
          message:
            data?.message ||
            (res.status === 409
              ? 'An account with this email already exists. Please sign in instead.'
              : res.status === 429
                ? 'Too many registration attempts. Please wait a few minutes and try again.'
                : res.status === 503
                  ? 'Registration is temporarily unavailable. Please try again shortly.'
                  : res.status >= 500
                    ? 'The server could not complete your registration. Please try again shortly.'
                    : 'Registration failed. Please check your details and try again.'),
        };
      }
      if (!data?.success || !data.user || typeof data.token !== 'string' || !data.token.trim()) {
        return { success: false, code: 'INVALID_SESSION', message: 'The server returned an invalid session response. Your account session was not started.' };
      }
      return data;
    } catch (err) {
      return classifyAuthNetworkError(err, 'creating your account');
    }
  },

  updateProfile: async (updatedData) => {
    try {
      const res = await fetch(`${API_BASE}/auth/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(updatedData),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        return data;
      }
      const errData = await res.json().catch(() => ({}));
      return {
        success: false,
        status: res.status,
        message: errData.message || 'Could not update profile. Please try again shortly.',
      };
    } catch {
      return {
        success: false,
        code: 'PROFILE_UNREACHABLE',
        message: 'Unable to reach the server to save your profile. Please try again.',
      };
    }
  },

  getMe: async () => {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(8000),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return { unreachable: true };
    if (res.status === 401) return { unauthorized: true };
    if (!res.ok) return { unreachable: true };
    return res.json();
  },

  // Admin
  getAdminStats: async () => {
    const res = await fetch(`${API_BASE}/admin/stats`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Stats unavailable (HTTP ${res.status})`);
    return res.json();
  },

  addAdminPackage: async (pkgData) => {
    const res = await fetch(`${API_BASE}/admin/packages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(pkgData),
    });
    if (!res.ok) throw new Error(`Could not save package (HTTP ${res.status})`);
    return res.json();
  },

  getAdminUsers: async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${API_BASE}/admin/users${query ? `?${query}` : ''}`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e = new Error(err.message || `Users unavailable (HTTP ${res.status})`);
      e.status = res.status;
      throw e;
    }
    return res.json();
  },

  getAdminBookings: async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(`${API_BASE}/admin/bookings${query ? `?${query}` : ''}`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e = new Error(err.message || `Bookings unavailable (HTTP ${res.status})`);
      e.status = res.status;
      throw e;
    }
    return res.json();
  },

  updateAdminBookingStatus: async (bookingId, status) => {
    const res = await fetch(`${API_BASE}/admin/bookings/${encodeURIComponent(bookingId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ status }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e = new Error(err.message || `Could not update status (HTTP ${res.status})`);
      e.status = res.status;
      throw e;
    }
    return res.json();
  },

  deleteAdminPackage: async (id) => {
    const res = await fetch(`${API_BASE}/admin/packages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error(`Could not delete package (HTTP ${res.status})`);
    return res.json();
  },

  // Reviews
  getReviews: async () => {
    try {
      const res = await fetch(`${API_BASE}/reviews`);
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      return data.data || data;
    } catch {
      return reviewsData;
    }
  },
};