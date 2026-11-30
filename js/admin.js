/* admin.js - the admin dashboard pages. Every page fetches its data from the backend first. */

// Complaints + student count + notice count for the dashboard and statistics pages.
// Students/notices are "nice to have" numbers: if one fails we show a dash instead of breaking the page.
async function adminOverview() {
  const [complaints, students, notices] = await Promise.all([
    Api.complaints(),
    Api.students().catch(() => null),
    Api.notices().catch(() => null)
  ]);
  return { complaints, extra: { students: students && students.length, notices: notices && notices.length } };
}

function noticeForm(n, done) {
  const m = modal(`<form id="nf" novalidate><div class="modal-header"><h5 class="modal-title">${n ? 'Edit' : 'New'} Notice</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
    <div class="modal-body"><div id="nerr"></div>
      <label class="form-label">Title</label><input name="title" maxlength="80" class="form-control mb-2" value="${esc(n && n.title)}">
      <label class="form-label">Content</label><textarea name="content" rows="4" class="form-control mb-2">${esc(n && n.content)}</textarea>
      <label class="form-label">Audience</label><select name="audience" class="form-select">${opts([ALL_HOSTELS, ...HOSTELS], n && n.audience)}</select>
      <div class="form-text">The publication date is set automatically by the server.</div></div>
    <div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="nsave">Save Notice</button></div></form>`);
  m.el.querySelector('#nf').addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target)); v.title = v.title.trim(); v.content = v.content.trim();
    const err = m.el.querySelector('#nerr');
    if (!v.title || !v.content) { err.innerHTML = '<div class="alert alert-danger">Title and content are required.</div>'; return; }
    const data = { title:v.title, content:v.content, audience:v.audience };
    const save = m.el.querySelector('#nsave');
    err.innerHTML = ''; setBusy(save, true, 'Saving...');
    try {
      if (n) await Api.updateNotice(n.id, data);   // edit: same id, no duplicate
      else await Api.createNotice(data);           // create
    } catch (ex) {
      err.innerHTML = `<div class="alert alert-danger">${esc(ex.message)}</div>`;
      setBusy(save, false);
      return;
    }
    m.hide(); flash(n ? 'Notice updated.' : 'Notice published.'); done();
  });
}

const views = {
  async dashboard(root, user, current) {
    const { complaints, extra } = await adminOverview();
    if (!current()) return;
    root.innerHTML = `<h4 class="mb-3">Admin Dashboard</h4>${statCards(true, complaints, extra)}<div class="row g-3"><div class="col-lg-8"><div class="card p-3"><h5>Recent Complaints</h5>${recentTable(complaints)}</div></div><div class="col-lg-4">${group('Complaint status', STATUSES, 'status', complaints)}</div></div>`;
  },
  async complaints(root, user, current) {
    const items = await Api.complaints();
    if (!current()) return;
    root.innerHTML = '<h4 class="mb-3">Manage All Complaints</h4><div id="cl"></div>';
    complaintList(root.querySelector('#cl'), true, items);
  },
  async notices(root, user, current) {
    let items = await Api.notices();
    if (!current()) return;
    const draw = () => {
      root.innerHTML = `<div class="d-flex justify-content-between mb-3"><h4>Manage Notices</h4><button class="btn btn-primary" id="new"><i class="bi bi-plus-circle"></i> New Notice</button></div>` + (items.length ? `<div class="card"><div class="table-responsive"><table class="table align-middle mb-0"><thead><tr><th>Title</th><th>Audience</th><th>Date</th><th></th></tr></thead><tbody>${items.map(n => `<tr><td><b>${esc(n.title)}</b><div class="small text-muted">${esc(n.content)}</div></td><td>${esc(n.audience)}</td><td>${fmt(n.date)}</td><td class="text-nowrap"><button class="btn btn-sm btn-outline-primary" data-edit="${esc(n.id)}"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-outline-danger" data-del="${esc(n.id)}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody></table></div></div>` : '<div class="card p-4 text-center text-muted">No notices yet. Create the first one.</div>');
      // After any change the list is re-fetched, so the screen always shows what the server really holds
      const refresh = async () => {
        try { items = await Api.notices(); } catch (err) { flash(err.message, 'danger'); }
        if (current()) draw();
      };
      root.querySelector('#new').addEventListener('click', () => noticeForm(null, refresh));
      root.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => noticeForm(items.find(x => String(x.id) === b.dataset.edit), refresh)));
      root.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => confirmBox('Delete this notice?', async () => {
        try { await Api.deleteNotice(b.dataset.del); flash('Notice deleted.'); }
        catch (err) { flash(err.message, 'danger'); }
        refresh();
      })));
    };
    draw();
  },
  async students(root, user, current) {
    const all = await Api.students();
    if (!current()) return;
    root.innerHTML = '<h4 class="mb-3">Registered Students</h4><input id="sq" class="form-control mb-3" placeholder="Search name or email" aria-label="Search students"><div id="sl"></div>';
    const draw = () => {
      const q = root.querySelector('#sq').value.trim().toLowerCase();
      const rows = all.filter(u => !q || u.firstName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
      root.querySelector('#sl').innerHTML = rows.length ? `<div class="card"><div class="table-responsive"><table class="table mb-0"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Registered</th></tr></thead><tbody>${rows.map(u => `<tr><td>${esc(u.firstName)}</td><td>${esc(u.email)}</td><td>${esc(u.phone) || '&mdash;'}</td><td>${fmt(u.registered)}</td></tr>`).join('')}</tbody></table></div></div>` : '<div class="card p-4 text-center text-muted">No students found.</div>';
    };
    root.querySelector('#sq').addEventListener('input', draw); draw();
  },
  async stats(root, user, current) {
    const { complaints, extra } = await adminOverview();
    if (!current()) return;
    root.innerHTML = `<h4 class="mb-3">Statistics and Reports</h4>${statCards(true, complaints, extra)}<div class="row"><div class="col-lg-6">${group('Complaints by hostel', HOSTELS, 'hostel', complaints)}</div><div class="col-lg-6">${group('Complaints by category', CATEGORIES, 'category', complaints)}</div></div>`;
  }
};
document.addEventListener('DOMContentLoaded', () => initShell('admin', views));
