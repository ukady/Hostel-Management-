/* auth.js - registration, login and session handling against the real backend.
   Passwords are never stored in the browser; only the access token the server hands back is kept
   (see api.js -> setSession). Roles come from the server, so they cannot be faked from the console. */

const FLASH_KEY = 'hostel_auth_flash'; // message carried from the register page to the login page

// Returns { error } or { message }. Validation mirrors the backend rules (password >= 8 chars).
async function doRegister(v) {
  const name = v.firstName.trim();
  const email = v.email.trim().toLowerCase();
  if (name === '' || email === '' || v.password === '' || v.confirm === '') {   // || is the OR operator
    return { error: 'Please fill in all fields.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { return { error: 'Enter a valid email address.' }; }
  if (v.password.length < 8) { return { error: 'Password must be at least 8 characters.' }; }
  if (v.password !== v.confirm) { return { error: 'Passwords do not match.' }; }
  try {
    // The role is never sent: the server always creates students, so visitors cannot make admins
    const res = await Api.register({ first_name: name, email: email, password: v.password });
    return { message: res.message || 'Account created! Please log in.' };
  } catch (e) {
    return { error: e.message };
  }
}

// Returns an error message (string) or null when login succeeded.
async function doLogin(v, role) {
  const email = v.email.trim().toLowerCase();
  if (email === '' || v.password === '') { return 'Enter your email and password.'; }
  let res;
  try {
    res = await Api.login(email, v.password);
  } catch (e) {
    return e.message;
  }
  const user = res.user || {};
  const actual = user.role === 'admin' ? 'admin' : 'student';
  if (actual !== role) {
    // Nothing is saved, so the token from this login is simply dropped.
    return role === 'admin' ? 'This account is not an administrator.' : 'This is an admin account. Use Admin Login.';
  }
  setSession({
    token: res.token,
    refreshToken: res.refresh_token || null,
    user: { id: user.id, email: user.email, firstName: user.first_name || '', role: actual }
  });
  return null;
}

// Used by dashboards: returns the logged-in user or sends the visitor to the login page
function requireLogin(role) {
  const session = getSession();
  let user = null, expired = false;
  if (session !== null && session.user.role === role) {
    if (tokenExpired(session.token)) { expired = true; clearSession(); }
    else { user = session.user; }
  }
  if (user === null) {
    location.href = loginPageFor(role) + (expired ? '?expired=1' : '');
  }
  return user;
}

// Asks the server who this token belongs to. Returns the fresh profile, or null if it could not be checked.
// A rejected token (401) is already handled inside api(); here we only handle "valid login, wrong role".
async function verifySession(role) {
  try {
    const fresh = await Api.me();
    if (fresh.role !== role) {
      clearSession();
      location.href = loginPageFor(role);
      return null;
    }
    const s = getSession();
    if (s) { s.user.firstName = fresh.firstName || s.user.firstName; setSession(s); }
    return fresh;
  } catch (e) {
    return null; // a network hiccup should not log anyone out
  }
}

// Ends the session on the server (best effort, max 3 seconds) and always clears it locally.
async function logout() {
  await Promise.race([
    Api.logout().catch(function () {}),
    new Promise(function (resolve) { setTimeout(resolve, 3000); })
  ]);
  clearSession();
  location.href = 'index.html';
}

// DOM MANIPULATION: build an alert element and put it on the page
function showMessage(box, text, type) {
  box.innerHTML = '';
  const alertDiv = document.createElement('div');
  alertDiv.className = 'alert alert-' + type;
  alertDiv.textContent = text;          // textContent is safe: it never runs HTML
  box.appendChild(alertDiv);
}

document.addEventListener('DOMContentLoaded', function () {
  const form = document.getElementById('authForm');
  if (!form) { return; }                // this page has no auth form
  const box = document.getElementById('msg');

  // Messages that arrive from another page
  const carried = sessionStorage.getItem(FLASH_KEY);
  if (carried) {
    sessionStorage.removeItem(FLASH_KEY);
    showMessage(box, carried, 'success');
  } else if (location.search.indexOf('registered') !== -1) {
    showMessage(box, 'Account created! Please log in.', 'success');
  } else if (location.search.indexOf('expired') !== -1) {
    showMessage(box, 'Your session has expired. Please log in again.', 'warning');
  }

  // Already logged in? Skip the login form and go straight to the right dashboard.
  const existing = getSession();
  if (existing && form.dataset.mode === 'login' && existing.user.role === form.dataset.role && !tokenExpired(existing.token)) {
    location.replace(existing.user.role === 'admin' ? 'admin-dashboard.html' : 'student-dashboard.html');
    return;
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    const button = form.querySelector('button:not([type="button"])');
    if (button.disabled) { return; }    // ignore double-clicks while a request is running

    // Collect every named input into one object
    const values = {};
    for (let i = 0; i < form.elements.length; i++) {
      const field = form.elements[i];
      if (field.name) { values[field.name] = field.value; }
    }
    const mode = form.dataset.mode;
    const role = form.dataset.role;

    box.innerHTML = '';
    setBusy(button, true, mode === 'register' ? 'Creating account...' : 'Logging in...');

    if (mode === 'register') {
      const result = await doRegister(values);
      if (result.error) { showMessage(box, result.error, 'danger'); setBusy(button, false); return; }
      sessionStorage.setItem(FLASH_KEY, result.message);
      location.href = 'student-login.html';
      return;
    }

    const error = await doLogin(values, role);
    if (error) { showMessage(box, error, 'danger'); setBusy(button, false); return; }
    location.href = role === 'admin' ? 'admin-dashboard.html' : 'student-dashboard.html';
  });
});
