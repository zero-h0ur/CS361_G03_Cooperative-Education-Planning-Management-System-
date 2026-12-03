# CO-ED G03 — Final V7 Evidence Index

ดัชนีนี้รวบรวมลิงก์โค้ด คู่มือ และผลตรวจที่อ้างใน Final V7 สำหรับงาน [รวบรวมชุดส่ง #198](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/198)

## สถาปัตยกรรมและการตัดสินใจ

### E01 — แผนภาพสถาปัตยกรรม V7

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| แผนภาพสถาปัตยกรรม V7 ขนาดเต็มที่ใช้ในรายงาน และไฟล์ที่แก้ไขได้ | [PNG](../architecture/G03-V7-architecture.png) · [SVG](../architecture/G03-V7-architecture.svg) · [draw.io](../architecture/G03-V7-architecture.drawio) |
| คำอธิบายองค์ประกอบ เครือข่าย และขอบเขตสิทธิ์ของ V4 ซึ่ง V7 ใช้โครงเดียวกัน | [G03-V4-architecture.md](../architecture/G03-V4-architecture.md) · [การยืนยันตัวตน TU และการส่งใบสมัคร](../architecture/tu-student-identity-and-delivery.md) |
| แผนภาพรุ่นก่อนสำหรับเทียบวิวัฒนาการ | [V1](../architecture/G03-V1-architecture.png) · [V2](../architecture/G03-V2-architecture-full.png) · [V3](../architecture/G03-V3-architecture.png) · [V4](../architecture/G03-V4-architecture.png) |

### E02 — การตัดสินใจและขอบเขตสิทธิ์

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ADR ฉบับเต็ม D1 ถึง D13 ของ V4 | [v4-tu-intake-boundaries.md](../decisions/v4-tu-intake-boundaries.md) · [ดัชนีการตัดสินใจ](../decisions/README.md) |
| ความสอดคล้องระหว่าง TU broker, session issuer และ TU bridge กับ source | [main-tu-auth-alignment.md](main-tu-auth-alignment.md) |
| ขอบเขตการยืนยันตัวตนและสิทธิ์ของ V3 | [v3-t02-authn-authz-boundaries.md](v3-t02-authn-authz-boundaries.md) |

## ระบบที่ deploy และผล End-to-End

### E03 — หลักฐานรุ่นที่เผยแพร่

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| รุ่น Lambda, งาน Amplify และ source ที่บันทึกไว้แต่ละรอบ (Deployment Runs) | [current-deployment.md](../operations/current-deployment.md) · [v4-release-handover.md](../operations/v4-release-handover.md) |
| การ deploy TU login และสิทธิ์รอบคัดเลือก | [tu-production-deployment.md](tu-production-deployment.md) · [selection-roles-deployment.md](selection-roles-deployment.md) · [tu-post-commit-release-gate.md](tu-post-commit-release-gate.md) |
| การปล่อยรุ่นหน้าผู้ประสานงานและผลคัดเลือก พร้อมการตรวจก่อนสลับ alias | [coordinator-review-results-release.md](../operations/coordinator-review-results-release.md) |

### E04 — End-to-End Phase 1 บน AWS

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ผลตรวจรับ TC1 และ TC2 ตั้งแต่ส่งใบสมัครจนถึงยืนยัน สละสิทธิ์ และหมดเขต | [v4-phase1-acceptance.md](v4-phase1-acceptance.md) |
| การทำงานร่วมกันของผู้ประสานงานและคณะกรรมการ | [committee-integration-verification.md](../operations/committee-integration-verification.md) |
| สัญญา API ของการเตรียมใบสมัคร การตรวจ และการประกาศผล | [v4-application-preparation.md](../api/v4-application-preparation.md) · [v4-academic-review.md](../api/v4-academic-review.md) · [v4-coordinator-results.md](../api/v4-coordinator-results.md) |

## V5 — Infrastructure & Deployment Automation

หลักฐานสำหรับ [Issue #194](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/194)

### E05 — โค้ดและคู่มือ Automation

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ขอบเขตที่ทำอัตโนมัติ ขั้นตอนที่ผู้ดูแลเตรียมเอง การจัดการ Secrets และวิธีสร้าง PostgreSQL 16 ใหม่ในเครื่อง | [คู่มือ Load Test](../../scripts/loadtest/README.md) |
| สคริปต์สร้างและลบชุดทดสอบ AWS ที่ประกอบด้วย Lambda, HTTP API, CloudWatch Dashboard และ IAM role ทดสอบ | [stack-up.sh](../../scripts/loadtest/stack-up.sh) · [stack-down.sh](../../scripts/loadtest/stack-down.sh) |
| Template ของ AWS SAM ที่ใช้แทน stack-up.sh และ stack-down.sh พร้อมสคริปต์ตรวจก่อน deploy และลบ | [template.yaml](../../scripts/loadtest/sam/template.yaml) · [sam-up.sh](../../scripts/loadtest/sam/sam-up.sh) · [sam-down.sh](../../scripts/loadtest/sam/sam-down.sh) · [คู่มือ SAM](../../scripts/loadtest/sam/README.md) |
| Workflow ตรวจสคริปต์และทดสอบด้วย PostgreSQL 16 แยกตามชุด | [V4 verification workflow](../../.github/workflows/v4-verification.yml) |

### E06 — ผลสร้างชุดทดสอบซ้ำ

| สภาพแวดล้อม | ผลที่ตรวจได้ | ลิงก์ |
| --- | --- | --- |
| ในเครื่อง วันที่ 3 ธ.ค. 2569 ใช้ Node.js 22.23.4 และ PostgreSQL 16.15 จาก source commit `c22afa2` | สร้าง PostgreSQL ใหม่ตาม README สองรอบ ใช้ข้อมูลสังเคราะห์ ผล **12/12 ทั้งสองรอบ, 0 skip** และตรวจว่าลบ container ครบ การทดสอบใช้ Lambda handler ในเครื่องและ Gateway claims จำลอง | [คำสั่งและผล V5](../operations/loadtest-preparation-verification.md#v5-194-local-repeat-verification) · [PR #201](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/201) |
| ชุด AWS แยกสำหรับ Module 10 รอบ พ.ย. 2569 | มีบันทึกการสร้างชุดทดสอบ ผล smoke และผลตรวจหลังลบทรัพยากร หลักฐานชุดนี้มาจากการรันรอบเดิม | [PR #182 สร้างชุดทดสอบและ smoke](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/182) · [ผล Module 10](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) · [ผลตรวจหลังลบ](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-7028092264) |
| AWS ด้วย SAM วันที่ 4 ธ.ค. 2569 สองรอบ ไม่มี RDS ทดสอบ ใช้โค้ด `coed-api:live` รุ่น 21 | สร้าง stack `coed-loadtest` จากคำสั่งเดิมสองรอบ ทรัพยากร 9 รายการ `CREATE_COMPLETE` ทั้งสองรอบ `/api/v3` ไม่มี token ได้ 401 directory ได้ 500 เพราะไม่มีฐานข้อมูล และลบแล้วไม่เหลือทรัพยากรทั้งสองรอบ | [ผลรันและข้อจำกัด](../../scripts/loadtest/sam/README.md#ผลสร้างและลบซ้ำบน-aws-วันที่-4-ธค-2569) · [log รอบ 1](../operations/evidence/v5-sam/run1-up.log) · [log รอบ 2](../operations/evidence/v5-sam/run2-up.log) |

### E07 — ขั้นตอน CI และผลตรวจ

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| Workflow ที่รัน lint, ตรวจลิงก์เอกสาร, build และชุดทดสอบบน PostgreSQL 16 ทุก Pull Request | [v4-verification.yml](../../.github/workflows/v4-verification.yml) · [ประวัติการรันบน GitHub Actions](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/actions/workflows/v4-verification.yml) |
| การ build หน้าเว็บบน Amplify ซึ่งหยุดเมื่อค่าตั้งต้นการยืนยันตัวตนไม่ครบ | [amplify.yml](../../amplify.yml) |
| เครื่องมือเตรียมรุ่นและ migration ที่ตรวจ checksum ก่อนใช้จริง | [prepare-workflow-release.mjs](../../scripts/operations/prepare-workflow-release.mjs) · [reviewed-migrations.mjs](../../scripts/operations/reviewed-migrations.mjs) |

## ความน่าเชื่อถือและการกู้คืน

### E08 — Recovery และการย้อนกลับ

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ความพร้อมด้านการสำรองและกู้คืน ผลซ้อม pg_dump และ pg_restore และสิ่งที่ยังไม่ได้ซ้อมบน AWS | [v4-availability-recovery-readiness.md](../operations/v4-availability-recovery-readiness.md) · [v4-recovery-and-retirement.md](../operations/v4-recovery-and-retirement.md) |
| การเปลี่ยนสถานะพร้อมกัน การตรวจเวอร์ชัน และการย้อนกลับของธุรกรรม | [v3-t03-workflow-transitions-concurrency.md](v3-t03-workflow-transitions-concurrency.md) |

## V6 — Performance & Cost

### E09 — Workload และวิธีทำซ้ำ

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| Environment, workload 40 คำขอต่อวินาที ลำดับรอบ และคำสั่งทำซ้ำ | [issue-195-directory-performance.md](../operations/issue-195-directory-performance.md) |
| สคริปต์วัดผลและข้อมูลสังเคราะห์ | [directory-benchmark.mjs](../../scripts/loadtest/directory-benchmark.mjs) · [directory-benchmark-fixture.sql](../../scripts/loadtest/directory-benchmark-fixture.sql) |
| ผลรอบนำร่อง (Baseline) | [pilot.json](../operations/evidence/issue-195/pilot.json) |
| ผลทดสอบโหลดบน AWS ใน Module 10 พร้อมภาพ CloudWatch Dashboard | [Issue #181](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) |

### E10 — ผล Before–After และข้อแลกเปลี่ยน

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ตาราง Before–After แผนรัน SQL และขอบเขตการนำผลไปใช้ | [issue-195-directory-performance.md](../operations/issue-195-directory-performance.md) · [Issue #195](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/195) |
| ผลดิบรายรอบ | [before-after.json](../operations/evidence/issue-195/before-after.json) |

### E11 — ต้นทุนและความคุ้มค่าของการปรับ Public Directory

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ผล Before–After จาก #195 และวิธีคำนวณผลลด CPU ประมาณ 2.52 CPU-seconds ต่อ 1,000 คำขอสำเร็จบนชุดทดสอบในเครื่อง | [รายงานต้นทุน V6-02](../operations/issue-196-directory-cost.md#ผลวัดทรัพยากร-beforeafter) · [ผลดิบ #195](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/blob/7f568dcc430a723da02e4fb84b37d4d4d144d0ae/docs/operations/evidence/issue-195/before-after.json) |
| ยอดบัญชีโครงการ พ.ย. 2569 ก่อนเครดิต **33.15 USD** หลังเครดิต **0.00 USD** วิธีตรวจยอด และข้อจำกัดของข้อมูลรายทรัพยากร | [บันทึกยอด AWS](../operations/issue-196-directory-cost.md#ค่า-aws-ที่บันทึกไว้) |
| การตีความต้นทุน RDS, Lambda และ API Gateway พร้อมข้อแลกเปลี่ยนด้าน latency | [ผลต่อค่าบริการและข้อแลกเปลี่ยน](../operations/issue-196-directory-cost.md#ผลต่อค่าบริการและข้อแลกเปลี่ยน) · [Issue #196](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/196) |

## ผู้ใช้จริงและความปลอดภัย

### E12 — ผลตอบรับจากผู้ใช้และการแก้ไข

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ผลทดสอบกับผู้ใช้จริง V4 และผลทดสอบโดยเพื่อนร่วมชั้น V2 ที่ตัดข้อมูลส่วนบุคคลแล้ว (Feedback Records) | [v4-real-user-testing.md](v4-real-user-testing.md) |
| Pull Request ที่แก้ตามผลตอบรับ | [#168](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/168) · [#171](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/171) · [#173](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/173) · [#174](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/174) · [#175](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/175) · [#176](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/176) |

### E13 — Access Control และผลตรวจความปลอดภัย

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ผลตรวจความปลอดภัยบนระบบที่ deploy แล้ว งาน #83 และการตรวจ log หลังทดสอบ | [v3-deployed-security-smoke.md](../operations/v3-deployed-security-smoke.md) · [scan-smoke83-logs.py](../../scripts/operations/scan-smoke83-logs.py) |
| ขอบเขตการยืนยันตัวตนและสิทธิ์ที่ชุดทดสอบ test:authz และ test:v3-t02 ตรวจ | [v3-t02-authn-authz-boundaries.md](v3-t02-authn-authz-boundaries.md) |

### E14 — ระบบที่ใช้งานได้

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| เว็บไซต์ระบบบน AWS Amplify | [เปิดเว็บไซต์ CO-ED](https://main.d1bpmj87vmjb96.amplifyapp.com/) |
| วิธีเข้าระบบตามบทบาทและข้อจำกัดของบัญชีทดสอบ | [คู่มือตรวจรับระบบรวม](v7-system-acceptance-and-evaluator-guide.md) |

## V7 — Integrated Working System

### E15 — ตรวจรับระบบรวมและวิธีทดลองสำหรับผู้ตรวจ

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| รุ่นที่ทีมตรวจ ผล End-to-End ของ Phase 1, Access Control และ Failure Handling แยกตามสภาพแวดล้อม | [คู่มือตรวจรับระบบรวม #197](v7-system-acceptance-and-evaluator-guide.md) · [ผลตรวจ TC1/TC2](v4-phase1-acceptance.md) |
| วิธีเข้าระบบตามบทบาทและทดลองด้วยข้อมูลจำลองในเครื่อง | [วิธีทดลองสำหรับผู้ตรวจ](v7-system-acceptance-and-evaluator-guide.md#4-วิธีทดลองสำหรับผู้ตรวจ-evaluator-walkthrough) |

## กระบวนการทำงานของทีม

### E16 — กระบวนการทำงานของทีม

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ขั้นตอน Issue, branch, Pull Request, CI และการรีวิว | [CONTRIBUTING.md](../../CONTRIBUTING.md) |
| Milestone ของแต่ละรุ่น (Issues) | [Milestones](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/milestones?state=all) |
| Pull Request ที่ merge แล้วของสมาชิกทุกคน | [Merged Pull Requests](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pulls?q=is%3Apr+is%3Amerged) |
| งานรวบรวมชุดส่ง Final V7 | [Issue #198](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/198) |
