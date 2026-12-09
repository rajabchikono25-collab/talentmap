-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. City Anchors & Radar Districts
CREATE TABLE IF NOT EXISTS cities (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(80) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,
  display_label VARCHAR(140) NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  districts JSONB DEFAULT '[]'::jsonb
);

-- 3. Companies
CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) UNIQUE NOT NULL,
  logo_text VARCHAR(16) NOT NULL,
  logo_class VARCHAR(40) NOT NULL
);

-- 4. Jobs
CREATE TABLE IF NOT EXISTS jobs (
  id SERIAL PRIMARY KEY,
  company_id INT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  work_mode VARCHAR(40) NOT NULL,
  category VARCHAR(60) NOT NULL,
  salary VARCHAR(60) NOT NULL,
  location_label VARCHAR(120) NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'London',
  country VARCHAR(100) NOT NULL DEFAULT 'United Kingdom',
  hub_name VARCHAR(80) NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  ats_source VARCHAR(30) DEFAULT 'manual',
  external_id VARCHAR(120),
  apply_url TEXT,
  posted_at TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT TRUE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_ats_external
  ON jobs (ats_source, external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_jobs_city ON jobs (LOWER(city));

-- 5. Saved Jobs (Bookmarks)
CREATE TABLE IF NOT EXISTS saved_jobs (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id INT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  saved_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, job_id)
);

-- 6. Applications
CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id INT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL DEFAULT 'applied',
  applied_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, job_id)
);

