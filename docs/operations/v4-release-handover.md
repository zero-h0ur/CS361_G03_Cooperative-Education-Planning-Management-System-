# V4 release verification and handover

คู่มือสำหรับ [Issue #147](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/147) ปรับจาก [PR #185](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/185) ใช้คู่กับ [หลักฐาน TC1/TC2](../evidence/v4-phase1-acceptance.md) และ [คู่มือกู้คืน #146](v4-availability-recovery-readiness.md)

## รุ่นที่ส่งมอบและสัญญาของ Phase 1

| รายการ | สถานะและหลักฐาน |
| --- | --- |
| Source ที่เผยแพร่ | [PR #186](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/186), merge commit `403e1418f648ad9d96ae12915ef127dd2a77c998` |
| AWS | Lambda `coed-api:live` **17** และ Amplify job **39** (`SUCCEED`) ยืนยันจาก AWS วันที่ 3 ธ.ค. 2569 โดยอ่านค่าเท่านั้น [บันทึก Deploy](current-deployment.md) ระบุ hash ของ backend ZIP, สถานะ TU broker/issuer **5/4** และ observed upgrade **025** ที่อ่านยืนยันวันที่ 2 ธ.ค. หลังส่งมอบมีการ deploy เพิ่มจนระบบจริงเป็น Lambda **21** และ Amplify job **45** ดู[ผลอ่านวันที่ 4 ธ.ค.](current-deployment.md#readback--2026-12-04-current-state-after-pr-207) |
| สถาปัตยกรรมและ configuration | [V4 architecture](../architecture/G03-V4-architecture.md), [public config](../../config/v4-public.json), [ส่วนต่างของ migration lineage](../architecture/G03-V4-architecture.md#database-lineages) และ [observed migration 025](../../src/db/upgrades/025_phase1_result_publication.sql) |
| การยืนยันตัวตน | นักศึกษาเข้าผ่าน TU และเจ้าหน้าที่ที่ได้รับมอบหมายเข้าผ่าน Cognito ผล TU ใช้ตรวจตัวตน ส่วนหลักสูตรและผลการเรียนที่ผู้สมัครกรอกยังต้องตรวจหลักฐาน [ขอบเขตการตรวจ TU](student-intake-verification.md) |
| สถานะใบสมัครและผล | ใบสมัครที่ส่งมี snapshot และใบรับส่งเข้าคิว Coordinator ตรวจแล้วส่งให้ Committee กรรมการยืนยันรายชื่อก่อน Coordinator ประกาศและกำหนดช่วงยืนยันสิทธิ์ ผลประกาศและประวัติผูกกับใบสมัครฉบับที่ส่ง [สัญญา Phase 1](../api/v4-coordinator-results.md) |

รอบเดิมที่ Committee ปิดมติเมื่อ 9 พ.ย. ยังใช้กติกาล็อกเดิม ส่วนรอบทดสอบชื่อ **CO-ED 2569/1 · ทดสอบครบกระบวนการ 2 ธ.ค. 2569** เป็นรอบแยกที่ใช้ตรวจการส่งใบสมัคร ส่งต่อ ลงมติ ประกาศผล และการตอบรับจากหน้า Student ดู [การตรวจรอบใหม่](new-phase1-test-round-preparation.md#authenticated-browser-acceptance-on-2026-12-03) และ [diagnostic รอบเดิม](coordinator-finalized-round-diagnostic.md)

## วิธีเข้าตรวจงาน

1. เปิด [หน้าสาธารณะ](https://main.d1bpmj87vmjb96.amplifyapp.com/) หรือ [รายชื่อสถานประกอบการ](https://main.d1bpmj87vmjb96.amplifyapp.com/company-directory.html) เพื่อตรวจข้อมูลสาธารณะ
2. เปิด [App Workspace](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html) แล้วใช้บัญชีที่ได้รับมอบหมายสำหรับ role และรอบของตน รอบทดสอบที่ประกาศผลแล้วใช้เปิดตรวจสถานะที่มีอยู่ สำหรับการเปลี่ยนสถานะหรือทดสอบซ้ำให้ใช้รอบที่เจ้าของอนุมัติและกำหนดขอบเขตไว้
3. ใช้ Node 22 แล้วรัน `npm ci` และ `npm run dev:ui` ตาม [คู่มือ UI Preview](../frontend/local-ui-preview.md) เพื่อทดลองหน้าจอโดยใช้ข้อมูลจำลองในหน่วยความจำ หากต้องตรวจสัญญา API หรือข้อมูลหลังทำรายการให้ใช้ [ฐาน PostgreSQL ชั่วคราว](team-dev-test.md#2-เตรียม-postgresql-และข้อมูลจำลอง) ตามตัวแปรของแต่ละ suite ใน [คู่มือการตรวจ intake](student-intake-verification.md)

ดู [TC1/TC2](../evidence/v4-phase1-acceptance.md) สำหรับขั้นตอน ผลที่สังเกตจริงบน AWS ผลทดสอบในเครื่อง และวิธีทำซ้ำ รายการหลักฐาน #144/#145 รองรับหน้าจอที่มีอยู่แล้วในรุ่นนี้ รวมถึงการประกาศผล การยืนยันและสละสิทธิ์ และประวัติในรายละเอียดใบสมัครฝั่ง Coordinator

## รายการส่งต่อและผู้รับผิดชอบ

| รายการ | สถานะ | ผู้รับผิดชอบ / วิธีตรวจรับ |
| --- | --- | --- |
| เส้นทางหลัก TC1/TC2 | มีผลบน AWS สำหรับนักศึกษา 3 รายการ การส่งต่อ มติ ประกาศผล และสถานะยืนยัน สละ และหมดเขต | ภูริณัฐรวบรวมหลักฐานใน [บันทึก TC1/TC2](../evidence/v4-phase1-acceptance.md) |
| กรณีตรวจเพิ่มบน AWS | ขาดหลักฐานรายขั้นสำหรับร่างและเกณฑ์ ส่งกลับ/ยื่นใหม่ คัดกรองกับคะแนนเสมอ ผู้ไม่ผ่าน ประวัติการตอบรับใน Coordinator และการแจ้งเตือน ผลในเครื่องของแต่ละกรณีระบุในบันทึก TC1/TC2 | ภูริณัฐประสานบัญชีทดสอบกับ Coordinator และ Committee ของรอบที่ได้รับอนุมัติ เก็บเฉพาะเวลา บทบาท ขั้นตอน ผลจริง และภาพที่ตัดข้อมูลส่วนตัว |
| กำหนดการและประวัติ (#144/#145) | ปิดแล้วพร้อมหลักฐาน Phase 1 การติดตามประวัติข้ามรอบหรืองานเพิ่มเติมให้แยกออกจากขอบเขตนี้ | ดูผลใน [#144](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/144) และ [#145](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/145) |
| Analytics หลายรอบ (FR9) และ Export บนเว็บ (FR10) | นอกการตรวจรับ Phase 1 นี้ ระบบมี dashboard ผลต่อรอบ | ทีมเจ้าของผลิตภัณฑ์กำหนดขอบเขตและผู้รับงานสำหรับระยะถัดไป |
| ต้นทุนและการกู้คืน AWS (#146) | มีผลอ่าน backup และยอดรวมหลังเครดิต มีการซ้อม restore ในเครื่อง ยอดแยกตามงานและผล restore AWS ระบุเป็นข้อจำกัด | ดูผู้รับผิดชอบใน [คู่มือ #146](v4-availability-recovery-readiness.md) |

หากเจอ Bug ให้บันทึกใน Issue ของส่วนงานที่เกี่ยวข้องพร้อมรุ่นที่ Deploy ผลที่คาดและผลจริง และชื่อผู้รับผิดชอบตรวจต่อ ใช้ [Issue #147](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/147) ตรวจสถานะการรับมอบและขอบเขตหลักฐานที่ทีมยอมรับ
