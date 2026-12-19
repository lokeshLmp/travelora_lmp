import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const SCROLL_STORAGE_KEY = 'travelora_scroll_positions';

function readPositions() {
  try {
    const raw = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePosition(key, y) {
  if (!key) return;
  try {
    const positions = readPositions();
    positions[key] = y;
    const keys = Object.keys(positions);
    if (keys.length > 50) {
      delete positions[keys[0]];
    }
    sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(positions));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function scrollToHashTarget(hash) {
  const id = hash.replace(/^#/, '');
  if (!id) return false;
  const target = document.getElementById(decodeURIComponent(id));
  if (!target) return false;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

/**
 * Centralized route-transition and scroll-restoration manager.
 * - PUSH / REPLACE to a new pathname: resets scroll to top (or smooth-scrolls to #hash).
 * - POP (browser Back/Forward): restores the previous scroll position for that history entry.
 * - Preserves sticky headers and avoids interfering with modal body locks.
 */
export default function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const prevKeyRef = useRef(location.key);
  const prevPathnameRef = useRef(location.pathname);

  // Use manual restoration so React Router controls scroll timing reliably.
  useEffect(() => {
    if (!('scrollRestoration' in window.history)) return undefined;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  // Continuously record the current entry's scroll position (throttled with rAF).
  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        savePosition(prevKeyRef.current, window.scrollY);
        ticking = false;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      savePosition(prevKeyRef.current, window.scrollY);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useEffect(() => {
    const pathnameChanged = prevPathnameRef.current !== location.pathname;
    const currentKey = location.key;

    // Handle internal anchor hash navigation on any route change.
    if (location.hash) {
      const frame = window.requestAnimationFrame(() => {
        if (!scrollToHashTarget(location.hash)) {
          window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        }
      });
      prevKeyRef.current = currentKey;
      prevPathnameRef.current = location.pathname;
      return () => window.cancelAnimationFrame(frame);
    }

    if (navigationType === 'POP') {
      const positions = readPositions();
      const savedY = typeof positions[currentKey] === 'number' ? positions[currentKey] : 0;
      const frame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, left: 0, behavior: 'auto' });
      });
      prevKeyRef.current = currentKey;
      prevPathnameRef.current = location.pathname;
      return () => window.cancelAnimationFrame(frame);
    }

    // PUSH or REPLACE navigation to a different route starts cleanly at the top.
    if (pathnameChanged) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      // Second frame guard for layout shifts after images/content mount
      const frame = window.requestAnimationFrame(() => {
        if (!location.hash && pathnameChanged) {
          window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        }
      });
      prevKeyRef.current = currentKey;
      prevPathnameRef.current = location.pathname;
      return () => window.cancelAnimationFrame(frame);
    }

    prevKeyRef.current = currentKey;
    prevPathnameRef.current = location.pathname;
    return undefined;
  }, [location.pathname, location.hash, location.key, navigationType]);

  return null;
}