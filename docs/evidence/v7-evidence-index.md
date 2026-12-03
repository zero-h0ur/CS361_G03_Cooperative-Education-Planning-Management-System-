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

การปรับ API ค้นหาสถานประกอบการใช้ CPU ของ PostgreSQL ต่อคำขอลดลง **23.48%** และ P95 ลดลง **12.03%** ในชุดทดสอบบนเครื่องที่โหลดเท่ากัน ผลนี้แสดงความคุ้มค่าด้านทรัพยากรของการปรับ query ใน [#195](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/195) ส่วน [#196](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/196) ใช้บิล AWS จริงเพื่ออธิบายต้นทุนบัญชีและใช้ผล Module 10 เพื่ออธิบายข้อแลกเปลี่ยนของชุด AWS ที่วัดในคาบ

### ค่าใช้จ่ายจริงของบัญชีโครงการ

ช่วง **1–30 พ.ย. 2569 ตาม UTC** หน่วย **USD** อ่านจาก AWS Cost Explorer วันที่ 3 ธ.ค. 2569 โดยเลือก `Unblended costs` จัดกลุ่มตาม `Charge type` และรวมทุกบริการที่ปรากฏในรายงานของบัญชี รวมเครดิตและภาษี การทำซ้ำใช้ช่วงตั้งแต่ `2026-11-01` ถึงก่อน `2026-12-01` หากเครื่องมือรับวันสิ้นสุดแบบไม่นับวันนั้น. [บันทึกการอ่านบิล #146](../operations/v4-availability-recovery-readiness.md#ค่าใช้จ่ายและผู้รับผิดชอบ) · [ตัวเลือก Cost Explorer](https://docs.aws.amazon.com/cost-management/latest/userguide/ce-advanced.html)

| รายการ | USD |
| --- | ---: |
| ค่าใช้งานก่อนเครดิต (`Usage`) | 33.15 |
| เครดิตที่ใช้ (`Credit`) | −33.15 |
| ภาษี (`Tax`) | 0.00 |
| ยอดหลังเครดิตและภาษี ตามความละเอียดของรายงาน | **0.00** |

สูตรเทียบยอดคือ `33.15 + (−33.15) + 0.00 = 0.00 USD` ค่าใช้งานก่อนเครดิตจึงยังอยู่ที่ **33.15 USD** รายงานช่วงนี้ไม่มีข้อมูลระดับทรัพยากรหรือป้ายต้นทุนที่ใช้จัดสรรยอดให้ Production กับ Loadtest ได้ ตัวเลขเป็นยอดทั้งบัญชีของเดือน พ.ย. ซึ่งอยู่ก่อนการ Deploy การปรับ #195 ในเดือน ธ.ค. จึงใช้ยืนยันส่วนต่างค่าใช้จ่ายหลังการเปลี่ยนแปลงไม่ได้. [ข้อจำกัดข้อมูลต้นทุน #146](../operations/v4-availability-recovery-readiness.md#ค่าใช้จ่ายและผู้รับผิดชอบ)

### ทรัพยากรที่วัดได้จาก #195

วันที่ **3 ธ.ค. 2569** ทดสอบ `GET /api/directory/companies` บน HTTP loopback และ PostgreSQL 18.3 โดยใช้บริษัทสังเคราะห์ 10,000 แถวและตำแหน่ง 20,000 แถว ที่โหลดประมาณ 40 คำขอต่อวินาที ฝั่งละ 3 รอบ รวม 7,200 คำขอต่อฝั่ง Before ใช้ `2629f15` และ After ใช้ `95c870d` ค่าด้านล่างใช้ค่ากลางของสามรอบ ยกเว้นข้อผิดพลาดที่รวมทุกคำขอ. [รายงานและวิธีรันซ้ำ](../operations/issue-195-directory-performance.md) · [ผลดิบ](../operations/evidence/issue-195/before-after.json)

| ตัวชี้วัด | Before | After |
| --- | ---: | ---: |
| CPU PostgreSQL ต่อคำขอ HTTP 200 | 10.729 ms | 8.210 ms |
| P95 ของเวลาตอบกลับ HTTP | 27.820 ms | 24.474 ms |
| Throughput | 40.009 req/s | 40.006 req/s |
| ข้อผิดพลาด | 0/7,200 | 0/7,200 |

- คำนวณ CPU ต่อคำขอแต่ละรอบจาก `ผลต่างตัวนับ CPU ของ PostgreSQL cluster (ms) ÷ จำนวน HTTP 200` แล้วหาค่ากลางของแต่ละฝั่ง ใช้ค่าก่อนปัดเศษจากผลดิบคำนวณ `(Before − After) ÷ Before × 100` ได้ **23.48%** ส่วนต่างประมาณ 2.52 ms ต่อคำขอ เมื่อคูณ 1,000 คำขอจะได้ประมาณ **2.52 CPU-seconds** ภายใต้ workload เดียวกัน
- P95 ลดลง `(27.820 − 24.474) ÷ 27.820 × 100 ≈ 12.03%` โดยใช้ P95 รายรอบก่อนหาค่ากลาง ตัวเลขนี้ครอบคลุม HTTP บนเครื่องและ CPU ของ PostgreSQL cluster ทดสอบ เวลาเดินทางไป Sydney, Lambda cold start, billed duration และ RAM ของ RDS บน AWS อยู่นอกขอบเขตการวัด
- ผลที่ยืนยันได้สำหรับการตัดสินใจคือ query ใช้ CPU ต่อคำขอน้อยลงที่โหลดเดิม กลไกคิดค่า compute ของ RDS แบบ On-Demand อิงเวลาใช้งานและขนาด instance ส่วน Lambda คิดตามจำนวนคำขอและ duration ตามหน่วยความจำที่จัดสรร การประเมินส่วนต่างเป็น USD ต้องมีข้อมูล AWS ของหน่วยดังกล่าวจากช่วงที่เทียบกันได้. [ราคา Amazon RDS for PostgreSQL](https://aws.amazon.com/rds/postgresql/pricing/) · [ราคา AWS Lambda](https://aws.amazon.com/lambda/pricing/)

### ข้อแลกเปลี่ยนจากชุด AWS ใน Module 10

| สภาพแวดล้อมและขอบเขต | สิ่งที่วัดได้ | ผลต่อการประเมินต้นทุน |
| --- | --- | --- |
| ชุด AWS ทดสอบแยกใน พ.ย. ใช้ API Gateway, Lambda, RDS PostgreSQL และเก็บ metrics ใน CloudWatch | รันโหลดผสม list/detail/write ได้ 16,113 คำขอ P95 รวม 510 ms เมื่อเพิ่มโหลด cold start ดัน P95 ไปที่ 1.2–1.4 s ประมาณ 20 s ส่วน RDS มีข้อจำกัดที่ต้องดูร่วมกันทั้ง connections และ RAM | ค่า P95 รวมอาจกลบช่วงที่ตอบช้าขณะเพิ่มโหลด การพิจารณาขนาด RDS ต้องดู RAM และ connections บน AWS ส่วนผลต่อค่า Lambda ต้องดู billed duration ของฟังก์ชันจริง. [ผล Lambda/RDS](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) |
| EC2 fallback ในคาบ ใช้ EC2, ALB และ Auto Scaling Group ช่วงที่บันทึก 10:53–11:23 | ที่ 80 users การเพิ่มเครื่องทำให้ P95 ลดจากประมาณ 1,700 เป็น 450 ms และ RPS เพิ่มจาก 25 เป็น 34 ผู้ใช้รอราว 3 นาทีก่อนเครื่องใหม่ช่วยรับโหลด ระบบใช้เวลา scale-in ประมาณ 17 นาทีหลังหยุดยิง | บันทึกได้ประมาณ 73 instance-minutes เทียบกับสมมติฐานเปิด 3 เครื่องตลอด 30 นาที หรือ `3 × 30 = 90` instance-minutes ส่วนต่างคือ `90 − 73 = 17` instance-minutes หรือประมาณ **19% ของเวลาเครื่องตามสมมติฐาน** ขอบเขตนี้นับเฉพาะเวลา EC2 และยังไม่รวม ALB, storage, data transfer หรือเครดิต. [ภาคผนวก EC2 ใน #181](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) |