-- 7. Application Tracker Timeline Events
CREATE TABLE IF NOT EXISTS application_events (
  id SERIAL PRIMARY KEY,
  application_id INT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  stage_title VARCHAR(120) NOT NULL,
  dot_class VARCHAR(20) DEFAULT 'cyan',
  occurred_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed Demo User (ID = 1)
INSERT INTO users (id, full_name, email)
VALUES (1, 'Caleb Wambua', 'caleb@talentmap.dev')
ON CONFLICT (id) DO NOTHING;

-- Seed Multi-City Anchors
INSERT INTO cities (slug, name, country, display_label, lat, lng, districts) VALUES
  ('london', 'London', 'United Kingdom', 'London, UK', 51.5074, -0.1278,
   '[{"name":"Richmond","top":"32%","left":"10%"},{"name":"Shoreditch","top":"15%","left":"58%"},{"name":"Stratford","top":"18%","left":"74%"}]'::jsonb),
  ('nairobi', 'Nairobi', 'Kenya', 'Nairobi, Kenya', -1.2864, 36.8172,
   '[{"name":"Westlands","top":"24%","left":"34%"},{"name":"Kilimani","top":"56%","left":"28%"},{"name":"Upper Hill","top":"58%","left":"54%"}]'::jsonb),
  ('new-york', 'New York', 'United States', 'New York, USA', 40.7306, -73.9866,
   '[{"name":"Midtown","top":"26%","left":"46%"},{"name":"SoHo","top":"54%","left":"42%"},{"name":"Brooklyn","top":"66%","left":"64%"}]'::jsonb),
  ('remote', 'Remote', 'Global', 'Remote • Global', 20.0000, 0.0000,
   '[{"name":"Americas","top":"42%","left":"24%"},{"name":"EMEA","top":"36%","left":"52%"},{"name":"APAC","top":"48%","left":"78%"}]'::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- Seed Companies
INSERT INTO companies (id, name, logo_text, logo_class) VALUES
  (1, 'Vercel', '▲', 'vercel-logo'),
  (2, 'Linear', '◉', 'linear-logo'),
  (3, 'Stripe', 'S', 'stripe-logo'),
  (4, 'Raycast', '⌘', 'vercel-logo')
ON CONFLICT (id) DO NOTHING;

-- Seed Jobs across London, Nairobi & New York
INSERT INTO jobs (id, company_id, title, work_mode, category, salary, location_label, city, country, hub_name, lat, lng, posted_at) VALUES
  (1, 1, 'Staff Frontend Engineer', 'Hybrid', 'Frontend', '£85k – £110k', 'Hybrid • London, UK', 'London', 'United Kingdom', 'Shoreditch', 51.5229, -0.0777, NOW() - INTERVAL '1 day'),
  (2, 2, 'UI / UX Engineer', 'Remote', 'Frontend', '£90k – £120k', 'Remote • Europe', 'London', 'United Kingdom', 'Central London', 51.5154, -0.1419, NOW() - INTERVAL '2 days'),
  (3, 3, 'Design Engineer', 'On-site', 'Design', '£110k+', 'On-site • London', 'London', 'United Kingdom', 'South Bank', 51.5055, -0.1140, NOW() - INTERVAL '3 days'),
  (4, 4, 'Senior Web Engineer', 'Full-time', 'Frontend', '£95k – £115k', 'Hybrid • London, UK', 'London', 'United Kingdom', 'Stratford', 51.5430, -0.0034, NOW() - INTERVAL '4 days'),
  (5, 1, 'Design Systems Architect', 'Hybrid', 'Design', '£105k – £130k', 'Hybrid • London, UK', 'London', 'United Kingdom', 'Westminster', 51.4975, -0.1357, NOW() - INTERVAL '5 days'),
  (6, 3, 'Frontend Infrastructure Lead', 'Full-time', 'Frontend', '£115k – £140k', 'On-site • London', 'London', 'United Kingdom', 'Richmond', 51.4613, -0.3037, NOW() - INTERVAL '6 days'),
  (7, 1, 'Senior Frontend Engineer', 'Hybrid', 'Frontend', '$95k – $120k', 'Hybrid • Nairobi, Kenya', 'Nairobi', 'Kenya', 'Westlands', -1.2675, 36.8120, NOW() - INTERVAL '1 day'),
  (8, 2, 'Product Design Engineer', 'Remote', 'Design', '$90k – $115k', 'Hybrid • Nairobi, Kenya', 'Nairobi', 'Kenya', 'Kilimani', -1.2921, 36.7820, NOW() - INTERVAL '2 days'),
  (9, 3, 'Payments UI Architect', 'Full-time', 'Frontend', '$105k – $130k', 'On-site • Nairobi, Kenya', 'Nairobi', 'Kenya', 'Upper Hill', -1.2990, 36.8165, NOW() - INTERVAL '3 days'),
  (10, 1, 'Staff Design Systems Engineer', 'Hybrid', 'Design', '$165k – $195k', 'Hybrid • New York, USA', 'New York', 'United States', 'SoHo', 40.7233, -74.0030, NOW() - INTERVAL '1 day'),
  (11, 3, 'Frontend Platform Lead', 'On-site', 'Frontend', '$180k – $210k', 'On-site • New York, USA', 'New York', 'United States', 'Midtown', 40.7549, -73.9840, NOW() - INTERVAL '4 days'),
  (12, 4, 'Web Performance Engineer', 'Hybrid', 'Frontend', '$155k – $185k', 'Hybrid • New York, USA', 'New York', 'United States', 'Brooklyn', 40.6960, -73.9933, NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

-- Seed Bookmarks, Applications & Multi-Week Events for Demo User
INSERT INTO saved_jobs (user_id, job_id) VALUES (1, 1), (1, 7) ON CONFLICT DO NOTHING;

INSERT INTO applications (id, user_id, job_id, status, applied_at) VALUES
  (1, 1, 2, 'applied', NOW() - INTERVAL '3 days'),
  (2, 1, 3, 'interviewing', NOW() - INTERVAL '14 days'),
  (3, 1, 10, 'offer', NOW() - INTERVAL '28 days')
ON CONFLICT (user_id, job_id) DO NOTHING;

INSERT INTO application_events (id, application_id, stage_title, dot_class, occurred_at) VALUES
  (1, 2, 'Technical Interview', 'cyan', NOW() - INTERVAL '1 day'),
  (2, 1, 'Portfolio Review', 'indigo', NOW() - INTERVAL '2 days'),
  (3, 3, 'Offer Extended', 'amber', NOW() - INTERVAL '5 days')
ON CONFLICT (id) DO NOTHING;

SELECT setval('users_id_seq', (SELECT MAX(id) FROM users));
SELECT setval('cities_id_seq', (SELECT MAX(id) FROM cities));
SELECT setval('companies_id_seq', (SELECT MAX(id) FROM companies));
SELECT setval('jobs_id_seq', (SELECT MAX(id) FROM jobs));
SELECT setval('applications_id_seq', (SELECT MAX(id) FROM applications));
SELECT setval('application_events_id_seq', (SELECT MAX(id) FROM application_events));