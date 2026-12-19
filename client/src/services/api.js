import { destinationsData } from '../data/destinations';
import { packagesData } from '../data/packages';
import { hotelsData } from '../data/hotels';
import { reviewsData } from '../data/reviews';
import { storageService } from './storageService';

// Empty by default: the React app calls the same server it was loaded from (Vite proxy in
// development, the Node server in production). Set VITE_API_BASE_URL only if the API lives elsewhere.
const API_BASE = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')}/api`;

const DEMO_ACCOUNTS = {
  'admin@travelora.com': {
    password: 'admin123',
    user: { id: 'usr-admin', name: 'Travelora Admin', email: 'admin@travelora.com', role: 'admin', phone: '+91 98765 43210' },
    token: 'demo-local-admin-session',
  },
  'user@travelora.com': {
    password: 'travelora123',
    user: { id: 'usr-demo-traveler', name: 'Aarav Sharma', email: 'user@travelora.com', role: 'user', phone: '+91 98765 01234' },
    token: 'demo-local-user-session',
  },
};

function authHeaders() {
  const token = storageService.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function isNetworkFailure(err) {
  return err instanceof TypeError || err?.name === 'TimeoutError' || err?.name === 'AbortError';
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

  // Fire-and-forget wake-up ping so Render's free Java service starts booting
  // while the user completes Steps 1-4 of checkout (throttled per tab).
  warmUpBookingService: () => {
    try {
      const last = Number(sessionStorage.getItem('travelora_java_warmup_ts') || 0);
      if (Date.now() - last < 4 * 60 * 1000) return;
      sessionStorage.setItem('travelora_java_warmup_ts', String(Date.now()));
      fetch(`${API_BASE}/java/health`, { signal: AbortSignal.timeout(15000) }).catch(() => {});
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
      res = await fetch(`${API_BASE}/java/bookings`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bookingPayload),
        signal: AbortSignal.timeout(65000),
      });
    } catch (err) {
      throw new Error(
        err && err.name === 'TimeoutError'
          ? 'The booking service is taking too long to respond (it may be waking up). Please try again in a minute.'
          : 'Could not reach the booking service. Please check your connection and try again.'
      );
    }

    const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const details = Array.isArray(data?.details) && data.details.length ? ` (${data.details.join('; ')})` : '';
      const fallback =
        res.status === 404
          ? 'Booking API endpoint was not found (HTTP 404). Make sure the Node.js server is deployed and serving /api/java.'
          : `Booking failed (HTTP ${res.status}).`;
      throw new Error(`${data?.message || fallback}${details}`);
    }
    if (!data || !data.bookingId) {
      throw new Error('The booking service returned an unexpected response. Your booking was not confirmed.');
    }
    return { ...data, _responseTimeMs: elapsedMs };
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
    const res = await fetch(`${API_BASE}/java/bookings/user/${encodeURIComponent(userId)}`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const err = new Error(data?.message || `Could not load bookings from server (HTTP ${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return res.json();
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

  // Auth: NEVER silently turn a real 401/400 rejection into a fake login!
  login: async (credentials) => {
    const email = (credentials.email || '').trim().toLowerCase();
    const password = credentials.password || '';
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(10000),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) {
          return { success: false, message: data.message || 'Invalid email or password.' };
        }
        return data;
      }
      // Static hosting returned HTML/404 instead of JSON API -> treat as offline demo fallback below
      if (!isNetworkFailure(new TypeError('API unavailable'))) {
        return { success: false, message: 'Authentication server is unavailable.' };
      }
    } catch (err) {
      if (!isNetworkFailure(err)) {
        return { success: false, message: err.message || 'Login failed.' };
      }
    }

    // Offline / static-host fallback: ONLY documented demo credentials are accepted.
    const demo = DEMO_ACCOUNTS[email];
    if (demo && demo.password === password) {
      return { success: true, user: demo.user, token: demo.token, demoFallback: true };
    }
    return {
      success: false,
      message: 'Server unreachable. Use demo credentials (user@travelora.com / travelora123 or admin@travelora.com / admin123).',
    };
  },

  register: async (userData) => {
    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
        signal: AbortSignal.timeout(10000),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (!res.ok) {
          return { success: false, message: data.message || 'Registration failed.' };
        }
        return data;
      }
    } catch (err) {
      if (!isNetworkFailure(err)) {
        return { success: false, message: err.message || 'Registration failed.' };
      }
    }

    // Offline demo fallback (clearly flagged)
    const email = (userData.email || '').trim().toLowerCase();
    return {
      success: true,
      demoFallback: true,
      user: {
        id: `usr-local-${email.replace(/[^a-z0-9]/g, '').slice(0, 12) || Date.now()}`,
        name: userData.name,
        email,
        phone: userData.phone || '',
        role: 'user',
      },
      token: 'demo-local-user-session',
    };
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
      if (res.status === 400 || res.status === 401) {
        const errData = await res.json().catch(() => ({}));
        return { success: false, message: errData.message || 'Could not update profile.' };
      }
    } catch {
      // Offline / static host: allow local profile persistence
    }
    return { success: true, user: updatedData, localOnly: true };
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