# Coordinator Committee-results dashboard

Status: introduced locally on 2026-11-10, building on PR #173 and the independent review-window work. Merged in PR #175 at `791ed1e` and deployed as API15/Amplify38 on Nov 11. It reads saved results through the existing tracking route. Genuine role-by-role browser acceptance remains pending. See [release evidence](../operations/coordinator-review-results-release.md).

## Read contract

`GET /api/v4/coordinator/tracking` keeps the existing role/assignment, maintenance/pilot, filter and `Cache-Control: no-store` contract. The existing `applications`, `total`, `counts`, `page`, `pageSize` fields describe the filtered/paginated forwarded Phase 1 list. New `dashboard` and per-meeting `result` describe the complete assigned panel(s) for `cycle_id`; search, curriculum, program, sort and pagination do not alter those results.

Each meeting retains `state` for existing readers and adds `cohort_id`, `cycle_name` and `result`:

- `status`: `PENDING`, `CONFIRMED`, `INCOMPLETE` or `SCOPE_LIMITED`.
- `capacity`, `proposal_status`, `forwarded`, `selected`, `not_selected`, `finalized_at`.
- `applicants`: only for `CONFIRMED`; minimal retained identity, version, curriculum/program, `source` and `outcome` (`SELECTED`/`NOT_SELECTED`). No contact details, grades, document bodies or new file access.

Only a finalized saved decision with accepted capacity, a unique applicant/version set matching the authorized Committee roster, and a unique selected subset produces outcomes. No GPA sorting, cutoff suggestion, checkbox draft or current page infers a result. Missing/changed/foreign/duplicate applicants produce `INCOMPLETE`, null outcome counts and no result roster. Missing finalization produces `PENDING`, never zero successful/rejected applicants. A missing timestamp stays absent.

Aggregate `dashboard` has `panels`, `confirmed_panels`, `forwarded`, `capacity`, `selected`, `not_selected`. Capacity requires accepted valid proposals in every readable panel. Outcome totals require every panel confirmed. Partial/out-of-scope aggregates stay null rather than treating a hidden panel as zero. Results may exceed capacity when the Committee explicitly selected additional tied applicants; the dashboard reads that decision rather than enforcing a new algorithm.

## Scope, consistency and domain separation

The active internal Coordinator must remain assigned to the round/cohort. Any shared panel with an active cohort assigned to another Coordinator returns `SCOPE_LIMITED` without raw state, names, counts or roster lookup. Existing restricted stage, flags and private cycle/Coordinator binding are unchanged. The entire tracking read uses a read-only repeatable-read transaction so counts, assignments, retained submissions and decision state share one database snapshot. It writes no business record or audit event.

Phase 1 identities come from the forwarded immutable submission, identified by the saved submission/application version. In the normal stage, existing legacy plan receipts are read separately and labeled `LEGACY_PLAN`; they remain plans and do not become Phase 1 submissions. Restricted intake stages exclude legacy records. Counts use **รายการ**, not a claim of deduplicated people across historical domains. Legacy rows do not open the Phase 1 detail action.

## UI and release boundary

The existing Coordinator tracking page contains a round-wide four-count summary, one panel section per Committee, saved confirmation time and outcome roster with All/Selected/Not-selected buttons and ten rows per page. Those buttons/page are local transient view state, separate from the forwarded-list filters below. Native buttons, existing table/card responsive behavior, badges, feedback and document/detail dialog are reused. Refresh loads current results; failure removes the stale dashboard and offers retry. Permission expiry and aborted/superseded reads keep their existing shell behavior.

The dashboard cannot propose capacity, vote, finalize, change a selected ID or publish results to Students. “Committee confirmed” remains separate from publication. No new table, migration, runtime grant, route, Gateway setting or feature gate is added for this dashboard. Migration 024 belongs to review-window configuration and was applied in the separate Nov 10 operation. The Nov 11 application release includes this dashboard under existing authorization rules. See [local verification](../operations/coordinator-results-verification.md) and [release evidence](../operations/coordinator-review-results-release.md).

## Phase 1 publication and response — source for #144 and #145

From **ติดตามการพิจารณา**, the Coordinator assigned to the entire round can open **ประกาศผลให้นักศึกษา** after the Committee confirms the roster. The existing `POST /api/v4/cycles/{id}/announce` uses the expected schedule version, an operation ID and confirmation dates in Bangkok time. Intake must have closed before publication. The API requires migration 025 and rejects publication when a forwarded submission is missing its retained, finalized Committee decision.

The database trigger in migration 025 derives one outcome for each forwarded Phase 1 application, including applicants who were not selected. It matches the application version to the recorded Committee decision and writes the results in the same transaction as the schedule, notifications and audit. A controlled round without a schedule row uses its recorded intake interval. Existing legacy plans stay separate. The runtime retains its column-only result updates and cannot directly insert or change outcomes. The recorded publication and confirmation dates are protected from later schedule updates.

Students open their submitted Phase 1 application and use **โหลดผลล่าสุด**. The page matches the API's `application_id` to the application being viewed. During the half-open interval `[opens_at, closes_at)`, selected students can confirm or waive once. If a confirmation races with expiry at the cutoff, the result is `AUTO_WAIVED`, with one audit event and one notification. The Coordinator's application detail shows decision, publication and response history alongside the retained submission and review history.

This is a source change. See the [deployment snapshot](../operations/current-deployment.md) for the last verified live release and the [acceptance guide](../operations/coordinator-review-results-release.md#ทดสอบจนถึงการตอบรับสิทธิ์-หลัง-release-ที่มี-migration-025) for the remaining browser verification.
