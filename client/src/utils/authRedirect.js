// Strictly validates post-authentication redirect targets to prevent open redirects
// and redirect loops back to /login or /signup. Default destination is the homepage ('/').
export function getSafeAuthRedirect(state, fallback = '/') {
  const raw = typeof state?.from === 'string'
    ? state.from
    : typeof state?.from?.pathname === 'string'
      ? `${state.from.pathname}${state.from.search || ''}`
      : '';

  const target = raw.trim();
  if (!target.startsWith('/') || target.startsWith('//')) {
    return fallback;
  }

  const pathname = target.split('?')[0].split('#')[0];
  if (pathname === '/login' || pathname === '/signup') {
    return fallback;
  }

  return target;
}
