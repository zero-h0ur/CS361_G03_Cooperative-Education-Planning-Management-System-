-- Observed024-to025 only. Adds guarded SECURITY DEFINER round provisioning
-- function for assigned whole-round Coordinators without widening table grants.
DO $gate$ BEGIN
 IF current_database()<>'coed' OR current_schema()<>'public' OR current_user<>'postgres'
  OR current_setting('coed.create_round_upgrade',true) IS DISTINCT FROM 'observed024-to025'
  OR NOT EXISTS(SELECT 1 FROM schema_migrations WHERE version='024_coordinator_review_window.sql'
    AND checksum='c6cc6904edf0dfa4df9eab09c45bcecca9ba4529cc15204f30026d29fd3b88fa')
  OR EXISTS(SELECT 1 FROM schema_migrations WHERE version='025_coordinator_create_round.sql')
 THEN RAISE EXCEPTION 'CREATE_ROUND_OWNER_GATE_REQUIRED'; END IF;
END $gate$;

CREATE OR REPLACE FUNCTION public.create_coordinator_round(
  p_actor_id UUID,
  p_template_cycle_id UUID,
  p_cycle_id UUID,
  p_name TEXT,
  p_academic_year INTEGER,
  p_semester INTEGER,
  p_window_opens_at TIMESTAMPTZ DEFAULT NULL,
  p_window_closes_at TIMESTAMPTZ DEFAULT NULL
) RETURNS TABLE(
  cycle_id UUID,
  name TEXT,
  academic_year INTEGER,
  semester INTEGER,
  status TEXT,
  cohorts_cloned INTEGER,
  routes_cloned INTEGER,
  policies_cloned INTEGER,
  intake_control_created BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_name TEXT;
  v_template rounds;
  v_cohort RECORD;
  v_new_cohort_id UUID;
  v_cohort_map JSONB := '{}'::jsonb;
  v_cohorts_cloned INTEGER := 0;
  v_routes_cloned INTEGER := 0;
  v_policies_cloned INTEGER := 0;
  v_intake_created BOOLEAN := FALSE;
  v_opens TIMESTAMPTZ;
  v_closes TIMESTAMPTZ;
BEGIN
  v_name := btrim(COALESCE(p_name, ''));
  IF length(v_name) < 1 OR length(v_name) > 200 THEN
    RAISE EXCEPTION 'Round name must be between 1 and 200 characters' USING ERRCODE = '23514';
  END IF;
  IF p_academic_year IS NULL OR p_academic_year < 2500 OR p_academic_year > 2700 THEN
    RAISE EXCEPTION 'Academic year must be between 2500 and 2700' USING ERRCODE = '23514';
  END IF;
  IF p_semester IS NULL OR p_semester NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Semester must be 1, 2, or 3' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM users
    WHERE id = p_actor_id AND role = 'COORDINATOR' AND account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Active Coordinator required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_template FROM rounds WHERE id = p_template_cycle_id;
  IF v_template.id IS NULL THEN
    RAISE EXCEPTION 'Template round not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM selection_cohorts
    WHERE cycle_id = p_template_cycle_id AND status = 'ACTIVE' AND coordinator_id = p_actor_id
  ) OR EXISTS (
    SELECT 1 FROM selection_cohorts
    WHERE cycle_id = p_template_cycle_id AND status = 'ACTIVE' AND coordinator_id IS DISTINCT FROM p_actor_id
  ) THEN
    RAISE EXCEPTION 'Coordinator must be assigned to the entire template round' USING ERRCODE = '42501';
  END IF;

  INSERT INTO rounds (id, name, academic_year, semester, status, source, visibility, data_status, updated_at)
  VALUES (
    p_cycle_id,
    v_name,
    p_academic_year,
    p_semester,
    'OPEN',
    'coordinator-portal',
    v_template.visibility,
    v_template.data_status,
    clock_timestamp()
  );

  FOR v_cohort IN
    SELECT * FROM selection_cohorts
    WHERE cycle_id = p_template_cycle_id AND status = 'ACTIVE'
    ORDER BY id
  LOOP
    v_new_cohort_id := gen_random_uuid();
    INSERT INTO selection_cohorts (
      id, cycle_id, department, program,
      coordinator_id, committee_one, committee_two, committee_three, status
    ) VALUES (
      v_new_cohort_id, p_cycle_id, v_cohort.department, v_cohort.program,
      v_cohort.coordinator_id, v_cohort.committee_one, v_cohort.committee_two, v_cohort.committee_three, 'ACTIVE'
    );
    v_cohort_map := jsonb_set(v_cohort_map, ARRAY[v_cohort.id::text], to_jsonb(v_new_cohort_id::text));
    v_cohorts_cloned := v_cohorts_cloned + 1;
  END LOOP;

  IF to_regclass('public.phase1_intake_routes') IS NOT NULL THEN
    EXECUTE $routes$
      WITH latest_routes AS (
        SELECT DISTINCT ON (tu_faculty, tu_department, program_type, curriculum)
          cohort_id, tu_faculty, tu_department, program_type, curriculum, active
        FROM phase1_intake_routes
        WHERE cycle_id = $1
        ORDER BY tu_faculty, tu_department, program_type, curriculum, version DESC
      )
      INSERT INTO phase1_intake_routes (
        id, cycle_id, cohort_id, tu_faculty, tu_department, program_type, curriculum,
        version, active, source, approved_by
      )
      SELECT
        gen_random_uuid(),
        $2,
        ($3 ->> lr.cohort_id::text)::uuid,
        lr.tu_faculty,
        lr.tu_department,
        lr.program_type,
        lr.curriculum,
        1,
        true,
        'coordinator-round-clone',
        $4
      FROM latest_routes lr
      WHERE lr.active = true AND ($3 ? lr.cohort_id::text)
    $routes$ USING p_template_cycle_id, p_cycle_id, v_cohort_map, p_actor_id;
    GET DIAGNOSTICS v_routes_cloned = ROW_COUNT;
  END IF;

  INSERT INTO phase1_policies (
    id, cycle_id, curriculum, version, source_year, source, verified, synthetic, data
  )
  SELECT
    gen_random_uuid(),
    p_cycle_id,
    lp.curriculum,
    1,
    lp.source_year,
    lp.source,
    lp.verified,
    lp.synthetic,
    lp.data
  FROM (
    SELECT DISTINCT ON (curriculum)
      curriculum, source_year, source, verified, synthetic, data
    FROM phase1_policies
    WHERE cycle_id = p_template_cycle_id
    ORDER BY curriculum, version DESC
  ) lp;
  GET DIAGNOSTICS v_policies_cloned = ROW_COUNT;

  v_opens := COALESCE(p_window_opens_at, date_trunc('milliseconds', clock_timestamp()));
  v_closes := COALESCE(p_window_closes_at, v_opens + INTERVAL '30 days');
  IF v_closes <= v_opens THEN
    RAISE EXCEPTION 'Window close time must be after open time' USING ERRCODE = '23514';
  END IF;

  INSERT INTO phase1_cycle_windows (cycle_id, opens_at, closes_at, version, updated_by)
  VALUES (p_cycle_id, v_opens, v_closes, 1, p_actor_id);

  IF to_regclass('public.phase1_intake_controls') IS NOT NULL THEN
    EXECUTE $ctrl$
      INSERT INTO phase1_intake_controls (cycle_id, mode, opens_at, closes_at, version, updated_by, operation_id)
      VALUES ($1, 'CLOSED', NULL, NULL, 1, $2, NULL)
    $ctrl$ USING p_cycle_id, p_actor_id;
    v_intake_created := TRUE;
  END IF;

  RETURN QUERY SELECT
    p_cycle_id,
    v_name,
    p_academic_year,
    p_semester,
    'OPEN'::text,
    v_cohorts_cloned,
    v_routes_cloned,
    v_policies_cloned,
    v_intake_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_coordinator_round(UUID, UUID, UUID, TEXT, INTEGER, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_coordinator_round(UUID, UUID, UUID, TEXT, INTEGER, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ) TO coed_app;
