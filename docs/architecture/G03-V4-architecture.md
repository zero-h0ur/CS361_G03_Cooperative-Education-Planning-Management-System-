# CO-ED V4 architecture

**Source/release update, 2026-11-11:** the review-window and Coordinator results extensions in `791ed1e` are deployed as API15/Amplify38. The Nov 10 owner operation applied observed023/024 and published bound-round 61/66 policies. Normal Committee behavior was explicitly retained; no architecture/service consolidation or TU/Gateway/IAM change was made. [Current deployment](../operations/current-deployment.md) and [release verification](../operations/coordinator-review-results-release.md) distinguish activation from genuine user acceptance. Earlier dated sections retain their original evidence.

Updated: 2026-11-08 (Asia/Bangkok). Describes source through `c63b238` plus the routed-TU-audience extension merged in `cdfdf7d`; this is not an assertion that every route is enabled on AWS. Read [current deployment](../operations/current-deployment.md) for the released subset and [verification](../operations/student-intake-verification.md) for evidence. [Decisions](../decisions/v4-tu-intake-boundaries.md) explain why these boundaries exist.

## System and trust boundaries

```mermaid
flowchart LR
  browser["Browser / Amplify frontend"] --> gateway["API Gateway"]
  browser --> cognito["Cognito staff login"]
  cognito --> staffjwt["Staff JWT authorizer"]
  staffjwt --> api["Private API Lambda"]
  gateway --> broker["TU broker outside VPC"]
  broker --> provider["TU verification API"]
  broker --> issuer["Private TU session issuer"]
  gateway --> bridge["TU Student route whitelist + JWT validation"]
  bridge --> api
  issuer --> rds["Private RDS PostgreSQL"]
  api --> rds
  issuer --> secrets["Secrets Manager via endpoint"]
  api --> secrets
  broker --> providersecret["TU provider secret"]
  api --> s3["Private S3 document storage"]
  browser --> signed["Short-lived authorized file transfer"]
  signed --> s3
```

This is a logical trust-boundary diagram, not an exact inventory of every Gateway integration or route. Public directory reads also reach the API with their own privacy restrictions.

- **Frontend:** public pages and authenticated shell hosted on Amplify. Browser never receives database credentials or signing keys. Preview is a separate synthetic memory mode, not live authentication/storage.
- **TU Student:** `/api/v3/auth/tu-login` and `/api/v3/auth/tu-register` reach `coed-tu-auth`. The outside-VPC broker verifies TU using `Application-Key` and `UserName`/`PassWord`, then uses narrow qualified Lambda Invoke to the private issuer. No raw credentials are retained as application records/logs.
- **Private issuer:** resolves the verified TU identity or controlled first registration, accesses private RDS and signs a CO-ED session. Registration challenges are not full application sessions. Issuer/audience/signing configuration must agree across broker, issuer, API and database functions.
- **Cognito staff:** Coordinator/Committee and preprovisioned legacy roles authenticate through Cognito; protected staff Gateway routes retain the JWT authorizer. Backend additionally checks active internal role/scope/assignment.
- **TU bridge:** `/api/tu-proxy` admits only explicit Student method/path pairs, then verifies the TU-issued session server-side. It is not a generic unauthenticated proxy and does not give TU identities staff routes. Listing a route in the bridge does not imply the deployment gate enables it.
- **API/RDS:** database role `coed_app` is least-privilege runtime, not migration owner. Private database connections use TLS. Identity login/registration use separate narrow capabilities; registration functions are execute-only to their runtime role.
- **Storage:** files live in private S3, relational authorization/metadata and retained snapshots in RDS. Presigned transfer is issued only after API authorization. CloudWatch operational logs are separate from business audit in RDS.

## Identity versus academic provenance

Both providers map to internal `users`, `students` and active `external_identity_links`; a login provider is not the recipient of an application.

First onboarding requires TU-confirmed Student identity and normal status. Name, student number, email, faculty, department and TU status remain provider read-only. Track and entry year are self-reported. Curriculum and major group used for intake are also self-reported/pending Coordinator review when no official mapping exists. Do not infer a verified curriculum from a ten-digit ID, an email, or pilot CPE/CS routing metadata.

An existing Cognito Student account is not silently relinked during TU login. Old browser-only application text can be recovered as an owner-reviewed Draft; files must be uploaded again and Submit confirmed. It is not proof of an earlier server delivery.

