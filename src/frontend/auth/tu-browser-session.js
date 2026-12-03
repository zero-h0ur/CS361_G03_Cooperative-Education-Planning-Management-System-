export const TU_AUTH_STORAGE_KEYS = [
  'co-ed:access-token',
  'co-ed:auth-mode',
  'co-ed:tu-profile',
  'co-ed:tu-response'
];

export function isTuAuthActive(win = typeof window !== 'undefined' ? window : null) {
  try {
    return win?.sessionStorage?.getItem('co-ed:auth-mode') === 'tu-auth' &&
      Boolean(win?.sessionStorage?.getItem('co-ed:access-token'));
  } catch {
    return false;
  }
}

export function getTuAccessToken(win = typeof window !== 'undefined' ? window : null) {
  try {
    if (!isTuAuthActive(win)) return null;
    return win?.sessionStorage?.getItem('co-ed:access-token') || null;
  } catch {
    return null;
  }
}

export function clearTuAuthStorage(win = typeof window !== 'undefined' ? window : null) {
  for (const key of TU_AUTH_STORAGE_KEYS) {
    try { win?.sessionStorage?.removeItem(key); } catch {}
    try { win?.localStorage?.removeItem(key); } catch {}
  }
}
