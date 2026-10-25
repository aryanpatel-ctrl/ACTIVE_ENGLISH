const USER_KEY = 'ielts_auth_user';
import { serverClock } from './server-clock';

const CSRF_KEY = 'ielts_csrf';
// /me is asked for by the shell and the page together (see fetchMe).
let meInFlight: Promise<any> | null = null;
let meCached: { data: any; expires: number } | null = null;
const LEGACY_ACCESS_KEY = 'ielts_access_token';
const LEGACY_REFRESH_KEY = 'ielts_refresh_token';

export function getApiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
}

function readCsrf() {
  if (typeof window === 'undefined') return '';
  return sessionStorage.getItem(CSRF_KEY) || '';
}

function storeCsrf(token: string) {
  if (typeof window === 'undefined' || !token) return;
  sessionStorage.setItem(CSRF_KEY, token);
}

export function getStoredAuth() {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null, user: null };
  }

  const rawUser = localStorage.getItem(USER_KEY);
  let user = null;
  try {
    user = rawUser ? JSON.parse(rawUser) : null;
  } catch {
    user = null;
  }

  return {
    accessToken: null,
    refreshToken: null,
    user,
    csrfToken: readCsrf(),
  };
}

export function storeAuth({ user, csrfToken }: { user?: unknown; csrfToken?: string }) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (csrfToken) storeCsrf(csrfToken);
  localStorage.removeItem(LEGACY_ACCESS_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
}

export function clearAuth() {
  // Signing out (or in as someone else) must never be answered from the last person's cached /me.
  meCached = null;
  meInFlight = null;
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LEGACY_ACCESS_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  sessionStorage.removeItem(CSRF_KEY);
}

function jsonError(data: { message?: string | string[] } | null | undefined, fallback: string) {
  return Array.isArray(data?.message)
    ? data.message.join(', ')
    : data?.message || fallback;
}

async function ensureCsrfToken() {
  if (readCsrf()) return readCsrf();
  const response = await fetch(`${getApiBaseUrl()}/api/auth/csrf`, {
    credentials: 'include',
  });
  const data = await response.json().catch(() => ({}));
  if (data.csrfToken) storeCsrf(data.csrfToken);
  return data.csrfToken || '';
}

function withCsrfHeaders(headers: Record<string, string> = {}, csrfToken: string) {
  const next: Record<string, string> = { ...headers };
  if (csrfToken) next['x-csrf-token'] = csrfToken;
  return next;
}

export async function loginRequest(email: string, password: string) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const response = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: normalizedEmail, password }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(jsonError(data, 'Login failed'));
  }

  storeAuth(data);
  return data;
}

// The shell and the page under it both ask who is signed in. One request answers both, and the
// answer is reused for a few seconds; a failure is never kept.
const ME_TTL_MS = 5_000;

export function fetchMe() {
  if (meCached && meCached.expires > Date.now()) return Promise.resolve(meCached.data);
  if (!meInFlight) {
    meInFlight = fetchMeFresh()
      .then((data) => {
        meCached = { data, expires: Date.now() + ME_TTL_MS };
        return data;
      })
      .finally(() => {
        meInFlight = null;
      });
  }
  return meInFlight;
}

async function fetchMeFresh() {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
    credentials: 'include',
  });

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      throw new Error('Session expired');
    }
    const retry = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      credentials: 'include',
    });
    if (!retry.ok) {
      throw new Error('Session expired');
    }
  const data = await retry.json();
    const { csrfToken, ...user } = data;
    storeAuth({ user, csrfToken });
    return data;
  }

  if (!response.ok) {
    throw new Error('Session expired');
  }

  const data = await response.json();
  const { csrfToken, ...user } = data;
  storeAuth({ user, csrfToken });
  return data;
}

