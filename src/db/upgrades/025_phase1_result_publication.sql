-- Observed024-to025 only. Apply as the reviewed database owner in a separate rollout.
DO $gate$
BEGIN
  IF current_database() <> 'coed' OR current_schema() <> 'public' OR current_user <> 'postgres'
    OR current_setting('coed.phase1_publication_upgrade', true) IS DISTINCT FROM 'observed024-to025'
    OR NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version = '024_coordinator_review_window.sql'
      AND checksum = 'c6cc6904edf0dfa4df9eab09c45bcecca9ba4529cc15204f30026d29fd3b88fa')
    OR EXISTS (SELECT 1 FROM schema_migrations WHERE version = '025_phase1_result_publication.sql')
  THEN RAISE EXCEPTION 'PHASE1_PUBLICATION_OWNER_GATE_REQUIRED'; END IF;
END
$gate$;

-- Publish only outcomes derived from a recorded, finalized Committee decision.
-- The runtime keeps its existing column-only UPDATE grant on selection results.
CREATE FUNCTION phase1_materialize_published_results() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $publication$
DECLARE
  roster_count integer;
  inserted_count integer;
  prior_count integer;
BEGIN
  IF OLD.announced_at IS NOT NULL OR NEW.announced_at IS NULL OR NOT EXISTS (
    SELECT 1 FROM users
    WHERE id = NEW.announced_by AND role = 'COORDINATOR' AND account_status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM selection_cohorts WHERE cycle_id = NEW.cycle_id AND status = 'ACTIVE'
  ) OR EXISTS (
    SELECT 1 FROM selection_cohorts WHERE cycle_id = NEW.cycle_id AND status = 'ACTIVE'
      AND coordinator_id IS DISTINCT FROM NEW.announced_by
  ) THEN
    RAISE EXCEPTION 'Phase 1 publication is out of scope or already recorded'
      USING ERRCODE = '23514', CONSTRAINT = 'phase1_publication_ready';
  END IF;

  WITH panels AS (
    SELECT id, first_value(id) OVER (
      PARTITION BY department, committee_one, committee_two, committee_three ORDER BY id
    ) AS panel_id
    FROM selection_cohorts WHERE cycle_id = NEW.cycle_id AND status = 'ACTIVE'
  ), roster AS (
    SELECT app.id AS application_id, app.student_id, panel.panel_id, sub.application_version
    FROM panels panel
    JOIN phase1_reviews review ON review.cohort_id = panel.id AND review.state = 'FORWARDED'
    JOIN phase1_applications app ON app.id = review.application_id
    LEFT JOIN phase1_submissions sub ON sub.id = review.submission_id AND sub.application_id = app.id
      AND sub.application_version = app.version AND app.status = 'SUBMITTED'
    WHERE app.cycle_id = NEW.cycle_id
  ), decisions AS (
    SELECT roster.*, workspace.state->'selected' ? roster.application_id::text AS selected,
      decision.actor_id, decision.created_at
    FROM roster
    JOIN committee_workspaces workspace ON workspace.cohort_id = roster.panel_id
    JOIN LATERAL (
      SELECT event.actor_id, event.created_at
      FROM committee_workspace_events event
      WHERE event.cohort_id = roster.panel_id AND event.result->'state' = workspace.state
        AND event.result->>'version' = workspace.version::text
        AND event.actor_id::text = workspace.state->>'finalized_by'
      ORDER BY event.created_at DESC, event.id LIMIT 1
    ) decision ON true
    WHERE workspace.state->'finalized' = 'true'::jsonb
      AND workspace.state->'proposal'->>'status' = 'accepted'
      AND jsonb_typeof(workspace.state->'selected') = 'array'
      AND workspace.state->'applicants' @> jsonb_build_array(
        jsonb_build_object('id', roster.application_id, 'version', roster.application_version)
      ) AND roster.application_version IS NOT NULL
  ), inserted AS (
    INSERT INTO phase1_selection_results (
      id, cycle_id, application_id, student_id, outcome, confirmation_status,
      decided_at, decided_by, announced_at
    )
    SELECT gen_random_uuid(), NEW.cycle_id, application_id, student_id,
      CASE WHEN selected THEN 'SELECTED' ELSE 'NOT_SELECTED' END,
      CASE WHEN selected THEN 'PENDING_CONFIRMATION' END, created_at, actor_id, NEW.announced_at
    FROM decisions
    ON CONFLICT (cycle_id, student_id) DO NOTHING
    RETURNING id
  )
  SELECT (SELECT count(*) FROM roster), (SELECT count(*) FROM inserted),
    (SELECT count(*) FROM phase1_selection_results WHERE cycle_id = NEW.cycle_id)
  INTO roster_count, inserted_count, prior_count;

  -- A previously populated round without forwarded Phase 1 applications keeps its existing rows.
  IF roster_count <> inserted_count OR (roster_count = 0 AND prior_count = 0)
    OR (roster_count > 0 AND prior_count > 0) THEN
    RAISE EXCEPTION 'Phase 1 publication requires a complete retained Committee decision'
      USING ERRCODE = '23514', CONSTRAINT = 'phase1_publication_ready';
  END IF;
  RETURN NEW;
END
$publication$;

DO $schema$
BEGIN
  EXECUTE format('ALTER FUNCTION %I.phase1_materialize_published_results() SET search_path = pg_catalog, %I, pg_temp',
    current_schema(), current_schema());
END
$schema$;

REVOKE ALL ON FUNCTION phase1_materialize_published_results() FROM PUBLIC;
CREATE TRIGGER phase1_materialize_published_results
  AFTER UPDATE OF announced_at, confirmation_opens_at, confirmation_closes_at ON phase1_cycle_windows
  FOR EACH ROW WHEN (OLD.announced_at IS DISTINCT FROM NEW.announced_at OR (
    OLD.announced_at IS NOT NULL AND (
      OLD.confirmation_opens_at IS DISTINCT FROM NEW.confirmation_opens_at OR
      OLD.confirmation_closes_at IS DISTINCT FROM NEW.confirmation_closes_at
    )
  ))
  EXECUTE FUNCTION phase1_materialize_published_results();
