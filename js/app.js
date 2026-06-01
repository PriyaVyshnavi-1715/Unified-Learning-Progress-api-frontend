const API_BASE_URL =
  "https://unified-learning-progress-api-backend-iso2.onrender.com";
const token = () => localStorage.getItem("token");

const endpoints = {
  skills: "/api/skills",
  assignments: "/api/assignments",
  coding: "/api/coding-stats",
  lms: "/api/lms-progress",
};

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token()}`,
  };
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || "Request failed");
  }
  return data;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function requireAuth() {
  if (!token()) {
    window.location.href = "login.html";
  }
}

function currentUser() {
  return JSON.parse(localStorage.getItem("user") || "{}");
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "index.html";
}

function showError(message) {
  const alert = document.querySelector("[data-alert]");
  if (alert) alert.textContent = message;
}

function showStatus(message) {
  const status = document.querySelector("[data-status]");
  if (status) status.textContent = message;
}

function getFormData(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  for (const key of Object.keys(data)) {
    if (data[key] === "") data[key] = null;
    if (["proficiency", "target", "completed_modules", "total_modules", "score", "problems_solved", "contests_attended", "rating", "marks"].includes(key) && data[key] !== null) {
      data[key] = Number(data[key]);
    }
  }
  data.weak_area = form.querySelector("[name='weak_area']")?.checked || false;
  return data;
}

function setupPasswordToggles() {
  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = button.closest(".password-wrap").querySelector("input");
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      button.textContent = isHidden ? "Hide" : "Show";
      button.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
    });
  });
}

function applyTheme() {
  document.body.classList.toggle("dark", localStorage.getItem("theme") === "dark");
}

function toggleTheme() {
  localStorage.setItem("theme", document.body.classList.contains("dark") ? "light" : "dark");
  applyTheme();
}

async function handleAuth(type) {
  applyTheme();
  setupPasswordToggles();
  const form = document.querySelector("form");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    showStatus(type === "register" ? "Creating your account..." : "Checking your account...");
    try {
      const data = await request(`/api/auth/${type}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(getFormData(form)),
      });
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));
      showStatus("Success. Opening dashboard...");
      window.location.href = "dashboard.html";
    } catch (error) {
      showStatus("");
      showError(error.message === "Failed to fetch" ? "Backend is not reachable. Start FastAPI and check CORS." : error.message);
    }
  });
}

function sidebar(active) {
  const user = currentUser();
  return `
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark">UL</span><span>Learning API</span></div>
      <div class="student-mini">
        <strong>${escapeHtml(user.name || "Student")}</strong>
        <span>${escapeHtml(user.department || "Learning dashboard")}</span>
      </div>
      <nav class="menu">
        <a class="${active === "dashboard" ? "active" : ""}" href="dashboard.html">Dashboard</a>
        <a class="${active === "skills" ? "active" : ""}" href="skills.html">Skills</a>
        <a class="${active === "assignments" ? "active" : ""}" href="assignments.html">Assignments</a>
        <a class="${active === "coding" ? "active" : ""}" href="coding-stats.html">Coding Stats</a>
        <a class="${active === "lms" ? "active" : ""}" href="lms-progress.html">LMS Progress</a>
        <button type="button" onclick="toggleTheme()">Toggle Theme</button>
        <button type="button" onclick="logout()">Logout</button>
      </nav>
    </aside>`;
}

async function loadDashboard() {
  applyTheme();
  requireAuth();
  document.querySelector("[data-sidebar]").innerHTML = sidebar("dashboard");
  const user = currentUser();
  document.querySelector("[data-student-name]").textContent = user.name || "Student";

  const [summary, weak, api] = await Promise.all([
    request("/api/dashboard/summary", { headers: authHeaders() }),
    request("/api/dashboard/weak-areas", { headers: authHeaders() }),
    request("/", {}),
  ]);

  document.querySelector("[data-api-health]").innerHTML = `
    <span class="health-dot"></span>
    ${escapeHtml(api.message)}
  `;

  document.querySelector("[data-stats]").innerHTML = `
    ${metric("Overall Completion", `${summary.overall_completion_percentage}%`, "Track your combined LMS and skill progress.")}
    ${metric("Completed Skills", `${summary.completed_skills}/${summary.total_skills}`, "Skills marked as completed.")}
    ${metric("Pending Assignments", summary.pending_assignments, "Assignments still needing attention.")}
    ${metric("Problems Solved", summary.total_problems_solved, "Coding practice across platforms.")}
  `;

  document.querySelector("[data-progress]").innerHTML = `
    ${progressCard("Skills", summary.skill_completion_percentage)}
    ${progressCard("LMS", summary.lms_completion_percentage)}
    ${progressCard("Overall", summary.overall_completion_percentage)}
  `;

  const weakItems = [...weak.skills.map((item) => item.title), ...weak.coding_topics];
  document.querySelector("[data-weak]").innerHTML = weakItems.length
    ? weakItems.map((item) => `<span class="pill danger">${escapeHtml(item)}</span>`).join(" ")
    : `<div class="empty">No weak areas added yet.</div>`;

  document.querySelector("[data-recommendations]").innerHTML = recommendations(summary, weakItems);
}