// The API rotates refresh tokens (each works once). When several requests meet an
// expired login together (the heartbeat, the poll, an autosave...), every one of
// them used to send its own refresh: the first succeeded and the rest failed,
// which logged the student out in the middle of the exam. They now share one.
let refreshInFlight: Promise<true | null> | null = null;
// Counts successful refreshes, so a request can tell whether one finished while it
// was in flight (a timestamp cannot: two events can share a millisecond).
let refreshGeneration = 0;

async function runRefresh() {
  const csrfToken = await ensureCsrfToken();
  const response = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: withCsrfHeaders({ 'Content-Type': 'application/json' }, csrfToken),
    body: JSON.stringify({}),
  });
  if (!response.ok) return null;

  const data = await response.json().catch(() => ({}));
  storeAuth(data);
  refreshGeneration += 1;
  return true;
}

export function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = runRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export async function logoutRequest() {
  // Logout needs the CSRF token like every other write, so another site cannot end a session.
  const send = async (csrfToken: string) =>
    fetch(`${getApiBaseUrl()}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: withCsrfHeaders({ 'Content-Type': 'application/json' }, csrfToken),
      body: JSON.stringify({}),
    });
  try {
    let response = await send(await ensureCsrfToken());
    if (response.status === 403) {
      // A stale token (the cookie was renewed elsewhere): fetch a fresh one and try once more.
      sessionStorage.removeItem(CSRF_KEY);
      response = await send(await ensureCsrfToken());
    }
  } catch {
    // ignore network errors on logout
  }
  clearAuth();
}

/** How long exam calls may take before they are abandoned (see `timeoutMs`). */
const EXAM_SAVE_TIMEOUT_MS = 15_000;
const EXAM_POLL_TIMEOUT_MS = 10_000;

/**
 * options.timeoutMs gives up on a request that gets no answer, so one hung
 * request cannot leave the exam on "Saving…" forever; the caller's retry logic
 * then takes over.
 */
type ApiOptions = Omit<RequestInit, 'headers'> & { timeoutMs?: number; headers?: Record<string, string> };

async function apiFetch(path: string, options: ApiOptions = {}, allowRefresh = true, retriedCsrf = false) {
  const { timeoutMs, ...fetchOptions } = options;
  const csrfToken = await ensureCsrfToken();
  const headers = {
    ...(fetchOptions.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...withCsrfHeaders(fetchOptions.headers || {}, csrfToken),
  };

  const controller = timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  const generationAtStart = refreshGeneration;
  let response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...fetchOptions,
      credentials: 'include',
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch (err) {
    // "network" means the request never got an answer (no connection, or it timed out), as opposed
    // to the server answering no. The exam keeps going offline on the first, and reports the second.
    if (controller?.signal.aborted) {
      throw Object.assign(new Error('The server took too long to respond'), { network: true });
    }
    throw Object.assign(err instanceof Error ? err : new Error(String(err)), { network: true });
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (response.status === 401 && allowRefresh) {
    // If a refresh finished after this request was sent, its 401 was for the old
    // login: just retry with the new one instead of refreshing a second time.
    const refreshed =
      refreshGeneration !== generationAtStart ? true : await refreshAccessToken();
    if (refreshed) return apiFetch(path, options, false, retriedCsrf);
    clearAuth();
    throw new Error('Session expired');
  }

  // A rejected CSRF token (another tab signed in or rotated it) used to fail every
  // save until the page was reloaded. Fetch a fresh token and try once more.
  if (response.status === 403 && !retriedCsrf) {
    const peek = typeof response.clone === 'function' ? response.clone() : response;
    const body = await peek.json().catch(() => ({}));
    if (/csrf/i.test(String(body?.message ?? ''))) {
      sessionStorage.removeItem(CSRF_KEY);
      return apiFetch(path, options, allowRefresh, true);
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(jsonError(data, 'Request failed')), { status: response.status });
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

export function getUser(userId: string) {
  return apiFetch(`/api/users/${userId}`);
}

export function createUser(payload: Record<string, unknown>) {
  return apiFetch('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUserStatus(userId: string, status: string) {
  return apiFetch(`/api/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function bulkImportStudents(students: Array<{ fullName: string; email: string; password: string }>) {
  return apiFetch('/api/users/import/students', {
    method: 'POST',
    body: JSON.stringify({ students }),
  });
}

export function listPapers(filters = {}) {
  return apiFetch(`/api/papers${queryString(filters)}`);
}

export function getPaper(paperId: string) {
  return apiFetch(`/api/papers/${paperId}`);
}

export function listCmsPassages() {
  return apiFetch('/api/cms/passages');
}

export function getCmsPassage(passageId: string) {
  return apiFetch(`/api/cms/passages/${passageId}`);
}

export function createCmsPassage(payload: Record<string, unknown>) {
  return apiFetch('/api/cms/passages', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCmsPassage(passageId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/cms/passages/${passageId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCmsPassage(passageId: string) {
  return apiFetch(`/api/cms/passages/${passageId}`, { method: 'DELETE' });
}

export function publishCmsPaper(payload: Record<string, unknown>) {
  return apiFetch('/api/cms/papers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listCmsWritingTasks(taskType: string) {
  return apiFetch(`/api/cms/writing-tasks${queryString({ taskType })}`);
}

export function createCmsWritingTask(payload: Record<string, unknown>) {
  return apiFetch('/api/cms/writing-tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCmsWritingTask(taskId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/cms/writing-tasks/${taskId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCmsWritingTask(taskId: string) {
  return apiFetch(`/api/cms/writing-tasks/${taskId}`, { method: 'DELETE' });
}

export function publishCmsWritingPaper(payload: Record<string, unknown>) {
  return apiFetch('/api/cms/writing-papers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadCmsImage(file: File | Blob) {
  const csrfToken = await ensureCsrfToken();
  const post = () => {
    const body = new FormData();
    body.append('file', file);
    return fetch(`${getApiBaseUrl()}/api/cms/uploads/image`, {
      method: 'POST',
      credentials: 'include',
      headers: withCsrfHeaders({}, csrfToken),
      body,
    });
  };

  let response = await post();
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      clearAuth();
      throw new Error('Session expired');
    }
    response = await post();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(jsonError(data, 'Image upload failed'));
  }
  return data;
}

export function listMockTests(filters = {}) {
  return apiFetch(`/api/mock-tests${queryString(filters)}`);
}

export function getMockTest(mockId: string) {
  return apiFetch(`/api/mock-tests/${mockId}`);
}

export function getMockReadiness(mockId: string) {
  return apiFetch(`/api/mock-tests/${mockId}/readiness`);
}

export function getMockResults(mockId: string) {
  return apiFetch(`/api/mock-tests/${mockId}/results`);
}

export function createMockTest(payload: Record<string, unknown>) {
  return apiFetch('/api/mock-tests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMockTest(mockId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/mock-tests/${mockId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function cancelMockTest(mockId: string) {
  return apiFetch(`/api/mock-tests/${mockId}/cancel`, { method: 'POST' });
}

export function releaseMockResults(mockId: string) {
  return apiFetch(`/api/mock-tests/${mockId}/release`, { method: 'POST' });
}

export function resendMockResult(mockId: string, assignmentId: string) {
  return apiFetch(`/api/mock-tests/${mockId}/assignments/${assignmentId}/resend-result`, { method: 'POST' });
}

export function launchMockTest(mockId: string) {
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

export function getStudentAssignment(assignmentId: string) {
  return apiFetch(`/api/student/assignments/${assignmentId}`);
}

export function listStudentPracticePapers(skill: string) {
  return apiFetch(`/api/student/practice/papers${queryString({ skill })}`);
}

export function startAttempt(payload: Record<string, unknown>) {
  return apiFetch('/api/attempts/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getAttempt(attemptId: string) {
  return apiFetch(`/api/attempts/${attemptId}`);
}

export function getAttemptRemaining(attemptId: string) {
  return apiFetch(`/api/attempts/${attemptId}/remaining`, { timeoutMs: EXAM_POLL_TIMEOUT_MS });
}

export function autosaveAttemptAnswers(attemptId: string, answers: unknown[]) {
  return apiFetch(`/api/attempts/${attemptId}/answers`, {
    method: 'PUT',
    body: JSON.stringify({ answers }),
    timeoutMs: EXAM_SAVE_TIMEOUT_MS,
  });
}

export function autosaveAttemptEssay(attemptId: string, taskType: string, essayText: string, wordCount: number) {
  return apiFetch(`/api/attempts/${attemptId}/essay`, {
    method: 'PUT',
    body: JSON.stringify({ taskType, essayText, wordCount }),
    timeoutMs: EXAM_SAVE_TIMEOUT_MS,
  });
}

/** Answers and essays captured offline, sent after the deadline (the server decides whether to keep them). */
export function lateSyncAttempt(attemptId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/attempts/${attemptId}/late-sync`, {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: EXAM_SAVE_TIMEOUT_MS,
  });
}

export function submitAttempt(attemptId: string) {
  return apiFetch(`/api/attempts/${attemptId}/submit`, {
    method: 'POST',
  });
}

// Integrity events (tab switches, copy and paste attempts) that could not be sent are kept on the device
// and sent when the connection returns, marked offline with when they happened (plan 2.3). They are
// removed with the rest of the sitting.
const INTEGRITY_PREFIX = 'ielts_exam_integrity:';
const INTEGRITY_QUEUE_MAX = 200;

function readIntegrityQueue(attemptId: string) {
  try {
    const parsed = JSON.parse(localStorage.getItem(`${INTEGRITY_PREFIX}${attemptId}`) || 'null');
    return Array.isArray(parsed?.events) ? parsed.events : [];
  } catch {
    return [];
  }
}

function writeIntegrityQueue(attemptId: string, events: unknown[]) {
  try {
    if (!events.length) localStorage.removeItem(`${INTEGRITY_PREFIX}${attemptId}`);
    else localStorage.setItem(`${INTEGRITY_PREFIX}${attemptId}`, JSON.stringify({ events, touchedAt: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

export function clearQueuedIntegrity(attemptId: string) {
  writeIntegrityQueue(attemptId, []);
}

const integrityReplaying = new Set();

/** Send the events that were waiting, oldest first. Stops at the first connection failure. */
export async function replayQueuedIntegrity(attemptId: string) {
  if (integrityReplaying.has(attemptId)) return;
  integrityReplaying.add(attemptId);
  try {
    let events = readIntegrityQueue(attemptId);
    while (events.length) {
      const [next, ...rest] = events;
      try {
        await apiFetch(`/api/attempts/${attemptId}/integrity`, {
          method: 'POST',
          body: JSON.stringify({ eventType: next.eventType, metadata: next.metadata }),
        });
      } catch (err) {
        if ((err as { network?: boolean })?.network) return; // still offline: keep what is left
        // The server refused (the attempt is closed): the rest cannot be accepted either.
        writeIntegrityQueue(attemptId, []);
        return;
      }
      events = rest;
      writeIntegrityQueue(attemptId, events);
    }
  } finally {
    integrityReplaying.delete(attemptId);
  }
}

export async function logAttemptIntegrityEvent(attemptId: string, eventType: string, metadata?: Record<string, unknown>) {
  try {
    const reply = await apiFetch(`/api/attempts/${attemptId}/integrity`, {
      method: 'POST',
      body: JSON.stringify({ eventType, metadata }),
    });
    if (readIntegrityQueue(attemptId).length) void replayQueuedIntegrity(attemptId);
    return reply;
  } catch (err) {
    if ((err as { network?: boolean })?.network) {
      const events = [
        ...readIntegrityQueue(attemptId),
        {
          eventType,
          metadata: { ...(metadata ?? {}), offline: true, occurredAt: new Date(serverClock.now()).toISOString() },
        },
      ].slice(-INTEGRITY_QUEUE_MAX);
      writeIntegrityQueue(attemptId, events);
    }
    throw err;
  }
}

export function getFacultyOverview() {
  return apiFetch('/api/faculty/overview');
}

export function listFacultySubmissions(status = 'pending') {
  return apiFetch(`/api/faculty/submissions${queryString({ status })}`);
}

export function getFacultySubmission(submissionId: string) {
  return apiFetch(`/api/faculty/submissions/${submissionId}`);
}

export function claimFacultySubmission(submissionId: string) {
  return apiFetch(`/api/faculty/submissions/${submissionId}/claim`, {
    method: 'POST',
  });
}

export function scoreFacultySubmission(submissionId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/faculty/submissions/${submissionId}/score`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function listStudentNotifications() {
  return apiFetch('/api/student/notifications');
}

export function markStudentNotificationRead(notificationId: string) {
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

export function getCmsListeningPart(partId: string) {
  return apiFetch(`/api/cms/listening-parts/${partId}`);
}

export function createCmsListeningPart(payload: Record<string, unknown>) {
  return apiFetch('/api/cms/listening-parts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCmsListeningPart(partId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/cms/listening-parts/${partId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteCmsListeningPart(partId: string) {
  return apiFetch(`/api/cms/listening-parts/${partId}`, { method: 'DELETE' });
}

export function publishCmsListeningPaper(payload: Record<string, unknown>) {
  return apiFetch('/api/cms/listening-papers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadCmsAudio(file: File | Blob) {
  const csrfToken = await ensureCsrfToken();
  const post = () => {
    const body = new FormData();
    body.append('file', file);
    return fetch(`${getApiBaseUrl()}/api/cms/uploads/audio`, {
      method: 'POST',
      credentials: 'include',
      headers: withCsrfHeaders({}, csrfToken),
      body,
    });
  };

  let response = await post();
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      clearAuth();
      throw new Error('Session expired');
    }
    response = await post();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(jsonError(data, 'Audio upload failed'));
  }
  return data;
}

export function forgotPasswordRequest(email: string) {
  return fetch(`${getApiBaseUrl()}/api/auth/forgot-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(jsonError(data, 'Could not send reset email'));
    return data;
  });
}

export function resetPasswordRequest(token: string, password: string) {
  return fetch(`${getApiBaseUrl()}/api/auth/reset-password`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(jsonError(data, 'Could not reset password'));
    return data;
  });
}

export function updateProfile(payload: Record<string, unknown>) {
  return apiFetch('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function changePassword(payload: Record<string, unknown>) {
  return apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePaper(paperId: string, payload: Record<string, unknown>) {
  return apiFetch(`/api/papers/${paperId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function heartbeatAttempt(attemptId: string) {
  return apiFetch(`/api/attempts/${attemptId}/heartbeat`, {
    method: 'POST',
    timeoutMs: EXAM_POLL_TIMEOUT_MS,
  });
}

export function leaveAttempt(attemptId: string) {
  return apiFetch(`/api/attempts/${attemptId}/leave`, { method: 'POST' });
}

export function beaconLeaveAttempt(attemptId: string) {
  if (typeof navigator === 'undefined' || !attemptId) return;
  // A beacon cannot set headers, so the token travels in the body (never in the URL, where it would
  // end up in access logs). The server accepts a body token on this one route.
  const url = `${getApiBaseUrl()}/api/attempts/${attemptId}/leave`;
  try {
    navigator.sendBeacon(url, new Blob([JSON.stringify({ csrf: readCsrf() })], { type: 'application/json' }));
  } catch {
    void leaveAttempt(attemptId);
  }
}

export function getAdminStudent(studentId: string) {
  return apiFetch(`/api/admin/students/${studentId}`);
}

export function getAdminAttempt(attemptId: string) {
  return apiFetch(`/api/admin/attempts/${attemptId}`);
}

export function getFacultySkillResults() {
  return apiFetch('/api/faculty/results');
}
