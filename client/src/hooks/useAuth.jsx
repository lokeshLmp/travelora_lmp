import React, { createContext, useContext, useState, useEffect } from 'react';
import { storageService } from '../services/storageService';
import { api } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedUser = storageService.getUser();
    if (savedUser) {
      setUser(savedUser);
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const res = await api.login({ email, password });
    if (res.success && res.user) {
      setUser(res.user);
      storageService.setUser(res.user);
      if (res.token) storageService.setToken(res.token);
      return { success: true, user: res.user, demoFallback: Boolean(res.demoFallback) };
    }
    return { success: false, message: res.message || 'Invalid email or password.' };
  };

  const register = async (userData) => {
    const res = await api.register(userData);
    if (res.success && res.user) {
      setUser(res.user);
      storageService.setUser(res.user);
      if (res.token) storageService.setToken(res.token);
      return { success: true, user: res.user, demoFallback: Boolean(res.demoFallback) };
    }
    return { success: false, message: res.message || 'Registration failed.' };
  };

  const logout = () => {
    storageService.removeUser();
    setUser(null);
  };

  const updateProfile = async (updatedData) => {
    const merged = { ...(user || {}), ...updatedData };
    const res = await api.updateProfile(merged);
    if (!res.success) {
      return res;
    }
    const nextUser = res.user ? { ...merged, ...res.user } : merged;
    setUser(nextUser);
    storageService.setUser(nextUser);
    return { success: true, user: nextUser, localOnly: Boolean(res.localOnly) };
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>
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