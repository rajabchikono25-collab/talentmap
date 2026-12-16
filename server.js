import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import pg from "pg";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const DEMO_USER_ID = 1;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const publicDir = path.join(__dirname, "talentmap", "public");

app.use(express.json());
app.use(express.static(publicDir, { index: "trex.html" }));

app.get("/", (req, res) => {
  res.sendFile(path.join(publicDir, "trex.html"));
});

/* ==========================================================================
   1. AUTHENTICATION & RATE LIMITING
   ========================================================================== */

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, key] = storedHash.split(":");
  const hashBuf = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  return crypto.timingSafeEqual(hashBuf, keyBuf);
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.full_name },
    JWT_SECRET,
    { expiresIn: "7d" },
  );
}

// Attaches req.user if a valid Bearer token is present; otherwise defaults to Demo User (ID 1)
function resolveUser(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch {
      return res
        .status(401)
        .json({ error: "Invalid or expired session token" });
    }
  } else {
    req.user = { id: DEMO_USER_ID };
  }
  next();
}

// Lightweight rate limiter (90 requests / minute per IP)
const rateHits = new Map();
app.use("/api", (req, res, next) => {
  const now = Date.now();
  const entry = rateHits.get(req.ip) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  entry.count += 1;
  rateHits.set(req.ip, entry);
  if (entry.count > 90) {
    return res.status(429).json({ error: "Too many requests" });
  }
  next();
});

