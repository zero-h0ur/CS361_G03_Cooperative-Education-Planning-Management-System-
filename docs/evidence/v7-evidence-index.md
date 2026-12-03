# CO-ED G03 — Final V7 Evidence Index

ดัชนีนี้รวบรวมลิงก์โค้ด คู่มือ และผลตรวจที่อ้างใน Final V7 สำหรับงาน [รวบรวมชุดส่ง #198](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/198)

## V5 — Infrastructure & Deployment Automation

หลักฐานสำหรับ [Issue #194](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/194)

### E05 — โค้ดและคู่มือ Automation

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ขอบเขตที่ทำอัตโนมัติ ขั้นตอนที่ผู้ดูแลเตรียมเอง การจัดการ Secrets และวิธีสร้าง PostgreSQL 16 ใหม่ในเครื่อง | [คู่มือ Load Test](../../scripts/loadtest/README.md) |
| สคริปต์สร้างและลบชุดทดสอบ AWS ที่ประกอบด้วย Lambda, HTTP API, CloudWatch Dashboard และ IAM role ทดสอบ | [stack-up.sh](../../scripts/loadtest/stack-up.sh) · [stack-down.sh](../../scripts/loadtest/stack-down.sh) |
| Workflow ตรวจสคริปต์และทดสอบด้วย PostgreSQL 16 แยกตามชุด | [V4 verification workflow](../../.github/workflows/v4-verification.yml) |

### E06 — ผลสร้างชุดทดสอบซ้ำ

| สภาพแวดล้อม | ผลที่ตรวจได้ | ลิงก์ |
| --- | --- | --- |
| ในเครื่อง วันที่ 3 ธ.ค. 2569 ใช้ Node.js 22.23.4 และ PostgreSQL 16.15 จาก source commit `c22afa2` | สร้าง PostgreSQL ใหม่ตาม README สองรอบ ใช้ข้อมูลสังเคราะห์ ผล **12/12 ทั้งสองรอบ, 0 skip** และตรวจว่าลบ container ครบ การทดสอบใช้ Lambda handler ในเครื่องและ Gateway claims จำลอง | [คำสั่งและผล V5](../operations/loadtest-preparation-verification.md#v5-194-local-repeat-verification) · [PR #201](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/201) |
| ชุด AWS แยกสำหรับ Module 10 รอบ พ.ย. 2569 | มีบันทึกการสร้างชุดทดสอบ ผล smoke และผลตรวจหลังลบทรัพยากร หลักฐานชุดนี้มาจากการรันรอบเดิม | [PR #182 สร้างชุดทดสอบและ smoke](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/182) · [ผล Module 10](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) · [ผลตรวจหลังลบ](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-7028092264) |

## V6 — Performance & Cost

### E11 — ต้นทุนและความคุ้มค่าของการปรับ Public Directory

| สิ่งที่ตรวจ | ลิงก์ |
| --- | --- |
| ชุดทดสอบในเครื่องของ #195 ใช้ CPU PostgreSQL ต่อคำขอ **10.729 → 8.210 ms** และ P95 ของโหลดผสม **27.820 → 24.474 ms** ที่โหลดเท่ากัน ผลต่างคิดเป็น CPU ประมาณ 2.52 วินาทีต่อ 1,000 คำขอสำเร็จ | [รายงานและวิธีคำนวณ](../operations/issue-196-directory-cost.md#ผลวัดทรัพยากร-beforeafter) · [ผลดิบ #195](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/blob/7f568dcc430a723da02e4fb84b37d4d4d144d0ae/docs/operations/evidence/issue-195/before-after.json) |
| ยอดทั้งบัญชีโครงการช่วง 1–30 พ.ย. 2569 ตาม UTC ก่อนเครดิต **33.15 USD** หลังเครดิต **0.00 USD** พร้อมวิธีตรวจยอดและข้อจำกัดของข้อมูลรายทรัพยากร | [บันทึกยอด AWS](../operations/issue-196-directory-cost.md#ค่า-aws-ที่บันทึกไว้) |
| P95 เฉพาะคำขอที่ค้นพร้อมกรองพื้นที่ **22.047 → 24.498 ms** ใน #195 | [ผลและวิธีกรองกรณี combined](../operations/issue-196-directory-cost.md#ผลวัดทรัพยากร-beforeafter) |
| ชุดทดสอบ Module 10 บน AWS มี P95 ช่วง Lambda cold start **1.2–1.4 วินาที** ส่วน EC2 fallback ใช้เวลาลดจำนวนเครื่องประมาณ **17 นาทีหลังหยุดโหลด** | [ผลทดสอบ AWS และภาคผนวก EC2](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) |
| การตีความต้นทุน RDS, Lambda และ API Gateway พร้อมข้อแลกเปลี่ยนด้าน latency | [ผลต่อค่าบริการและข้อแลกเปลี่ยน](../operations/issue-196-directory-cost.md#ผลต่อค่าบริการและข้อแลกเปลี่ยน) · [Issue #196](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/196) |
