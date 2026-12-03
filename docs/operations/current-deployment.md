# Current deployment — last verified snapshot

## Readback — 2026-12-04 (current state after PR #207)

Read-only AWS CLI readback at about **01:34 Asia/Bangkok** in account `…4095`,
region `ap-southeast-2`. It records what AWS showed and what remains unverified.
It does not approve or accept these deployments.

| Item | Observed |
| --- | --- |
| `coed-api:live` | Lambda **21**, published 2026-12-03 23:51 Bangkok, CodeSha256 `HqL7412fbEcHZUI325SCQWbgNFKfW7yKWTJZkW5Rmgs=` |
| Lambda **20** | Published 2026-12-03 20:35 Bangkok, CodeSha256 `6jZxX22uyB6BTI5R5QECH7eNXA4QlQxAXBWSdyBSJ+4=`; no alias |
| Lambda **19** | Published 2026-12-03 15:48 Bangkok, CodeSha256 `E5wfxGK2MbIcNODvtRDfap87DQAKM6fxHOywOQzijfQ=`; no alias |
| TU broker / issuer | `coed-tu-auth:live` **5**, `coed-tu-session-issuer:live` **4** (unchanged) |
| Amplify `main` | Manual jobs **42** (16:13), **43** (16:24), **44** (20:36) and **45** (21:29 Bangkok), all `SUCCEED`; manual jobs record no commit |

**Source correlation, not proof of artifact identity.**

