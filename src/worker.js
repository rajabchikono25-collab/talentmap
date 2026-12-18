/* ==========================================================================
   TALENTMAP CLOUDFLARE WORKER — D1 WITH READ REPLICATION SESSIONS API
   ========================================================================== */

const DEMO_USER_ID = 1;
const BOOKMARK_HEADER = "x-d1-bookmark";
const BOOKMARK_COOKIE = "d1_bookmark";
const PBKDF2_ITERATIONS = 100_000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Lightweight per-isolate rate limiter (90 requests / minute per IP)
const rateHits = new Map();

function checkRateLimit(request) {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "local";
  const now = Date.now();
  const entry = rateHits.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 60_000;
  }
  if (rateHits.size > 5000) rateHits.clear();
  entry.count += 1;
  rateHits.set(ip, entry);
  return entry.count <= 90;
}

/* ==========================================================================
   1. D1 SESSIONS API HELPERS (READ REPLICATION CONSISTENCY)
   ========================================================================== */

function readCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

function openD1Session(request, env, forcePrimary = false) {
  const headerBookmark = request.headers.get(BOOKMARK_HEADER)?.trim();
  const cookieBookmark = readCookie(
    request.headers.get("cookie"),
    BOOKMARK_COOKIE,
  )?.trim();

  const hasAuthHeader = Boolean(
    request.headers.get("authorization")?.startsWith("Bearer "),
  );
  const defaultConstraint =
    forcePrimary || hasAuthHeader ? "first-primary" : "first-unconstrained";

  const constraintOrBookmark =
    forcePrimary
      ? "first-primary"
      : headerBookmark || cookieBookmark || defaultConstraint;

  return env.DB.withSession(constraintOrBookmark);
}

function jsonResponse(data, status = 200, session = null) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });

  const bookmark = session?.getBookmark?.();
  if (bookmark) {
    headers.set(BOOKMARK_HEADER, bookmark);
    headers.set("Access-Control-Expose-Headers", BOOKMARK_HEADER);
    headers.append(
      "Set-Cookie",
      `${BOOKMARK_COOKIE}=${encodeURIComponent(bookmark)}; Path=/; SameSite=Lax`,
    );
  }

  return new Response(JSON.stringify(data), { status, headers });
}

/* ==========================================================================
   2. WEB CRYPTO PASSWORD HASHING & HS256 JWT AUTHENTICATION
   ========================================================================== */

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function timingSafeBytesEqual(a, b) {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", a),
    crypto.subtle.digest("SHA-256", b),
  ]);
  return crypto.subtle.timingSafeEqual(hashA, hashB);
}

