// app.js - helpers shared by student and admin pages (rendering, modals, lists).
// Data now comes from the backend (see api.js); these helpers only draw what they are given.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); // always escape user text
const fmt = d => {
  const t = d ? new Date(d) : null;
  return t && !isNaN(t) ? t.toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }) : '\u2014';
};
const badge = s => `<span class="badge ${({'Pending':'text-bg-warning','In Progress':'text-bg-info','Resolved':'text-bg-success'})[s] || 'text-bg-secondary'}">${esc(s)}</span>`;
const opts = (list, sel) => list.map(o => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('');
let pendingFlash = null;

function flash(msg, type) {
  if (!type) { type = 'success'; }
  const box = document.getElementById('flash');
  box.innerHTML = '';
  const alertDiv = document.createElement('div');          // DOM: create elements...
  alertDiv.className = 'alert alert-' + type + ' alert-dismissible';
  alertDiv.textContent = msg;
  const closeBtn = document.createElement('button');
  closeBtn.className = 'btn-close';
  closeBtn.setAttribute('data-bs-dismiss', 'alert');
  alertDiv.appendChild(closeBtn);                          // ...and add them to the page
  box.appendChild(alertDiv);
  scrollTo(0, 0);
}
// Shown after the next page view loads (used after redirects)
function flashNext(msg) { pendingFlash = msg; }

function modal(html) {
  let m = document.getElementById('appModal');
  if (!m) { document.body.insertAdjacentHTML('beforeend', '<div class="modal fade" id="appModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><div class="modal-content"></div></div></div>'); m = document.getElementById('appModal'); }
  m.querySelector('.modal-content').innerHTML = html;
  const b = bootstrap.Modal.getOrCreateInstance(m); b.show();
  return { el:m, hide:() => b.hide() };
}
function confirmBox(msg, onYes) {
  const m = modal(`<div class="modal-body"><p class="mb-0"><i class="bi bi-exclamation-triangle text-danger"></i> ${esc(msg)}</p></div><div class="modal-footer"><button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-danger" id="yes">Delete</button></div>`);
  m.el.querySelector('#yes').addEventListener('click', () => { m.hide(); onYes(); });
}

// ---- loading / error states (every page now waits for the network) ----
const loadingHtml = () => '<div class="text-center text-muted py-5"><div class="spinner-border" role="status" aria-hidden="true"></div><div class="mt-2 small">Loading&hellip;</div></div>';

function showError(root, err, retry) {
  root.innerHTML = `<div class="alert alert-danger d-flex justify-content-between align-items-center flex-wrap gap-2" role="alert"><span><i class="bi bi-exclamation-octagon"></i> ${esc(err && err.message ? err.message : 'Something went wrong.')}</span><button class="btn btn-sm btn-outline-danger" id="retry">Try again</button></div>`;
  root.querySelector('#retry').addEventListener('click', retry);
}

// Disables a button and shows a spinner while a request is running.
function setBusy(btn, busy, busyText) {
  if (!btn) return;
  if (busy) {
    btn.dataset.label = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> ' + esc(busyText || 'Please wait...');
  } else {
    btn.disabled = false;
    if (btn.dataset.label !== undefined) btn.innerHTML = btn.dataset.label;
  }
}

// ---- statistics: always calculated from the records the backend returned ----
function counts(complaints) {
  let pending = 0, progress = 0, resolved = 0;              // number variables
  for (let i = 0; i < complaints.length; i++) {
    const status = complaints[i].status;
    if (status === 'Pending') { pending++; }
    else if (status === 'In Progress') { progress++; }
    else if (status === 'Resolved') { resolved++; }
  }
  return { total:complaints.length, pending:pending, progress:progress, resolved:resolved };
}
// extra (admin only) = { students: number|null, notices: number|null }; null means "could not load" and shows a dash
function statCards(admin, complaints, extra) {
  const c = counts(complaints);
  const items = [
    ['bi-clipboard-data', admin ? 'Total Complaints' : 'My Complaints', c.total],
    ['bi-hourglass-split', 'Pending Complaints', c.pending],
    ['bi-gear', 'Complaints In Progress', c.progress],
    ['bi-check-circle', 'Resolved Complaints', c.resolved]
  ];
  if (admin) {
    const e = extra || {};
    items.push(['bi-people', 'Registered Students', e.students ?? '\u2014']);
    items.push(['bi-megaphone', 'Total Notices', e.notices ?? '\u2014']);
  }
  const col = admin ? 'col-6 col-lg-4' : 'col-6 col-lg-3';  // ternary: short if/else
  let html = '<div class="row g-3 mb-4">';
  for (let i = 0; i < items.length; i++) {
    html += '<div class="' + col + '"><div class="card stat p-3"><i class="bi ' + items[i][0] + ' text-primary"></i><div class="num">' + items[i][2] + '</div><div class="text-muted small">' + items[i][1] + '</div></div></div>';
  }
  return html + '</div>';
}
// Simple bar chart made of Bootstrap progress bars (no chart library needed)
function group(title, names, key, complaints) {
  const k = n => complaints.filter(x => x[key] === n).length, max = Math.max(1, ...names.map(k));
  return `<div class="card p-3 mb-3"><h6>${esc(title)}</h6>${names.map(n => `<div class="d-flex align-items-center mb-2"><span class="small" style="width:110px">${esc(n)}</span><div class="progress flex-grow-1"><div class="progress-bar" style="width:${k(n) / max * 100}%"></div></div><b class="ms-2">${k(n)}</b></div>`).join('')}</div>`;
}
// The backend already returns complaints newest first, so no re-sorting is needed here.
function recentTable(complaints) {
  if (complaints.length === 0) { return '<p class="text-muted text-center my-4">No complaints yet.</p>'; }
  // MAPPING: .map() turns each complaint object into one table row (a string)
  const rows = complaints.slice(0, 5).map(function (c) {
    return '<tr><td>' + esc(c.title) + '</td><td>' + esc(c.hostel) + '</td><td>' + esc(c.category) + '</td><td>' + fmt(c.date) + '</td><td>' + badge(c.status) + '</td></tr>';
  }).join('');
  return '<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr><th>Title</th><th>Hostel</th><th>Category</th><th>Date</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}
function complaintDetail(c) {
  if (!c) return;
  const by = c.studentName ? ` &middot; ${esc(c.studentName)}` : '';
  modal(`<div class="modal-header"><h5 class="modal-title">${esc(c.title)}</h5><button class="btn-close" data-bs-dismiss="modal"></button></div><div class="modal-body"><p class="small text-muted">#${esc(c.id)} &middot; ${esc(c.hostel)} &middot; ${esc(c.category)} &middot; ${fmt(c.date)}${by}</p><p>${esc(c.description)}</p>${badge(c.status)}</div>`);
}

// Shared complaints table with search + filters. `items` is the array fetched from the backend.
// admin=true adds status change and delete (both are saved on the server before the screen updates).
function complaintList(root, admin, items) {
  root.innerHTML = `<div class="card p-3 mb-3"><div class="row g-2">
    <div class="col-md-3"><input id="fq" class="form-control" placeholder="Search title..." aria-label="Search title"></div>
    <div class="col-md-3"><select id="fh" class="form-select"><option value="">All hostels</option>${opts(HOSTELS)}</select></div>
    <div class="col-md-3"><select id="fc" class="form-select"><option value="">All categories</option>${opts(CATEGORIES)}</select></div>
    <div class="col-md-3"><select id="fs" class="form-select"><option value="">All statuses</option>${opts(STATUSES)}</select></div></div></div><div id="list"></div>`;
  const list = root.querySelector('#list'), val = id => root.querySelector(id).value;
  const find = id => items.find(x => String(x.id) === String(id));
  const draw = () => {
    const q = val('#fq').trim().toLowerCase();
    const rows = items.filter(c => (!q || c.title.toLowerCase().includes(q)) && (!val('#fh') || c.hostel === val('#fh')) && (!val('#fc') || c.category === val('#fc')) && (!val('#fs') || c.status === val('#fs')));
    if (!rows.length) { list.innerHTML = '<div class="card p-4 text-center text-muted"><i class="bi bi-inbox fs-1"></i>No complaints match your search.</div>'; return; }
    list.innerHTML = `<div class="card"><div class="table-responsive"><table class="table table-hover align-middle mb-0"><thead><tr><th>ID</th><th>Title</th>${admin ? '<th>Student</th>' : ''}<th>Hostel</th><th>Category</th><th>Description</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(c => `<tr><td class="small">#${esc(c.id)}</td><td>${esc(c.title)}</td>${admin ? `<td>${esc(c.studentName) || '&mdash;'}</td>` : ''}<td>${esc(c.hostel)}</td><td>${esc(c.category)}</td><td class="desc text-truncate">${esc(c.description)}</td><td>${fmt(c.date)}</td><td>${admin ? `<select class="form-select form-select-sm" data-status="${esc(c.id)}">${opts(STATUSES, c.status)}</select>` : badge(c.status)}</td><td class="text-nowrap"><button class="btn btn-sm btn-outline-primary" data-view="${esc(c.id)}" title="View"><i class="bi bi-eye"></i></button>${admin ? ` <button class="btn btn-sm btn-outline-danger" data-del="${esc(c.id)}" title="Delete"><i class="bi bi-trash"></i></button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  };
  root.querySelectorAll('#fq,#fh,#fc,#fs').forEach(e => e.addEventListener('input', draw));
  list.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.view) complaintDetail(find(b.dataset.view));
    if (b.dataset.del) confirmBox('Delete this complaint permanently?', async () => {
      try {
        await Api.deleteComplaint(b.dataset.del);
        items.splice(items.indexOf(find(b.dataset.del)), 1);
        flash('Complaint deleted.');
      } catch (err) { flash(err.message, 'danger'); }
      draw();
    });
  });
  list.addEventListener('change', async e => {
    const id = e.target.dataset.status; if (!id) return;
    const c = find(id), status = e.target.value;
    e.target.disabled = true;
    try {
      await Api.setComplaintStatus(id, status);
      c.status = status;
      flash('Status updated to ' + status + '.');
    } catch (err) { flash(err.message, 'danger'); } // on failure the redraw below puts the old status back
    draw();
  });
  draw();
}