function metric(label, value, note) {
  return `<section class="card metric-card"><div class="metric">${label}</div><div class="value">${value}</div><p>${note}</p></section>`;
}

function progressCard(label, value) {
  return `<section class="record"><div class="record-head"><strong>${label}</strong><span class="pill">${value}%</span></div><div class="progress" style="--value:${value}%"><span></span></div></section>`;
}

function recommendations(summary, weakItems) {
  const items = [];
  if (summary.pending_assignments > 0) items.push("Clear pending assignments before adding new goals.");
  if (weakItems.length > 0) items.push("Spend one focused session on each weak area this week.");
  if (summary.total_skills === 0) items.push("Add your first skill to activate the skill dashboard.");
  if (summary.coding_profiles === 0) items.push("Add coding platform stats to complete your progress view.");
  if (!items.length) items.push("Your dashboard is up to date. Keep adding weekly progress.");
  return items.map((item) => `<div class="recommendation">${escapeHtml(item)}</div>`).join("");
}

async function setupCrudPage(type, renderItem) {
  applyTheme();
  requireAuth();
  document.querySelector("[data-sidebar]").innerHTML = sidebar(type);
  const form = document.querySelector("form");
  const list = document.querySelector("[data-records]");
  const search = document.querySelector("[data-search]");
  const endpoint = endpoints[type];
  let rows = [];

  function paint() {
    const term = (search?.value || "").toLowerCase();
    const filtered = rows.filter((row) => JSON.stringify(row).toLowerCase().includes(term));
    list.innerHTML = filtered.length ? filtered.map(renderItem).join("") : `<div class="empty">No matching records. Add or adjust your search.</div>`;
  }

  async function refresh() {
    rows = await request(endpoint, { headers: authHeaders() });
    paint();
  }

  search?.addEventListener("input", paint);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    try {
      await request(endpoint, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(getFormData(form)),
      });
      form.reset();
      await refresh();
    } catch (error) {
      showError(error.message);
    }
  });

  window.deleteRecord = async (id) => {
    await request(`${endpoint}/${id}`, { method: "DELETE", headers: authHeaders() });
    await refresh();
  };

  await refresh();
}

function renderSkill(item) {
  return `
    <article class="record">
      <div class="record-head">
        <div><div class="record-title">${escapeHtml(item.title)}</div><div class="record-meta">${escapeHtml(item.category)} | ${escapeHtml(item.status)}</div></div>
        <button class="btn ghost" onclick="deleteRecord('${item.id}')">Delete</button>
      </div>
      <div class="progress" style="--value:${item.proficiency}%"><span></span></div>
      <div class="record-meta">Proficiency ${item.proficiency}% ${item.weak_area ? "| Weak area" : ""}</div>
    </article>`;
}

function renderAssignment(item) {
  return `
    <article class="record">
      <div class="record-head">
        <div><div class="record-title">${escapeHtml(item.title)}</div><div class="record-meta">${escapeHtml(item.subject)} | Due ${escapeHtml(item.due_date)}</div></div>
        <span class="pill">${escapeHtml(item.status)}</span>
      </div>
      <button class="btn ghost" onclick="deleteRecord('${item.id}')">Delete</button>
    </article>`;
}

function renderCoding(item) {
  return `
    <article class="record">
      <div class="record-head">
        <div><div class="record-title">${escapeHtml(item.platform)}</div><div class="record-meta">${item.problems_solved} problems solved | ${item.contests_attended} contests</div></div>
        <button class="btn ghost" onclick="deleteRecord('${item.id}')">Delete</button>
      </div>
      <div class="record-meta">Strong: ${escapeHtml(item.strongest_topic || "Not added")} | Weak: ${escapeHtml(item.weakest_topic || "Not added")}</div>
    </article>`;
}

function renderLms(item) {
  return `
    <article class="record">
      <div class="record-head">
        <div><div class="record-title">${escapeHtml(item.course_name)}</div><div class="record-meta">${escapeHtml(item.platform)} | ${item.completed_modules}/${item.total_modules} modules</div></div>
        <button class="btn ghost" onclick="deleteRecord('${item.id}')">Delete</button>
      </div>
      <div class="progress" style="--value:${item.completion_percentage}%"><span></span></div>
      <div class="record-meta">${item.completion_percentage}% completed</div>
    </article>`;
}
