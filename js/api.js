/* api.js - the data layer. It replaces storage.js: the ONLY file that talks to the backend.
   Everything else calls Api.something() and gets plain objects back.

   The backend speaks snake_case (first_name, created_at); the UI speaks camelCase (firstName, date).
   The normalize* helpers below translate in one place so the rest of the code never has to care. */

// ---- Dropdown lists. These defaults are replaced by /api/hostels and /api/categories when they load. ----
let HOSTELS = ['AWOLOWO', 'AJA NWACHUKWU', 'PRESIDENTIAL', 'BELLO', 'AKPABIO', 'MBANEFO', 'ALVAN IKOKWU'];
let CATEGORIES = ['Water Supply', 'Electricity', 'Plumbing', 'Sanitation', 'Security', 'Maintenance', 'Internet', 'Other'];
const STATUSES = ['Pending', 'In Progress', 'Resolved'];
const ALL_HOSTELS = 'All Hostels'; // audience value meaning "every hostel" (backend stores whatever we send)

const SESSION_KEY = 'hostel_session';

// ---------------------------------------------------------------- errors
class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status || 0; // 0 = never reached the server
  }
}

// ---------------------------------------------------------------- session (token + who is logged in)
function getSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    return s && s.token && s.user ? s : null;
  } catch (e) {
    return null;
  }
}
function setSession(session) { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
function clearSession() { localStorage.removeItem(SESSION_KEY); }

// Reads the expiry time out of the JWT so we can notice an expired login without calling the server.
function tokenExpired(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(part));
    return typeof payload.exp === 'number' && payload.exp * 1000 < Date.now() + 5000;
  } catch (e) {
    return false; // can't tell -> let the server decide
  }
}

function loginPageFor(role) { return role === 'admin' ? 'admin-login.html' : 'student-login.html'; }

// Called when the server says "your token is no good": clear it and go back to the right login page.
let redirectingToLogin = false;
function sessionExpired() {
  if (redirectingToLogin) return;
  redirectingToLogin = true;
  const s = getSession();
  clearSession();
  location.href = loginPageFor(s && s.user.role) + '?expired=1';
}

// ---------------------------------------------------------------- the one place that calls fetch()
// api('/api/x', { method, body, auth })  ->  parsed JSON  |  throws ApiError(message)
async function api(path, options) {
  const { method = 'GET', body, auth = true, redirectOn401 = true } = options || {};
  const cfg = window.APP_CONFIG || {};

  if (!cfg.API_BASE) {
    throw new ApiError('The backend address is not configured. Set PRODUCTION_API_URL in js/config.js.', 0);
  }

  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const s = getSession();
    if (s) headers.Authorization = 'Bearer ' + s.token;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.REQUEST_TIMEOUT_MS || 30000);

  let res;
  try {
    res = await fetch(cfg.API_BASE + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
  } catch (e) {
    throw new ApiError(
      e.name === 'AbortError'
        ? 'The server is taking too long to respond. It may be waking up - please try again in a moment.'
        : 'Cannot reach the server. Check your internet connection and try again.',
      0
    );
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try { payload = await res.json(); } catch (e) { /* non-JSON body (e.g. a proxy error page) */ }

  if (!res.ok || (payload && payload.success === false)) {
    if (res.status === 401 && auth && redirectOn401) sessionExpired();
    const fallback = res.status === 413 ? 'That upload is too large.' : 'Request failed (' + res.status + ').';
    throw new ApiError((payload && payload.message) || fallback, res.status);
  }
  return payload || {};
}

// ---------------------------------------------------------------- backend shape -> UI shape
const normalizeUser = u => ({
  id: u.id,
  firstName: u.first_name || '',
  email: u.email || '',
  phone: u.phone || '',
  photo: u.photo || '',
  role: u.role || 'student',
  registered: u.created_at || u.registered || null
});

const normalizeComplaint = c => ({
  id: c.id,
  title: c.title || '',
  hostel: c.hostel || '',
  category: c.category || '',
  description: c.description || '',
  status: c.status || 'Pending',
  date: c.created_at || c.date || null,
  studentName: c.student_name || ''
});

const normalizeNotice = n => ({
  id: n.id,
  title: n.title || '',
  content: n.content || '',
  // The backend defaults to "all" when no audience is sent; show that as "All Hostels"
  audience: !n.audience || String(n.audience).toLowerCase() === 'all' ? ALL_HOSTELS : n.audience,
  date: n.created_at || n.date || null
});

// Hostel/category rows may use any "name-like" column; pick the first one that exists.
const lookupName = row => {
  if (typeof row === 'string') return row;
  if (!row) return null;
  const v = row.name ?? row.hostel_name ?? row.category_name ?? row.title ?? row.label;
  return v ? String(v) : null;
};

// Fills HOSTELS / CATEGORIES from the backend. If a call fails or looks wrong we keep the defaults above.
async function loadLookups() {
  const [h, c] = await Promise.allSettled([
    api('/api/hostels', { auth: false }),
    api('/api/categories', { auth: false })
  ]);
  const names = r => (r.status === 'fulfilled' && Array.isArray(r.value.data))
    ? r.value.data.map(lookupName).filter(Boolean) : [];
  const hostels = names(h), categories = names(c);
  if (hostels.length) HOSTELS = hostels; else console.warn('[api] using built-in hostel list');
  if (categories.length) CATEGORIES = categories; else console.warn('[api] using built-in category list');
}

// ---------------------------------------------------------------- endpoints
const list = (res, fn) => (Array.isArray(res.data) ? res.data : []).map(fn);

const Api = {
  // --- auth (public) ---
  register: v => api('/api/auth/register', { method: 'POST', auth: false, body: v }),
  login: (email, password) => api('/api/auth/login', { method: 'POST', auth: false, body: { email, password } }),
  // The token goes in the header; a failure here must not bounce the user around, we just log out locally anyway.
  logout: () => api('/api/auth/logout', { method: 'POST', redirectOn401: false }),

  // --- profile ---
  me: async () => normalizeUser((await api('/api/me')).data),
  updateMe: async changes => normalizeUser((await api('/api/me', { method: 'PUT', body: changes })).data),

  // --- complaints (admin gets everyone's, a student gets their own) ---
  complaints: async () => list(await api('/api/complaints'), normalizeComplaint),
  createComplaint: async v => normalizeComplaint((await api('/api/complaints', { method: 'POST', body: v })).data),
  setComplaintStatus: (id, status) => api('/api/complaints/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status } }),
  deleteComplaint: id => api('/api/complaints/' + encodeURIComponent(id), { method: 'DELETE' }),

  // --- notices ---
  notices: async () => list(await api('/api/notices'), normalizeNotice),
  createNotice: async v => normalizeNotice((await api('/api/notices', { method: 'POST', body: v })).data),
  updateNotice: async (id, v) => normalizeNotice((await api('/api/notices/' + encodeURIComponent(id), { method: 'PUT', body: v })).data),
  deleteNotice: id => api('/api/notices/' + encodeURIComponent(id), { method: 'DELETE' }),

  // --- admin only ---
  students: async () => list(await api('/api/students'), normalizeUser)
};
