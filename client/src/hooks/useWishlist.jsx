import React, { createContext, useContext, useState, useEffect } from 'react';
import { storageService } from '../services/storageService';
import { useAuth } from './useAuth';

const WishlistContext = createContext(null);

export const WishlistProvider = ({ children }) => {
  const { user } = useAuth();
  const scopeId = user?.id || 'guest-user';
  const [wishlist, setWishlist] = useState([]);

  // Reload wishlist whenever the active account changes so data never leaks across users.
  useEffect(() => {
    setWishlist(storageService.getWishlist(scopeId));
  }, [scopeId]);

  const toggleWishlist = (item) => {
    setWishlist((prev) => {
      const exists = prev.some((i) => i.id === item.id);
      const updated = exists ? prev.filter((i) => i.id !== item.id) : [...prev, item];
      storageService.setWishlist(updated, scopeId);
      return updated;
    });
  };

  const isInWishlist = (id) => wishlist.some((i) => i.id === id);

  const removeFromWishlist = (id) => {
    setWishlist((prev) => {
      const updated = prev.filter((i) => i.id !== id);
      storageService.setWishlist(updated, scopeId);
      return updated;
    });
  };

  return (
    <WishlistContext.Provider value={{ wishlist, toggleWishlist, isInWishlist, removeFromWishlist }}>
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = () => {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
};