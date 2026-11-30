// student.js - the student dashboard pages. Each function fetches its data, then draws one page into #view.
// The backend only returns a student's OWN complaints, so "My Complaints" is the complaints list.
const views = {
  async dashboard(root, user, current) {
    const complaints = await Api.complaints();
    if (!current()) return;
    root.innerHTML = `<h4 class="mb-3">Dashboard</h4>${statCards(false, complaints)}
      <div class="mb-4"><a href="#raise" class="btn btn-primary me-2"><i class="bi bi-plus-circle"></i> Raise a Complaint</a><a href="#notices" class="btn btn-outline-primary"><i class="bi bi-megaphone"></i> View Notices</a></div>
      <div class="card p-3"><div class="d-flex justify-content-between mb-2"><h5>Recent Complaints</h5><a href="#mine">View All</a></div>${recentTable(complaints)}</div>`;
  },
  async mine(root, user, current) {
    const items = await Api.complaints();
    if (!current()) return;
    root.innerHTML = '<h4 class="mb-3">My Complaints</h4><div id="cl"></div>';
    complaintList(root.querySelector('#cl'), false, items);
  },
  raise(root) {
    root.innerHTML = `<h4 class="mb-3">Raise a Complaint</h4><div class="card p-3" style="max-width:640px"><div id="err"></div>
      <form id="cf" novalidate>
        <label class="form-label">Hostel name</label><select name="hostel" class="form-select mb-3"><option value="">Select hostel</option>${opts(HOSTELS)}</select>
        <label class="form-label">Complaint category</label><select name="category" class="form-select mb-3"><option value="">Select category</option>${opts(CATEGORIES)}</select>
        <label class="form-label">Complaint title</label><input name="title" maxlength="80" class="form-control mb-3">
        <label class="form-label">Description</label><textarea name="description" rows="4" maxlength="500" class="form-control mb-3"></textarea>
        <button class="btn btn-primary" id="sub">Submit Complaint</button> <a href="#dashboard" class="btn btn-light">Cancel</a>
      </form></div>`;
    const f = root.querySelector('#cf');
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const sub = root.querySelector('#sub');
      if (sub.disabled) return;
      const v = Object.fromEntries(new FormData(f)); ['title', 'description'].forEach(k => v[k] = v[k].trim());
      let err = '';
      if (!v.hostel || !v.category || !v.title || !v.description) err = 'Please fill in every field.';
      else if (v.title.length < 5) err = 'Title must be at least 5 characters.';
      else if (v.description.length < 10) err = 'Description must be at least 10 characters.';
      if (err) { root.querySelector('#err').innerHTML = `<div class="alert alert-danger">${esc(err)}</div>`; return; }
      root.querySelector('#err').innerHTML = '';
      setBusy(sub, true, 'Submitting...');
      try {
        // status and owner are set by the server, not by the browser
        await Api.createComplaint({ title:v.title, description:v.description, category:v.category, hostel:v.hostel });
      } catch (ex) {
        root.querySelector('#err').innerHTML = `<div class="alert alert-danger">${esc(ex.message)}</div>`;
        setBusy(sub, false);   // keep what they typed so they can simply try again
        return;
      }
      flashNext('Complaint submitted successfully. Its status is Pending.');
      location.hash = 'mine';
    });
  },
  async notices(root, user, current) {
    const list = await Api.notices();
    if (!current()) return;
    root.innerHTML = '<h4 class="mb-3">Read All Hostel Announcements</h4>' + (list.length ? list.map(n => `<div class="card p-3 mb-3"><div class="d-flex justify-content-between flex-wrap"><h5>${esc(n.title)}</h5><span class="small text-muted">${fmt(n.date)}</span></div><p>${esc(n.content)}</p><div><span class="badge text-bg-primary"><i class="bi bi-building"></i> ${n.audience === ALL_HOSTELS ? 'All Hostels' : esc(n.audience) + ' only'}</span></div></div>`).join('') : '<div class="card p-4 text-center text-muted">No announcements yet.</div>');
  },
  async profile(root, user, current) {
    const TYPES = ['image/png', 'image/jpeg', 'image/webp'], MAX = 500 * 1024;
    let u = await Api.me();
    if (!current()) return;
    const draw = edit => {
      const safePhoto = p => p && (p.startsWith('data:image/') || p.startsWith('https://'));
      const pic = safePhoto(u.photo) ? `<img class="avatar" src="${esc(u.photo)}" alt="Profile picture">` : '<div class="avatar"><i class="bi bi-person"></i></div>';
      if (!edit) {
        root.innerHTML = `<h4 class="mb-3">My Profile</h4><div class="card p-4" style="max-width:520px"><div class="d-flex gap-3 align-items-center mb-3">${pic}<div><h5 class="mb-0">${esc(u.firstName)}</h5></div></div>
          <p class="mb-1"><b>First name:</b> ${esc(u.firstName)}</p><p class="mb-1"><b>Email:</b> ${esc(u.email)}</p><p><b>Phone:</b> ${esc(u.phone) || 'Not provided'}</p>
          <div><button class="btn btn-primary" id="edit"><i class="bi bi-pencil"></i> Edit Profile</button></div></div>`;
        root.querySelector('#edit').addEventListener('click', () => draw(true));
        return;
      }
      let photo = u.photo, photoChanged = false;
      root.innerHTML = `<h4 class="mb-3">Edit Profile</h4><div class="card p-4" style="max-width:520px"><div id="err"></div><form id="pf" novalidate>
        <div class="mb-3" id="prev">${pic}</div>
        <label class="form-label">First name</label><input name="firstName" class="form-control mb-3" value="${esc(u.firstName)}">
        <label class="form-label">Phone number</label><input name="phone" class="form-control mb-3" value="${esc(u.phone)}">
        <label class="form-label">Profile picture (PNG, JPG or WEBP, max 500 KB)</label><input type="file" id="file" accept="image/png,image/jpeg,image/webp" class="form-control mb-3">
        <button class="btn btn-primary" id="save">Save Changes</button> <button type="button" class="btn btn-light" id="cancel">Cancel</button></form></div>`;
      const err = m => { root.querySelector('#err').innerHTML = m ? `<div class="alert alert-danger">${esc(m)}</div>` : ''; };
      root.querySelector('#cancel').addEventListener('click', () => draw(false));
      root.querySelector('#file').addEventListener('change', e => {
        const file = e.target.files[0]; if (!file) return;
        if (!TYPES.includes(file.type)) { e.target.value = ''; return err('Please choose a PNG, JPG or WEBP image.'); }
        if (file.size > MAX) { e.target.value = ''; return err('Image is too large. Maximum size is 500 KB.'); }
        err('');
        const r = new FileReader();
        r.onload = () => { photo = r.result; photoChanged = true; root.querySelector('#prev').innerHTML = `<img class="avatar" src="${esc(photo)}" alt="Preview">`; };
        r.readAsDataURL(file);
      });
      root.querySelector('#pf').addEventListener('submit', async e => {
        e.preventDefault();
        const save = root.querySelector('#save');
        if (save.disabled) return;
        const v = Object.fromEntries(new FormData(e.target)), name = v.firstName.trim(), phone = v.phone.trim();
        if (!name) return err('First name is required.');
        if (phone && !/^[0-9+\s-]{7,15}$/.test(phone)) return err('Enter a valid phone number (7-15 digits).');
        // Send only what changed; the server ignores empty values, so a field can be changed but not blanked.
        const changes = { first_name: name };
        if (phone) changes.phone = phone;
        if (photoChanged) changes.photo = photo;
        err(''); setBusy(save, true, 'Saving...');
        try {
          u = await Api.updateMe(changes);
        } catch (ex) {
          err(ex.message); setBusy(save, false);
          return;
        }
        const s = getSession(); if (s) { s.user.firstName = u.firstName; setSession(s); }
        document.getElementById('who').textContent = u.firstName;
        draw(false); flash('Profile updated.');
      });
    };
    draw(false);
  }
};
document.addEventListener('DOMContentLoaded', () => initShell('student', views));
