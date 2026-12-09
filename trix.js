const state = {
  tab: "discover", // "discover" | "applications" | "saved"
  query: "",
  location: "London, UK",
  activeFilters: new Set(),
  selectedHub: null,
  radius: 15,
  isRegisterMode: false,
  user: JSON.parse(localStorage.getItem("talentmap_user") || "null"),
};

// DOM Elements
const navTabs = document.getElementById("navTabs");
const savedNavCount = document.getElementById("savedNavCount");
const syncBtn = document.getElementById("syncBtn");
const authTriggerBtn = document.getElementById("authTriggerBtn");
const userAvatar = document.getElementById("userAvatar");
const userDisplayName = document.getElementById("userDisplayName");

const searchInput = document.getElementById("searchInput");
const locationWrapper = document.getElementById("locationWrapper");
const locationInput = document.getElementById("locationInput");
const clearLocationBtn = document.getElementById("clearLocationBtn");
const locationDropdown = document.getElementById("locationDropdown");
const filterChipsContainer = document.getElementById("filterChips");

const activeLocationTag = document.getElementById("activeLocationTag");
const radarCircle = document.getElementById("radarCircle");
const cityCenterLabel = document.getElementById("cityCenterLabel");
const districtsLayer = document.getElementById("districtsLayer");
const hubPinsLayer = document.getElementById("hubPinsLayer");
const radiusRange = document.getElementById("radiusRange");
const radiusLabel = document.getElementById("radiusLabel");
const commuteLabel = document.getElementById("commuteLabel");
const transitIcons = document.getElementById("transitIcons");

const feedTitle = document.getElementById("feedTitle");
const feedCountBadge = document.getElementById("feedCountBadge");
const jobList = document.getElementById("jobList");
const trackerTimeline = document.getElementById("trackerTimeline");

// Auth Modal Elements
const authModal = document.getElementById("authModal");
const closeAuthModal = document.getElementById("closeAuthModal");
const authForm = document.getElementById("authForm");
const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");
const nameFieldGroup = document.getElementById("nameFieldGroup");
const authName = document.getElementById("authName");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authError = document.getElementById("authError");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const toggleAuthModeBtn = document.getElementById("toggleAuthModeBtn");
const logoutBtn = document.getElementById("logoutBtn");

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(message) {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

// Authenticated Fetch Wrapper
async function apiFetch(url, options = {}) {
  const token = localStorage.getItem("talentmap_token");
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };
  return fetch(url, { ...options, headers });
}

function syncUserBadge() {
  if (state.user) {
    const initials = state.user.full_name
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    userAvatar.textContent = initials || "U";
    userDisplayName.textContent = state.user.full_name;
    logoutBtn.classList.remove("hidden");
  } else {
    userAvatar.textContent = "CW";
    userDisplayName.textContent = "Caleb Wambua (Demo)";
    logoutBtn.classList.add("hidden");
  }
}

// 1. Load & Render Multi-City Map Hubs
async function loadHubs() {
  const params = new URLSearchParams({
    location: state.location,
    radius: state.radius,
  });

  const res = await apiFetch(`/api/hubs?${params.toString()}`);
  if (!res.ok) return;
  const { city, hubs } = await res.json();

  activeLocationTag.textContent = city?.display_label || state.location;
  cityCenterLabel.textContent = city?.name || state.location;

  districtsLayer.innerHTML = (city?.districts || [])
    .map(
      (d) =>
        `<span class="map-district" style="top: ${escapeHtml(d.top)}; left: ${escapeHtml(d.left)};">${escapeHtml(d.name)}</span>`,
    )
    .join("");

  if (state.selectedHub) {
    const stillValid = hubs.find(
      (h) => h.id === state.selectedHub && h.withinRadius,
    );
    if (!stillValid) state.selectedHub = null;
  }

  hubPinsLayer.innerHTML = hubs
    .map(
      (hub) => `
      <button
        type="button"
        class="hub-pin ${hub.withinRadius ? "" : "out-of-range"} ${state.selectedHub === hub.id ? "selected" : ""}"
        data-hub="${escapeHtml(hub.id)}"
        style="top: ${escapeHtml(hub.top)}; left: ${escapeHtml(hub.left)};"
        title="${escapeHtml(hub.id)} (${hub.distance} mi)"
      >
        <span class="hub-badge">${hub.jobs} Jobs</span>
        <span class="pin-dot"></span>
      </button>
    `,
    )
    .join("");
}