- [PR #207](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/207)
  states that its branch was deployed and smoke-checked on Lambda **21** before
  the merge at 00:15 Bangkok on 4 Dec. That branch head `85c0d3d` has the same
  `src/` and `package.json` as `main` after
  [PR #208](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/208).
  The PR states that no SQL migration was needed.
- Lambda **20** is close in time to the merge of
  [PR #202](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/202)
  (20:20 Bangkok). No deployment record names its source.
- Amplify job **45** started two minutes after the merge of
  [PR #174](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/174).
  No Frontend file in `main` changed after that merge. The team reports that
  Nustapark ran job 45; the source commit was not recorded.
- [PR #191](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/191)
  (create round) merged at 16:58 Bangkok on 3 Dec. The create-round upgrades
  `025_coordinator_create_round`, `026` and `027` are now on `main` in both SQL
  lineages, next to `025_phase1_result_publication`.

**Unverified at this readback:**

- No ZIP built from `main` was compared with the Lambda 20 or 21 code hash.
- Amplify job 44 and 45 assets were not compared with a build from `main`.
- RDS `migration_history`, checksums and grants were not read back.
- No authenticated or side-effecting probe was run on the production system.
- The observed lineage still has two files numbered `025`. Resolve this through review, not by renaming an applied upgrade.

The End-to-End browser acceptance on 2 to 3 Dec ran on Lambda **17** and Amplify
job **39** (section below). Later versions have smoke checks only.

On the same night the team created and deleted the isolated SAM load-test stack
`coed-loadtest` twice. It copied the Lambda 21 code and configuration but did not
change `coed-api`, the HTTP API, RDS or Amplify. See the
[SAM guide](../../scripts/loadtest/sam/README.md).

## Earlier drift readback — 2026-12-03

A read-only console readback at about 15:59 Bangkok on 3 Dec found Lambda **19**
and Amplify job **41** live, deployed by one team IAM user from branch
`feat/coordinator-create-round-clean` (`ecf49bf`, based on `main` `3c284ab`),
before that work was reviewed. CloudTrail showed `UpdateFunctionCode`,
`PublishVersion` and `UpdateAlias` at 15:48 Bangkok. The served job 41 bundle
contained both the PR #186 and the create-round strings. That work was later
reviewed and merged as PR #191. Lambda 18/19 hashes were not compared with a
source build.

## Last reviewed release readback — 2026-12-02 (PR #186)

At **21:57 Asia/Bangkok**, `coed-api:live` was verified on Lambda **17** from
[PR #186](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/186),
merged source `403e1418f648ad9d96ae12915ef127dd2a77c998`. The deployed ZIP was
792,809 bytes. Its SHA-256 was
`0a3c79ee605557ae7f578f317a9117f2e8359cae91b98247ff3a641badad9c23`, matching
the published and live Lambda code hash `Cjx57mBVV65/V48xepEX8ug1nK6RuYJH/zpkG62tnCM=`.
Gateway routing and the API environment matched the pre-deploy configuration.
TU broker/issuer remained **5/4**. Amplify `main` remained on manual job **38**
with auto-build disabled. API **16** is the recorded pre-cutover rollback target.

At **21:55 Asia/Bangkok**, an independent RDS readback verified the observed-schema
upgrade [`025_phase1_result_publication.sql`](../../src/db/upgrades/025_phase1_result_publication.sql)
with SHA-256 `dc62f74379c4e41cf066d358d47b2d3f40be942252e840835ce67b8c2381abdd`.
The rollback trial and Apply reproduced the same post-migration trigger and
privileges, and the Apply preserved existing rows in the checked workflow tables.
The automatic restore point verified before Apply was **21:48:39 Asia/Bangkok**.
Removal of the temporary Lambda, IAM role, log group and endpoint policy grant
was verified after the readback.

All seven candidate checks and five live Gateway checks passed. The candidate
health and both directory checks returned `200`. Requests without authorization
were denied with `401`, and the live preflight from the Amplify origin returned
`204`. At that readback, the new Frontend and authenticated browser acceptance
were pending. Amplify job **39** completed successfully at **22:01 Asia/Bangkok**.
The team's **3 Dec** browser test covered submission, forwarding, Committee
decision, publication and all three Student response states. See the
[round verification](new-phase1-test-round-preparation.md#authenticated-browser-acceptance-on-2026-12-03)
for observations and limits.

## Previous scoped readback — 2026-11-17

At **22:25 Asia/Bangkok**, the approved Backend-only Draft-save fix was verified
on `coed-api:live` **16**, source `38d5cd7f74d5dc937f83277598f9db52c6c335c2`.
TU broker/issuer remain **5/4**; Amplify remains manual job **38** with auto-build
disabled. The existing environment was preserved, including maintenance `off`,
routed-TU audience and required intake controls. Gateway and TU configuration
were unchanged. Operational smoke passed. A 22:47 follow-up observed the new
persisted Student submission; Coordinator actions are blocked by the round's
earlier Committee finalization, despite a valid review interval. See the
[diagnostic](coordinator-finalized-round-diagnostic.md) and the
[Nov 17 release record](application-policy-save-release.md) for
artifact hashes, checks, recovery and limits. No RDS inspection or SQL was run.

Historical release snapshot: **2026-11-11, Asia/Bangkok**. The owner approved deploying PR #175 and explicitly selected **keeping Committee decision/finalization available**. At that release, backend and frontend ran source `791ed1e32b96384843847f92c3b8b35959b5d41f`. Operational smoke and served-asset verification passed; genuine role-by-role browser acceptance remains pending. See [release evidence](coordinator-review-results-release.md). This snapshot is not standing approval for another AWS operation.

## Previous verified release — 2026-11-11 (PR #175)

| Resource | Verified state | Evidence / limit |
| --- | --- | --- |
| `coed-api:live` | **15** | Exact source `791ed1e`; code SHA-256 base64 `2qYyNNj5j3IZNS6Dsm+gOsmwAMB+ueivJsaXDapV8Vk=` |
| Compatible API rollback | **14**, browse-only | Same source/code bytes with mutation gates closed; staged/probed but not routed live |
| Amplify main | Manual job **38**, `SUCCEED` | Same source; deployed runtime config, shell JS and shell CSS hashes match the candidate; auto-build remains disabled |
| TU broker / private issuer | **5 / 4** | Aliases/configuration unchanged; no new genuine TU login test in this release |
| Observed RDS schema | **023 / 024 applied** | Separately approved Nov 10 owner operation: rollback trial, Apply, preservation and post-Apply verification passed |
| Confirmed faculty policies | **61 / 66, version 1**, bound round **2569/1** | Published by the same separately approved owner operation; no Student profile/submission rewrite |

The prior live baseline was API13/frontend37, not the older API9/frontend32 snapshot retained below. At that release, Gateway integrations targeted qualified `coed-api:live` and `coed-tu-auth:live`. No Gateway, TU, IAM, network, storage, account-binding or SQL change occurred during this application deployment.

**Environment preserved:** `COED_API_MAINTENANCE=off`, `COED_INTAKE_AUDIENCE=routed-tu-students`, `COED_INTAKE_CONTROLS_REQUIRED=true`, existing private bindings and all other environment values were retained exactly from API13. The proposed switch to restricted `intake-pilot`/read-only Committee was **not executed**, following the owner's explicit choice. `off` is the pre-existing normal stage, not a new maintenance-disable workaround. Intake-pilot-only restrictions are not globally activated merely by retaining their configuration variables; normal identity, role, ownership, cohort, round and schedule checks remain relevant. Private binding values are omitted.

Coordinator academic review/return/forward, Committee commands and the results dashboard are present in the released code under their existing authorization/state rules. This is not proof of successful authenticated use. **Review dates were absent at the Nov 10 DB inspection and were not set by either operation**; the assigned whole-round Coordinator must set them in the preserved three-section schedule form. Missing/incomplete academic evidence remains blocked; finalized Committee results are distinct from publication to Students.

The retained backup is `coed-pr175-preupgrade-77894d95cdc5`. The Nov 10 temporary owner Lambda/role, endpoint grant and logs were removed with cleanup verified. This application release created no temporary IAM/owner resources. API14 is a retained rollback version, not a cleanup omission. Do not restore the database or use an old writable API over newer review/submission history without a separately reviewed recovery operation.

## Historical Nov 8 snapshot — superseded for current versions and gates

Everything below retains its original Nov 8 evidence and restrictions. It does **not** describe the Nov 11 release recorded above.

Snapshot updated: **2026-11-08, Asia/Bangkok**. The explicitly owner-approved routed-TU audience cutover was verified at **20:09**. Lambda/Gateway/Amplify reads and deployment checks below are fresh evidence; RDS rows and genuine multi-account browser acceptance were not refreshed. Earlier C7/schema/owner evidence retains its original date. Treat this as last verified state, not a realtime monitor or standing operational approval.

## Released versions

Region: `ap-southeast-2`. Existing Amplify main site: [public home](https://main.d1bpmj87vmjb96.amplifyapp.com/), [user workspace](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html), [company directory](https://main.d1bpmj87vmjb96.amplifyapp.com/company-directory.html).

| Resource | Last verified version | Source/evidence |
| --- | --- | --- |
| `coed-api:live` | Lambda version **9** | Runtime source `cdfdf7d4dfa9dbbc399d991361fcc250de8ca129`; routed TU audience, same intake stage |
| `coed-tu-auth:live` | Lambda version **5** | TU broker; alias/configuration unchanged by the Nov 8 cutover |
| `coed-tu-session-issuer:live` | Lambda version **4** | Private issuer/onboarding; alias/configuration unchanged by the Nov 8 cutover |
| Amplify main | Manual deployment job **32**, `SUCCEED` | Last recorded frontend source `f3a765280d65ad7f9e8b15cea6cebd0c064ffbb8`; fresh job-32 status read and before/after asset hashes; no frontend deployment |
| Observed RDS upgrades | Through **022** | Last verified C7 schema evidence from Nov 6; no SQL/DB write or fresh catalog inventory in the Nov 8 cutover |

Runtime and frontend source commits above intentionally differ. The Nov 8 release was backend-only; it preserved the existing Gateway integrations, TU functions and public frontend asset hashes. API version 8 remains the pre-cutover rollback target; no rollback was needed.

Known release mode is manual Amplify deployment and versioned Lambda aliases. PR Merge/Push does not by itself establish live parity. This document does not claim a fresh audit of Amplify auto-build settings.

## Nov 8 cutover evidence and limits

- Main CI [run 42482561212](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/actions/runs/42482561212) completed successfully for `cdfdf7d` before deployment.
- Exact backend ZIP: **778,841 bytes**, **19 allowlisted entries**, SHA-256 `4fa9657de8b480ea32b8eef425e376ff94d0134f250525108169d202dbc45249`. Published and live Lambda code hashes matched the artifact. No migration runner was invoked.
- Preflight pinned account, clean source, artifact, version-8 alias/latest revisions, original environment hash and qualified Gateway integration. Updated `$LATEST`, changed only the audience environment key, published version 9, checked the numeric candidate, then conditionally moved `live` from 8 to 9.
- Candidate checks: unauthenticated own-session/options/create/Submit returned 401; forward, legacy writes and a role-query attempt remained 503; public directory returned 200. These denied synthetic requests created no application or submission.
- Post-cutover Gateway checks: unauthenticated session/options and Cognito-protected forward returned 401; directory returned 200; exact-origin preflight returned 204. Gateway rejection is distinct from the candidate's maintenance rejection. Directory success exercises a real read path, not intake acceptance.
- Original round/Coordinator binding, maintenance stage, required controls and other environment values were preserved. Gateway routing, TU function configuration/aliases and frontend hashes were unchanged. No SQL, data correction, new resource, IAM, Gateway or frontend write was performed.
- **Still pending:** actual TU Student #2 login, its matching approved RDS route, current intake open/close state, four real S3 files and Submit-to-Coordinator browser acceptance. No genuine TU/Cognito credentials or tokens were fabricated, requested in chat or read for deployment tests.

## Enabled audience and stage

- `COED_API_MAINTENANCE=intake-pilot` — not `off`.
- `COED_INTAKE_CONTROLS_REQUIRED=true`.
- `COED_INTAKE_AUDIENCE=routed-tu-students` — active exact TU linkage/onboarding and approved route membership replace the single Student UUID audience check.
- `COED_INTAKE_PILOT` retains its strict three-UUID binding (`student_user_id`, `coordinator_user_id`, `cycle_id`). Round and Coordinator remain enforced; the Student UUID is retained for compatible single-account fallback. Values are private and deliberately omitted.
- Other TU-onboarded Students may operate only when their own verified faculty/department and declared program type/curriculum match an active latest route in the existing bound round to the bound active Coordinator. The last documented round is **2569/1**; its data/labels were not changed or freshly queried. This is not opening every Student/round/curriculum.
- Last documented round label (Nov 6): “รอบทดสอบรับสมัคร CO-ED 2569/1 · เฉพาะบัญชีที่อนุมัติ”. It was provisioned CLOSED; the owner confirmed that the Coordinator then selected manual open. **Last confirmed mode: `MANUAL_OPEN`**, not a promise it is still open now. Read the saved server status before testing.
- The assigned Coordinator/three Committee accounts were explicitly copied to the separate test cohort. CPE/CS codes are **test routing only**, not an official certification of the Student's curriculum or major. Committee actions are still disabled.

Coordinator may choose scheduled open/close or manual-until-closed for that round. The previously proposed 48-hour cap was superseded. Neither manual opening nor changing dates widens the pilot audience or bypasses the deployment stage.

| Feature | Current released boundary |
| --- | --- |
| TU login / first registration / own profile | Enabled under verified identity/onboarding rules |
| Draft create/save | Enabled for routed TU membership within the bound round when intake permits |
| Four real files, authorized preview/download | Enabled for the scoped workflow |
| Explicit Submit / immutable destination receipt | Enabled for routed membership; genuine use confirmed only for the earlier single-account pilot, new-account acceptance pending |
| Coordinator read of same submission / named document Download | Enabled for assigned Coordinator; owner confirmed filename/extension fix |
| Coordinator intake open/close control | Enabled for assigned whole-round Coordinator |
| Public company directory | Names/locations/logos available; positions/details require login |
| Review, return, accept/forward to Committee | **Disabled** by current maintenance boundary |
| Committee decisions, results publication, confirmation and unrelated legacy mutations | **Disabled** in this pilot; code presence is not live acceptance |

This trial uses owner-authorized real account information/documents. Do not describe every live record as mock data. Repository fixtures and published evidence must still contain no private profiles, documents or credentials. The system is **not generally launched or fully accepted**.

## Storage, migration and cleanup evidence

Existing private S3/network/Secrets were reused; public-access blocks remained enabled. Browser file-transfer CORS is scoped to the exact Amplify origin with reviewed POST/GET/HEAD methods. No NAT, new bucket, new permanent service/Secret or permanent AWS IAM expansion was added by C7. Usage-dependent storage/requests/log costs still exist; no fixed total or unlimited spending authorization is implied.

The constrained C7 tool verified source assignments, trialed the exact 021/022 transaction with rollback, reproduced the post-catalog hash on Apply, appended migration history, provisioned CLOSED test metadata and preserved existing business rows/history. Temporary Lambda/version, role, log group and endpoint statement cleanup were verified. [Detailed historical Apply record](coordinator-intake-controls-rollout.md) retains the original checks and SQL references.

An S3 signed URL issued before Close can remain usable until normal expiry; attachment finalization still checks the current gate. No immediate URL revocation, malware-scanner rollout, automatic retention deletion or general cleanup of Student records is claimed.

## Evidence provenance and handoff limits

The Nov 8 sanitized release/deployment manifest is local-only at `tmp/release-candidates/routed-tu-cdfdf7d/release-manifest.json`, status `DEPLOYED_SMOKE_VERIFIED_OWNER_ACCEPTANCE_PENDING`; its matching ZIP and one-off guarded controller are not tracked team release tools. Source/artifact/target/probe/rollback evidence is summarized above so the handoff does not rely on possessing that directory.

Earlier local ignored checkpoints used for the Nov 6 evidence:

- `tmp/tu-production/production-mW7iTn/state.json`: trial, Apply and verified temporary-tool cleanup.
- `tmp/tu-production/production-nSRr3Y/state.json`: staged API rollout to 8 and genuine owner Draft/file confirmations. Its status was still awaiting final Submit acceptance; the later owner confirmation supplements it, rather than pretending the old checkpoint changed.
- `tmp/tu-production/production-0PNoK1/state.json`: frontend-only job 32 `VERIFIED`, backend remained 8.

These files are **not committed and may not exist in a teammate's clone**. Do not expose raw contents, recreate private bindings from examples, or treat their paths as reproducible team commands. The one-off ignored `coordinator-filename-fix.mjs` controller is not a supported tracked deployment entry point. Future operators need a freshly reviewed source/config/artifact manifest and rollback checkpoint; stale guards and earlier API4 preparation scripts are not reusable instructions.

[Verification](student-intake-verification.md) distinguishes user browser confirmations, modeled IAM probes and CI. New claims about live aliases/configuration/data require a new scoped inspection. If evidence is unavailable or drift is found, record that uncertainty instead of guessing.

## Next release / rollback constraints

This is a handoff checklist, **not approval to execute**:

1. Confirm approved target, current aliases/configuration, exact account/round assignment, observed migration history and compatible artifact/source hashes. Stop on drift.
2. Preserve existing rows, uploaded files, immutable submissions/receipts and migration history. Do not run fresh `migrate`, `seed` or reset on RDS.
3. Obtain approval for any schema/data/permission/resource change, audience expansion or workflow activation. Test locally against the correct lineage first.
4. Release through reviewed staged gates; actual Student and Cognito Coordinator acceptance is separate from synthetic/local tests.
5. If rollback is needed after contract-2 evidence exists, use the **compatible current browse code/configuration**, disabling writes while retaining reads. Do not blindly repoint to old API4 or restore a DB backup over new submissions. Frontend-only rollback must use a verified compatible bundle and retain the backend snapshot.

See [architecture](../architecture/G03-V4-architecture.md), [decisions](../decisions/README.md) and [historical rollout](coordinator-intake-controls-rollout.md) for context before proposing another operation.
