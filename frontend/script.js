// ============================================================
// CONFIG -- change this if your backend runs somewhere else
// ============================================================
const API_BASE = `http://${location.hostname || "localhost"}:5000/api`;

const DOC_TYPES = [
  { key: "photo", label: "Applicant Photograph" },
  { key: "marksheet", label: "Marksheet" },
  { key: "caste_certificate", label: "Caste Certificate" },
  { key: "income_certificate", label: "Income Certificate" }
];

// ============================================================
// API HELPER
// ============================================================
async function apiFetch(path, options = {}) {
  const token = localStorage.getItem("mota_token");
  const headers = options.headers ? { ...options.headers } : {};
  if (token) headers["Authorization"] = "Bearer " + token;
  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(API_BASE + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

// Escape user-supplied text before putting it into innerHTML
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function statusColor(status) {
  if (status === "Eligible") return "green";
  if (status === "Not Eligible") return "red";
  if (status === "Submitted") return "yellow";
  return "blue";
}

// ============================================================
// SHELL / NAV
// ============================================================
const app = document.getElementById("app");

function header() {
  const token = localStorage.getItem("mota_token");
  const role = localStorage.getItem("mota_role");
  const name = localStorage.getItem("mota_name");

  let navLinks = `<a href="#/">Home</a>`;
  if (!token) {
    navLinks += `<a href="#/register">Register</a><a href="#/help">Help</a><a href="#/login">Login</a>`;
  } else if (role === "admin") {
    navLinks += `<a href="#/admin">Dashboard</a><a href="#/analytics">Analytics</a><a href="#/help">Help</a><a href="#" onclick="logout();return false;">Logout (${esc(name)})</a>`;
  } else {
    navLinks += `<a href="#/status">My Application</a><a href="#/help">Help</a><a href="#" onclick="logout();return false;">Logout (${esc(name)})</a>`;
  }

  return `<header class="topbar"><div class="brand"><div class="logo">ST</div><span>ST Scholarship & Fellowship Management System</span></div><nav class="nav">${navLinks}</nav></header>`;
}

function footer() {
  return `<footer class="footer">© 2026 ST Scholarship & Fellowship Management System · Privacy Policy · Terms & Conditions · Help & Support</footer>`;
}

function shell(content) {
  app.innerHTML = header() + `<main>${content}</main>` + footer();
}

function logout() {
  ["mota_token", "mota_role", "mota_name", "mota_category", "mota_app_id"].forEach(k => localStorage.removeItem(k));
  location.hash = "#/";
}

function getHashParam(name) {
  const q = location.hash.split("?")[1] || "";
  return new URLSearchParams(q).get(name);
}

// ============================================================
// LANDING
// ============================================================
function landing() {
  shell(`<section class="container hero"><div><div class="eyebrow">DIGITAL SCHOLARSHIP PORTAL</div><h1>Scholarship & Fellowship Management System</h1><p>A secure and transparent digital platform for Scheduled Tribe scholarship and fellowship applications. Apply online, upload documents and track your application digitally.</p><div class="actions" style="margin-top:24px"><button class="btn" onclick="location.hash='#/login?type=applicant'">Applicant Login</button><button class="btn secondary" onclick="location.hash='#/login?type=admin'">Admin Login</button></div></div><div class="hero-art">🎓</div></section><section class="container grid3"><div class="card stat"><b>Secure</b><span class="muted">Protected application information</span></div><div class="card stat"><b>Transparent</b><span class="muted">Real-time application tracking</span></div><div class="card stat"><b>AI-Assisted</b><span class="muted">OCR document verification</span></div></section>`);
}

// ============================================================
// LOGIN
// ============================================================
function login(type = "applicant") {
  shell(`<section class="container"><div class="card login-card"><h1>${type === "admin" ? "Admin Login" : "Applicant Login"}</h1><p class="muted">${type === "admin" ? "Authorized administrators only." : "Login to apply and track your scholarship application."}</p>
  <form class="form" onsubmit="handleLogin(event)">
    <div class="field"><label>Email Address</label><input required id="loginEmail" type="email" placeholder="Enter here"></div>
    <div class="field"><label>Password</label><input required id="loginPassword" type="password" placeholder="Enter password"></div>
    <button class="btn full" type="submit">${type === "admin" ? "Admin Login" : "Login"}</button>
  </form>
  ${type === "applicant" ? `<p style="margin-top:18px">Don't have an account? <a href="#/register">Create New Account</a></p>` : ""}
  </div></section>`);
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;
  try {
    const data = await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    localStorage.setItem("mota_token", data.token);
    localStorage.setItem("mota_role", data.user.role);
    localStorage.setItem("mota_name", data.user.full_name);
    if (data.user.category) localStorage.setItem("mota_category", data.user.category);
    location.hash = data.user.role === "admin" ? "#/admin" : "#/status";
  } catch (err) {
    alert("Login failed: " + err.message);
  }
}

// ============================================================
// REGISTER
// ============================================================
function register() {
  shell(`<section class="container"><div class="card" style="max-width:820px;margin:auto"><h1>Create Applicant Account</h1><p class="muted">Register to apply for the National Fellowship for Scheduled Tribes (NFST).</p>
  <form class="form" onsubmit="handleRegister(event)">
    <div class="two">
      <div class="field"><label>Full Name *</label><input required id="regName" placeholder="Enter full name"></div>
      <div class="field"><label>Email Address *</label><input required id="regEmail" type="email" placeholder="Enter email"></div>
    </div>
    <div class="two">
      <div class="field"><label>Phone Number *</label><input required id="regPhone" placeholder="+91 XXXXX XXXXX"></div>
      <div class="field"><label>Category *</label><select required id="regCategory"><option value="">Select Category</option><option>Scheduled Tribe (ST)</option><option>Other</option></select></div>
    </div>
    <div class="two">
      <div class="field"><label>Create Password *</label><input required id="regPassword" type="password" placeholder="Strong password"></div>
      <div class="field"><label>Confirm Password *</label><input required id="regPassword2" type="password" placeholder="Re-enter password"></div>
    </div>
    <label><input type="checkbox" required> I agree to the Terms & Conditions and Privacy Policy.</label>
    <label><input type="checkbox"> I consent to use of submitted documents for eligibility and verification.</label>
    <button class="btn full" type="submit">Create Account →</button>
  </form>
  <p style="margin-top:18px">Already have an account? <a href="#/login">Login here</a></p>
  </div></section>`);
}

async function handleRegister(e) {
  e.preventDefault();
  const password = document.getElementById("regPassword").value;
  const password2 = document.getElementById("regPassword2").value;
  if (password !== password2) { alert("Passwords do not match."); return; }

  const payload = {
    full_name: document.getElementById("regName").value,
    email: document.getElementById("regEmail").value,
    phone: document.getElementById("regPhone").value,
    category: document.getElementById("regCategory").value,
    password
  };
  try {
    const data = await apiFetch("/auth/register", { method: "POST", body: JSON.stringify(payload) });
    localStorage.setItem("mota_token", data.token);
    localStorage.setItem("mota_role", data.user.role);
    localStorage.setItem("mota_name", data.user.full_name);
    localStorage.setItem("mota_category", data.user.category);
    location.hash = "#/application";
  } catch (err) {
    alert("Registration failed: " + err.message);
  }
}

// ============================================================
// APPLICATION FORM
// ============================================================
function application() {
  shell(`<section class="container"><div class="page-title"><h1>Scholarship Application</h1><p class="muted">Complete all required information and upload your documents.</p></div>
  <div class="card">
    <div class="steps"><div class="step active">1 Personal Info</div><div class="step active">2 Education Info</div><div class="step active">3 Documents</div></div>
    <form class="form" onsubmit="handleApplicationSubmit(event)">
      <h2>Personal Information</h2>
      <div class="two">
        <div class="field"><label>Full Name</label><input required id="appFullName" value="${esc(localStorage.getItem("mota_name") || "")}"></div>
        <div class="field"><label>Date of Birth</label><input required id="appDob" type="date"></div>
      </div>
      <div class="two">
        <div class="field"><label>Gender</label><select id="appGender"><option>Male</option><option>Female</option><option>Other</option></select></div>
        <div class="field"><label>State</label><input id="appState" placeholder="e.g. West Bengal"></div>
      </div>
      <div class="field"><label>Address</label><textarea id="appAddress" rows="3" placeholder="Enter address"></textarea></div>

      <h2>Education & Income Information</h2>
      <div class="two">
        <div class="field"><label>Academic Level</label><select id="appLevel"><option>Postgraduate</option><option>PhD</option></select></div>
        <div class="field"><label>Institution</label><input id="appInstitution" placeholder="University / Institution"></div>
      </div>
      <div class="two">
        <div class="field"><label>Course</label><input id="appCourse" placeholder="Course name"></div>
        <div class="field"><label>Marks Percentage (%)</label><input required id="appMarks" type="number" step="0.01" min="0" max="100" placeholder="e.g. 78.5"></div>
      </div>
      <div class="field"><label>Annual Family Income (₹)</label><input required id="appIncome" type="number" min="0" placeholder="e.g. 350000"></div>

      <h2>Document Upload</h2>
      ${DOC_TYPES.map(d => `<div class="field"><label>${d.label} *</label><input required id="doc-${d.key}" type="file" accept=".jpg,.jpeg,.png,.pdf"></div>`).join("")}

      <button class="btn full" type="submit" id="appSubmitBtn">Submit Application</button>
    </form>
  </div></section>`);
}

async function handleApplicationSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById("appSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Submitting...";

  const payload = {
    scheme: "National Fellowship for Scheduled Tribes (NFST)",
    category: localStorage.getItem("mota_category") || "Scheduled Tribe (ST)",
    full_name: document.getElementById("appFullName").value,
    dob: document.getElementById("appDob").value,
    gender: document.getElementById("appGender").value,
    state: document.getElementById("appState").value,
    address: document.getElementById("appAddress").value,
    academic_level: document.getElementById("appLevel").value,
    institution: document.getElementById("appInstitution").value,
    course: document.getElementById("appCourse").value,
    marks_percent: document.getElementById("appMarks").value,
    annual_income: document.getElementById("appIncome").value
  };

  try {
    const created = await apiFetch("/applications", { method: "POST", body: JSON.stringify(payload) });
    const appId = created.application.id;
    localStorage.setItem("mota_app_id", appId);

    for (const doc of DOC_TYPES) {
      const input = document.getElementById(`doc-${doc.key}`);
      if (input && input.files[0]) {
        const fd = new FormData();
        fd.append("file", input.files[0]);
        fd.append("document_type", doc.key);
        await apiFetch(`/applications/${appId}/documents`, { method: "POST", body: fd });
      }
    }

    location.hash = "#/status";
  } catch (err) {
    alert("Submission failed: " + err.message);
    btn.disabled = false;
    btn.textContent = "Submit Application";
  }
}

// ============================================================
// STATUS TRACKER
// ============================================================
async function status() {
  shell(`<section class="container"><p class="muted">Loading your application...</p></section>`);
  try {
    const mine = await apiFetch("/applications/me");
    const latest = (mine.applications || [])[0];
    if (!latest) {
      shell(`<section class="container"><div class="card"><h1>No application yet</h1><p class="muted">You haven't submitted an application. <a href="#/application">Apply now</a>.</p></div></section>`);
      return;
    }
    const data = await apiFetch(`/applications/${latest.id}`);
    const a = data.application;
    const docs = data.documents || [];

    shell(`<section class="container">
      <div class="page-title"><h1>Application Status</h1><p class="muted">Application ID: ST-${a.id}</p></div>
      <div class="card status-center">
        <span class="badge ${statusColor(a.status)} big-status">${esc(a.status.toUpperCase())}</span>
        <h2 style="margin:18px">${esc(a.eligibility_reason || "")}</h2>
        <p class="muted">Submitted on ${new Date(a.created_at).toLocaleDateString()}</p>
        ${a.admin_note ? `<p class="muted">Reviewer note: ${esc(a.admin_note)}</p>` : ""}
      </div>
      ${a.flagged_duplicate ? `<div class="card" style="margin-top:16px;background:#fff5f5;border-color:#f3c9c9"><b>⚠ Possible duplicate detected</b><p class="muted">This application shares details with application #${a.duplicate_of_application_id}. It will need manual review before final approval.</p></div>` : ""}
      <div class="grid2" style="margin-top:22px">
        <div class="card"><h2>Document Status</h2>${docs.length ? docs.map(d => `<div class="doc"><div class="thumb">📄</div><div class="doc-info"><b>${DOC_TYPES.find(t => t.key === d.document_type)?.label || esc(d.document_type)}</b></div><span class="badge green">Uploaded</span></div>`).join("") : `<p class="muted">No documents uploaded yet.</p>`}</div>
        <div class="card"><h2>Application Timeline</h2><div class="timeline"><div><b>Application Submitted</b><p class="muted">${new Date(a.created_at).toLocaleDateString()}</p></div><div><b>Eligibility Checked</b><p class="muted">${esc(a.status)}</p></div></div></div>
      </div>
    </section>`);
  } catch (err) {
    shell(`<section class="container"><div class="card"><h1>Couldn't load your application</h1><p class="muted">${esc(err.message)}</p></div></section>`);
  }
}

// ============================================================
// ADMIN DASHBOARD
// ============================================================
let ADMIN_APPS = [];

async function admin() {
  shell(`<section class="container"><p class="muted">Loading applications...</p></section>`);
  try {
    const data = await apiFetch("/applications");
    ADMIN_APPS = data.applications || [];
    renderAdmin();
  } catch (err) {
    shell(`<section class="container"><div class="card"><h1>Couldn't load applications</h1><p class="muted">${esc(err.message)}</p></div></section>`);
  }
}

function renderAdmin() {
  const total = ADMIN_APPS.length;
  const eligible = ADMIN_APPS.filter(a => a.status === "Eligible").length;
  const flagged = ADMIN_APPS.filter(a => a.flagged_duplicate).length;

  shell(`<section class="container">
    <div class="page-title"><h1>Admin Dashboard</h1><p class="muted">Manage and review scholarship and fellowship applications.</p></div>
    <div class="grid3">
      <div class="card stat"><span class="muted">Total Applications</span><strong>${total}</strong></div>
      <div class="card stat"><span class="muted">Eligible</span><strong>${eligible}</strong></div>
      <div class="card stat"><span class="muted">Flagged Duplicates</span><strong>${flagged}</strong></div>
    </div>
    <div class="card" style="margin-top:22px">
      <div class="filter"><h2>Applications</h2><select id="statusFilter" onchange="filterApps()"><option>All</option><option>Eligible</option><option>Not Eligible</option><option>Flagged Duplicates</option></select></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Scheme</th><th>Status</th><th>Date</th><th>Action</th></tr></thead><tbody id="appRows">${adminRows(ADMIN_APPS)}</tbody></table></div>
    </div>
  </section>`);
}

function adminRows(list) {
  if (!list.length) return `<tr><td colspan="5" class="muted">No applications match this filter.</td></tr>`;
  return list.map(a => `<tr><td><b>${esc(a.full_name)}</b>${a.flagged_duplicate ? " ⚠️" : ""}</td><td>${(a.scheme || "").includes("NFST") ? "NFST" : esc(a.scheme)}</td><td><span class="badge ${statusColor(a.status)}">${esc(a.status)}</span></td><td>${new Date(a.created_at).toLocaleDateString()}</td><td><button class="btn secondary" onclick="location.hash='#/detail?id=${a.id}'">View</button></td></tr>`).join("");
}

function filterApps() {
  const v = document.getElementById("statusFilter").value;
  let filtered = ADMIN_APPS;
  if (v === "Flagged Duplicates") filtered = ADMIN_APPS.filter(a => a.flagged_duplicate);
  else if (v !== "All") filtered = ADMIN_APPS.filter(a => a.status === v);
  document.getElementById("appRows").innerHTML = adminRows(filtered);
}

// ============================================================
// ADMIN APPLICATION DETAIL
// ============================================================
async function detail() {
  const id = getHashParam("id");
  if (!id) {
    shell(`<section class="container"><div class="card"><h1>No application selected</h1><p class="muted"><a href="#/admin">Back to dashboard</a></p></div></section>`);
    return;
  }
  shell(`<section class="container"><p class="muted">Loading application...</p></section>`);
  try {
    const data = await apiFetch(`/applications/${id}`);
    const a = data.application;
    const docs = data.documents || [];
    const allComparisons = docs.flatMap(d => {
      try {
        const x = d.ocr_comparison_json;
        return typeof x === "string" ? JSON.parse(x || "[]") : (x || []);
      } catch { return []; }
    });

    shell(`<section class="container">
      <div class="page-title"><h1>Application Detail</h1><p class="muted">Admin Dashboard / Applications / ST-${a.id}</p></div>
      ${a.flagged_duplicate ? `<div class="card" style="margin-bottom:18px;background:#fff5f5;border-color:#f3c9c9"><b>⚠ Possible Duplicate</b><p class="muted">Matches application #${a.duplicate_of_application_id} — same document reused, or same name + date of birth on a different account.</p></div>` : ""}
      <div class="grid2">
        <div>
          <div class="card"><h2>Applicant Information</h2><span class="badge ${statusColor(a.status)}" style="margin:12px 0">${esc(a.status.toUpperCase())}</span>
            <div class="two">
              <p><b>Name</b><br>${esc(a.full_name)}</p>
              <p><b>Application ID</b><br>ST-${a.id}</p>
              <p><b>Email</b><br>${esc(a.email || "-")}</p>
              <p><b>Category</b><br>${esc(a.category || "-")}</p>
              <p><b>Scheme</b><br>${esc(a.scheme)}</p>
              <p><b>State</b><br>${esc(a.state || "-")}</p>
              <p><b>Course</b><br>${esc(a.course || "-")}</p>
              <p><b>Annual Income</b><br>${a.annual_income ? "₹" + Number(a.annual_income).toLocaleString("en-IN") : "-"}</p>
            </div>
          </div>
          <div class="card" style="margin-top:22px"><h2>Eligibility Result</h2><p style="margin-top:10px">${esc(a.eligibility_reason || "-")}</p>${a.admin_note ? `<p class="muted" style="margin-top:8px">Admin note: ${esc(a.admin_note)}</p>` : ""}</div>
        </div>
        <div>
          <div class="card"><h2>Submitted Documents</h2>${docs.length ? docs.map(d => `<div class="doc"><div class="thumb">📄</div><div class="doc-info"><b>${DOC_TYPES.find(t => t.key === d.document_type)?.label || esc(d.document_type)}</b></div></div>`).join("") : `<p class="muted">No documents uploaded.</p>`}</div>
          <div class="card" style="margin-top:22px"><h2>AI OCR Data Verification</h2>
            ${allComparisons.length ? `<table class="comparison"><tr><th>Field</th><th>Submitted</th><th>OCR Extracted</th><th>Status</th></tr>${allComparisons.map(c => `<tr${c.match ? "" : ' style="color:#d83b4b;font-weight:600"'}><td>${esc(c.field)}</td><td>${esc(c.submitted)}</td><td>${esc(c.extracted)}</td><td>${c.match ? "✓ Match" : "⚠ Mismatch"}</td></tr>`).join("")}</table>` : `<p class="muted">No OCR comparisons available (either no documents parsed yet, or OCR_API_KEY isn't set -- mock mode returns no extracted fields).</p>`}
          </div>
        </div>
      </div>
      <div class="card" style="margin-top:22px"><h2>Admin Actions</h2><div class="actions" style="margin-top:15px">
        <button class="btn success" onclick="updateStatus(${a.id}, 'Eligible')">✓ Approve Application</button>
        <button class="btn danger" onclick="updateStatus(${a.id}, 'Not Eligible')">✕ Reject Application</button>
      </div></div>
    </section>`);
  } catch (err) {
    shell(`<section class="container"><div class="card"><h1>Couldn't load application</h1><p class="muted">${esc(err.message)}</p></div></section>`);
  }
}

async function updateStatus(id, newStatus) {
  const note = prompt(newStatus === "Not Eligible" ? "Reason for rejection (optional):" : "Note (optional):") || "";
  try {
    await apiFetch(`/applications/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: newStatus, admin_note: note }) });
    detail();
  } catch (err) {
    alert("Update failed: " + err.message);
  }
}

// ============================================================
// ANALYTICS (computed from real data)
// ============================================================
async function analytics() {
  shell(`<section class="container"><p class="muted">Loading analytics...</p></section>`);
  try {
    const data = await apiFetch("/applications");
    const apps = data.applications || [];
    const total = apps.length || 1;

    const eligibleCount = apps.filter(a => a.status === "Eligible").length;
    const eligiblePct = Math.round((eligibleCount / total) * 100);
    const notEligiblePct = 100 - eligiblePct;

    const monthCounts = {};
    apps.forEach(a => {
      const m = new Date(a.created_at).toLocaleString("default", { month: "short" });
      monthCounts[m] = (monthCounts[m] || 0) + 1;
    });
    const months = Object.keys(monthCounts);
    const maxCount = Math.max(...Object.values(monthCounts), 1);

    shell(`<section class="container">
      <div class="page-title"><h1>Admin Analytics</h1><p class="muted">Application overview and trends (computed from live data).</p></div>
      <div class="grid2">
        <div class="card"><h2>Applications by Status</h2>
          <div class="pie" style="margin-top:30px;background:conic-gradient(#15a878 0 ${eligiblePct}%, #d83b4b ${eligiblePct}% 100%)"></div>
          <div class="legend"><span>🟢 Eligible — ${eligiblePct}%</span><span>🔴 Not Eligible — ${notEligiblePct}%</span></div>
        </div>
        <div class="card"><h2>Applications Over Time</h2>
          ${months.length ? `<div class="chart">${months.map(m => `<div class="bar" style="height:${Math.max((monthCounts[m] / maxCount) * 100, 8)}%"><span>${monthCounts[m]}</span></div>`).join("")}</div><div style="display:flex;justify-content:space-around;color:#68748b;font-size:12px">${months.map(m => `<span>${m}</span>`).join("")}</div>` : `<p class="muted">No applications yet.</p>`}
        </div>
      </div>
    </section>`);
  } catch (err) {
    shell(`<section class="container"><div class="card"><h1>Couldn't load analytics</h1><p class="muted">${esc(err.message)}</p></div></section>`);
  }
}

// ============================================================
// HELP
// ============================================================
function help() {
  shell(`<section class="container"><div class="card"><h1>Help & Support</h1><p class="muted" style="margin-top:12px">For prototype purposes, contact the scholarship administration team for assistance with registration, documents and application status.</p></div></section>`);
}

// ============================================================
// ROUTER (with simple auth guards)
// ============================================================
function route() {
  const p = location.hash.split("?")[0].slice(1) || "/";
  const token = localStorage.getItem("mota_token");
  const role = localStorage.getItem("mota_role");

  const applicantOnly = ["/application", "/status"];
  const adminOnly = ["/admin", "/detail", "/analytics"];

  if (applicantOnly.includes(p) && !token) { location.hash = "#/login"; return; }
  if (adminOnly.includes(p) && (!token || role !== "admin")) { location.hash = "#/login?type=admin"; return; }

  if (p === "/") landing();
  else if (p.startsWith("/login")) login(getHashParam("type") || "applicant");
  else if (p === "/register") register();
  else if (p === "/application") application();
  else if (p === "/status") status();
  else if (p === "/admin") admin();
  else if (p === "/detail") detail();
  else if (p === "/analytics") analytics();
  else if (p === "/help") help();
  else landing();
}

window.addEventListener("hashchange", route);
route();