function base64UrlEncodeBytes(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecodeBytes(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith("pbkdf2$")) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const salt = hexToBytes(parts[1]);
  const expected = hexToBytes(parts[2]);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return timingSafeBytesEqual(new Uint8Array(derivedBits), expected);
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signToken(user, secret) {
  const header = base64UrlEncodeBytes(
    textEncoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })),
  );
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncodeBytes(
    textEncoder.encode(
      JSON.stringify({
        id: user.id,
        email: user.email,
        name: user.full_name,
        iat: nowSec,
        exp: nowSec + 7 * 24 * 60 * 60,
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sig))}`;
}

async function verifyToken(token, secret) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, sigB64] = parts;
  const key = await importHmacKey(secret);
  const sigBytes = base64UrlDecodeBytes(sigB64);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes,
    textEncoder.encode(`${header}.${payload}`),
  );
  if (!valid) return null;

  const claims = JSON.parse(textDecoder.decode(base64UrlDecodeBytes(payload)));
  if (claims.exp && Math.floor(Date.now() / 1000) >= claims.exp) return null;
  return claims;
}

async function resolveUser(request, env) {
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) {
    return { user: { id: DEMO_USER_ID }, error: null };
  }
  const token = header.slice(7).trim();
  const secret = env.JWT_SECRET || "dev-secret-change-me";
  try {
    const claims = await verifyToken(token, secret);
    if (!claims) {
      return { user: null, error: "Invalid or expired session token" };
    }
    return { user: claims, error: null };
  } catch {
    return { user: null, error: "Invalid or expired session token" };
  }
}

/* ==========================================================================
   3. MULTI-CITY GEOCODER, HAVERSINE & RADAR PROJECTION
   ========================================================================== */

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function haversineMiles(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const cosVal =
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.cos(toRad(lng2 - lng1)) +
    Math.sin(toRad(lat1)) * Math.sin(toRad(lat2));
  return Math.round(3959 * Math.acos(clamp(cosVal, -1, 1)) * 10) / 10;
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

function parseCityRow(row) {
  if (!row) return null;
  let districts = [];
  if (Array.isArray(row.districts)) {
    districts = row.districts;
  } else if (typeof row.districts === "string") {
    try {
      districts = JSON.parse(row.districts);
    } catch {
      districts = [];
    }
  }
  return { ...row, districts };
}

function parseSqliteUtc(ts) {
  if (!ts) return new Date();
  const normalized = ts.includes("T") ? ts : `${ts.replace(" ", "T")}Z`;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function formatMonthDay(date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

function startOfUtcWeek(date) {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d;
}

async function resolveLocationAnchor(session, rawQuery = "London, UK") {
  const cleaned = (rawQuery || "").trim();
  if (!cleaned) return resolveLocationAnchor(session, "London, UK");

  const cityToken = cleaned.split(",")[0].trim().toLowerCase();
  const likeTerm = `%${cleaned.toLowerCase()}%`;

  const matched = await session
    .prepare(
      `SELECT slug, name, country, display_label, lat, lng, districts
       FROM cities
       WHERE LOWER(name) = ? OR LOWER(display_label) LIKE ? OR slug = ?
       LIMIT 1`,
    )
    .bind(cityToken, likeTerm, cityToken)
    .first();

  if (matched) return parseCityRow(matched);

  // Auto-geocode unknown cities via OpenStreetMap Nominatim and cache in D1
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
      const slug =
        name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "custom-city";

      const inserted = await session
        .prepare(
          `INSERT INTO cities (slug, name, country, display_label, lat, lng, districts)
           VALUES (?, ?, ?, ?, ?, ?, '[]')
           ON CONFLICT (slug) DO UPDATE SET lat = excluded.lat, lng = excluded.lng
           RETURNING slug, name, country, display_label, lat, lng, districts`,
        )
        .bind(slug, name, country, displayLabel, Number(hit.lat), Number(hit.lon))
        .first();

      if (inserted) return parseCityRow(inserted);
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        message: "nominatim_geocoding_skipped",
        query: cleaned,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }

  const fallback = await session
    .prepare(
      `SELECT slug, name, country, display_label, lat, lng, districts
       FROM cities WHERE slug = 'london' LIMIT 1`,
    )
    .first();
  return parseCityRow(fallback);
}

/* ==========================================================================
   4. LIVE ATS JOB INGESTION (GREENHOUSE & LEVER)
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

async function syncAllJobs(session) {
  let totalSynced = 0;

  for (const src of ATS_SOURCES) {
    try {
      const compRow = await session
        .prepare(
          `INSERT INTO companies (name, logo_text, logo_class)
           VALUES (?, ?, ?)
           ON CONFLICT (name) DO UPDATE SET logo_text = excluded.logo_text
           RETURNING id`,
        )
        .bind(src.company, src.logoText, src.logoClass)
        .first();
      if (!compRow) continue;
      const companyId = compRow.id;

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

        await session
          .prepare(
            `INSERT INTO jobs (
              company_id, title, work_mode, category, salary,
              location_label, city, country, hub_name, lat, lng,
              ats_source, external_id, apply_url, is_active
            )
            VALUES (?, ?, ?, ?, 'Competitive', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            ON CONFLICT (ats_source, external_id) WHERE external_id IS NOT NULL
            DO UPDATE SET
              title = excluded.title,
              location_label = excluded.location_label,
              apply_url = excluded.apply_url,
              is_active = 1`,
          )
          .bind(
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
            item.applyUrl || null,
          )
          .run();

        totalSynced += 1;
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          message: "ats_sync_error",
          company: src.company,
          ats: src.ats,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  return totalSynced;
}

/* ==========================================================================
   5. API ROUTE DISPATCHER
   ========================================================================== */

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function handleApi(request, env, url) {
  if (!checkRateLimit(request)) {
    return jsonResponse({ error: "Too many requests" }, 429);
  }

  const method = request.method.toUpperCase();
  const path = url.pathname;
  const isMutation = method !== "GET" && method !== "HEAD";
  const isAuthRoute = path.startsWith("/api/auth/");
  const secret = env.JWT_SECRET || "dev-secret-change-me";

  const session = openD1Session(request, env, isMutation || isAuthRoute);

  // POST /api/auth/register
  if (method === "POST" && path === "/api/auth/register") {
    const { fullName, email, password } = await readJsonBody(request);
    if (!fullName || !email || !password || password.length < 8) {
      return jsonResponse(
        { error: "Name, email, and 8+ char password required" },
        400,
        session,
      );
    }

    try {
      const passwordHash = await hashPassword(password);
      const user = await session
        .prepare(
          `INSERT INTO users (full_name, email, password_hash)
           VALUES (?, ?, ?)
           RETURNING id, full_name, email`,
        )
        .bind(fullName.trim(), email.trim().toLowerCase(), passwordHash)
        .first();

      const token = await signToken(user, secret);
      return jsonResponse({ token, user }, 201, session);
    } catch (err) {
      if (String(err?.message || "").includes("UNIQUE")) {
        return jsonResponse(
          { error: "Email is already registered" },
          409,
          session,
        );
      }
      throw err;
    }
  }

  // POST /api/auth/login
  if (method === "POST" && path === "/api/auth/login") {
    const { email, password } = await readJsonBody(request);
    const user = await session
      .prepare(
        `SELECT id, full_name, email, password_hash FROM users WHERE email = ?`,
      )
      .bind((email || "").trim().toLowerCase())
      .first();

    const valid =
      user && (await verifyPassword(password || "", user.password_hash));
    if (!valid) {
      return jsonResponse(
        { error: "Invalid email or password" },
        401,
        session,
      );
    }

    const token = await signToken(user, secret);
    return jsonResponse(
      {
        token,
        user: { id: user.id, full_name: user.full_name, email: user.email },
      },
      200,
      session,
    );
  }

  // GET /api/locations
  if (method === "GET" && path === "/api/locations") {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const like = `%${q}%`;
    const { results } = await session
      .prepare(
        `SELECT slug, name, country, display_label AS label, lat, lng
         FROM cities
         WHERE ? = '' OR LOWER(name) LIKE ? OR LOWER(country) LIKE ? OR LOWER(display_label) LIKE ?
         ORDER BY name ASC
         LIMIT 10`,
      )
      .bind(q, like, like, like)
      .all();

    return jsonResponse(results || [], 200, session);
  }

  // GET /api/hubs
  if (method === "GET" && path === "/api/hubs") {
    const radius = Number(url.searchParams.get("radius")) || 15;
    const anchor = await resolveLocationAnchor(
      session,
      url.searchParams.get("location") || "London, UK",
    );

    if (anchor?.slug === "remote") {
      const { results } = await session
        .prepare(
          `SELECT COALESCE(NULLIF(country, ''), 'Global') AS id, COUNT(*) AS jobs
           FROM jobs
           WHERE is_active = 1 AND work_mode = 'Remote'
           GROUP BY COALESCE(NULLIF(country, ''), 'Global')`,
        )
        .all();

      const presets = [
        { top: "36%", left: "52%" },
        { top: "44%", left: "26%" },
        { top: "50%", left: "74%" },
      ];
      return jsonResponse(
        {
          city: anchor,
          radius,
          hubs: (results || []).map((r, i) => ({
            id: r.id,
            jobs: Number(r.jobs),
            distance: 0,
            ...presets[i % presets.length],
            withinRadius: true,
          })),
        },
        200,
        session,
      );
    }

    const { results } = await session
      .prepare(
        `SELECT hub_name AS id, COUNT(*) AS jobs, AVG(lat) AS avg_lat, AVG(lng) AS avg_lng
         FROM jobs
         WHERE is_active = 1
         GROUP BY hub_name`,
      )
      .all();

    const hubs = (results || [])
      .map((hub) => {
        const distance = haversineMiles(
          anchor.lat,
          anchor.lng,
          Number(hub.avg_lat),
          Number(hub.avg_lng),
        );
        return { ...hub, jobs: Number(hub.jobs), distance };
      })
      .filter((hub) => hub.distance <= 100)
      .sort((a, b) => a.distance - b.distance)
      .map((hub) => {
        const coords = projectToRadar(
          Number(hub.avg_lat),
          Number(hub.avg_lng),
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

    return jsonResponse({ city: anchor, radius, hubs }, 200, session);
  }

  // POST /api/sync
  if (method === "POST" && path === "/api/sync") {
    const synced = await syncAllJobs(session);
    return jsonResponse({ synced }, 200, session);
  }

  // Authenticated (or Demo User ID 1) routes below
  const { user, error: authErr } = await resolveUser(request, env);
  if (authErr) {
    return jsonResponse({ error: authErr }, 401, session);
  }

  // GET /api/jobs
  if (method === "GET" && path === "/api/jobs") {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const location = url.searchParams.get("location") || "London, UK";
    const hub = (url.searchParams.get("hub") || "").trim();
    const filters = url.searchParams.get("filters") || "";
    const radius = Number(url.searchParams.get("radius")) || 15;
    const tab = url.searchParams.get("tab") || "discover";

    const conditions = ["j.is_active = 1"];
    const params = [user.id, user.id];

    if (tab === "saved") {
      conditions.push("s.job_id IS NOT NULL");
    } else if (tab === "applications") {
      conditions.push("a.id IS NOT NULL");
    }

    let anchor = null;
    if (tab === "discover") {
      anchor = await resolveLocationAnchor(session, location);
      if (anchor?.slug === "remote") {
        conditions.push("j.work_mode = 'Remote'");
      }
    }

    if (hub) {
      conditions.push("(j.hub_name = ? OR j.country = ?)");
      params.push(hub, hub);
    }

    if (q) {
      const like = `%${q}%`;
      conditions.push(
        "(LOWER(j.title) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(j.category) LIKE ? OR LOWER(j.hub_name) LIKE ?)",
      );
      params.push(like, like, like, like);
    }

    const chipList = filters
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean);
    if (chipList.length > 0) {
      const ph = chipList.map(() => "?").join(", ");
      conditions.push(`(j.work_mode IN (${ph}) OR j.category IN (${ph}))`);
      params.push(...chipList, ...chipList);
    }

    const { results } = await session
      .prepare(
        `SELECT
          j.id,
          j.title,
          c.name AS company,
          c.logo_text AS logoText,
          c.logo_class AS logoClass,
          j.work_mode AS workMode,
          j.category,
          j.salary,
          j.location_label AS location,
          j.city,
          j.hub_name AS hub,
          j.lat,
          j.lng,
          j.apply_url AS applyUrl,
          COALESCE(a.status, 'open') AS status,
          a.id AS applicationId,
          CASE WHEN s.job_id IS NOT NULL THEN 1 ELSE 0 END AS isSaved
        FROM jobs j
        JOIN companies c ON c.id = j.company_id
        LEFT JOIN applications a ON a.job_id = j.id AND a.user_id = ?
        LEFT JOIN saved_jobs s ON s.job_id = j.id AND s.user_id = ?
        WHERE ${conditions.join(" AND ")}
        ORDER BY j.posted_at DESC`,
      )
      .bind(...params)
      .all();

    const filtered = (results || [])
      .filter((row) => {
        if (tab !== "discover" || !anchor || anchor.slug === "remote") {
          return true;
        }
        const dist = haversineMiles(
          anchor.lat,
          anchor.lng,
          Number(row.lat),
          Number(row.lng),
        );
        const matchesCity =
          String(row.city || "").toLowerCase() ===
          String(anchor.name || "").toLowerCase();
        return dist <= radius || (matchesCity && radius >= 15);
      })
      .map(({ lat, lng, city, ...rest }) => ({
        ...rest,
        isSaved: Boolean(rest.isSaved),
      }));

    return jsonResponse(filtered, 200, session);
  }

  // POST /api/saved/:jobId
  const saveMatch = path.match(/^\/api\/saved\/(\d+)$/);
  if (method === "POST" && saveMatch) {
    const jobId = Number(saveMatch[1]);
    const existing = await session
      .prepare(`SELECT 1 AS found FROM saved_jobs WHERE user_id = ? AND job_id = ?`)
      .bind(user.id, jobId)
      .first();

    if (existing) {
      await session
        .prepare(`DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?`)
        .bind(user.id, jobId)
        .run();
      return jsonResponse({ saved: false }, 200, session);
    }

    await session
      .prepare(`INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)`)
      .bind(user.id, jobId)
      .run();
    return jsonResponse({ saved: true }, 200, session);
  }

  // POST /api/applications
  if (method === "POST" && path === "/api/applications") {
    const { jobId } = await readJsonBody(request);
    if (!jobId) {
      return jsonResponse({ error: "jobId is required" }, 400, session);
    }

    const created = await session
      .prepare(
        `INSERT INTO applications (user_id, job_id, status)
         VALUES (?, ?, 'applied')
         ON CONFLICT (user_id, job_id) DO NOTHING
         RETURNING id, status, applied_at`,
      )
      .bind(user.id, Number(jobId))
      .first();

    if (!created) {
      return jsonResponse({ error: "Already applied" }, 409, session);
    }

    await session
      .prepare(
        `INSERT INTO application_events (application_id, stage_title, dot_class)
         VALUES (?, 'Applied', 'cyan')`,
      )
      .bind(created.id)
      .run();

    return jsonResponse(created, 201, session);
  }

  // PATCH /api/applications/:id
  const patchMatch = path.match(/^\/api\/applications\/(\d+)$/);
  if (method === "PATCH" && patchMatch) {
    const appId = Number(patchMatch[1]);
    const { status } = await readJsonBody(request);
    const allowed = new Set([
      "applied",
      "interviewing",
      "offer",
      "unsuccessful",
    ]);
    if (!allowed.has(status)) {
      return jsonResponse({ error: "Invalid status" }, 400, session);
    }

    const updated = await session
      .prepare(
        `UPDATE applications
         SET status = ?, updated_at = datetime('now')
         WHERE id = ? AND user_id = ?
         RETURNING id, status`,
      )
      .bind(status, appId, user.id)
      .first();

    if (!updated) {
      return jsonResponse({ error: "Application not found" }, 404, session);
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

    await session
      .prepare(
        `INSERT INTO application_events (application_id, stage_title, dot_class)
         VALUES (?, ?, ?)`,
      )
      .bind(appId, labels[status], dots[status])
      .run();

    return jsonResponse(updated, 200, session);
  }

  // GET /api/dashboard
  if (method === "GET" && path === "/api/dashboard") {
    const [countsRes, eventsRes, appsRes, savedRes] = await Promise.all([
      session
        .prepare(
          `SELECT status, COUNT(*) AS count
           FROM applications
           WHERE user_id = ?
           GROUP BY status`,
        )
        .bind(user.id)
        .all(),
      session
        .prepare(
          `SELECT
            e.id,
            c.name AS company,
            c.logo_text AS badge,
            c.logo_class AS logoClass,
            e.stage_title AS stage,
            e.dot_class AS dotClass,
            e.occurred_at AS occurredAt
          FROM application_events e
          JOIN applications a ON a.id = e.application_id
          JOIN jobs j ON j.id = a.job_id
          JOIN companies c ON c.id = j.company_id
          WHERE a.user_id = ?
          ORDER BY e.occurred_at DESC
          LIMIT 4`,
        )
        .bind(user.id)
        .all(),
      session
        .prepare(
          `SELECT applied_at AS appliedAt
           FROM applications
           WHERE user_id = ? AND applied_at >= datetime('now', '-60 days')`,
        )
        .bind(user.id)
        .all(),
      session
        .prepare(`SELECT COUNT(*) AS count FROM saved_jobs WHERE user_id = ?`)
        .bind(user.id)
        .first(),
    ]);

    const pipeline = {
      applied: 0,
      interviewing: 0,
      offer: 0,
      unsuccessful: 0,
    };
    for (const row of countsRes.results || []) {
      if (pipeline[row.status] !== undefined) {
        pipeline[row.status] = Number(row.count);
      }
    }

    const events = (eventsRes.results || []).map((ev) => ({
      id: ev.id,
      company: ev.company,
      badge: ev.badge,
      logoClass: ev.logoClass,
      stage: ev.stage,
      dotClass: ev.dotClass,
      date: formatMonthDay(parseSqliteUtc(ev.occurredAt)),
    }));

    // Build 8-week velocity buckets ending in the current UTC week
    const currentWeekStart = startOfUtcWeek(new Date());
    const weekBuckets = [];
    const bucketMap = new Map();
    for (let i = 7; i >= 0; i--) {
      const ws = new Date(currentWeekStart);
      ws.setUTCDate(ws.getUTCDate() - i * 7);
      const key = ws.toISOString().slice(0, 10);
      const bucket = { label: formatMonthDay(ws), count: 0 };
      weekBuckets.push(bucket);
      bucketMap.set(key, bucket);
    }

    for (const row of appsRes.results || []) {
      const ws = startOfUtcWeek(parseSqliteUtc(row.appliedAt));
      const key = ws.toISOString().slice(0, 10);
      const bucket = bucketMap.get(key);
      if (bucket) bucket.count += 1;
    }

    return jsonResponse(
      {
        pipeline,
        events,
        weekly: weekBuckets,
        savedCount: Number(savedRes?.count || 0),
      },
      200,
      session,
    );
  }

  return jsonResponse({ error: "Not found" }, 404, session);
}

/* ==========================================================================
   6. WORKER FETCH & SCHEDULED CRON EXPORTS
   ========================================================================== */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        console.error(
          JSON.stringify({
            message: "worker_api_error",
            method: request.method,
            path: url.pathname,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
        return jsonResponse({ error: "Internal server error" }, 500);
      }
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      const assetUrl = new URL("/trex.html", request.url);
      return env.ASSETS.fetch(new Request(assetUrl, request));
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(controller, env, ctx) {
    const session = env.DB.withSession("first-primary");
    ctx.waitUntil(syncAllJobs(session));
  },
};
