import type { CookieOptions } from 'express';

export const ACCESS_COOKIE = 'ielts_access';
export const REFRESH_COOKIE = 'ielts_refresh';
export const CSRF_COOKIE = 'ielts_csrf';

const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

function sameSite(): CookieOptions['sameSite'] {
  const explicit = (process.env.COOKIE_SAMESITE ?? '').toLowerCase();
  if (explicit === 'lax' || explicit === 'strict' || explicit === 'none') {
    return explicit as CookieOptions['sameSite'];
  }
  // In development, default to 'lax' so localhost HTTP requests retain cookies properly
  return isProduction() ? 'none' : 'lax';
}

function isSecure(site: CookieOptions['sameSite']): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return isProduction() || site === 'none';
}

export function authCookieOptions(
  maxAgeMs: number,
  httpOnly = true,
): CookieOptions {
  const site = sameSite();
  const secure = isSecure(site);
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
  const secure = isSecure(site);
  return {
    httpOnly: true,
    secure,
    sameSite: site,
    path: '/',
    maxAge: 0,
  };
}
