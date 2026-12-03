# V6-01 · ประสิทธิภาพการค้นหาสถานประกอบการ

หน้ารายชื่อสถานประกอบการเรียก `GET /api/directory/companies` เพื่อค้นคำ กรองพื้นที่ และเปลี่ยนหน้า งานนี้เลือกเส้นทางดังกล่าวเพราะเปิดให้ผู้ใช้ทั่วไปเรียกได้ และเป็นหนึ่งในเส้นทางที่ทีมเคยวัดใน Module 10. [Issue #195](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/195)

## Baseline และสิ่งที่ปรับ

รอบนำร่องที่ 40 คำขอต่อวินาทีตอบสำเร็จ 480 จาก 480 คำขอ ใช้ CPU ของ PostgreSQL 11.88 มิลลิวินาทีต่อคำขอ และมี P95 30.54 มิลลิวินาที ใช้รอบนี้กำหนดโหลดและตรวจแผนรัน SQL เท่านั้น

ในแผนรันของคำขอตัวอย่างทั้งเจ็ดแบบ SQL เดิมอ่านตารางบริษัทเพื่อหาจำนวนผลลัพธ์ ดึงหน้าที่เลือก และคำนวณตัวเลือกพื้นที่ แผนของทั้งสามคำสั่งรายงาน shared-buffer hit อย่างละ 215 บล็อก ในตัวอย่างค้นคำที่ไม่พบ ทั้งการนับและการดึงหน้าใช้เวลากว่า 5 มิลลิวินาทีต่อคำสั่ง ค่าเหล่านี้เป็นค่าจากรอบนำร่องของชุดสังเคราะห์

commit `95c870d` ให้ทั้งสามส่วนใช้ชุดข้อมูลแคบที่ PostgreSQL อ่านและประเมินเงื่อนไขค้นหาร่วมกัน จากนั้นดึงคอลัมน์ที่เหลือด้วย ID เฉพาะหน้าที่เลือก รายการพื้นที่ยังคำนวณจากบริษัทสาธารณะที่มีสิทธิ์แสดงทั้งหมด จึงคงผลลัพธ์ของตัวกรองแม้ค้นไม่พบหรือขอหน้าที่เกินจำนวนผล วิธีนี้ใช้ SQL เดิมของ schema ได้โดยไม่ต้องเพิ่ม migration

## ผล Before–After วันที่ 3 ธ.ค. 2569

**ผ่านเกณฑ์ที่ตกลงกัน** CPU PostgreSQL ต่อคำขอสำเร็จลด **23.48%** และ P95 ลด **12.03%** ที่โหลดประมาณ 40 คำขอต่อวินาที ผลตอบกลับของ API ตรงกันทั้ง 11 กรณี และ HTTP 200 ครบทั้ง 14,400 คำขอ

| ตัวชี้วัด | Before | After |
| --- | ---: | ---: |
| CPU PostgreSQL ต่อคำขอสำเร็จ | 10.729 ms | 8.210 ms |
| Median latency | 17.627 ms | 16.626 ms |
| P95 latency | 27.820 ms | 24.474 ms |
| Throughput | 40.009 req/s | 40.006 req/s |
| ข้อผิดพลาดรวมสามรอบ | 0/7,200 | 0/7,200 |

| ลำดับ | ฝั่ง | CPU ms/คำขอ | Median ms | P95 ms | Req/s |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | Before | 10.729 | 17.192 | 27.629 | 40.003 |
| 2 | After | 8.210 | 16.626 | 24.288 | 40.006 |
| 3 | After | 7.617 | 16.247 | 24.474 | 40.007 |
| 4 | Before | 9.147 | 17.627 | 27.820 | 40.012 |
| 5 | Before | 11.146 | 18.445 | 30.301 | 40.009 |
| 6 | After | 8.880 | 17.853 | 26.197 | 40.006 |

แผนรันของการเปิดหน้าแรกใช้ shared buffers จากรวม 645 hits เหลือ 251 hits และคำค้นที่ไม่พบเหลือ 215 hits ไม่มี temp blocks ที่เขียนในแผนตัวอย่าง ตัวอย่าง `EXPLAIN ANALYZE` บางแบบ เช่น เปิดหน้าแรกและกรองพื้นที่ ใช้เวลารวมใน PostgreSQL สูงขึ้นในครั้งที่เก็บแผน ผล HTTP ในตารางเป็นค่าของ workload ผสมและมีความแปรปรวนตามรอบ

ผลดิบประกอบด้วยสถานะและ latency รายคำขอ ตัวนับ CPU ก่อนและหลังของแต่ละรอบ และแผนรัน SQL. [ผลนำร่อง](evidence/issue-195/pilot.json) · [ผล Before–After](evidence/issue-195/before-after.json)

## สภาพแวดล้อมและวิธีทำซ้ำ

- Before ใช้ `2629f15` และ After ใช้ `95c870d` ตัวรันอ่าน implementation ของ repository จาก commit ทั้งคู่และใช้ HTTP API, runtime grants และ PostgreSQL cluster เดียวกัน ความต่างของโค้ดใน `src/` อยู่ที่ directory repository
- Windows 11 x64, AMD Ryzen 7 7735HS, 16 logical cores, RAM ประมาณ 15.25 GiB, Node.js 22.12.0 และ PostgreSQL 18.3 ทั้งสองฝั่ง
- ฐานทดสอบสร้างใหม่บน loopback มีบริษัทสังเคราะห์ 10,000 แถว และตำแหน่ง 20,000 แถว รวมชื่อซ้ำ คำค้นแบบเจาะจง ข้อมูล private และแถว catalogue รุ่นก่อน ตัวรันบันทึก digest ของทั้งสองตารางและเปรียบเทียบ SHA-256 ของผล HTTP 11 กรณีก่อนเริ่มวัด
- ส่ง 40 คำขอต่อวินาทีตามลำดับคำขอคงที่ด้วย pool 4 connections อุ่นระบบ 20 วินาทีและเก็บผล 60 วินาทีต่อรอบ รวม 2,400 คำขอต่อรอบ ลำดับรอบคือ Before, After, After, Before, Before, After
- CPU ต่อคำขอคำนวณจากผลต่างของตัวนับ CPU ของ PostgreSQL cluster ทดสอบหารด้วยจำนวนคำขอ HTTP 200 เวลาตอบกลับเริ่มจากเวลาที่กำหนดให้ส่งคำขอจนอ่าน response body เสร็จ จึงรวมความล่าช้าจากตัวส่งโหลด Median latency และ P95 ใช้ nearest rank ต่อรอบ แล้วใช้ค่ากลางของสามรอบในการเปรียบเทียบ

```powershell
npm ci
$env:LOADTEST_PG_BIN = 'C:/Program Files/PostgreSQL/18/bin'
node scripts/loadtest/directory-benchmark.mjs compare 95c870d tmp/loadtest/issue-195-compare-new.json
```

รันจาก branch ที่มีสคริปต์และมีโค้ด `src/` ตรงกับ commit After ตัวรันเก็บแผนรัน Before และ After ในครั้งเดียว ใช้ชื่อไฟล์ผลลัพธ์ใหม่ทุกครั้ง ตัวรันสร้าง cluster ใหม่ใต้ `tmp/loadtest/` และหยุด cluster ในขั้น cleanup สำหรับการทำซ้ำรอบนำร่อง ให้นำสคริปต์ benchmark กับ fixture ไปไว้ใน checkout ของ `2629f15` แล้วใช้ `pilot 2629f15` แทน `compare 95c870d`

## ขอบเขตการนำผลไปใช้

ตัวเลขบนเครื่องใช้ประเมินการเปลี่ยนแปลงที่โหลดและข้อมูลสังเคราะห์ชุดนี้ ขอบเขตการวัดครอบคลุม HTTP loopback และ PostgreSQL บน Windows ส่วน network latency ไป `ap-southeast-2`, Lambda cold start และหน่วยความจำของ `db.t4g.micro` อยู่ในบริบทของชุด AWS แบบเดิม การวัด Module 10 ใช้โหลด list/detail/write ผสมกัน และรายงานความเสี่ยงด้านการเชื่อมต่อกับหน่วยความจำ ส่วนผล EC2 fallback เป็นผลจาก EC2, ALB และ Auto Scaling Group ของคาบนั้น. [หลักฐาน AWS และ EC2 ใน Issue #181](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181#issuecomment-6972929844)

ตัวเลขส่งต่อ Issue #196 คือ CPU PostgreSQL ลดลงประมาณ **2.52 มิลลิวินาทีต่อคำขอสำเร็จ** หรือ **2.52 CPU-seconds ต่อ 1,000 คำขอ** ภายใต้ workload นี้ การตีมูลค่าบริการ RDS ต้องอาศัยข้อมูลการใช้งานและการตั้งค่า instance เพิ่มเติม. [Issue #196](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/196)

## การตรวจยืนยัน

- `npm run test:directory-db` ผ่าน 27 ข้อบน PostgreSQL 18.3 ที่สร้างแยกสำหรับทดสอบ
- `npm run test:v3-t02` ผ่าน 126 ข้อ และ Jest `tests/directory-api.test.js` ผ่าน 22 ข้อ
- `npm run lint` ผ่าน 377 โมดูล
- `npm run test:docs` ผ่าน 9 ข้อ ตรวจลิงก์ใน repository 582 รายการ
