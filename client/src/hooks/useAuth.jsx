import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { storageService } from '../services/storageService';
import { api } from '../services/api';

const AuthContext = createContext(null);

function isLocalSessionToken(token) {
  return typeof token === 'string' && token.startsWith('demo-local-');
}

// Client-side structural/expiry check only (server always verifies the cryptographic signature).
function isJwtStructurallyValidAndUnexpired(token) {
  if (typeof token !== 'string' || !token.trim() || isLocalSessionToken(token)) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (!payload || typeof payload !== 'object') return false;
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isLocalSession, setIsLocalSession] = useState(false);
  // Monotonic counter prevents stale mount getMe() responses from overwriting a newer login/register/logout.
  const authVersionRef = useRef(0);

  useEffect(() => {
    let active = true;
    const versionAtStart = authVersionRef.current;
    const savedUser = storageService.getUser();
    const token = storageService.getToken();

    if (!savedUser || !token || !isJwtStructurallyValidAndUnexpired(token)) {
      if (savedUser || token) {
        storageService.removeUser();
      }
      setUser(null);
      setIsLocalSession(false);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setUser(savedUser);
    setIsLocalSession(false);

    api
      .getMe()
      .then((res) => {
        if (!active || authVersionRef.current !== versionAtStart) return;
        if (res?.unauthorized) {
          storageService.removeUser();
          setUser(null);
          setIsLocalSession(false);
        } else if (res?.success && res.user) {
          storageService.setUser(res.user);
          setUser(res.user);
          setIsLocalSession(false);
        }
      })
      .catch(() => {
        // Keep structurally valid session during transient network failure; protected API calls verify on server.
      })
      .finally(() => {
        if (active && authVersionRef.current === versionAtStart) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const establishSession = useCallback((nextUser, nextToken) => {
    if (!nextUser || !isJwtStructurallyValidAndUnexpired(nextToken)) {
      return false;
    }
    authVersionRef.current += 1;
    // Persist token before updating React state so effects triggered by user immediately send Authorization.
    storageService.setToken(nextToken);
    storageService.setUser(nextUser);
    setUser(nextUser);
    setIsLocalSession(false);
    setLoading(false);
    return true;
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.login({ email, password });
    if (res?.success && establishSession(res.user, res.token)) {
      return { success: true, user: res.user };
    }
    return {
      success: false,
      code: res?.code || 'INVALID_CREDENTIALS',
      message: res?.message || 'Invalid email or password.',
    };
  }, [establishSession]);

  const register = useCallback(async (userData) => {
    const res = await api.register(userData);
    if (res?.success && establishSession(res.user, res.token)) {
      return { success: true, user: res.user };
    }
    return {
      success: false,
      code: res?.code || 'REGISTRATION_FAILED',
      message: res?.message || 'Registration failed. Please try again.',
    };
  }, [establishSession]);

  const logout = useCallback(() => {
    authVersionRef.current += 1;
    storageService.removeUser();
    setUser(null);
    setIsLocalSession(false);
    setLoading(false);
  }, []);

  const updateProfile = useCallback(async (updatedData) => {
    const merged = { ...(user || {}), ...updatedData };
    const res = await api.updateProfile(merged);
    if (!res.success) return res;
    const nextUser = res.user ? { ...merged, ...res.user } : merged;
    setUser(nextUser);
    storageService.setUser(nextUser);
    return { success: true, user: nextUser, localOnly: Boolean(res.localOnly) };
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, loading, isLocalSession, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