// Sets up sidebar, hamburger, logout and hash-based page switching for a dashboard.
// Each view is async: it fetches its own data, then draws. `current()` tells it whether the user
// has already moved on to another page, so a slow response never overwrites the page they are on now.
function initShell(role, views) {
  const user = requireLogin(role); if (!user) return;
  const side = document.getElementById('side');
  const who = document.getElementById('who');
  who.textContent = user.firstName;
  document.getElementById('menuBtn').addEventListener('click', () => side.classList.toggle('open'));
  document.getElementById('logout').addEventListener('click', e => { e.preventDefault(); logout(); });

  const lookups = loadLookups();          // hostel + category dropdown lists (started once, awaited by every view)
  let navId = 0;
  const go = async () => {
    let k = location.hash.slice(1); if (!views[k]) k = 'dashboard';
    side.classList.remove('open');
    document.querySelectorAll('#side .nav-link[data-v]').forEach(a => a.classList.toggle('active', a.dataset.v === k));
    document.getElementById('flash').innerHTML = '';
    if (pendingFlash) { flash(pendingFlash); pendingFlash = null; }
    const root = document.getElementById('view'), mine = ++navId, current = () => mine === navId;
    root.innerHTML = loadingHtml();
    try {
      await lookups;
      await views[k](root, user, current);
    } catch (err) {
      if (current()) showError(root, err, go);
    }
  };
  addEventListener('hashchange', go); go();

  // Double-check with the server that this login is real and still has the right role.
  verifySession(role).then(fresh => { if (fresh) who.textContent = fresh.firstName || user.firstName; });
}
