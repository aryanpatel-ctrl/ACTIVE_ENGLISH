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

  if (response.status === 401) {
    const nextAccessToken = await refreshAccessToken();
    if (!nextAccessToken) {
      throw new Error('Session expired');
    }
    const retry = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      headers: {
        Authorization: `Bearer ${nextAccessToken}`,
      },
    });
    if (!retry.ok) {
      throw new Error('Session expired');
    }
    return retry.json();
  }

  if (!response.ok) {
    throw new Error('Session expired');
  }

  return response.json();
}

export async function refreshAccessToken() {
  const { refreshToken, user } = getStoredAuth();
  if (!refreshToken) return null;

  const response = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) return null;

  const data = await response.json();
  const tokens = data.tokens ?? data;
  if (!tokens.accessToken || !tokens.refreshToken) return null;
  storeAuth({ user: data.user ?? user, tokens });
  return tokens.accessToken;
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

async function apiFetch(path, options = {}, allowRefresh = true) {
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

  if (response.status === 401 && allowRefresh) {
    const nextAccessToken = await refreshAccessToken();
    if (nextAccessToken) return apiFetch(path, options, false);
    clearAuth();
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || 'Request failed';
    throw new Error(message);
  }

  return data;
}

function queryString(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function getAdminOverview() {
  return apiFetch('/api/admin/overview');
}

export function listAdminAuditLogs(filters = {}) {
  return apiFetch(`/api/admin/audit-logs${queryString(filters)}`);
}

export function listUsers(filters = {}) {
  const normalized = typeof filters === 'string' ? { role: filters } : filters;
  return apiFetch(`/api/users${queryString(normalized)}`);
}

export function getUser(userId) {
  return apiFetch(`/api/users/${userId}`);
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
  return apiFetch(`/api/papers${queryString(filters)}`);
}

export function getPaper(paperId) {
  return apiFetch(`/api/papers/${paperId}`);
}

export function listCmsPassages() {
  return apiFetch('/api/cms/passages');
}

export function createCmsPassage(payload) {
  return apiFetch('/api/cms/passages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCmsPassage(passageId, payload) {
  return apiFetch(`/api/cms/passages/${passageId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCmsPassage(passageId) {
  return apiFetch(`/api/cms/passages/${passageId}`, { method: 'DELETE' });
}

export function publishCmsPaper(payload) {
  return apiFetch('/api/cms/papers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listCmsWritingTasks(taskType) {
  return apiFetch(`/api/cms/writing-tasks${queryString({ taskType })}`);
}

export function createCmsWritingTask(payload) {
  return apiFetch('/api/cms/writing-tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCmsWritingTask(taskId, payload) {
  return apiFetch(`/api/cms/writing-tasks/${taskId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCmsWritingTask(taskId) {
  return apiFetch(`/api/cms/writing-tasks/${taskId}`, { method: 'DELETE' });
}

export function publishCmsWritingPaper(payload) {
  return apiFetch('/api/cms/writing-papers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadCmsImage(file) {
  const { accessToken } = getStoredAuth();
  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const post = async (token) => {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch(`${getApiBaseUrl()}/api/cms/uploads/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  };

  let { response, data } = await post(accessToken);
  if (response.status === 401) {
    const nextAccessToken = await refreshAccessToken();
    if (!nextAccessToken) {
      clearAuth();
      throw new Error('Session expired');
    }
    ({ response, data } = await post(nextAccessToken));
  }

  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || 'Image upload failed';
    throw new Error(message);
  }

  return data;
}

export function listMockTests(filters = {}) {
  return apiFetch(`/api/mock-tests${queryString(filters)}`);
}

export function getMockTest(mockId) {
  return apiFetch(`/api/mock-tests/${mockId}`);
}

export function getMockReadiness(mockId) {
  return apiFetch(`/api/mock-tests/${mockId}/readiness`);
}

export function getMockResults(mockId) {
  return apiFetch(`/api/mock-tests/${mockId}/results`);
}

export function createMockTest(payload) {
  return apiFetch('/api/mock-tests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMockTest(mockId, payload) {
  return apiFetch(`/api/mock-tests/${mockId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function cancelMockTest(mockId) {
  return apiFetch(`/api/mock-tests/${mockId}/cancel`, { method: 'POST' });
}

export function launchMockTest(mockId) {
  return apiFetch(`/api/mock-tests/${mockId}/launch`, { method: 'POST' });
}

export function getStudentOverview() {
  return apiFetch('/api/student/overview');
}

export function getStudentProgress() {
  return apiFetch('/api/student/progress');
}

export function listStudentAssignments() {
  return apiFetch('/api/student/assignments');
}

export function getStudentAssignment(assignmentId) {
  return apiFetch(`/api/student/assignments/${assignmentId}`);
}

export function listStudentPracticePapers(skill) {
  return apiFetch(`/api/student/practice/papers${queryString({ skill })}`);
}

export function startAttempt(payload) {
  return apiFetch('/api/attempts/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getAttempt(attemptId) {
  return apiFetch(`/api/attempts/${attemptId}`);
}

export function getAttemptRemaining(attemptId) {
  return apiFetch(`/api/attempts/${attemptId}/remaining`);
}

export function autosaveAttemptAnswers(attemptId, answers) {
  return apiFetch(`/api/attempts/${attemptId}/answers`, {
    method: 'PUT',
    body: JSON.stringify({ answers }),
  });
}

export function autosaveAttemptEssay(attemptId, taskType, essayText, wordCount) {
  return apiFetch(`/api/attempts/${attemptId}/essay`, {
    method: 'PUT',
    body: JSON.stringify({ taskType, essayText, wordCount }),
  });
}

export function submitAttempt(attemptId) {
  return apiFetch(`/api/attempts/${attemptId}/submit`, {
    method: 'POST',
  });
}

export function logAttemptIntegrityEvent(attemptId, eventType, metadata) {
  return apiFetch(`/api/attempts/${attemptId}/integrity`, {
    method: 'POST',
    body: JSON.stringify({ eventType, metadata }),
  });
}

export function getFacultyOverview() {
  return apiFetch('/api/faculty/overview');
}

export function listFacultySubmissions(status = 'pending') {
  return apiFetch(`/api/faculty/submissions${queryString({ status })}`);
}

export function getFacultySubmission(submissionId) {
  return apiFetch(`/api/faculty/submissions/${submissionId}`);
}

export function claimFacultySubmission(submissionId) {
  return apiFetch(`/api/faculty/submissions/${submissionId}/claim`, {
    method: 'POST',
  });
}

export function scoreFacultySubmission(submissionId, payload) {
  return apiFetch(`/api/faculty/submissions/${submissionId}/score`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function listStudentNotifications() {
  return apiFetch('/api/student/notifications');
}

export function markStudentNotificationRead(notificationId) {
  return apiFetch(`/api/student/notifications/${notificationId}/read`, {
    method: 'POST',
  });
}

export function markAllStudentNotificationsRead() {
  return apiFetch('/api/student/notifications/read-all', {
    method: 'POST',
  });
}

export function listCmsListeningParts() {
  return apiFetch('/api/cms/listening-parts');
}

export function createCmsListeningPart(payload) {
  return apiFetch('/api/cms/listening-parts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCmsListeningPart(partId, payload) {
  return apiFetch(`/api/cms/listening-parts/${partId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCmsListeningPart(partId) {
  return apiFetch(`/api/cms/listening-parts/${partId}`, { method: 'DELETE' });
}

export function publishCmsListeningPaper(payload) {
  return apiFetch('/api/cms/listening-papers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadCmsAudio(file) {
  const { accessToken } = getStoredAuth();
  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const post = async (token) => {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch(`${getApiBaseUrl()}/api/cms/uploads/audio`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  };

  let { response, data } = await post(accessToken);
  if (response.status === 401) {
    const nextAccessToken = await refreshAccessToken();
    if (!nextAccessToken) {
      clearAuth();
      throw new Error('Session expired');
    }
    ({ response, data } = await post(nextAccessToken));
  }

  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || 'Audio upload failed';
    throw new Error(message);
  }

  return data;
}
