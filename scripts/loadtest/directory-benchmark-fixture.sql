-- Deterministic fixture for the newly initialized loopback benchmark cluster.
INSERT INTO companies (id, name, location, address, directory_code, catalog_key,
                       source, visibility, data_status, updated_at)
SELECT md5('issue195-company-' || n)::uuid,
  CASE WHEN n % 100 = 0 THEN 'PRIVATE-SYNTHETIC'
       WHEN n % 50 = 0 THEN 'LEGACY-SYNTHETIC'
       WHEN n % 229 = 0 THEN 'Literal %_\ Bench'
       WHEN n % 2 = 0 THEN 'Synthetic Studio ' || n % 220
       ELSE 'Synthetic Workshop ' || n % 210 END,
  (ARRAY['Bangkok','Nonthaburi','Pathum Thani','Remote','Chiang Mai','Chonburi','Rayong'])[1 + (n % 7)],
  'Example district ' || n % 40, 'LT-' || lpad(n::text, 5, '0'),
  CASE WHEN n % 50 <> 0 THEN 'issue195-' || n END,
  'Issue #195 synthetic', CASE WHEN n % 100 = 0 THEN 'private' ELSE 'public' END, 'mock',
  TIMESTAMPTZ '2026-12-03 00:00:00+00'
FROM generate_series(1, 10000) AS numbers(n);

INSERT INTO positions (id, company_id, title, source, visibility, data_status, updated_at)
SELECT md5('issue195-position-' || c.id || '-' || n)::uuid, c.id, 'Synthetic role ' || n,
  'Issue #195 synthetic', c.visibility, 'mock', TIMESTAMPTZ '2026-12-03 00:00:00+00'
FROM companies c CROSS JOIN generate_series(1, 2) AS numbers(n);

ANALYZE companies;
ANALYZE positions;