// 2. Load & Render Filtered Job Feed
async function loadJobs() {
  const params = new URLSearchParams({
    q: state.query,
    location: state.location,
    hub: state.selectedHub || "",
    filters: Array.from(state.activeFilters).join(","),
    radius: state.radius,
    tab: state.tab,
  });

  const res = await apiFetch(`/api/jobs?${params.toString()}`);
  if (!res.ok) return;
  const jobs = await res.json();

  feedTitle.textContent =
    state.tab === "saved"
      ? "Saved Jobs"
      : state.tab === "applications"
        ? "My Applications"
        : "Job Discover Feed";

  feedCountBadge.textContent = `${jobs.length} ${jobs.length === 1 ? "role" : "roles"}`;

  if (jobs.length === 0) {
    jobList.innerHTML = `
      <div class="empty-state">
        <p>No roles match your current view.</p>
        <button type="button" class="btn-quick-apply" id="resetFiltersBtn">Reset Filters</button>
      </div>
    `;
    return;
  }

  jobList.innerHTML = jobs
    .map((job, index) => {
      const actionHtml =
        job.status === "open"
          ? `<button type="button" class="btn-quick-apply" data-apply-id="${job.id}" data-apply-url="${escapeHtml(job.applyUrl || "")}">Quick Apply</button>`
          : `
            <select class="stage-select" data-app-id="${job.applicationId}" aria-label="Application stage">
              <option value="applied" ${job.status === "applied" ? "selected" : ""}>Applied</option>
              <option value="interviewing" ${job.status === "interviewing" ? "selected" : ""}>Interviewing</option>
              <option value="offer" ${job.status === "offer" ? "selected" : ""}>Offer</option>
              <option value="unsuccessful" ${job.status === "unsuccessful" ? "selected" : ""}>Unsuccessful</option>
            </select>
          `;

      return `
        <div class="job-item">
          <span class="job-rank">${index + 1})</span>
          <div class="company-logo ${escapeHtml(job.logoClass)}">${escapeHtml(job.logoText)}</div>
          <div class="job-details">
            <div class="job-title-row">
              <h3>${escapeHtml(job.title)}</h3>
              <button
                type="button"
                class="bookmark-btn ${job.isSaved ? "saved" : ""}"
                data-save-id="${job.id}"
                title="${job.isSaved ? "Remove bookmark" : "Save job"}"
                aria-label="Bookmark role"
              >
                ${job.isSaved ? "★" : "☆"}
              </button>
            </div>
            <p class="company-name">${escapeHtml(job.company)} • ${escapeHtml(job.hub)}</p>
            <div class="job-footer">
              <div class="job-tags">
                <span class="meta-pill">${escapeHtml(job.location)}</span>
                <span class="salary">${escapeHtml(job.salary)}</span>
              </div>
              ${actionHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

// 3. Load Pipeline Totals, 8-Week Sparkline & Tracker Timeline
async function loadDashboard() {
  const res = await apiFetch("/api/dashboard");
  if (!res.ok) return;
  const { pipeline, events, weekly, savedCount } = await res.json();

  savedNavCount.textContent = savedCount ?? 0;
  document.getElementById("appliedCount").textContent = `(${pipeline.applied})`;
  document.getElementById("interviewingCount").textContent =
    `(${pipeline.interviewing})`;
  document.getElementById("offerCount").textContent = `(${pipeline.offer})`;
  document.getElementById("unsuccessfulCount").textContent =
    `(${pipeline.unsuccessful})`;

  renderSparkline(weekly);

  trackerTimeline.innerHTML = events
    .map(
      (item) => `
      <li class="timeline-item">
        <span class="timeline-dot ${escapeHtml(item.dotClass)}"></span>
        <div class="timeline-content">
          <span class="mini-badge ${escapeHtml(item.logoClass)}">${escapeHtml(item.badge)}</span>
          <span class="timeline-title">${escapeHtml(item.company)} - ${escapeHtml(item.stage)}</span>
        </div>
        <time class="timeline-date">${escapeHtml(item.date)}</time>
      </li>
    `,
    )
    .join("");
}

function renderSparkline(weeklyData) {
  if (!weeklyData || weeklyData.length < 2) return;
  const maxCount = Math.max(...weeklyData.map((d) => d.count), 1);
  const width = 300;
  const height = 115;
  const padX = 12;
  const stepX = (width - padX * 2) / (weeklyData.length - 1);

  const coords = weeklyData.map((d, i) => {
    const x = Math.round(padX + i * stepX);
    const y = Math.round(height - (d.count / maxCount) * 78 - 16);
    return `${x},${y}`;
  });

  const linePath = `M ${coords.join(" L ")}`;
  document.getElementById("primarySparkPath")?.setAttribute("d", linePath);
  document
    .getElementById("areaSparkPath")
    ?.setAttribute("d", `${linePath} L ${width - padX},125 L ${padX},125 Z`);
}

// Location Autocomplete Popover Logic
let locationSuggestions = [];
let highlightedIndex = -1;
let fetchLocationsTimer = null;

function openLocationDropdown() {
  locationDropdown.classList.add("open");
  locationInput.setAttribute("aria-expanded", "true");
}

function closeLocationDropdown() {
  locationDropdown.classList.remove("open");
  locationInput.setAttribute("aria-expanded", "false");
  highlightedIndex = -1;
}

function renderLocationSuggestions(items, rawQuery = "") {
  const trimmed = rawQuery.trim();
  locationSuggestions = [...items];

  const exactMatch = items.some(
    (item) =>
      item.label.toLowerCase() === trimmed.toLowerCase() ||
      item.name.toLowerCase() === trimmed.toLowerCase(),
  );

  if (trimmed.length >= 2 && !exactMatch) {
    locationSuggestions.push({
      slug: "custom-geocode",
      name: trimmed,
      country: "Geocode",
      label: trimmed,
      isGeocodeFallback: true,
    });
  }

  if (locationSuggestions.length === 0) {
    closeLocationDropdown();
    return;
  }

  highlightedIndex = -1;
  locationDropdown.innerHTML = locationSuggestions
    .map((item, idx) => {
      const icon =
        item.slug === "remote" ? "🌐" : item.isGeocodeFallback ? "✦" : "⌖";
      const displayText = item.isGeocodeFallback
        ? `Search "${item.label}"`
        : item.label;

      return `
        <li
          class="location-option ${item.isGeocodeFallback ? "geocode-fallback" : ""}"
          role="option"
          data-index="${idx}"
          aria-selected="false"
        >
          <span class="location-option-main">
            <span class="location-pin-mini" aria-hidden="true">${icon}</span>
            <span class="location-city-name">${escapeHtml(displayText)}</span>
          </span>
          <span class="location-country-tag">${escapeHtml(item.country || "City")}</span>
        </li>
      `;
    })
    .join("");

  openLocationDropdown();
}

async function fetchLocationSuggestions(query = "") {
  const res = await apiFetch(`/api/locations?q=${encodeURIComponent(query)}`);
  if (!res.ok) return;
  const cities = await res.json();
  renderLocationSuggestions(cities, query);
}

function commitLocationSelection(label) {
  locationInput.value = label;
  state.location = label;
  state.selectedHub = null;
  closeLocationDropdown();
  Promise.all([loadHubs(), loadJobs()]);
}

function updateHighlight(nextIndex) {
  const options = locationDropdown.querySelectorAll(".location-option");
  if (options.length === 0) return;

  options.forEach((el) => {
    el.classList.remove("is-highlighted");
    el.setAttribute("aria-selected", "false");
  });

  highlightedIndex = (nextIndex + options.length) % options.length;
  const activeEl = options[highlightedIndex];
  activeEl.classList.add("is-highlighted");
  activeEl.setAttribute("aria-selected", "true");
  activeEl.scrollIntoView({ block: "nearest" });
}

locationInput.addEventListener("focus", () => {
  fetchLocationSuggestions("");
});

locationInput.addEventListener("input", (e) => {
  clearTimeout(fetchLocationsTimer);
  fetchLocationsTimer = setTimeout(() => {
    fetchLocationSuggestions(e.target.value);
  }, 180);
});

locationInput.addEventListener("keydown", (e) => {
  const isOpen = locationDropdown.classList.contains("open");
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (!isOpen) fetchLocationSuggestions(locationInput.value);
    else updateHighlight(highlightedIndex + 1);
  } else if (e.key === "ArrowUp" && isOpen) {
    e.preventDefault();
    updateHighlight(highlightedIndex - 1);
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (
      isOpen &&
      highlightedIndex >= 0 &&
      locationSuggestions[highlightedIndex]
    ) {
      commitLocationSelection(locationSuggestions[highlightedIndex].label);
    } else {
      commitLocationSelection(locationInput.value.trim() || "London, UK");
    }
  } else if (e.key === "Escape") {
    closeLocationDropdown();
  }
});

locationDropdown.addEventListener("click", (e) => {
  const option = e.target.closest(".location-option");
  if (!option) return;
  const picked = locationSuggestions[Number(option.dataset.index)];
  if (picked) commitLocationSelection(picked.label);
});

clearLocationBtn.addEventListener("click", () => {
  locationInput.value = "";
  locationInput.focus();
  fetchLocationSuggestions("");
});

document.addEventListener("click", (e) => {
  if (!locationWrapper.contains(e.target)) closeLocationDropdown();
});

// Navigation Tabs
navTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-link");
  if (!btn) return;
  navTabs
    .querySelectorAll(".nav-link")
    .forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.tab = btn.dataset.tab;
  loadJobs();
});

// Keyword Search & Filter Chips
let searchTimer = null;
searchInput.addEventListener("input", (e) => {
  state.query = e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadJobs, 200);
});

filterChipsContainer.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  const val = chip.textContent.trim();
  chip.classList.toggle("active");
  if (state.activeFilters.has(val)) state.activeFilters.delete(val);
  else state.activeFilters.add(val);
  loadJobs();
});

// Radar Slider, Hub Pins & Transit Mode
radiusRange.addEventListener("input", (e) => {
  state.radius = Number(e.target.value);
  radiusLabel.textContent = `${state.radius} mi radius`;
  radarCircle.setAttribute("r", Math.round(60 + state.radius * 5.6));
  commuteLabel.textContent = `Commute: <${Math.round(20 + state.radius * 1.6)} mins`;
  Promise.all([loadHubs(), loadJobs()]);
});

hubPinsLayer.addEventListener("click", (e) => {
  const pin = e.target.closest(".hub-pin");
  if (!pin) return;
  const hubId = pin.dataset.hub;
  state.selectedHub = state.selectedHub === hubId ? null : hubId;
  Promise.all([loadHubs(), loadJobs()]);
});

transitIcons.addEventListener("click", (e) => {
  const badge = e.target.closest(".transit-badge");
  if (!badge) return;
  transitIcons
    .querySelectorAll(".transit-badge")
    .forEach((b) => b.classList.remove("active"));
  badge.classList.add("active");
});

// Job Feed Actions: Quick Apply, Bookmark Toggle & Reset
jobList.addEventListener("click", async (e) => {
  const applyBtn = e.target.closest("[data-apply-id]");
  if (applyBtn) {
    applyBtn.disabled = true;
    applyBtn.textContent = "Applying...";
    const applyUrl = applyBtn.dataset.applyUrl;

    const res = await apiFetch("/api/applications", {
      method: "POST",
      body: JSON.stringify({ jobId: Number(applyBtn.dataset.applyId) }),
    });

    if (res.ok) {
      showToast("Application logged to your pipeline");
      if (applyUrl) window.open(applyUrl, "_blank", "noopener");
      await Promise.all([loadJobs(), loadDashboard()]);
    }
    return;
  }

  const saveBtn = e.target.closest("[data-save-id]");
  if (saveBtn) {
    const res = await apiFetch(`/api/saved/${saveBtn.dataset.saveId}`, {
      method: "POST",
    });
    if (res.ok) {
      const { saved } = await res.json();
      showToast(saved ? "Role saved to bookmarks" : "Removed from saved jobs");
      await Promise.all([loadJobs(), loadDashboard()]);
    }
    return;
  }

  if (e.target.id === "resetFiltersBtn") {
    state.query = "";
    state.tab = "discover";
    state.selectedHub = null;
    state.activeFilters.clear();
    searchInput.value = "";
    navTabs.querySelectorAll(".nav-link").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === "discover");
    });
    filterChipsContainer
      .querySelectorAll(".chip")
      .forEach((c) => c.classList.remove("active"));
    Promise.all([loadHubs(), loadJobs()]);
  }
});

// Stage Selector Change (Applied -> Interviewing -> Offer -> Unsuccessful)
jobList.addEventListener("change", async (e) => {
  const select = e.target.closest(".stage-select");
  if (!select) return;

  const res = await apiFetch(`/api/applications/${select.dataset.appId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: select.value }),
  });

  if (res.ok) {
    showToast(`Stage updated to ${select.value}`);
    await loadDashboard();
  }
});

