// Local Storage Helper (user-scoped so accounts never leak data into each other)

const STORAGE_KEYS = {
  USER: 'travelora_user',
  TOKEN: 'travelora_token',
  BOOKINGS_PREFIX: 'travelora_bookings_',
  WISHLIST_PREFIX: 'travelora_wishlist_',
  PREFERENCES_PREFIX: 'travelora_preferences_',
  CUSTOM_PACKAGES: 'travelora_custom_packages',
};

const DEFAULT_PREFERENCES = {
  budget: '₹20,000 - ₹50,000',
  destinationType: 'Beach & Nature',
  travelStyle: 'Comfort & Luxury',
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('[Travelora storage]', e);
  }
}

function resolveUserId(userId) {
  if (userId) return String(userId);
  const user = readJSON(STORAGE_KEYS.USER, null);
  return user && user.id ? String(user.id) : 'guest-user';
}

export const storageService = {
  getUser: () => readJSON(STORAGE_KEYS.USER, null),
  setUser: (user) => writeJSON(STORAGE_KEYS.USER, user),
  removeUser: () => {
    try {
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
    } catch {}
  },

  getToken: () => {
    try {
      return localStorage.getItem(STORAGE_KEYS.TOKEN);
    } catch {
      return null;
    }
  },
  setToken: (token) => {
    try {
      localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    } catch {}
  },

  getBookings: (userId) => {
    const scope = resolveUserId(userId);
    const list = readJSON(`${STORAGE_KEYS.BOOKINGS_PREFIX}${scope}`, []);
    return Array.isArray(list) ? list : [];
  },
  saveBooking: (newBooking, userId) => {
    const scope = resolveUserId(userId || newBooking?.userId);
    const key = `${STORAGE_KEYS.BOOKINGS_PREFIX}${scope}`;
    const bookingKey = newBooking?.bookingId || newBooking?.id;
    const existing = storageService.getBookings(scope);
    const normalized = { ...newBooking, id: bookingKey, bookingId: bookingKey };
    const updated = [
      normalized,
      ...existing.filter((b) => (b.bookingId || b.id) !== bookingKey),
    ];
    writeJSON(key, updated);
    return updated;
  },
  mergeBookings: (remoteBookings = [], userId) => {
    const scope = resolveUserId(userId);
    const local = storageService.getBookings(scope);
    const byId = new Map();
    for (const b of local) {
      const id = b.bookingId || b.id;
      if (id) byId.set(id, { ...b, id, bookingId: id });
    }
    for (const b of remoteBookings) {
      const id = b.bookingId || b.id;
      if (id) {
        const prev = byId.get(id);
        byId.set(id, { ...(prev || {}), ...b, id, bookingId: id });
      }
    }
    const merged = Array.from(byId.values()).sort((a, b) => {
      const ta = new Date(a.createdAt || a.travelDate || 0).getTime();
      const tb = new Date(b.createdAt || b.travelDate || 0).getTime();
      return tb - ta;
    });
    writeJSON(`${STORAGE_KEYS.BOOKINGS_PREFIX}${scope}`, merged);
    return merged;
  },
  cancelBooking: (bookingId, userId) => {
    const scope = resolveUserId(userId);
    const existing = storageService.getBookings(scope);
    const updated = existing.map((b) =>
      (b.bookingId || b.id) === bookingId ? { ...b, status: 'CANCELLED' } : b
    );
    writeJSON(`${STORAGE_KEYS.BOOKINGS_PREFIX}${scope}`, updated);
    return updated;
  },

  getWishlist: (userId) => {
    const scope = resolveUserId(userId);
    const list = readJSON(`${STORAGE_KEYS.WISHLIST_PREFIX}${scope}`, []);
    return Array.isArray(list) ? list : [];
  },
  setWishlist: (list, userId) => {
    const scope = resolveUserId(userId);
    writeJSON(`${STORAGE_KEYS.WISHLIST_PREFIX}${scope}`, Array.isArray(list) ? list : []);
  },

  getPreferences: (userId) => {
    const scope = resolveUserId(userId);
    return readJSON(`${STORAGE_KEYS.PREFERENCES_PREFIX}${scope}`, { ...DEFAULT_PREFERENCES });
  },
  setPreferences: (pref, userId) => {
    const scope = resolveUserId(userId);
    writeJSON(`${STORAGE_KEYS.PREFERENCES_PREFIX}${scope}`, pref);
  },

  getCustomPackages: () => {
    const list = readJSON(STORAGE_KEYS.CUSTOM_PACKAGES, null);
    return Array.isArray(list) ? list : null;
  },
  setCustomPackages: (packages) => {
    writeJSON(STORAGE_KEYS.CUSTOM_PACKAGES, packages);
  },
};