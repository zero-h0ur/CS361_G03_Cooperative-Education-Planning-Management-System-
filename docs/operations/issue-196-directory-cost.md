# V6-02 — ต้นทุนและความคุ้มค่าของการปรับ Public Directory

การปรับ query ใน #195 ลด CPU ของ PostgreSQL ต่อคำขอสำเร็จ **23.48%** บนชุดทดสอบในเครื่องที่โหลดประมาณ 40 คำขอต่อวินาที ประโยชน์ที่วัดได้คือฐานข้อมูลใช้ CPU น้อยลงภายใต้โหลดชุดนี้ ส่วนผลต่อบิล AWS ขึ้นกับรายการที่ AWS คิดค่าบริการและการใช้งานจริงหลัง Deploy [Issue #196](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/196) · [PR #202](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/202)

## ผลวัดทรัพยากร Before–After

ผลวันที่ 3 ธ.ค. 2569 ใช้ HTTP loopback บน Windows 11, Node.js 22.12.0, PostgreSQL 18.3 และข้อมูลสังเคราะห์ 10,000 บริษัทกับ 20,000 ตำแหน่ง วัด `GET /api/directory/companies` ก่อนปรับที่ `2629f15` และหลังปรับที่ `95c870d` ฝั่งละสามรอบ รอบละ 2,400 คำขอ อุ่นระบบ 20 วินาทีและเก็บผล 60 วินาทีต่อรอบ ใช้ workload และ pool ขนาด 4 เท่ากัน [รายงานและวิธีวัด #195](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/blob/7f568dcc430a723da02e4fb84b37d4d4d144d0ae/docs/operations/issue-195-directory-performance.md#สภาพแวดล้อมและวิธีทำซ้ำ)

| ตัวชี้วัด | Before | After | การเปลี่ยนแปลง |
| --- | ---: | ---: | ---: |
| CPU PostgreSQL ต่อ HTTP 200 (ms/คำขอ) | 10.729 | 8.210 | −23.48% |
| P95 ของโหลดผสม (ms) | 27.820 | 24.474 | −12.03% |
| P95 เฉพาะค้นคำพร้อมกรองพื้นที่ (ms) | 22.047 | 24.498 | +11.12% |
| Throughput (คำขอ/วินาที) | 40.009 | 40.006 | ใกล้เคียงกัน |
| คำขอที่ผิดพลาด | 0/7,200 | 0/7,200 | 0 ทั้งสองฝั่ง |

**วิธีตรวจซ้ำจากผลดิบ** ในแต่ละรอบให้นำ `cpuMs` หารด้วยจำนวนรายการใน `requests` ที่มีสถานะ 200 แล้วหามัธยฐานของสามรอบแยก Before และ After ส่วน P95 ใช้ nearest rank ของ latency ต่อรอบแล้วหามัธยฐานของสามรอบเช่นกัน สำหรับกรณีค้นพร้อมกรอง ให้กรองเฉพาะ index ที่ชื่อ `combined` ใน `cases` ก่อนคำนวณ แต่ละรอบมีกรณีนี้ 360 คำขอ [ผลดิบ Before–After](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/blob/7f568dcc430a723da02e4fb84b37d4d4d144d0ae/docs/operations/evidence/issue-195/before-after.json)

- CPU ที่ลดลงต่อคำขอ = `10.7291667 − 8.2096354 ≈ 2.5195 ms`
- สัดส่วนที่ลดลง = `(10.7291667 − 8.2096354) ÷ 10.7291667 ≈ 23.48%`
- ที่ 1,000 คำขอสำเร็จภายใต้โหลดลักษณะเดียวกัน เทียบได้กับ CPU ลดประมาณ `2.5195 × 1,000 ÷ 1,000 ≈ 2.52 CPU-seconds` ตัวเลขนี้เป็นเวลาประมวลผลรวมของ PostgreSQL ในเครื่อง

## ค่า AWS ที่บันทึกไว้

บันทึกของทีมอ่าน AWS Cost Explorer วันที่ 3 ธ.ค. 2569 สำหรับช่วง **1–30 พ.ย. 2569 (UTC)** ใช้ **Unblended cost** แยกตาม Charge type หน่วย **USD** ขอบเขตคือทุกบริการในบัญชีโครงการตลอดช่วงดังกล่าว [บันทึก Cost Explorer และข้อจำกัดของข้อมูล](v4-availability-recovery-readiness.md#ค่าใช้จ่ายและผู้รับผิดชอบ)

| รายการ | USD |
| --- | ---: |
| Usage ก่อนเครดิต | 33.15 |
| Credit | −33.15 |
| Tax | 0.00 |
| สุทธิหลังเครดิตตามความละเอียดที่รายงานแสดง | **0.00** |

วิธีตรวจยอดคือรวม `Usage + Credit + Tax = 33.15 − 33.15 + 0.00` ในช่วงเดียวกัน ข้อมูลช่วงนี้ไม่มีป้ายต้นทุนที่แยกงานหรือข้อมูลรายทรัพยากร จึงระบุยอดแยกระหว่าง Production กับ Loadtest หรือจับคู่บิลกับ query ที่แก้ในเดือน ธ.ค. ไม่ได้

## ผลต่อค่าบริการและข้อแลกเปลี่ยน

| บริการ | สิ่งที่ใช้ประเมินก่อนสรุปค่าใช้จ่าย |
| --- | --- |
| RDS PostgreSQL แบบ On-Demand | ส่วนพื้นฐานขึ้นกับ class, ชั่วโมงที่ instance ทำงาน, storage และ backup ถ้าค่าเหล่านี้เท่าเดิม ส่วนพื้นฐานในแบบจำลองจะเท่าเดิม สำหรับ `db.t4g.micro` ให้ตรวจ CPU credits ส่วนเกินตลอดช่วงใช้งานจริงก่อนประเมินค่าเพิ่ม [การคิดค่าบริการ RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/User_DBInstanceBilling.html) · [ราคา RDS PostgreSQL และ burstable credits](https://aws.amazon.com/rds/postgresql/pricing/) |
| Lambda | ค่า request ขึ้นกับจำนวนครั้งเรียก ส่วนค่า compute ต้องใช้ billed duration และหน่วยความจำของ Lambda จริง เวลาที่วัดผ่าน HTTP loopback รวม PostgreSQL และขั้นตอนอื่นในเครื่อง [การคิดค่าบริการ Lambda](https://aws.amazon.com/lambda/pricing/) |
| API Gateway HTTP API | ถ้าจำนวนคำขอและข้อมูลที่ส่งออกเท่าเดิม ต้นทุนส่วนนี้ในแบบจำลองจะเท่าเดิมตามสมมติฐานดังกล่าว รายงานนี้ไม่มีค่าใช้จริงแยกสำหรับ endpoint นี้ [การคิดค่าบริการ API Gateway](https://aws.amazon.com/api-gateway/pricing/) |

ผล Module 10 บน AWS ที่ Sydney วันที่ 18 พ.ย. 2569 ใช้ workload ผสม list/detail/write โดย Lambda ลด concurrent executions กลับเป็นศูนย์หลังหยุดส่งโหลด ขณะขึ้นแต่ละขั้นมี cold start และ P95 แตะ 1.2–1.4 วินาทีอยู่ราว 20 วินาที RDS และองค์ประกอบที่เปิดค้างยังมีต้นทุนตามรูปแบบการคิดค่าบริการของแต่ละรายการ การลบชุดทดสอบถูกตรวจในวันที่ 20 พ.ย. 2569 [ผล Module 10](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844) · [ผลตรวจหลังลบ](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-7028092264)

ในภาคผนวก EC2 fallback ของคาบเดียวกัน เวลา scale-in หลังหยุดโหลดอยู่ราว 17 นาที ช่วง 10:53–11:23 ใช้ประมาณ 73 instance-minutes เทียบกับ 90 instance-minutes ในกรณีสมมติว่าเปิดสามเครื่องตลอด 30 นาที ส่วนต่างคือ 17 instance-minutes หรือประมาณ **18.9%** ของสมมติฐานนี้ หากใช้อัตรา EC2 ต่อชั่วโมงเดียวกัน ผลต่างเฉพาะส่วน compute จะเท่ากับ `17 ÷ 60 × อัตรา USD ต่อ instance-hour` ผลนี้ใช้วิเคราะห์การ scale ของ EC2 ในคาบ โดยเก็บแยกจากผลปรับ query ของ #195 [ข้อมูล EC2 fallback ใน Module 10](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844)

**ข้อสรุป** การปรับ query ใช้ CPU น้อยลงที่ throughput ใกล้เดิมและทำให้ P95 ของโหลดรวมลดลง ส่วนคำขอที่ค้นพร้อมกรองช้าขึ้นประมาณ 2.45 ms ในสภาพแวดล้อมที่วัด ผลรองรับการใช้ query ที่ปรับแล้วโดยคงขนาด RDS สำหรับการประเมินรอบนี้ หากต้องการตัดสินใจลดขนาดหรือรายงานยอดประหยัดเป็น USD ให้ใช้ CPU และ memory จริงของ RDS, billed duration ของ Lambda, ปริมาณคำขอและบิลของช่วงก่อน–หลังที่เทียบกันได้ ปัจจุบันสรุปได้เป็นผลประหยัดทรัพยากรประมาณ **2.52 CPU-seconds ต่อ 1,000 คำขอสำเร็จ** สำหรับ workload ในเครื่อง
