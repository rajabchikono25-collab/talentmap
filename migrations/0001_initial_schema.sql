-- TalentMap D1 (SQLite) Initial Schema & Seed Data
-- Converted from PostgreSQL schema.sql for Cloudflare D1 (dbtalenthub)

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. City Anchors & Radar Districts
CREATE TABLE IF NOT EXISTS cities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  display_label TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  districts TEXT NOT NULL DEFAULT '[]'
);

-- 3. Companies
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  logo_text TEXT NOT NULL,
  logo_class TEXT NOT NULL
);

-- 4. Jobs
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  work_mode TEXT NOT NULL,
  category TEXT NOT NULL,
  salary TEXT NOT NULL,
  location_label TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'London',
  country TEXT NOT NULL DEFAULT 'United Kingdom',
  hub_name TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  ats_source TEXT NOT NULL DEFAULT 'manual',
  external_id TEXT,
  apply_url TEXT,
  posted_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_ats_external
  ON jobs (ats_source, external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_city ON jobs (LOWER(city));

-- 5. Saved Jobs (Bookmarks)
CREATE TABLE IF NOT EXISTS saved_jobs (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  saved_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, job_id)
);

-- 6. Applications
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'applied',
  applied_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, job_id)
);

-- 7. Application Tracker Timeline Events
CREATE TABLE IF NOT EXISTS application_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  stage_title TEXT NOT NULL,
  dot_class TEXT NOT NULL DEFAULT 'cyan',
  occurred_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed Demo User (ID = 1)
INSERT OR IGNORE INTO users (id, full_name, email)
VALUES (1, 'Caleb Wambua', 'caleb@talentmap.dev');

-- Seed Multi-City Anchors
INSERT OR IGNORE INTO cities (slug, name, country, display_label, lat, lng, districts) VALUES
  ('london', 'London', 'United Kingdom', 'London, UK', 51.5074, -0.1278,
   '[{"name":"Richmond","top":"32%","left":"10%"},{"name":"Shoreditch","top":"15%","left":"58%"},{"name":"Stratford","top":"18%","left":"74%"}]'),
  ('nairobi', 'Nairobi', 'Kenya', 'Nairobi, Kenya', -1.2864, 36.8172,
   '[{"name":"Westlands","top":"24%","left":"34%"},{"name":"Kilimani","top":"56%","left":"28%"},{"name":"Upper Hill","top":"58%","left":"54%"}]'),
  ('new-york', 'New York', 'United States', 'New York, USA', 40.7306, -73.9866,
   '[{"name":"Midtown","top":"26%","left":"46%"},{"name":"SoHo","top":"54%","left":"42%"},{"name":"Brooklyn","top":"66%","left":"64%"}]'),
  ('remote', 'Remote', 'Global', 'Remote • Global', 20.0000, 0.0000,
   '[{"name":"Americas","top":"42%","left":"24%"},{"name":"EMEA","top":"36%","left":"52%"},{"name":"APAC","top":"48%","left":"78%"}]');

-- Seed Companies
INSERT OR IGNORE INTO companies (id, name, logo_text, logo_class) VALUES
  (1, 'Vercel', '▲', 'vercel-logo'),
  (2, 'Linear', '◉', 'linear-logo'),
  (3, 'Stripe', 'S', 'stripe-logo'),
  (4, 'Raycast', '⌘', 'vercel-logo');

-- Seed Jobs across London, Nairobi & New York
INSERT OR IGNORE INTO jobs (id, company_id, title, work_mode, category, salary, location_label, city, country, hub_name, lat, lng, posted_at) VALUES
  (1, 1, 'Staff Frontend Engineer', 'Hybrid', 'Frontend', '£85k – £110k', 'Hybrid • London, UK', 'London', 'United Kingdom', 'Shoreditch', 51.5229, -0.0777, datetime('now', '-1 day')),
  (2, 2, 'UI / UX Engineer', 'Remote', 'Frontend', '£90k – £120k', 'Remote • Europe', 'London', 'United Kingdom', 'Central London', 51.5154, -0.1419, datetime('now', '-2 days')),
  (3, 3, 'Design Engineer', 'On-site', 'Design', '£110k+', 'On-site • London', 'London', 'United Kingdom', 'South Bank', 51.5055, -0.1140, datetime('now', '-3 days')),
  (4, 4, 'Senior Web Engineer', 'Full-time', 'Frontend', '£95k – £115k', 'Hybrid • London, UK', 'London', 'United Kingdom', 'Stratford', 51.5430, -0.0034, datetime('now', '-4 days')),
  (5, 1, 'Design Systems Architect', 'Hybrid', 'Design', '£105k – £130k', 'Hybrid • London, UK', 'London', 'United Kingdom', 'Westminster', 51.4975, -0.1357, datetime('now', '-5 days')),
  (6, 3, 'Frontend Infrastructure Lead', 'Full-time', 'Frontend', '£115k – £140k', 'On-site • London', 'London', 'United Kingdom', 'Richmond', 51.4613, -0.3037, datetime('now', '-6 days')),
  (7, 1, 'Senior Frontend Engineer', 'Hybrid', 'Frontend', '$95k – $120k', 'Hybrid • Nairobi, Kenya', 'Nairobi', 'Kenya', 'Westlands', -1.2675, 36.8120, datetime('now', '-1 day')),
  (8, 2, 'Product Design Engineer', 'Remote', 'Design', '$90k – $115k', 'Hybrid • Nairobi, Kenya', 'Nairobi', 'Kenya', 'Kilimani', -1.2921, 36.7820, datetime('now', '-2 days')),
  (9, 3, 'Payments UI Architect', 'Full-time', 'Frontend', '$105k – $130k', 'On-site • Nairobi, Kenya', 'Nairobi', 'Kenya', 'Upper Hill', -1.2990, 36.8165, datetime('now', '-3 days')),
  (10, 1, 'Staff Design Systems Engineer', 'Hybrid', 'Design', '$165k – $195k', 'Hybrid • New York, USA', 'New York', 'United States', 'SoHo', 40.7233, -74.0030, datetime('now', '-1 day')),
  (11, 3, 'Frontend Platform Lead', 'On-site', 'Frontend', '$180k – $210k', 'On-site • New York, USA', 'New York', 'United States', 'Midtown', 40.7549, -73.9840, datetime('now', '-4 days')),
  (12, 4, 'Web Performance Engineer', 'Hybrid', 'Frontend', '$155k – $185k', 'Hybrid • New York, USA', 'New York', 'United States', 'Brooklyn', 40.6960, -73.9933, datetime('now', '-2 days'));

-- Seed Bookmarks, Applications & Multi-Week Events for Demo User
INSERT OR IGNORE INTO saved_jobs (user_id, job_id) VALUES (1, 1), (1, 7);

INSERT OR IGNORE INTO applications (id, user_id, job_id, status, applied_at) VALUES
  (1, 1, 2, 'applied', datetime('now', '-3 days')),
  (2, 1, 3, 'interviewing', datetime('now', '-14 days')),
  (3, 1, 10, 'offer', datetime('now', '-28 days'));

INSERT OR IGNORE INTO application_events (id, application_id, stage_title, dot_class, occurred_at) VALUES
  (1, 2, 'Technical Interview', 'cyan', datetime('now', '-1 day')),
  (2, 1, 'Portfolio Review', 'indigo', datetime('now', '-2 days')),
  (3, 3, 'Offer Extended', 'amber', datetime('now', '-5 days'));
