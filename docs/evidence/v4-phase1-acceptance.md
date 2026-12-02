# V4 Phase 1 acceptance — TC1 and TC2

วันที่ 3 ธ.ค. 2569 ตามเวลาไทย สำหรับ [Issue #147](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/147) และ [คู่มือส่งมอบ](../operations/v4-release-handover.md) ใช้ TC1 สำหรับใบสมัครจนถึงส่งต่อ และ TC2 สำหรับการพิจารณา ประกาศ และตอบรับสิทธิ์

| สภาพแวดล้อม | รุ่นและชุดข้อมูล |
| --- | --- |
| AWS พร้อมบัญชีของทีม | รอบ **CO-ED 2569/1 · ทดสอบครบกระบวนการ 2 ธ.ค. 2569**, Lambda **17**, Amplify job **39**, observed upgrade **025** มีใบสมัครที่ส่งต่อ 3 รายการและไม่มีผู้ไม่ผ่าน หน้าจอที่ทีมเก็บแสดง Student, Coordinator และ Committee ตัวเลขนี้นับรายการและบทบาทตามภาพ |
| ทดสอบซ้ำในเครื่อง | `403e1418f648ad9d96ae12915ef127dd2a77c998` ตรงกับ source ของ release, Node.js **22.23.4**, `npm ci --offline`, PostgreSQL **16** ชั่วคราวบน loopback ใช้ fixture และไฟล์จำลอง DOM และ API บางชุดใช้ตัวจำลองตามขอบเขตของชุดทดสอบ |
| TU API และ Cognito | หลักฐาน AWS มาจากหน้าจอที่เข้าใช้งานด้วยบัญชีของทีม การตรวจครั้งนี้ใช้หลักฐานเดิมสำหรับการเข้าใช้งานและตรวจ adapter/claims ในเครื่อง ผลเฉพาะการแลกข้อมูลกับ TU API และกรณีระบบยืนยันตัวตนขัดข้องให้ดู [บันทึก TU และข้อจำกัด](../operations/student-intake-verification.md) |

## TC1 — ส่งใบสมัครและรับเรื่อง

| สิ่งที่ตรวจ | ผลที่สังเกตบน AWS | ผลทดสอบในเครื่อง |
| --- | --- | --- |
| เปิดรับ ตั้งช่วงพิจารณา สร้างและบันทึกร่าง ตรวจเกณฑ์และเอกสาร | มีภาพกำหนดช่วงพิจารณาและสถานะปิดรับก่อนประกาศ ภาพชุดส่งมอบเริ่มที่หลักฐานการส่งแล้ว | ตรวจร่างข้อมูลไม่ครบ สิทธิ์ข้ามรอบ การปิดรับและบันทึกหลักฐาน กรณีข้อมูลการศึกษา `UNKNOWN` และเกณฑ์ที่เปลี่ยนก่อนส่ง |
| ส่งใบสมัครและเข้าคิว Coordinator | ใบรับส่งแสดงเวลาส่งเข้าคิว **00:28** และ Coordinator แสดงใบสมัคร 3 รายการส่งต่อแล้วภายใน **00:41** | ตรวจ snapshot, receipt, audit, คำสั่งซ้ำ, สิทธิ์ของ Coordinator และไฟล์จำลองถูกส่งและดาวน์โหลดตรงกัน |
| ส่งกลับแก้ไข ยื่นใหม่ รับเรื่อง และส่งต่อ | ภาพยืนยันผลปลายทางว่าส่งต่อครบ ขาดภาพเหตุผลส่งกลับและฉบับก่อน/หลังยื่นใหม่ | ส่งกลับแล้วแก้ได้ภายในช่วงพิจารณา ฉบับเดิมคงอยู่ ยื่นใหม่เพิ่ม version คำสั่งจากข้อมูลเก่าถูกปฏิเสธ และส่งต่อเฉพาะใบสมัครที่พร้อม |

## TC2 — คัดเลือก ประกาศ และตอบรับ

| สิ่งที่ตรวจ | ผลที่สังเกตบน AWS | ผลทดสอบในเครื่อง |
| --- | --- | --- |
| Ranking/ตัวกรอง จำนวนรับ คะแนนเสมอ และมติ | Committee เห็นผู้สมัคร 3 คน เสนอจำนวนรับ 6 กรรมการที่เหลือเห็นชอบ และยืนยันผลผ่าน 3 คนเวลา **00:59** คะแนนในภาพเท่ากันทั้งหมดและจำนวนรับมากกว่าจำนวนผู้สมัคร จึงไม่มีกรณีคะแนนเสมอที่จุดตัดให้ตรวจจากรอบนี้ | UI ตรวจลำดับและตัวกรอง การเปลี่ยนตัวกรองไม่เปลี่ยนชุดผู้สมัครที่มีสิทธิ์ และแสดงผู้มีคะแนนเสมอตรงจุดตัด ตรวจชุดผลที่ Coordinator ได้จากมติจริงใน fixture |
| ประกาศผลและการแสดงผลสำหรับผู้ไม่ผ่าน | Coordinator เห็นผลที่กรรมการยืนยัน และ Student เห็นผลที่ประกาศหลังปิดรับ รอบนี้มีผู้ไม่ผ่าน 0 คน | ตรวจทั้ง `SELECTED` และ `NOT_SELECTED` ผ่าน API และตรวจการย้อนรายการเมื่อยังไม่มีผลมติที่ใช้ได้ |
| ยืนยัน สละ หรือปล่อยให้หมดเขต | ผู้ได้รับคัดเลือกเห็นทั้ง 3 สถานะ อย่างละหนึ่งบัญชี กำหนดหมดเขต **01:47** และจับภาพสถานะหมดเขตได้ **01:49** | ตรวจช่วงเปิดและเวลาตรง cutoff การทำรายการพร้อมกัน และ `AUTO_WAIVED` ที่บันทึกเหตุการณ์เดียว |
| ตารางติดตาม ประวัติ และการแจ้งเตือน | ภาพ Coordinator ยืนยันรายการและจำนวนจากมติก่อนประกาศ ภาพหลังประกาศแสดงสถานะฝั่งนักศึกษา | ตรวจ history ของฉบับที่ส่ง ผู้ส่งกลับ ผู้ส่งต่อ ผู้ยืนยันมติ ผู้ประกาศ และเหตุการณ์ตอบรับ ตรวจการแจ้งเตือนหมดเขตหนึ่งรายการ ยังขาดภาพประวัติการตอบรับจากหน้า Coordinator และผลการแจ้งเตือนจริงบน AWS |

ภาพตัดข้อมูลส่วนตัวและไฟล์สรุปของรอบทดสอบอยู่ใน [หลักฐานกำหนดเวลา #144](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/144#issuecomment-7356357078), [หลักฐานผลนักศึกษา #145](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/145#issuecomment-7356357194) และ [ไฟล์สรุป #144/#145](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/145#issuecomment-7356533585) ลำดับเวลาและข้อจำกัดอ้างตาม [บันทึกรอบทดสอบ](../operations/new-phase1-test-round-preparation.md#authenticated-browser-acceptance-on-2026-12-03)

## ผลทดสอบซ้ำวันที่ 3 ธ.ค. 2569

| ชุดตรวจ | ผล | กรณีที่ครอบคลุม |
| --- | ---: | --- |
| Node test runner กับ PostgreSQL 16 ชั่วคราว | **63 ผ่าน, 0 ล้มเหลว, 0 ข้าม** | ส่งกลับและยื่นใหม่ เส้นตาย สิทธิ์ข้ามรอบ คำสั่งซ้ำ คำสั่งพร้อมกัน ข้อมูลไม่ครบ สถานะผิด ผลที่ยังประกาศไม่ได้ ประวัติและการย้อนรายการเมื่อเขียนล้มเหลว |
| Jest API, authorization และ UI | **173 ผ่าน, 0 ล้มเหลว, 0 ข้าม** | ตรวจสัญญา API, สิทธิ์, Ranking/ตัวกรอง/คะแนนเสมอ, การคงหรือแสดงสถานะผิดพลาด, การโหลดซ้ำ และการแสดงผลฝั่ง Student/Coordinator |

คำสั่งของทั้งสองชุดบน commit ที่ระบุ ใช้ฐานและตัวแปรที่กำหนดใน [คู่มือทดสอบ](../operations/student-intake-verification.md) ฐาน application และ Coordinator เป็น `coed_v3_test` ส่วน intake ใช้ `coed_intake_test` พร้อม `NODE_ENV=test` และ `INTAKE_DISPOSABLE=true`

```bash
node --test --test-concurrency=1 \
  tests/application.test.mjs tests/coordinator-workspace-db.test.mjs \
  tests/phase1-schedule-evaluator.test.mjs tests/phase1-schedule-workflow.test.mjs \
  tests/review-schedule-db.test.mjs tests/student-intake-db.test.mjs

node scripts/build-frontend-test-modules.mjs
npm exec --offline -- jest --runInBand \
  tests/application-ui.test.js tests/application-api.test.js \
  tests/coordinator-ui.test.js tests/coordinator-api.test.js \
  tests/committee-ui.test.js tests/committee-workspace.test.js \
  tests/authorization.test.js tests/phase1-schedule-api.test.js
```

ผลรอบนี้เพิ่มขอบเขตจากบันทึก 38 รายการของ #144/#145 โดยมีกรณีทดสอบที่ซ้อนกัน ใช้ตัวเลข 63 และ 173 สำหรับผลปัจจุบัน การตรวจ live เพิ่มเติมของกรณีที่ยังไม่มีภาพให้ใช้ [ขั้นตอนตรวจรับหลัง migration 025](../operations/coordinator-review-results-release.md#ทดสอบจนถึงการตอบรับสิทธิ์-หลัง-release-ที่มี-migration-025) และบันทึกผลรายกรณีก่อนอ้างว่าตรวจบน AWS แล้ว