// Sync ATS Job Boards Button
syncBtn.addEventListener("click", async () => {
  syncBtn.classList.add("spinning");
  syncBtn.disabled = true;
  try {
    const res = await apiFetch("/api/sync", { method: "POST" });
    if (res.ok) {
      const { synced } = await res.json();
      showToast(`Synced ${synced} live roles from Greenhouse & Lever`);
      await Promise.all([loadHubs(), loadJobs()]);
    }
  } finally {
    syncBtn.classList.remove("spinning");
    syncBtn.disabled = false;
  }
});

// Auth Modal Handlers
function setAuthMode(registerMode) {
  state.isRegisterMode = registerMode;
  authError.textContent = "";
  authTitle.textContent = registerMode
    ? "Create TalentMap Account"
    : "Sign in to TalentMap";
  authSubtitle.textContent = registerMode
    ? "Start tracking roles across global tech hubs."
    : "Sync your private job pipeline across devices.";
  authSubmitBtn.textContent = registerMode ? "Create Account" : "Sign In";
  toggleAuthModeBtn.textContent = registerMode
    ? "Already have an account? Sign In"
    : "Need an account? Register";
  nameFieldGroup.classList.toggle("hidden", !registerMode);
  authName.required = registerMode;
}

authTriggerBtn.addEventListener("click", () => {
  setAuthMode(false);
  authModal.classList.add("open");
});