## Phase 1 is not a legacy plan

| Domain | Purpose | Important distinction |
| --- | --- | --- |
| Legacy V3 plan | Company/position/Project preference, Staff/Advisor/placement workflow | Retained for compatibility; old document references are not automatically S3 attachments |
| Phase 1 application | Grades, four actual documents, seven declarations, round-specific intake | Immutable submitted evidence delivered to assigned Coordinator |
| Selection/meeting | Ranking and meeting decision by Committee | Queueing an application does not forward/select/publish it |

The current Phase 1 journey is Draft → save partial inputs → stage/finalize required files → readiness → explicit Submit → Coordinator queue. A readiness result separates **complete evidence** from **qualification**. With missing verified credits/repeat rules, assessment is `UNKNOWN`/manual review rather than `PASS`; missing required inputs/files and known blocking results still fail.

## Submission transaction and recipient

The destination is an active operator-configured cohort/Coordinator, not a Student-selected email or an auth-provider mailbox. Submit commits together:

1. Immutable `phase1_submissions` snapshot, checksum and contract version.
2. Matching `phase1_submission_deliveries` destination receipt.
3. Application state/version, operation receipt and business audit/events.

If any step fails, the transaction rolls back. Operation IDs handle retries; expected versions reject stale changes. The UI shows “ส่งเข้าคิวผู้ประสานงานแล้ว” only with matching retained evidence. Coordinator reads the same snapshot and authorized document IDs, not a re-created browser form. A submitted receipt means **waiting for review**, not acceptance, forwarding or selection.

## Intake gates and closing behavior

An operation must pass all layers: Gateway/verified identity → maintenance stage → exact pilot audience/round → internal role/ownership/scope → current intake control/correction exception → input/evidence/state/version checks.

