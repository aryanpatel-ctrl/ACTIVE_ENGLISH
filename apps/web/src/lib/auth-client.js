const ACCESS_KEY = 'ielts_access_token';
const REFRESH_KEY = 'ielts_refresh_token';
const USER_KEY = 'ielts_auth_user';

export function getApiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
}

export function getStoredAuth() {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null, user: null };
  }

  const accessToken = localStorage.getItem(ACCESS_KEY);
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  let user = null;

  try {
    user = rawUser ? JSON.parse(rawUser) : null;
  } catch {
    user = null;
  }

  return { accessToken, refreshToken, user };
}

export function storeAuth({ user, tokens }) {
  localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function loginRequest(email, password) {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || 'Login failed';
    throw new Error(message);
  }

  return data;
}

export async function fetchMe(accessToken) {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error('Session expired');
  }

  return response.json();
}

export async function logoutRequest() {
  const { refreshToken } = getStoredAuth();
  if (refreshToken) {
    try {
      await fetch(`${getApiBaseUrl()}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // ignore network errors on logout
    }
  }
  clearAuth();
}

async function apiFetch(path, options = {}) {
  const { accessToken } = getStoredAuth();
  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || 'Request failed';
    throw new Error(message);
  }

  return data;
}

export function listUsers(role) {
  const query = role ? `?role=${encodeURIComponent(role)}` : '';
  return apiFetch(`/api/users${query}`);
}

export function createUser(payload) {
  return apiFetch('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUserStatus(userId, status) {
  return apiFetch(`/api/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function bulkImportStudents(students) {
  return apiFetch('/api/users/import/students', {
    method: 'POST',
    body: JSON.stringify({ students }),
  });
}

export function listPapers(filters = {}) {
  const params = new URLSearchParams();
  if (filters.skill) params.set('skill', filters.skill);
  if (filters.status) params.set('status', filters.status);
  const query = params.toString();
  return apiFetch(`/api/papers${query ? `?${query}` : ''}`);
}

export function getPaper(paperId) {
  return apiFetch(`/api/papers/${paperId}`);
}
