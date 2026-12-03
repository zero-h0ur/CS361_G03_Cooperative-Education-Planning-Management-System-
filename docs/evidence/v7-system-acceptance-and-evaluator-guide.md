# V7-01 — ตรวจรับระบบรวมและคู่มือทดลองสำหรับผู้ตรวจ

เอกสารสำหรับ [Issue #197](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/197) สรุปสถานะระบบรวมของรุ่นที่ส่งมอบ Final V7, ผล End-to-End ของ Phase 1, กลไก Access Control กับ Failure Handling โดยแยกสภาพแวดล้อมที่ตรวจ (`AWS`, `CI`, `ฐานทดสอบในเครื่อง`) และขั้นตอนทดลองสำหรับผู้ตรวจโดยไม่เก็บรหัสผ่านหรือข้อมูลส่วนตัวไว้ใน GitHub

เอกสารอ้างอิงร่วม: [หลักฐาน TC1/TC2](v4-phase1-acceptance.md), [คู่มือส่งมอบ V4](../operations/v4-release-handover.md), [บันทึก Deploy ล่าสุด](../operations/current-deployment.md), [ขอบเขตการตรวจ TU](../operations/student-intake-verification.md), [Issue #144](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/144), [Issue #145](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/145), [PR #186](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/186), [PR #191](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/191), [PR #193](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/193)

---

## 1. รุ่นที่ตรวจจริง ช่องทางเข้าถึง และข้อจำกัดรายบทบาท

### 1.1 สถานะโค้ดและ AWS Readback (ตรวจอ่านวันที่ 3 ธ.ค. 2569 เวลา 18:55 น. เวลาไทย)

| ชั้นสถานะ | รายละเอียดที่ตรวจยืนยัน | หลักฐาน / ข้อจำกัด |
| --- | --- | --- |
| **Source (`main`)** | Commit `2629f15` (รวม [PR #186](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/186) ประกาศผล/ตอบรับ, [PR #191](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/191) Coordinator สร้างรอบใหม่, [PR #193](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/193) ซิงค์กำหนดการ/ประวัติ) | ผ่าน GitHub Actions CI (`V4 verification`) บน PR ก่อน merge |
| **Backend Lambda (`ap-southeast-2`)** | `coed-api:live` **version 19** (`CodeSha256: E5wfxGK2MbIcNODvtRDfap87DQAKM6fxHOywOQzijfQ=`, `nodejs22.x`, `LastModified: 2026-12-03T08:48:13Z`) | `COED_API_MAINTENANCE=off`, `COED_INTAKE_AUDIENCE=routed-tu-students`, `COED_INTAKE_CONTROLS_REQUIRED=true` |
| **TU Auth Lambdas** | `coed-tu-auth:live` **version 5**, `coed-tu-session-issuer:live` **version 4** | อ่าน alias ยืนยันวันที่ 3 ธ.ค. 2569; ไม่มีการแก้โค้ดในรอบ PR #191/#193 |
| **Frontend Amplify (`d1bpmj87vmjb96`)** | Branch `main` manual **job 43** (`SUCCEED`, `2026-12-03T16:24:21+07:00`) | Auto-build ปิดอยู่ เผยแพร่ผ่าน manual deployment job |
| **Observed RDS Schema** | ผ่าน observed upgrade **025** (`phase1_result_publication` และ `coordinator_create_round`), **026** (แก้ column ambiguity), **027** (`SECURITY DEFINER` hardened `search_path=pg_catalog, public, pg_temp`) | อ้างจากบันทึก Apply พร้อม rollback trial และ `SAVEPOINT` dry-run วันที่ 2–3 ธ.ค. 2569; การตรวจรอบ 18:55 น. ไม่ได้ยิง write ลง RDS |
| **Live HTTP Smoke (3 ธ.ค. 2569 18:55 น.)** | Public home (`/`), directory (`/company-directory.html`), app shell (`/app.html`), และ `GET /api/directory/companies?page=1&pageSize=1` ตอบ **200**; endpoint ที่ต้องยืนยันตัวตน (`/api/v3/me`, `/api/v4/coordinator/options`, `POST /api/v4/coordinator/rounds`, `/api/v3/committee/workspace`) แบบไม่แนบ token ตอบ **401** | ยืนยันความพร้อมของหน้าเว็บและ auth boundary ฝั่ง Gateway/Lambda ไม่ใช่การทดสอบล็อกอินด้วยบัญชีจริงในรอบ smoke นี้ |

### 1.2 ช่องทางเข้าถึงและข้อจำกัดของแต่ละบทบาท

| บทบาท | ช่องทางเข้าถึง | วิธีพิสูจน์ตัวตน | สิ่งที่ทำได้ในรุ่นนี้ | ข้อจำกัดที่ต้องทราบ |
| --- | --- | --- | --- | --- |
| **Public (ผู้เยี่ยมชม)** | [หน้าแรก](https://main.d1bpmj87vmjb96.amplifyapp.com/), [รายชื่อสถานประกอบการ](https://main.d1bpmj87vmjb96.amplifyapp.com/company-directory.html), [ข้อกำหนด](https://main.d1bpmj87vmjb96.amplifyapp.com/requirements.html), [FAQ](https://main.d1bpmj87vmjb96.amplifyapp.com/faq.html) | ไม่ต้องล็อกอิน | ค้นหา/กรองรายชื่อสถานประกอบการสาธารณะ | ไม่เห็นตำแหน่งงาน ข้อมูลติดต่อส่วนตัว หรือข้อมูลผู้สมัคร |
| **Student** | [App Workspace (`#/student/application`)](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html#/student/application), [ข้อมูลของฉัน (`#/student/profile`)](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html#/student/profile) | **TU Login** (ผ่าน `coed-tu-auth` + `coed-tu-session-issuer`) | ลงทะเบียนครั้งแรก, สร้าง/บันทึกฉบับร่าง, แนบเอกสาร 4 รายการ (PDF/รูปถ่ายผ่าน S3), ส่งใบสมัครและรับใบรับส่ง, แก้ไขใบสมัครที่ถูกส่งกลับ, ดูผลประกาศ, ยืนยันสิทธิ์หรือสละสิทธิ์ภายในกำหนด | ต้องมี route (`phase1_intake_routes`) ของคณะ/ภาควิชา/หลักสูตรในรอบที่เปิดอยู่; ข้อมูลการศึกษาที่กรอกเองยังคงสถานะรอตรวจหลักฐาน (`UNKNOWN` ไม่ใช่ `PASS`) |
| **Coordinator** | [ตรวจใบสมัคร (`#/coordinator/applications`)](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html#/coordinator/applications), [ติดตามการพิจารณา (`#/coordinator/tracking`)](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html#/coordinator/tracking), [กำหนดการ (`#/coordinator/schedule`)](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html#/coordinator/schedule) | **AWS Cognito** (บัญชีที่ได้รับมอบหมายใน `selection_cohorts`) | สร้างรอบรับสมัครใหม่จากรอบต้นแบบ, เปิด/ปิดหรือตั้งเวลาเปิดรับสมัคร, ตั้งช่วงพิจารณา, ตรวจเอกสาร/รับรองเกณฑ์วิชาการ, ส่งกลับแก้ไขหรือส่งต่อกรรมการ, ดูผลมติ, ประกาศผลพร้อมกำหนดช่วงยืนยันสิทธิ์, ติดตามการตอบรับ | เห็นและจัดการได้เฉพาะรอบ/หลักสูตรที่ได้รับมอบหมายทั้งรอบ; แก้ไขมติของกรรมการไม่ได้; รอบเดิมที่กรรมการปิดมติแล้วจะล็อกการส่งต่อตามกฎเดิม |
| **Committee** | [การคัดเลือก (`#/committee/applications`)](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html#/committee/applications) | **AWS Cognito** (กรรมการ 3 คนต่อชุดใน `selection_cohorts`) | ดูรายชื่อที่ Coordinator ส่งต่อพร้อมเรียงลำดับคะแนน, ดูเอกสารใบสมัคร, เสนอ/เห็นชอบจำนวนรับ, ยืนยันรายชื่อผู้ผ่านการคัดเลือก | ต้องมีกรรมการ `ACTIVE` ครบ 3 คน; ไม่สามารถประกาศผลต่อนักศึกษาได้เอง (แยกหน้าที่ให้ Coordinator ประกาศหลังปิดมติ) |

---

## 2. สรุปผล End-to-End (Phase 1 ครบวงจร)

อ้างอิงรอบทดสอบบน AWS **CO-ED 2569/1 · ทดสอบครบกระบวนการ 2 ธ.ค. 2569** ([หลักฐาน TC1/TC2](v4-phase1-acceptance.md), [#144](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/144), [#145](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/145), [PR #186](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/186)) ร่วมกับการปรับปรุงสร้างรอบใหม่ ([PR #191](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/191)) และซิงค์กำหนดการ/ประวัติ ([PR #193](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/193)):

| ขั้นตอน End-to-End | ผลที่สังเกตบน AWS | ผลที่ยืนยันใน CI / ฐานทดสอบในเครื่อง | ข้อจำกัด / ส่วนที่ยังไม่มีภาพ AWS |
| --- | --- | --- | --- |
| **0. สร้างรอบใหม่และเปิดรับสมัคร** | หน้า `#/coordinator/schedule` แสดงปุ่ม `+ เพิ่มรอบรับสมัครใหม่`, Modal สร้างรอบ, แผงเปิด/ปิดรับ, และ Apply SQL `025`–`027` พร้อม `SAVEPOINT` dry-run ผ่านบน RDS | CI (`V4 verification`) + Coordinator Jest (69/69) ยืนยันสร้างรอบ, คัดลอกสิทธิ์/เกณฑ์, ซิงค์กำหนดการ และรูปแบบประวัติ | ยังไม่ได้สร้างรอบทดสอบถาวรค้างไว้บน RDS production เพื่อไม่ให้ปนข้อมูลจริง |
| **1. ส่งใบสมัคร (Student → Coordinator)** | ใบรับส่งแสดงเวลาส่งเข้าคิว **00:28** และขึ้นในคิว Coordinator ครบ 3 รายการ พร้อมเอกสาร S3 | ตรวจ snapshot, checksum, delivery receipt, audit events, และไฟล์แนบจำลองครบ | ภาพชุดส่งมอบเริ่มจากใบรับส่งแล้ว ยังขาดภาพขั้นตอนบันทึกร่างไม่ครบและเปลี่ยนเกณฑ์บน AWS |
| **2. ตรวจรับรอง ส่งกลับแก้ไข และส่งต่อ** | Coordinator ตรวจและส่งต่อใบสมัครทั้ง 3 รายการให้ Committee เสร็จภายใน **00:41** | ตรวจส่งกลับแก้ไขภายในช่วงพิจารณา, เก็บฉบับเดิม, ยื่นใหม่เพิ่ม version และปฏิเสธคำสั่งจาก version เก่า | ยังขาดภาพเหตุผลส่งกลับและฉบับก่อน/หลังยื่นใหม่บน AWS |
| **3. คณะกรรมการพิจารณาและยืนยันมติ** | Committee เห็นผู้สมัคร 3 คน เสนอจำนวนรับ 6 เห็นชอบครบ และยืนยันผลผ่าน 3 คนเวลา **00:59** | ตรวจ Ranking, ตัวกรอง, กรณีคะแนนเสมอที่จุดตัด และการคำนวณผลจากมติจริง | รอบทดสอบมีผู้สมัคร 3 คน น้อยกว่าจำนวนรับ 6 จึงไม่มีกรณีคะแนนเสมอที่จุดตัดและไม่มีผู้ไม่ผ่านบน AWS |
| **4. ประกาศผลและตั้งช่วงยืนยันสิทธิ์** | Coordinator เห็นผลที่ยืนยันและประกาศผลหลังปิดรับ; Student เห็นผลที่ประกาศบนหน้า `#/student/application` | ตรวจทั้ง `SELECTED` และ `NOT_SELECTED`, ตรวจการย้อนรายการเมื่อยังไม่มีมติพร้อมประกาศ | รอบ AWS มีผู้ไม่ผ่าน 0 คน จึงตรวจกรณี `NOT_SELECTED` ในฐานทดสอบและ API tests |
| **5. ยืนยันสิทธิ์ สละสิทธิ์ และหมดเขต** | ผู้ได้รับคัดเลือก 3 บัญชีทดสอบครบทั้ง 3 สถานะ (`CONFIRMED`, `WAIVED`, `AUTO_WAIVED`) โดยกำหนดหมดเขต **01:47** และพบสถานะหมดเขตเวลา **01:49** | ตรวจช่วงเวลาตรง cutoff, คำสั่งพร้อมกัน, `AUTO_WAIVED` บันทึกเหตุการณ์เดียว และการแจ้งเตือนหมดเขต | ยังขาดภาพตารางประวัติการตอบรับฝั่ง Coordinator และการแจ้งเตือนจริงบน AWS |

---

## 3. สรุป Access Control และ Failure Handling (กำกับสภาพแวดล้อมที่ตรวจ)

| หมวด | พฤติกรรมที่บังคับใช้ | สภาพแวดล้อมที่ตรวจยืนยัน | หลักฐาน / ชุดทดสอบ |
| --- | --- | --- | --- |
| **Unauthenticated / Forged Role** | Endpoint ภายในทุกเส้นทางปฏิเสธคำขอที่ไม่มี token (`401`) และไม่เชื่อ role จาก header/browser; ใช้ตัวตนที่ resolve จากฐานข้อมูลเท่านั้น | **AWS** (HTTP smoke `401`), **CI**, **Local Jest** | `tests/v3-t02-authn-authz-boundaries.test.js` (126/126), `tests/coordinator-api.test.js`, Live HTTP check 3 ธ.ค. 2569 |
| **Cross-Role & Cross-Scope Denial** | Student ดู/แก้ใบสมัครคนอื่นไม่ได้; Coordinator เข้าได้เฉพาะรอบ/หลักสูตรที่ได้รับมอบหมาย; Committee แก้ไขใบสมัครหรือประกาศผลไม่ได้ | **CI**, **Local PostgreSQL**, **Local Jest** | `tests/authorization.test.js`, `tests/coordinator-workspace-db.test.mjs`, `tests/tu-student-coordinator-delivery.test.mjs` |
| **TU vs Cognito Split-Auth & Least Privilege** | `coed_tu_login` อ่านได้อย่างเดียว; `coed_app` ไม่มีสิทธิ์ `INSERT`/`DELETE` กว้างบนตารางหลักและเรียกสร้างรอบได้เฉพาะผ่าน `SECURITY DEFINER` ที่ตั้ง `search_path = pg_catalog, public, pg_temp` | **AWS** (RDS `027` proconfig + `coed_app` privilege check), **CI**, **Local PostgreSQL** | `tests/tu-split-auth-db.test.mjs`, `tests/runtime-grants.test.js`, บันทึก Apply `027` |
| **Idempotency (`operation_id`)** | ส่งคำสั่งซ้ำด้วย `operation_id` และ payload เดิมคืนผลเดิม (`idempotent_replay: true`) ไม่สร้างข้อมูลซ้ำ; หากใช้ `operation_id` เดิมกับ payload อื่นคืน `409 IDEMPOTENCY_KEY_REUSED` | **CI**, **Local PostgreSQL**, **Local Jest/UI** | `tests/application.test.mjs`, `tests/coordinator-workspace-db.test.mjs`, `tests/coordinator-ui.test.js`, `tests/intake-controls-ui.test.js` |
| **Optimistic Locking / Stale Version** | บันทึกใบสมัคร กำหนดการ หรือสถานะรับสมัครด้วย `expected_version` เก่าถูกปฏิเสธด้วย `409 STALE_RECORD_CONFLICT` โดย UI คงค่าที่ผู้ใช้กรอกไว้ให้ตรวจสอบ/โหลดใหม่ | **CI**, **Local PostgreSQL**, **Local Jest/UI** | `tests/application.test.mjs`, `tests/intake-controls.test.mjs`, `tests/coordinator-ui.test.js` |
| **Transaction Rollback on Failure** | หากเขียน delivery receipt, audit event หรือบันทึกผลประกาศล้มเหลวกลาง transaction ระบบ `ROLLBACK` ทั้งหมดไม่ทิ้งสถานะค้างครึ่งเดียว | **CI**, **Local PostgreSQL** | `tests/tu-student-coordinator-delivery.test.mjs` (fault injection หลัง receipt), `tests/phase1-schedule-workflow.test.mjs`, `tests/student-intake-db.test.mjs` |
| **Fail-Closed Schema & Maintenance Gates** | หากฐานยังไม่มี `phase1_intake_controls` และขอสร้างรอบโหมด `CLOSED`/`MANUAL_OPEN` ระบบปฏิเสธ `503 INTAKE_CONTROL_UPGRADE_REQUIRED`; หาก `COED_API_MAINTENANCE` ไม่ใช่ `off` คำสั่งสร้างรอบถูกปิด | **CI**, **Local Jest** | `tests/coordinator-api.test.js`, `tests/intake-controls.test.mjs`, `src/maintenance.js` |
| **Public Directory Privacy Boundary** | หน้าและ API สาธารณะแสดงเฉพาะรายชื่อ/จังหวัด/โลโก้บริษัท ไม่มีตำแหน่งงานหรือข้อมูลส่วนตัวผู้สมัคร | **AWS** (HTTP smoke `200`), **CI**, **Local Jest** | `tests/directory-api.test.js`, `tests/v3-t02-authn-authz-boundaries.test.js` |

---

## 4. วิธีทดลองสำหรับผู้ตรวจ (Evaluator Walkthrough)

> [!IMPORTANT]
> **การจัดการข้อมูลเข้าใช้งาน:** บัญชีทดสอบและรหัสผ่าน (Cognito Coordinator/Committee และช่องทาง TU Student) ส่งมอบแยกผ่านช่องทางส่วนตัวของรายวิชา/ทีม **ไม่ได้เก็บไว้ใน GitHub, Commit, PR, หรือ Logs**

### 4.1 ทดลองบน AWS โดยไม่ต้องใช้บัญชี (ทำได้ทันที)
1. เปิด [หน้าแรก](https://main.d1bpmj87vmjb96.amplifyapp.com/) และ [รายชื่อสถานประกอบการ](https://main.d1bpmj87vmjb96.amplifyapp.com/company-directory.html) — ทดลองค้นหาและกรองบริษัท
2. ตรวจสิทธิ์ปฏิเสธคำขอที่ยังไม่ล็อกอิน:
   ```bash
   curl -i "https://yhfevhqtoa.execute-api.ap-southeast-2.amazonaws.com/api/v4/coordinator/options"
   ```
   คาดหวัง: `HTTP 401 UNAUTHORIZED`

### 4.2 ทดลองตามบทบาทบน AWS (`https://main.d1bpmj87vmjb96.amplifyapp.com/app.html`)
1. **Coordinator (Cognito):**
   - เข้าสู่ระบบที่ `app.html` ด้วยบัญชี Coordinator ที่ได้รับมอบหมาย
   - ไปที่ **`กำหนดการและช่วงเวลายืนยันสิทธิ์`** (`#/coordinator/schedule`): ตรวจรอบที่มีอยู่, แผงเปิด/ปิดรับสมัคร, ประวัติเปิด/ปิดรับสมัคร, `ภาพรวมกำหนดการ` และปุ่ม **`+ เพิ่มรอบรับสมัครใหม่`** (หากต้องการทดลองสร้างรอบใหม่ ให้ใช้รอบทดสอบที่ตกลงกับทีมและปิดรับหลังทดสอบเสร็จ)
   - ไปที่ **`ตรวจใบสมัคร`** (`#/coordinator/applications`): เปิดดูใบสมัครที่ส่งเข้ามา เอกสารแนบ ผลการรับรองเกณฑ์วิชาการ และประวัติการดำเนินการ
   - ไปที่ **`ติดตามการพิจารณา`** (`#/coordinator/tracking`): ตรวจ Dashboard ผลมติจากคณะกรรมการ และสถานะการประกาศผล/การตอบรับ
2. **Committee (Cognito):**
   - เข้าสู่ระบบด้วยบัญชี Committee ที่ได้รับมอบหมาย → ไปที่ **`การคัดเลือก`** (`#/committee/applications`)
   - ตรวจลำดับผู้สมัคร ตัวกรอง เอกสารประกอบ ข้อเสนอจำนวนรับ และสถานะการยืนยันมติ (อ่านสถานะรอบที่ปิดมติแล้ว หรือทดลองลงมติในรอบทดสอบที่เปิดใหม่)
3. **Student (TU Login):**
   - เข้าสู่ระบบผ่าน TU ที่ `app.html` → ไปที่ **`สมัครเข้าแผนสหกิจ`** (`#/student/application`)
   - ตรวจรายการรอบที่เปิดรับ, กรอกฉบับร่าง, ตรวจเกณฑ์, แนบเอกสาร 4 ไฟล์, ยืนยันส่งและตรวจใบรับส่ง หรือตรวจสถานะผลประกาศและการตอบรับ (`CONFIRMED` / `WAIVED` / `AUTO_WAIVED`) ในรอบที่ประกาศผลแล้ว

### 4.3 ทดลองหน้าจอและชุดทดสอบในเครื่อง (ไม่ต้องใช้บัญชี AWS)
ใช้ Node.js 22 และรันคำสั่งจาก root ของ repository:
```bash
npm ci
# 1) เปิด UI Preview แบบข้อมูลจำลองในหน่วยความจำ (ไม่แตะ RDS/S3)
npm run dev:ui

# 2) รันชุดตรวจโค้ด, migration checksums, เอกสาร และ unit/UI/API tests
npm run lint
npm run verify:migrations
npm run test:docs
npm run test:v3-t02
npm run test:ui-preview
```
*(หากต้องการรัน PostgreSQL integration tests ในเครื่อง ให้เปิด Docker Compose ด้วย `npm run dev:db` และตั้งตัวแปรฐานทดสอบชั่วคราวตาม [คู่มือ Team Dev/Test](../operations/team-dev-test.md) และ [คู่มือการตรวจ intake](../operations/student-intake-verification.md))*

### 4.4 สรุปขอบเขตความพร้อมสำหรับผู้ตรวจในรุ่นที่ส่ง

| หัวข้อ | สถานะในรุ่นที่ส่ง | หมายเหตุ |
| --- | --- | --- |
| หน้าสาธารณะและค้นหาสถานประกอบการ | **ทำได้จริงบน AWS** | เปิดใช้งานได้ทันทีไม่ต้องล็อกอิน |
| เส้นทางหลัก Phase 1 (Student ส่งใบสมัคร → Coordinator ตรวจ/ส่งต่อ → Committee ลงมติ → ประกาศผล → ยืนยัน/สละสิทธิ์/หมดเขต) | **ทำได้จริงบน AWS** | มีหลักฐานรอบทดสอบ 2–3 ธ.ค. 2569 ครบทั้ง 3 บทบาท |
| Coordinator สร้างรอบใหม่และควบคุมเปิด/ปิดรับจากหน้าเว็บ | **ทำได้จริงบน AWS** | Deploy แล้วใน Lambda v19, Amplify job 43, RDS `027` |
| กรณีพิเศษ (คะแนนเสมอที่จุดตัด, ผู้ไม่ผ่าน `NOT_SELECTED`, ส่งกลับแก้ไขหลายรอบ, ประวัติการตอบรับ/แจ้งเตือนบนหน้า Coordinator) | **ทำได้บางส่วน (ยืนยันแล้วใน CI/Local; ยังไม่มีภาพครบทุกกรณีบน AWS)** | โค้ดและ test ครอบคลุมครบ แต่รอบทดสอบ AWS มีผู้สมัคร 3 คนผ่านทั้งหมด |
| Analytics หลายรอบ (FR9) และ Export รายงานบนเว็บ (FR10) | **นอกขอบเขต Phase 1 รุ่นที่ส่ง** | ปัจจุบันมี Dashboard สรุปผลรายรอบ; เสนอแยกเป็นระยะถัดไป |
