# V4 Real-User Testing (TC1/TC2) and V2 Peer Testing Evidence

> **Status notice (2026-12-02):** This document is a PII-stripped **Verification / User Testing** record based on V2 Peer Testing sheets and the `CS361 V4 Review - แบบฟอร์มรายงานผล User Test` submission (`2026-11-05`), mapped against repository code at `main` (`e6cfb6c`). It separates **Requirement**, **Code**, **Deployment** (see [Current deployment](../operations/current-deployment.md)), and **Verification limits**. All real tester names, student IDs, personal emails, and private chat screenshot filenames have been removed.

---

## 1. V4 Real-User Testing (`CS361 V4 Review`, 2026-11-05)

- **Compute reported on review form:** AWS `Lambda`
- **Tester profile:** 1 real Co-op staff/faculty user testing 2 distinct roles (`Coordinator` and `Committee`) independently without step-by-step button prompting.

| Test Case | Role Tested | Scope | Result | UX/UI Findings | Data / Backend Findings |
| --- | --- | --- | --- | --- | --- |
| **TC1** | `Coordinator` (จนท.ผู้ประสานงานสหกิจ) | Phase 1 Co-op application workflow on Coordinator workspace | **1 / 1** completed | Font size on the Coordinator frontend was small and hard to read; laying out too much content on a single screen made it difficult for users to focus. | Parts of the Coordinator screen displayed incomplete data because the backend could not retrieve some fields from RDS. |
| **TC2** | `Committee` (กรรมการสหกิจ) | Phase 1 selection workflow on Committee workspace | **1 / 1** completed | The capacity proposal form originally split intake quota into 2 fields (regular and special programs), whereas the department's actual selection process uses a single combined department-wide capacity total. | Same incomplete RDS data retrieval issue observed on the Coordinator/backend path. |

### Planned Follow-Up Actions Recorded on the Form

- Increase Coordinator frontend font size and organize review details into categorized tabs so users can expand/hide sections and reduce screen density.
- Update the Committee capacity proposal form to accept a single combined department-wide total matching the real selection workflow.
- Verify Frontend ↔ API ↔ RDS data retrieval, access permissions, and clear error messages on load failures, then re-test the same steps after fixes.

---

## 2. V2 Peer Testing (`CS361 V2 — PEER TESTER SHEET`, Round 1)

- **Tester profile:** 2 peer testers from Team `G650-02` (identities redacted as `Tester 1 (G650-02)` and `Tester 2 (G650-02)`), testing the `Student` role (public company directory and search).

| Test Case | Scenario | Result | Developer Help Needed | Observed Behavior |
| --- | --- | --- | --- | --- |
| **TC1** | "อยากหาที่สหกิจ" (browse company, positions, and cycle/period) | **PARTIAL** (2 / 2) | No (2 / 2) | No clear admission round/period was displayed; results showed only company name and position without extra detail. |
| **TC2** | "ขอเฉพาะที่ตรงกับสิ่งที่สนใจ" (search/filter by position or period) | **PARTIAL** (2 / 2) | No (2 / 2) | Searching for `UX` returned unrelated positions (e.g., software engineer) mixed into the results. |
| **TC3** | "บริษัทนี้มี แต่รอบนี้ไม่มีตำแหน่ง" (company exists, no matching position/round) | **PARTIAL** (2 / 2) | 1 No, 1 Yes | Showed only that the company exists with a single/no matching position and still lacked round/period information. |

- **Additional peer tester feedback:** Mock dataset entries caused confusion; testers requested clearer, easier-to-use filters (e.g., dropdown/selectable filters by position and academic criteria).

---

## 3. Feedback-to-PR Traceability (Chronologically Verified)

| Observed Finding | Repository Change & PR Reference | Supporting Verification Doc | Status |
| --- | --- | --- | --- |
| Committee capacity form split regular/special quotas instead of a single combined department total (V4 TC2, `2026-11-05`) | Updated Committee capacity proposal to a single combined total, adjusted cutoff ranking, and defaulted filter to all assigned curricula/programs ([PR #172](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/172), [PR #173](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/173), merged `2026-11-09`) | [Committee integration verification](../operations/committee-integration-verification.md) | Merged |
| Incomplete RDS data retrieval across Student, Coordinator, and Committee (V4 TC1/TC2, `2026-11-05`) | Connected Student-to-Coordinator Phase 1 intake on RDS with preserved download filenames ([PR #168](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/168), merged `2026-11-06`), confirmed academic criteria handoff ([PR #171](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/171), merged `2026-11-09`), and Coordinator selection results dashboard ([PR #175](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/175), merged `2026-11-09`) | [Student intake verification](../operations/student-intake-verification.md), [Coordinator results verification](../operations/coordinator-results-verification.md) | Merged |
| Initial curriculum selection/save error (`POLICY_CHANGED`) in Student draft applications | Fixed draft policy check for initial curriculum selection and switching ([PR #176](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/176), merged `2026-11-17`) | — | Merged |
| Coordinator small font size and dense single-page layout (V4 TC1, `2026-11-05`) | The 5-tab Coordinator workspace structure was initiated earlier in [PR #165](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/165) (merged `2026-11-03`, prior to the Nov 5 form); additional declaration layout and accessibility fixes are open in [PR #174](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/174) | [Coordinator workspace evidence](coordinator-workspace-redesign.md) | Partially addressed / PR #174 open |

---

## 4. Verification Scope, Limitations & Privacy

- **Participant count and role coverage:** The V4 User Test (`2026-11-05`) involved **1 real staff/faculty user** testing **2 roles** (`Coordinator` and `Committee`), not 3 separate individuals in V4 alone. Combined with V2 Peer Testing (`2` Student testers from `G650-02`), recorded user feedback covers **3 testers** across **3 roles** (`Student`, `Coordinator`, `Committee`).
- **Live AWS re-test limitation:** Test round `2569/1` on Live AWS was finalized by Committee on `2026-11-09`, which intentionally locks Coordinator return/forward and Committee finalization mutations on that round (see [Finalized-round diagnostic](../operations/coordinator-finalized-round-diagnostic.md)). Post-fix verification therefore combined Live read-only inspection, [Local UI Preview](../frontend/local-ui-preview.md), and PostgreSQL integration test suites rather than unlocking a finalized production test round.
- **Privacy statement:** Zero real tester names, student IDs, personal email addresses, passwords, tokens, private pilot UUID bindings, or signed S3 URLs are included in this file.