app.post("/api/auth/register", async (req, res) => {
  const { fullName, email, password } = req.body;
  if (!fullName || !email || !password || password.length < 8) {
    return res
      .status(400)
      .json({ error: "Name, email, and 8+ char password required" });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, full_name, email`,
      [fullName.trim(), email.trim().toLowerCase(), hashPassword(password)],
    );
    res.status(201).json({ token: signToken(rows[0]), user: rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "Email is already registered" });
    }
    throw err;
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await pool.query(
    `SELECT id, full_name, email, password_hash FROM users WHERE email = $1`,
    [(email || "").trim().toLowerCase()],
  );

  const user = rows[0];
  if (!user || !verifyPassword(password || "", user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  res.json({
    token: signToken(user),
    user: { id: user.id, full_name: user.full_name, email: user.email },
  });
});

/* ==========================================================================
   2. MULTI-CITY GEOCODER & RADAR COORDINATE PROJECTION
   ========================================================================== */

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

async function resolveLocationAnchor(rawQuery = "London, UK") {
  const cleaned = rawQuery.trim();
  if (!cleaned) return resolveLocationAnchor("London, UK");

  const cityToken = cleaned.split(",")[0].trim().toLowerCase();

  const { rows } = await pool.query(
    `SELECT slug, name, country, display_label, lat, lng, districts
     FROM cities
     WHERE LOWER(name) = $1 OR LOWER(display_label) ILIKE $2 OR slug = $1
     LIMIT 1`,
    [cityToken, `%${cleaned.toLowerCase()}%`],
  );

  if (rows.length > 0) return rows[0];

  // Auto-geocode unknown cities via OpenStreetMap Nominatim and cache in PostgreSQL
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(cleaned)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "TalentMap-App/1.0" },
    });
    const hits = await res.json();

    if (Array.isArray(hits) && hits.length > 0) {
      const hit = hits[0];
      const name =
        hit.address?.city ||
        hit.address?.town ||
        hit.address?.state ||
        cleaned.split(",")[0].trim();
      const country = hit.address?.country || "";
      const displayLabel = country ? `${name}, ${country}` : name;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

      const inserted = await pool.query(
        `INSERT INTO cities (slug, name, country, display_label, lat, lng)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO UPDATE SET lat = EXCLUDED.lat, lng = EXCLUDED.lng
         RETURNING slug, name, country, display_label, lat, lng, districts`,
        [slug, name, country, displayLabel, Number(hit.lat), Number(hit.lon)],
      );
      return inserted.rows[0];
    }
  } catch (err) {
    console.warn("Nominatim geocoding skipped:", err.message);
  }

  const fallback = await pool.query(
    `SELECT * FROM cities WHERE slug = 'london' LIMIT 1`,
  );
  return fallback.rows[0];
}

function projectToRadar(
  hubLat,
  hubLng,
  anchorLat,
  anchorLng,
  radiusMiles = 15,
) {
  const maxSpanMiles = Math.max(radiusMiles * 1.4, 18);
  const dyMiles = (hubLat - anchorLat) * 69.0;
  const dxMiles =
    (hubLng - anchorLng) * 69.0 * Math.cos((anchorLat * Math.PI) / 180);

  return {
    top: `${clamp(50 - (dyMiles / maxSpanMiles) * 40, 16, 80).toFixed(1)}%`,
    left: `${clamp(50 + (dxMiles / maxSpanMiles) * 40, 14, 86).toFixed(1)}%`,
  };
}

/* ==========================================================================
   3. LOCATION, HUBS, JOBS, SAVED BOOKMARKS & PIPELINE ENDPOINTS
   ========================================================================== */

app.get("/api/locations", async (req, res) => {
  const q = (req.query.q || "").trim();
  const { rows } = await pool.query(
    `SELECT slug, name, country, display_label AS label, lat, lng
     FROM cities
     WHERE $1 = '' OR name ILIKE $2 OR country ILIKE $2 OR display_label ILIKE $2
     ORDER BY name ASC
     LIMIT 10`,
    [q, `%${q}%`],
  );
  res.json(rows);
});

app.get("/api/hubs", async (req, res) => {
  const radius = Number(req.query.radius) || 15;
  const anchor = await resolveLocationAnchor(
    req.query.location || "London, UK",
  );

  if (anchor.slug === "remote") {
    const { rows } = await pool.query(`
      SELECT COALESCE(NULLIF(country, ''), 'Global') AS id, COUNT(*)::int AS jobs, 0::float AS distance
      FROM jobs
      WHERE is_active = TRUE AND work_mode = 'Remote'
      GROUP BY COALESCE(NULLIF(country, ''), 'Global')
    `);
    const presets = [
      { top: "36%", left: "52%" },
      { top: "44%", left: "26%" },
      { top: "50%", left: "74%" },
    ];
    return res.json({
      city: anchor,
      radius,
      hubs: rows.map((r, i) => ({
        ...r,
        ...presets[i % presets.length],
        withinRadius: true,
      })),
    });
  }

  const { rows } = await pool.query(
    `WITH hub_stats AS (
      SELECT
        hub_name AS id,
        COUNT(*)::int AS jobs,
        AVG(lat) AS avg_lat,
        AVG(lng) AS avg_lng,
        ROUND(
          (3959 * acos(LEAST(1.0, GREATEST(-1.0,
            cos(radians($1)) * cos(radians(AVG(lat))) * cos(radians(AVG(lng)) - radians($2)) +
            sin(radians($1)) * sin(radians(AVG(lat)))
          ))))::numeric, 1
        )::float AS distance
      FROM jobs
      WHERE is_active = TRUE
      GROUP BY hub_name
    )
    SELECT * FROM hub_stats WHERE distance <= 100 ORDER BY distance ASC`,
    [anchor.lat, anchor.lng],
  );

  const hubs = rows.map((hub) => {
    const coords = projectToRadar(
      hub.avg_lat,
      hub.avg_lng,
      anchor.lat,
      anchor.lng,
      radius,
    );
    return {
      id: hub.id,
      jobs: hub.jobs,
      distance: hub.distance,
      top: coords.top,
      left: coords.left,
      withinRadius: hub.distance <= radius,
    };
  });

  res.json({ city: anchor, radius, hubs });
});

app.get("/api/jobs", resolveUser, async (req, res) => {
  const {
    q = "",
    location = "London, UK",
    hub = "",
    filters = "",
    radius = "15",
    tab = "discover",
  } = req.query;

  const conditions = ["j.is_active = TRUE"];
  const params = [req.user.id];

  if (tab === "saved") {
    conditions.push("s.job_id IS NOT NULL");
  } else if (tab === "applications") {
    conditions.push("a.id IS NOT NULL");
  }

  if (q.trim()) {
    params.push(`%${q.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(j.title ILIKE $${idx} OR c.name ILIKE $${idx} OR j.category ILIKE $${idx})`,
    );
  }

  const cleanLoc = location.trim();
  if (cleanLoc && tab === "discover") {
    if (cleanLoc.toLowerCase() === "remote") {
      conditions.push(`j.work_mode = 'Remote'`);
    } else {
      const anchor = await resolveLocationAnchor(cleanLoc);
      const cityToken = cleanLoc.split(",")[0].trim();
      params.push(
        `%${cityToken}%`,
        anchor.lat,
        anchor.lng,
        Number(radius) || 15,
      );
      const tIdx = params.length - 3;
      const latIdx = params.length - 2;
      const lngIdx = params.length - 1;
      const radIdx = params.length;

      conditions.push(`(
        j.city ILIKE $${tIdx} OR j.country ILIKE $${tIdx} OR j.location_label ILIKE $${tIdx}
        OR (3959 * acos(LEAST(1.0, GREATEST(-1.0,
          cos(radians($${latIdx})) * cos(radians(j.lat)) * cos(radians(j.lng) - radians($${lngIdx})) +
          sin(radians($${latIdx})) * sin(radians(j.lat))
        ))) <= $${radIdx})
      )`);
    }
  }

  if (hub.trim()) {
    params.push(hub.trim());
    conditions.push(`j.hub_name = $${params.length}`);
  }

  const chipList = filters
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
  if (chipList.length > 0) {
    params.push(chipList);
    const idx = params.length;
    conditions.push(
      `(j.work_mode = ANY($${idx}) OR j.category = ANY($${idx}))`,
    );
  }

  const { rows } = await pool.query(
    `SELECT
      j.id,
      j.title,
      c.name AS company,
      c.logo_text AS "logoText",
      c.logo_class AS "logoClass",
      j.work_mode AS "workMode",
      j.category,
      j.salary,
      j.location_label AS location,
      j.hub_name AS hub,
      j.apply_url AS "applyUrl",
      COALESCE(a.status, 'open') AS status,
      a.id AS "applicationId",
      (s.job_id IS NOT NULL) AS "isSaved"
    FROM jobs j
    JOIN companies c ON c.id = j.company_id
    LEFT JOIN applications a ON a.job_id = j.id AND a.user_id = $1
    LEFT JOIN saved_jobs s ON s.job_id = j.id AND s.user_id = $1
    WHERE ${conditions.join(" AND ")}
    ORDER BY j.posted_at DESC`,
    params,
  );

  res.json(rows);
});

app.post("/api/saved/:jobId", resolveUser, async (req, res) => {
  const jobId = Number(req.params.jobId);
  const existing = await pool.query(
    `SELECT 1 FROM saved_jobs WHERE user_id = $1 AND job_id = $2`,
    [req.user.id, jobId],
  );

  if (existing.rows.length > 0) {
    await pool.query(
      `DELETE FROM saved_jobs WHERE user_id = $1 AND job_id = $2`,
      [req.user.id, jobId],
    );
    return res.json({ saved: false });
  }

  await pool.query(`INSERT INTO saved_jobs (user_id, job_id) VALUES ($1, $2)`, [
    req.user.id,
    jobId,
  ]);
  res.json({ saved: true });
});

app.post("/api/applications", resolveUser, async (req, res) => {
  const { jobId } = req.body;
  if (!jobId) return res.status(400).json({ error: "jobId is required" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const appRes = await client.query(
      `INSERT INTO applications (user_id, job_id, status)
       VALUES ($1, $2, 'applied')
       ON CONFLICT (user_id, job_id) DO NOTHING
       RETURNING id, status, applied_at`,
      [req.user.id, jobId],
    );

    if (appRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Already applied" });
    }

    await client.query(
      `INSERT INTO application_events (application_id, stage_title, dot_class)
       VALUES ($1, 'Applied', 'cyan')`,
      [appRes.rows[0].id],
    );

    await client.query("COMMIT");
    res.status(201).json(appRes.rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

app.patch("/api/applications/:id", resolveUser, async (req, res) => {
  const appId = Number(req.params.id);
  const { status } = req.body;
  const allowed = new Set(["applied", "interviewing", "offer", "unsuccessful"]);
  if (!allowed.has(status))
    return res.status(400).json({ error: "Invalid status" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE applications SET status = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3
       RETURNING id, status`,
      [status, appId, req.user.id],
    );

    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Application not found" });
    }

    const labels = {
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

    await client.query(
      `INSERT INTO application_events (application_id, stage_title, dot_class)
       VALUES ($1, $2, $3)`,
      [appId, labels[status], dots[status]],
    );

    await client.query("COMMIT");
    res.json(rows[0]);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

app.get("/api/dashboard", resolveUser, async (req, res) => {
  const [countsRes, eventsRes, weeklyRes, savedRes] = await Promise.all([
    pool.query(
      `SELECT status, COUNT(*)::int AS count FROM applications WHERE user_id = $1 GROUP BY status`,
      [req.user.id],
    ),
    pool.query(
      `SELECT
        e.id,
        c.name AS company,
        c.logo_text AS badge,
        c.logo_class AS "logoClass",
        e.stage_title AS stage,
        e.dot_class AS "dotClass",
        TO_CHAR(e.occurred_at, 'Mon DD') AS date
      FROM application_events e
      JOIN applications a ON a.id = e.application_id
      JOIN jobs j ON j.id = a.job_id
      JOIN companies c ON c.id = j.company_id
      WHERE a.user_id = $1
      ORDER BY e.occurred_at DESC
      LIMIT 4`,
      [req.user.id],
    ),
    pool.query(
      `WITH weeks AS (
        SELECT generate_series(
          DATE_TRUNC('week', NOW()) - INTERVAL '7 weeks',
          DATE_TRUNC('week', NOW()),
          INTERVAL '1 week'
        ) AS week_start
      )
      SELECT TO_CHAR(w.week_start, 'Mon DD') AS label, COUNT(a.id)::int AS count
      FROM weeks w
      LEFT JOIN applications a
        ON DATE_TRUNC('week', a.applied_at) = w.week_start AND a.user_id = $1
      GROUP BY w.week_start
      ORDER BY w.week_start ASC`,
      [req.user.id],
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM saved_jobs WHERE user_id = $1`,
      [req.user.id],
    ),
  ]);

  const pipeline = { applied: 0, interviewing: 0, offer: 0, unsuccessful: 0 };
  for (const row of countsRes.rows) pipeline[row.status] = row.count;

  res.json({
    pipeline,
    events: eventsRes.rows,
    weekly: weeklyRes.rows,
    savedCount: savedRes.rows[0]?.count || 0,
  });
});

/* ==========================================================================
   4. LIVE ATS JOB INGESTION WORKER (GREENHOUSE & LEVER)
   ========================================================================== */

const ATS_SOURCES = [
  {
    ats: "greenhouse",
    slug: "stripe",
    company: "Stripe",
    logoText: "S",
    logoClass: "stripe-logo",
  },
  {
    ats: "greenhouse",
    slug: "figma",
    company: "Figma",
    logoText: "F",
    logoClass: "linear-logo",
  },
  {
    ats: "lever",
    slug: "plaid",
    company: "Plaid",
    logoText: "P",
    logoClass: "vercel-logo",
  },
];

function classifyAtsGeo(rawLoc = "") {
  const l = rawLoc.toLowerCase();
  if (l.includes("nairobi") || l.includes("kenya")) {
    return {
      city: "Nairobi",
      country: "Kenya",
      hub: "Westlands",
      lat: -1.2675,
      lng: 36.812,
    };
  }
  if (l.includes("new york") || l.includes("nyc")) {
    return {
      city: "New York",
      country: "United States",
      hub: "Midtown",
      lat: 40.7549,
      lng: -73.984,
    };
  }
  return {
    city: "London",
    country: "United Kingdom",
    hub: "Central London",
    lat: 51.5154,
    lng: -0.1419,
  };
}

async function syncAllJobs() {
  let totalSynced = 0;

  for (const src of ATS_SOURCES) {
    try {
      const compRes = await pool.query(
        `INSERT INTO companies (name, logo_text, logo_class)
         VALUES ($1, $2, $3)
         ON CONFLICT (name) DO UPDATE SET logo_text = EXCLUDED.logo_text
         RETURNING id`,
        [src.company, src.logoText, src.logoClass],
      );
      const companyId = compRes.rows[0].id;

      let listings = [];
      if (src.ats === "greenhouse") {
        const res = await fetch(
          `https://boards-api.greenhouse.io/v1/boards/${src.slug}/jobs`,
        );
        if (res.ok) {
          const data = await res.json();
          listings = (data.jobs || []).map((j) => ({
            externalId: String(j.id),
            title: j.title,
            locationLabel: j.location?.name || "London, UK",
            applyUrl: j.absolute_url,
          }));
        }
      } else {
        let res = await fetch(
          `https://api.lever.co/v0/postings/${src.slug}?mode=json`,
        );
        if (res.status === 404) {
          res = await fetch(
            `https://api.eu.lever.co/v0/postings/${src.slug}?mode=json`,
          );
        }
        if (res.ok) {
          const posts = await res.json();
          listings = posts.map((p) => ({
            externalId: String(p.id),
            title: p.text,
            locationLabel: p.categories?.location || "London, UK",
            applyUrl: p.applyUrl || p.hostedUrl,
          }));
        }
      }

      const matched = listings
        .filter((j) => /(frontend|front-end|ui|ux|design|web)/i.test(j.title))
        .filter((j) =>
          /(london|uk|nairobi|kenya|new york|nyc|remote|europe)/i.test(
            j.locationLabel,
          ),
        )
        .slice(0, 10);

      for (const item of matched) {
        const geo = classifyAtsGeo(item.locationLabel);
        const category = /(design|ux|ui)/i.test(item.title)
          ? "Design"
          : "Frontend";
        const workMode = /remote/i.test(item.locationLabel)
          ? "Remote"
          : /hybrid/i.test(item.locationLabel)
            ? "Hybrid"
            : "Full-time";

        await pool.query(
          `INSERT INTO jobs (
            company_id, title, work_mode, category, salary,
            location_label, city, country, hub_name, lat, lng,
            ats_source, external_id, apply_url, is_active
          )
          VALUES ($1, $2, $3, $4, 'Competitive', $5, $6, $7, $8, $9, $10, $11, $12, $13, TRUE)
          ON CONFLICT (ats_source, external_id) WHERE external_id IS NOT NULL
          DO UPDATE SET title = EXCLUDED.title, location_label = EXCLUDED.location_label, apply_url = EXCLUDED.apply_url, is_active = TRUE`,
          [
            companyId,
            item.title,
            workMode,
            category,
            item.locationLabel,
            geo.city,
            geo.country,
            geo.hub,
            geo.lat,
            geo.lng,
            src.ats,
            item.externalId,
            item.applyUrl,
          ],
        );
        totalSynced += 1;
      }
    } catch (err) {
      console.error(`ATS sync error (${src.company}):`, err.message);
    }
  }

  return totalSynced;
}

app.post("/api/sync", async (req, res) => {
  const synced = await syncAllJobs();
  res.json({ synced });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`TalentMap running at http://localhost:${PORT}`);
  setInterval(syncAllJobs, 6 * 60 * 60 * 1000);
});
