-- Observed026-to027 only. Hardens SECURITY DEFINER search_path (pg_temp last)
-- and schema-qualifies all table and built-in references in create_coordinator_round.
DO $gate$ BEGIN
 IF current_database()<>'coed' OR current_schema()<>'public' OR current_user<>'postgres'
  OR current_setting('coed.create_round_harden_upgrade',true) IS DISTINCT FROM 'observed026-to027'
  OR NOT EXISTS(SELECT 1 FROM schema_migrations WHERE version='026_fix_create_coordinator_round_ambiguity.sql'
    AND checksum='c9cd048e555488fcb1e5e12460330b5783ee25dbe884e4bcc6a1d9e1f54c0a7e')
  OR EXISTS(SELECT 1 FROM schema_migrations WHERE version='027_harden_create_coordinator_round.sql')
 THEN RAISE EXCEPTION 'CREATE_ROUND_HARDEN_OWNER_GATE_REQUIRED'; END IF;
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
SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_name TEXT;
  v_template public.rounds;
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
  v_name := pg_catalog.btrim(COALESCE(p_name, ''));
  IF pg_catalog.length(v_name) < 1 OR pg_catalog.length(v_name) > 200 THEN
    RAISE EXCEPTION 'Round name must be between 1 and 200 characters' USING ERRCODE = '23514';
  END IF;
  IF p_academic_year IS NULL OR p_academic_year < 2500 OR p_academic_year > 2700 THEN
    RAISE EXCEPTION 'Academic year must be between 2500 and 2700' USING ERRCODE = '23514';
  END IF;
  IF p_semester IS NULL OR p_semester NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Semester must be 1, 2, or 3' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = p_actor_id AND u.role = 'COORDINATOR' AND u.account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Active Coordinator required' USING ERRCODE = '42501';
  END IF;

  SELECT r.* INTO v_template FROM public.rounds r WHERE r.id = p_template_cycle_id;
  IF v_template.id IS NULL THEN
    RAISE EXCEPTION 'Template round not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.selection_cohorts sc
    WHERE sc.cycle_id = p_template_cycle_id AND sc.status = 'ACTIVE' AND sc.coordinator_id = p_actor_id
  ) OR EXISTS (
    SELECT 1 FROM public.selection_cohorts sc
    WHERE sc.cycle_id = p_template_cycle_id AND sc.status = 'ACTIVE' AND sc.coordinator_id IS DISTINCT FROM p_actor_id
  ) THEN
    RAISE EXCEPTION 'Coordinator must be assigned to the entire template round' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.rounds (id, name, academic_year, semester, status, source, visibility, data_status, updated_at)
  VALUES (
    p_cycle_id,
    v_name,
    p_academic_year,
    p_semester,
    'OPEN',
    'coordinator-portal',
    v_template.visibility,
    v_template.data_status,
    pg_catalog.clock_timestamp()
  );

  FOR v_cohort IN
    SELECT sc.* FROM public.selection_cohorts sc
    WHERE sc.cycle_id = p_template_cycle_id AND sc.status = 'ACTIVE'
    ORDER BY sc.id
  LOOP
    v_new_cohort_id := pg_catalog.gen_random_uuid();
    INSERT INTO public.selection_cohorts (
      id, cycle_id, department, program,
      coordinator_id, committee_one, committee_two, committee_three, status
    ) VALUES (
      v_new_cohort_id, p_cycle_id, v_cohort.department, v_cohort.program,
      v_cohort.coordinator_id, v_cohort.committee_one, v_cohort.committee_two, v_cohort.committee_three, 'ACTIVE'
    );
    v_cohort_map := pg_catalog.jsonb_set(v_cohort_map, ARRAY[v_cohort.id::text], pg_catalog.to_jsonb(v_new_cohort_id::text));
    v_cohorts_cloned := v_cohorts_cloned + 1;
  END LOOP;

  IF pg_catalog.to_regclass('public.phase1_intake_routes') IS NOT NULL THEN
    EXECUTE $routes$
      WITH latest_routes AS (
        SELECT DISTINCT ON (pir.tu_faculty, pir.tu_department, pir.program_type, pir.curriculum)
          pir.cohort_id, pir.tu_faculty, pir.tu_department, pir.program_type, pir.curriculum, pir.active
        FROM public.phase1_intake_routes pir
        WHERE pir.cycle_id = $1
        ORDER BY pir.tu_faculty, pir.tu_department, pir.program_type, pir.curriculum, pir.version DESC
      )
      INSERT INTO public.phase1_intake_routes (
        id, cycle_id, cohort_id, tu_faculty, tu_department, program_type, curriculum,
        version, active, source, approved_by
      )
      SELECT
        pg_catalog.gen_random_uuid(),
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

  INSERT INTO public.phase1_policies (
    id, cycle_id, curriculum, version, source_year, source, verified, synthetic, data
  )
  SELECT
    pg_catalog.gen_random_uuid(),
    p_cycle_id,
    lp.curriculum,
    1,
    lp.source_year,
    lp.source,
    lp.verified,
    lp.synthetic,
    lp.data
  FROM (
    SELECT DISTINCT ON (pp.curriculum)
      pp.curriculum, pp.source_year, pp.source, pp.verified, pp.synthetic, pp.data
    FROM public.phase1_policies pp
    WHERE pp.cycle_id = p_template_cycle_id
    ORDER BY pp.curriculum, pp.version DESC
  ) lp;
  GET DIAGNOSTICS v_policies_cloned = ROW_COUNT;

  v_opens := COALESCE(p_window_opens_at, pg_catalog.date_trunc('milliseconds', pg_catalog.clock_timestamp()));
  v_closes := COALESCE(p_window_closes_at, v_opens + INTERVAL '30 days');
  IF v_closes <= v_opens THEN
    RAISE EXCEPTION 'Window close time must be after open time' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.phase1_cycle_windows (cycle_id, opens_at, closes_at, version, updated_by)
  VALUES (p_cycle_id, v_opens, v_closes, 1, p_actor_id);

  IF pg_catalog.to_regclass('public.phase1_intake_controls') IS NOT NULL THEN
    EXECUTE $ctrl$
      INSERT INTO public.phase1_intake_controls (cycle_id, mode, opens_at, closes_at, version, updated_by, operation_id)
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