Source extension, 2026-11-08 (backend version 9 deployed; genuine multi-account acceptance pending): `COED_INTAKE_AUDIENCE` defaults to `pilot`. The explicit value `routed-tu-students` replaces the single Student UUID check with server-side TU registration/link and route membership checks; unknown values fail closed within intake stages. It retains the configured `COED_INTAKE_PILOT` round and Coordinator binding and all three rollout stages. A Student needs their own active exact TU issuer/subject link and completed TU onboarding. Faculty/department come from retained TU identity; program type and curriculum remain self-reported, pending review. An active latest `phase1_intake_routes` entry must match these fields and lead to the configured active Coordinator/cohort. A blank curriculum allows starting a Draft for a matching route; saving a curriculum and subsequent mutations require a matching curriculum route. A public round alone cannot grant membership. Existing ownership, readiness, Close, immutable receipt and audit rules still apply. This adds no review/forward/Committee access. See [decision D8](../decisions/v4-tu-intake-boundaries.md#d8-explicit-routed-tu-audience-within-the-existing-intake-boundary).

| Control | Meaning |
| --- | --- |
| `SCHEDULED` | Timezone-aware open/close instants; start inclusive and close exclusive |
| `MANUAL_OPEN` | Actual server opening timestamp, `closes_at = NULL`; remains open until changed |
| `CLOSED` | No ordinary Draft create/save/upload/finalize/Submit; authorized reads remain |

Only the active Cognito Coordinator assigned to the whole provisioned round can change intake mode. Each change has optimistic version, idempotent receipt and immutable mode event. The cycle advisory lock serializes mode changes with Student mutations. A transaction admitted before Close may complete first; later mutations after Close commits fail. File finalization rechecks the gate after external storage work.

Returned corrections use a genuine retained return/cohort/review deadline. Manual opening cannot extend that deadline; closing ordinary intake does not erase the exception. API15 includes review/return/forward under its normal-stage authorization, evidence and review-window rules. Already-issued S3 upload/download URLs are bearer capabilities with normal expiry (300s/60s), not instantly revoked by closing intake.

## Academic-review handoff extension

Introduced locally on 2026-11-08 and included in the Nov 11 PR #175 application release. The following contract describes source behavior; the release report records deployment and pending browser acceptance separately.

The owner requires complete verified criteria before forwarding pending-academic applications. New source adds separate append-only `phase1_academic_reviews`, not a rewrite of `phase1_submissions` or official profiles. Assigned Cognito Coordinators explicitly inspect six evidence categories and record a note; the server recomputes readiness against the latest complete verified policy. Forwarding requires matching submission/checksum, actor/cohort, policy/version and `PASS`, in addition to existing review windows, operation/version checks, panel readiness and transactional locks. Corrections or policy changes require a new review. Committee reads the same forwarded evidence and separately labeled reviewed assessment; decisions stay blocked in the scoped handoff stage.

The owner subsequently confirmed actual criteria in [D10](../decisions/v4-tu-intake-boundaries.md#d10-owner-confirmed-academic-criteria-and-highest-grade-entry): 3 credits, highest grade, C per-course minimum, fixed CS213/CS216 by regular/CIS versus special/ACS, and enrolled additional courses allowed. Registration rules preventing retakes after C are owned by the university registration system; neither CO-ED nor Coordinator rechecks that condition. [Shared criteria](../../src/shared/faculty-criteria.js) owns the versioned contract; current Draft readiness/Submit and academic review use it. New submission JSON pins the criteria and explicit acknowledgement version; original submissions are not backfilled. A matching latest verified RDS policy is still a separate publication prerequisite. Transcript grade/GPAX checks remain manual.

Backend flags `COED_COORDINATOR_REVIEW_ENABLED` and `COED_COMMITTEE_HANDOFF_ENABLED` default disabled. In `intake-pilot`, they retain the private cycle/Coordinator binding and permit only the specified review/handoff paths. The Nov 11 release retained normal mode and existing Committee decisions as recorded in D13. Observed 023/024 and the bound-round policies were applied on Nov 10. Assigned staff, matching evidence and a current review interval remain prerequisites. See [contract](../api/v4-academic-review.md), [decision D9](../decisions/v4-tu-intake-boundaries.md#d9-complete-criteria-and-separate-coordinator-evidence-before-handoff) and [release evidence](../operations/coordinator-review-results-release.md).

Coordinator-managed review dates use the existing three-section schedule form ([D11](../decisions/v4-tu-intake-boundaries.md#d11-coordinator-configures-the-review-interval-independently)). A scoped review-only command reuses schedule version/locks/audit without changing intake or future confirmation. Migration 024 permits an absent confirmation pair while preserving review/order rules. Fresh and observed-schema entry points remain separate. The Nov 10 Apply verified observed 023/024; review dates were absent at that inspection and were not set during deployment. See [review-window contract](../api/v4-academic-review.md#independent-review-window-setup-local-source-2026-11-10).

## Documents

Required pilot kinds are Resume/CV, Transcript, Student photo and Conduct certificate. Upload tickets, actual bytes/size/checksum verification, immutable document metadata and final attachment are separate steps. Local tests use actual local bytes; that alone does not prove S3/browser CORS.

Coordinator has separate **Open** and **Download** actions. Named Download preserves authorized original filename/extension; preview restores safe PDF/JPEG/PNG MIME. Unknown types stay download-only. Browser PDF toolbar naming is not the supported Download guarantee. Signed links, file contents and personal filenames must not be published in evidence.

## Database lineages

These are **not** one automatically applied `001–022` chain:

| Path | Baseline/purpose | Rule |
| --- | --- | --- |
| `src/db/migrations/` | Reviewed fresh/workspace lineage: 001–014, 017, and 023–025 (18 files) | Immutable LF bytes/allowlist in `reviewed-migrations.mjs`; fresh/workspace entry points |
| `src/db/upgrades/` | Observed RDS lineage: 018 delivery, 019 onboarding, 020 issuer alignment, 021 pending intake, 022 controls, 023 academic review, 024 review window and 025 result publication | Through 024 verified by the Nov 10 Apply; 025 exercised in disposable PostgreSQL; separate catalog/history/hash/approval gates |
| `src/db/proposals/phase1_intake_controls.sql` | Review copy of 022 | Not a third migration or separate Apply |

Original live `014_phase1_review_handoff.sql` and `015_phase1_schedule_audit_integrity.sql` were unavailable. Same-numbered workspace files are not replacements. Preserve their observed history/checksums; do not claim the originals were recovered. Later upgrades use the observed catalog as baseline, trial rollback, preservation checks and append-only history. This cannot prove every action an unavailable historical SQL ever performed.

Principal records: `users`, `students`, `external_identity_links`, `tu_student_registrations`; `phase1_applications`, `phase1_uploads`, `phase1_documents`, `phase1_submissions`, `phase1_submission_deliveries`; `selection_cohorts`, `phase1_intake_routes`, `phase1_intake_controls`, `phase1_intake_control_events`.

## Source map

| Area | Entry points |
| --- | --- |
| TU split login/onboarding | [broker](../../src/tu-auth-broker.js), [broker service](../../src/auth/tu-broker-service.js), [issuer](../../src/tu-session-issuer.js), [registration service](../../src/auth/tu-registration-service.js) |
| Transport and rollout gates | [TU bridge](../../src/auth/tu-bridge.js), [maintenance](../../src/maintenance.js), [pilot access](../../src/shared/application-access.js) |
| Application/receipt/routing | [application service](../../src/api/services/application-service.js), [delivery](../../src/db/phase1-delivery.js), [pending intake](../../src/db/phase1-intake.js), [receipt UI](../../src/frontend/student/application-receipt.js) |
| Coordinator/controls | [Coordinator service](../../src/api/services/coordinator-workspace-service.js), [control service](../../src/api/services/intake-control-service.js), [time evaluator](../../src/shared/intake-control.js) |
| SQL/release | [reviewed migrations](../../scripts/operations/reviewed-migrations.mjs), [021](../../src/db/upgrades/021_phase1_pending_intake.sql), [022](../../src/db/upgrades/022_coordinator_intake_controls.sql) |
| Verification entry | [package scripts](../../package.json), [CI workflow](../../.github/workflows/v4-verification.yml), [current verification](../operations/student-intake-verification.md) |

Historical [V3 architecture](G03-V3-architecture.md) and diagrams remain available; they do not include this complete TU/onboarding/intake path.

## Coordinator result-read extension

The later Phase 1 publication change materializes the immutable Committee outcomes only when the assigned Coordinator publishes them. Migration 025 adds a table-owner trigger while retaining the runtime role's column-only response updates. The application, Committee event, publication and later confirmation or expiry can be traced without converting legacy plans. The fresh and observed 025 paths preserve existing business rows at upgrade time; the observed version requires the recorded 024 owner gate. See the [publication contract](../api/v4-coordinator-results.md#phase-1-publication-and-response--source-for-144-and-145).

The existing tracking GET returns a separate panel-wide dashboard and minimal confirmed result roster. A read-only repeatable-read snapshot joins the saved Committee applicant/version set and selected IDs to the same authorized retained records; filters/pagination still apply only to the forwarded application list. Pending/inconsistent/shared-scope results remain unknown. This source extension was introduced on Nov 10 and deployed in API15/Amplify38 on Nov 11. See [D12](../decisions/v4-tu-intake-boundaries.md#d12-read-the-committees-confirmed-result-without-repeating-its-decision-workflow), [contract](../api/v4-coordinator-results.md), [local verification](../operations/coordinator-results-verification.md) and [release evidence](../operations/coordinator-review-results-release.md).

## Isolated load-test infrastructure (B1, 2026-11-18)

A separate private PostgreSQL16.15 `coed-loadtest-db` was created for synthetic load-test preparation, reusing the existing VPC/private subnet group but using two dedicated SGs and its own RDS-managed owner Secret. Only TCP5432 between those new groups is allowed; no test Lambda, schema, runtime identity, dataset or API is installed at B1. Production request/auth flows and endpoint policies are unchanged. Infrastructure availability is not end-to-end readiness or permission to send load. See the [dated B1 snapshot and limitations](../operations/loadtest-b1-infrastructure.md); later SQL/data/bootstrap/API phases require separate approval.

The separately approved [B2a extension](../operations/loadtest-b2a-bootstrap.md) adds reviewed fresh schema, limited `coed_app`/app Secret and a test-only HTTPS path through the existing Secrets endpoint. Its bootstrap owner capability is temporary and must be removed; shared production policy/rules are preserved. Read B2a's dated acceptance/cleanup result, not B1 or local fixtures, for actual stage readiness. Company/identity data, test API and load are later distinct stages; production request/auth flows are unchanged.

The approved [B2b data stage](../operations/loadtest-b2b-data.md), completed2026-11-18,
adds400 synthetic catalog companies/800 positions and10 exact supplied Cognito
test identities with synthetic Students and one DRAFT each in an OPEN legacy
cycle, only in that separate RDS. It preserves the17-file schema/history/grants
and uses bounded temporary data-only tooling, removed within the original1h
window. Runtime DB/service PATCH checks rolled back; this is not a production
Student policy change, test API deployment, genuine JWT smoke or load acceptance.
Private identity/Plan mappings are handoff files, never published fixtures.