closeAuthModal.addEventListener("click", () =>
  authModal.classList.remove("open"),
);
authModal.addEventListener("click", (e) => {
  if (e.target === authModal) authModal.classList.remove("open");
});

toggleAuthModeBtn.addEventListener("click", () =>
  setAuthMode(!state.isRegisterMode),
);

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.textContent = "";

  const endpoint = state.isRegisterMode
    ? "/api/auth/register"
    : "/api/auth/login";
  const payload = {
    fullName: authName.value,
    email: authEmail.value,
    password: authPassword.value,
  };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    authError.textContent = data.error || "Authentication failed";
    return;
  }

  localStorage.setItem("talentmap_token", data.token);
  localStorage.setItem("talentmap_user", JSON.stringify(data.user));
  state.user = data.user;
  syncUserBadge();
  authModal.classList.remove("open");
  showToast(`Signed in as ${data.user.full_name}`);
  Promise.all([loadJobs(), loadDashboard()]);
});

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("talentmap_token");
  localStorage.removeItem("talentmap_user");
  state.user = null;
  syncUserBadge();
  authModal.classList.remove("open");
  showToast("Switched back to Demo session");
  Promise.all([loadJobs(), loadDashboard()]);
});

// Cursor-Tracking Spotlight Sheen
document.querySelectorAll(".card").forEach((card) => {
  card.addEventListener("mousemove", (e) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    card.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  });
});

// Boot Sequence
syncUserBadge();
Promise.all([loadHubs(), loadJobs(), loadDashboard()]);
