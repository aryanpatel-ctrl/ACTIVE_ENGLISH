import type { CookieOptions } from 'express';

export const ACCESS_COOKIE = 'ielts_access';
export const REFRESH_COOKIE = 'ielts_refresh';
export const CSRF_COOKIE = 'ielts_csrf';

const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function sameSite(): CookieOptions['sameSite'] {
  const value = (process.env.COOKIE_SAMESITE ?? 'none').toLowerCase();
  if (value === 'lax' || value === 'strict' || value === 'none') return value;
  return 'none';
}

export function authCookieOptions(
  maxAgeMs: number,
  httpOnly = true,
): CookieOptions {
  const site = sameSite();
  const secure =
    process.env.COOKIE_SECURE === 'true' ||
    process.env.NODE_ENV === 'production' ||
    site === 'none';
  return {
    httpOnly,
    secure,
    sameSite: site,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function accessCookieOptions() {
  return authCookieOptions(ACCESS_MAX_AGE_MS, true);
}

export function refreshCookieOptions() {
  return authCookieOptions(REFRESH_MAX_AGE_MS, true);
}

export function csrfCookieOptions() {
  return authCookieOptions(REFRESH_MAX_AGE_MS, false);
}

export function clearCookieOptions(): CookieOptions {
  const site = sameSite();
  const secure =
    process.env.COOKIE_SECURE === 'true' ||
    process.env.NODE_ENV === 'production' ||
    site === 'none';
  return {
    httpOnly: true,
    secure,
    sameSite: site,
    path: '/',
    maxAge: 0,
  };
}
