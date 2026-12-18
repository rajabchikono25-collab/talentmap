function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const state = {
  tab: "discover", // "discover" | "applications" | "saved"
  query: "",
  location: "London, UK",
  activeFilters: new Set(),
  selectedHub: null,
  radius: 15,
  isRegisterMode: false,
  user: JSON.parse(safeGetStorage("talentmap_user") || "null"),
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

// In-memory Demo Seed Fallback (mirrors schema.sql when PostgreSQL or server is unavailable)
const DEMO_STORE = (() => {
  const cities = [
    {
      slug: "london",
      name: "London",
      country: "United Kingdom",
      display_label: "London, UK",
      label: "London, UK",
      lat: 51.5074,
      lng: -0.1278,
      districts: [
        { name: "Richmond", top: "32%", left: "10%" },
        { name: "Shoreditch", top: "15%", left: "58%" },
        { name: "Stratford", top: "18%", left: "74%" },
      ],
    },
    {
      slug: "nairobi",
      name: "Nairobi",
      country: "Kenya",
      display_label: "Nairobi, Kenya",
      label: "Nairobi, Kenya",
      lat: -1.2864,
      lng: 36.8172,
      districts: [
        { name: "Westlands", top: "24%", left: "34%" },
        { name: "Kilimani", top: "56%", left: "28%" },
        { name: "Upper Hill", top: "58%", left: "54%" },
      ],
    },
    {
      slug: "new-york",
      name: "New York",
      country: "United States",
      display_label: "New York, USA",
      label: "New York, USA",
      lat: 40.7306,
      lng: -73.9866,
      districts: [
        { name: "Midtown", top: "26%", left: "46%" },
        { name: "SoHo", top: "54%", left: "42%" },
        { name: "Brooklyn", top: "66%", left: "64%" },
      ],
    },
    {
      slug: "remote",
      name: "Remote",
      country: "Global",
      display_label: "Remote • Global",
      label: "Remote • Global",
      lat: 20.0,
      lng: 0.0,
      districts: [
        { name: "Americas", top: "42%", left: "24%" },
        { name: "EMEA", top: "36%", left: "52%" },
        { name: "APAC", top: "48%", left: "78%" },
      ],
    },
  ];

  const jobs = [
    { id: 1, company: "Vercel", logoText: "▲", logoClass: "vercel-logo", title: "Staff Frontend Engineer", workMode: "Hybrid", category: "Frontend", salary: "£85k – £110k", location: "Hybrid • London, UK", city: "London", country: "United Kingdom", hub: "Shoreditch", lat: 51.5229, lng: -0.0777, applyUrl: "" },
    { id: 2, company: "Linear", logoText: "◉", logoClass: "linear-logo", title: "UI / UX Engineer", workMode: "Remote", category: "Frontend", salary: "£90k – £120k", location: "Remote • Europe", city: "London", country: "United Kingdom", hub: "Central London", lat: 51.5154, lng: -0.1419, applyUrl: "" },
    { id: 3, company: "Stripe", logoText: "S", logoClass: "stripe-logo", title: "Design Engineer", workMode: "On-site", category: "Design", salary: "£110k+", location: "On-site • London", city: "London", country: "United Kingdom", hub: "South Bank", lat: 51.5055, lng: -0.114, applyUrl: "" },
    { id: 4, company: "Raycast", logoText: "⌘", logoClass: "vercel-logo", title: "Senior Web Engineer", workMode: "Full-time", category: "Frontend", salary: "£95k – £115k", location: "Hybrid • London, UK", city: "London", country: "United Kingdom", hub: "Stratford", lat: 51.543, lng: -0.0034, applyUrl: "" },
    { id: 5, company: "Vercel", logoText: "▲", logoClass: "vercel-logo", title: "Design Systems Architect", workMode: "Hybrid", category: "Design", salary: "£105k – £130k", location: "Hybrid • London, UK", city: "London", country: "United Kingdom", hub: "Westminster", lat: 51.4975, lng: -0.1357, applyUrl: "" },
    { id: 6, company: "Stripe", logoText: "S", logoClass: "stripe-logo", title: "Frontend Infrastructure Lead", workMode: "Full-time", category: "Frontend", salary: "£115k – £140k", location: "On-site • London", city: "London", country: "United Kingdom", hub: "Richmond", lat: 51.4613, lng: -0.3037, applyUrl: "" },
    { id: 7, company: "Vercel", logoText: "▲", logoClass: "vercel-logo", title: "Senior Frontend Engineer", workMode: "Hybrid", category: "Frontend", salary: "$95k – $120k", location: "Hybrid • Nairobi, Kenya", city: "Nairobi", country: "Kenya", hub: "Westlands", lat: -1.2675, lng: 36.812, applyUrl: "" },
    { id: 8, company: "Linear", logoText: "◉", logoClass: "linear-logo", title: "Product Design Engineer", workMode: "Remote", category: "Design", salary: "$90k – $115k", location: "Hybrid • Nairobi, Kenya", city: "Nairobi", country: "Kenya", hub: "Kilimani", lat: -1.2921, lng: 36.782, applyUrl: "" },
    { id: 9, company: "Stripe", logoText: "S", logoClass: "stripe-logo", title: "Payments UI Architect", workMode: "Full-time", category: "Frontend", salary: "$105k – $130k", location: "On-site • Nairobi, Kenya", city: "Nairobi", country: "Kenya", hub: "Upper Hill", lat: -1.299, lng: 36.8165, applyUrl: "" },
    { id: 10, company: "Vercel", logoText: "▲", logoClass: "vercel-logo", title: "Staff Design Systems Engineer", workMode: "Hybrid", category: "Design", salary: "$165k – $195k", location: "Hybrid • New York, USA", city: "New York", country: "United States", hub: "SoHo", lat: 40.7233, lng: -74.003, applyUrl: "" },
    { id: 11, company: "Stripe", logoText: "S", logoClass: "stripe-logo", title: "Frontend Platform Lead", workMode: "On-site", category: "Frontend", salary: "$180k – $210k", location: "On-site • New York, USA", city: "New York", country: "United States", hub: "Midtown", lat: 40.7549, lng: -73.984, applyUrl: "" },
    { id: 12, company: "Raycast", logoText: "⌘", logoClass: "vercel-logo", title: "Web Performance Engineer", workMode: "Hybrid", category: "Frontend", salary: "$155k – $185k", location: "Hybrid • New York, USA", city: "New York", country: "United States", hub: "Brooklyn", lat: 40.696, lng: -73.9933, applyUrl: "" },
  ];

  const savedIds = new Set([1, 7]);
  const applications = new Map([
    [2, { id: 1, jobId: 2, status: "applied" }],
    [3, { id: 2, jobId: 3, status: "interviewing" }],
    [10, { id: 3, jobId: 10, status: "offer" }],
  ]);
  let nextAppId = 4;

  const events = [
    { id: 1, company: "Stripe", badge: "S", logoClass: "stripe-logo", stage: "Technical Interview", dotClass: "cyan", date: "Dec 15" },
    { id: 2, company: "Linear", badge: "◉", logoClass: "linear-logo", stage: "Portfolio Review", dotClass: "indigo", date: "Dec 14" },
    { id: 3, company: "Vercel", badge: "▲", logoClass: "vercel-logo", stage: "Offer Extended", dotClass: "amber", date: "Dec 11" },
  ];

  const weekly = [
    { label: "Oct 26", count: 1 },
    { label: "Nov 02", count: 2 },
    { label: "Nov 09", count: 1 },
    { label: "Nov 16", count: 3 },
    { label: "Nov 23", count: 2 },
    { label: "Nov 30", count: 4 },
    { label: "Dec 07", count: 3 },
    { label: "Dec 14", count: 5 },
  ];

  function clampNum(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function haversineMiles(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const cosVal =
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1)) +
      Math.sin(toRad(lat1)) * Math.sin(toRad(lat2));
    return Math.round(3959 * Math.acos(clampNum(cosVal, -1, 1)) * 10) / 10;
  }

  function projectHub(hubLat, hubLng, anchorLat, anchorLng, radiusMiles) {
    const maxSpan = Math.max(radiusMiles * 1.4, 18);
    const dy = (hubLat - anchorLat) * 69.0;
    const dx = (hubLng - anchorLng) * 69.0 * Math.cos((anchorLat * Math.PI) / 180);
    return {
      top: `${clampNum(50 - (dy / maxSpan) * 40, 16, 80).toFixed(1)}%`,
      left: `${clampNum(50 + (dx / maxSpan) * 40, 14, 86).toFixed(1)}%`,
    };
  }

  function resolveAnchor(raw = "London, UK") {
    const cleaned = (raw || "London, UK").trim();
    const token = cleaned.split(",")[0].trim().toLowerCase();
    return (
      cities.find(
        (c) =>
          c.name.toLowerCase() === token ||
          c.display_label.toLowerCase().includes(cleaned.toLowerCase()) ||
          c.slug === token,
      ) || {
        ...cities[0],
        name: cleaned.split(",")[0].trim() || "London",
        display_label: cleaned || "London, UK",
      }
    );
  }

  function makeResponse(data, status = 200) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => data,
    };
  }

  function handle(rawUrl, options = {}) {
    const parsed = new URL(rawUrl, "http://localhost");
    const path = parsed.pathname;
    const method = (options.method || "GET").toUpperCase();

    if (method === "GET" && path === "/api/locations") {
      const q = (parsed.searchParams.get("q") || "").trim().toLowerCase();
      const matched = cities.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.label.toLowerCase().includes(q),
      );
      return makeResponse(matched);
    }

    if (method === "GET" && path === "/api/hubs") {
      const radius = Number(parsed.searchParams.get("radius")) || 15;
      const anchor = resolveAnchor(parsed.searchParams.get("location") || "London, UK");

      if (anchor.slug === "remote") {
        const presets = [
          { top: "36%", left: "52%" },
          { top: "44%", left: "26%" },
          { top: "50%", left: "74%" },
        ];
        const byCountry = new Map();
        jobs
          .filter((j) => j.workMode === "Remote")
          .forEach((j) => byCountry.set(j.country, (byCountry.get(j.country) || 0) + 1));
        const hubs = Array.from(byCountry.entries()).map(([id, count], i) => ({
          id,
          jobs: count,
          distance: 0,
          ...presets[i % presets.length],
          withinRadius: true,
        }));
        return makeResponse({ city: anchor, radius, hubs });
      }

      const grouped = new Map();
      for (const j of jobs) {
        const g = grouped.get(j.hub) || { count: 0, latSum: 0, lngSum: 0 };
        g.count += 1;
        g.latSum += j.lat;
        g.lngSum += j.lng;
        grouped.set(j.hub, g);
      }

      const hubs = [];
      for (const [id, g] of grouped.entries()) {
        const avgLat = g.latSum / g.count;
        const avgLng = g.lngSum / g.count;
        const distance = haversineMiles(anchor.lat, anchor.lng, avgLat, avgLng);
        if (distance <= 100) {
          const coords = projectHub(avgLat, avgLng, anchor.lat, anchor.lng, radius);
          hubs.push({
            id,
            jobs: g.count,
            distance,
            top: coords.top,
            left: coords.left,
            withinRadius: distance <= radius,
          });
        }
      }
      hubs.sort((a, b) => a.distance - b.distance);
      return makeResponse({ city: anchor, radius, hubs });
    }

    if (method === "GET" && path === "/api/jobs") {
      const q = (parsed.searchParams.get("q") || "").trim().toLowerCase();
      const loc = parsed.searchParams.get("location") || "London, UK";
      const hub = (parsed.searchParams.get("hub") || "").trim();
      const filters = (parsed.searchParams.get("filters") || "")
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);
      const radius = Number(parsed.searchParams.get("radius")) || 15;
      const tab = parsed.searchParams.get("tab") || "discover";
      const anchor = resolveAnchor(loc);

      const list = jobs
        .filter((j) => {
          const app = applications.get(j.id);
          const isSaved = savedIds.has(j.id);
          if (tab === "saved" && !isSaved) return false;
          if (tab === "applications" && !app) return false;

          if (tab === "discover") {
            if (anchor.slug === "remote") {
              if (j.workMode !== "Remote") return false;
            } else {
              const dist = haversineMiles(anchor.lat, anchor.lng, j.lat, j.lng);
              const matchesCity = j.city.toLowerCase() === anchor.name.toLowerCase();
              if (dist > radius && !(matchesCity && radius >= 15)) return false;
            }
          }

          if (hub && j.hub !== hub && j.country !== hub) return false;

          if (q) {
            const hay = `${j.title} ${j.company} ${j.category} ${j.hub}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }

          if (filters.length > 0) {
            if (!filters.includes(j.workMode) && !filters.includes(j.category)) {
              return false;
            }
          }
          return true;
        })
        .map((j) => {
          const app = applications.get(j.id);
          return {
            ...j,
            status: app ? app.status : "open",
            applicationId: app ? app.id : null,
            isSaved: savedIds.has(j.id),
          };
        });

      return makeResponse(list);
    }

    if (method === "GET" && path === "/api/dashboard") {
      const pipeline = { applied: 0, interviewing: 0, offer: 0, unsuccessful: 0 };
      for (const app of applications.values()) {
        if (pipeline[app.status] !== undefined) pipeline[app.status] += 1;
      }
      return makeResponse({
        pipeline,
        events: events.slice(0, 4),
        weekly,
        savedCount: savedIds.size,
      });
    }

    const saveMatch = path.match(/^\/api\/saved\/(\d+)$/);
    if (method === "POST" && saveMatch) {
      const jobId = Number(saveMatch[1]);
      if (savedIds.has(jobId)) {
        savedIds.delete(jobId);
        return makeResponse({ saved: false });
      }
      savedIds.add(jobId);
      return makeResponse({ saved: true });
    }

    if (method === "POST" && path === "/api/applications") {
      const body = JSON.parse(options.body || "{}");
      const jobId = Number(body.jobId);
      const job = jobs.find((j) => j.id === jobId);
      if (!job) return makeResponse({ error: "Not found" }, 404);
      if (!applications.has(jobId)) {
        const rec = { id: nextAppId++, jobId, status: "applied" };
        applications.set(jobId, rec);
        events.unshift({
          id: Date.now(),
          company: job.company,
          badge: job.logoText,
          logoClass: job.logoClass,
          stage: "Applied",
          dotClass: "cyan",
          date: "Today",
        });
        weekly[weekly.length - 1].count += 1;
        return makeResponse(rec, 201);
      }
      return makeResponse({ error: "Already applied" }, 409);
    }

    const patchMatch = path.match(/^\/api\/applications\/(\d+)$/);
    if (method === "PATCH" && patchMatch) {
      const appId = Number(patchMatch[1]);
      const body = JSON.parse(options.body || "{}");
      for (const [jobId, rec] of applications.entries()) {
        if (rec.id === appId) {
          rec.status = body.status || rec.status;
          const job = jobs.find((j) => j.id === jobId);
          const stageLabels = {
            applied: "Re-opened Application",
            interviewing: "Interview Stage",
            offer: "Offer Received",
            unsuccessful: "Closed (Unsuccessful)",
          };
          const dots = {
            applied: "cyan",
            interviewing: "cyan",
            offer: "amber",
            unsuccessful: "muted",
          };
          if (job) {
            events.unshift({
              id: Date.now(),
              company: job.company,
              badge: job.logoText,
              logoClass: job.logoClass,
              stage: stageLabels[rec.status] || rec.status,
              dotClass: dots[rec.status] || "cyan",
              date: "Today",
            });
          }
          return makeResponse(rec);
        }
      }
      return makeResponse({ error: "Not found" }, 404);
    }

    if (method === "POST" && path === "/api/sync") {
      return makeResponse({ synced: jobs.length });
    }

    return makeResponse({ error: "Not found" }, 404);
  }

  return { handle };
})();

// D1 Read Replication Session Bookmark Tracker
const D1_BOOKMARK_KEY = "talentmap_d1_bookmark";
let d1SessionBookmark = (() => {
  try {
    return sessionStorage.getItem(D1_BOOKMARK_KEY) || "";
  } catch {
    return "";
  }
})();

function saveD1Bookmark(res) {
  const next = res?.headers?.get?.("x-d1-bookmark");
  if (!next) return;
  d1SessionBookmark = next;
  try {
    sessionStorage.setItem(D1_BOOKMARK_KEY, next);
  } catch {
    // Ignore storage restrictions
  }
}

// Authenticated Fetch Wrapper (propagates D1 Sessions API bookmark; falls back to DEMO_STORE if offline/5xx)
async function apiFetch(url, options = {}) {
  const token = safeGetStorage("talentmap_token");
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(d1SessionBookmark ? { "x-d1-bookmark": d1SessionBookmark } : {}),
    ...options.headers,
  };
  try {
    const res = await fetch(url, { ...options, headers });
    saveD1Bookmark(res);
    const contentType = res.headers?.get?.("content-type") || "";
    if (
      res.status >= 500 ||
      (res.status === 404 && !contentType.includes("application/json"))
    ) {
      return DEMO_STORE.handle(url, options);
    }
    return res;
  } catch {
    return DEMO_STORE.handle(url, options);
  }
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
    headers: {
      "Content-Type": "application/json",
      ...(d1SessionBookmark ? { "x-d1-bookmark": d1SessionBookmark } : {}),
    },
    body: JSON.stringify(payload),
  });
  saveD1Bookmark(res);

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
