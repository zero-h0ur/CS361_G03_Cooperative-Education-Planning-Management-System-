# V4 Availability & Recovery Readiness — #146

> เอกสารทบทวนความพร้อมใช้งาน จุดล้มเหลว ช่องทางตรวจปัญหา การสำรองข้อมูล/กู้คืน และข้อจำกัดด้านต้นทุนของระบบ CO-ED V4 (อ้างอิงสถานะโค้ด `main` และ Deployment Snapshot ล่าสุด — ไม่ใช่คำสั่ง Deploy หรืออนุมัติเปลี่ยนแปลง AWS)

งาน [#146](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/146) ภายใต้ Milestone V4

## 1. สถานะอ้างอิง 4 ชั้น

| ชั้น | สถานะที่ยืนยันได้ | แหล่งอ้างอิง |
| --- | --- | --- |
| **Requirement** | ระบบต้องมีวิธีตรวจปัญหา หลักฐานการกู้คืน/รับมือ ข้อจำกัดที่ทีมยอมรับ และทางเลือกค่าใช้จ่าย | Issue [#146](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/146) |
| **Code** | รองรับ atomic transaction + `operation_id` + `expected_version` (`409`), guarded rollback, และ VPC Endpoint retry | [G03-V4-architecture](../architecture/G03-V4-architecture.md) |
| **Deployment** | `coed-api:live` **16** (`38d5cd7`), `coed-tu-auth:live` **5**, `coed-tu-session-issuer:live` **4**, Amplify job **38** (auto-build ปิด), RDS `database-coed-postgres` (`023/024`) | [Current deployment](current-deployment.md) |
| **Verification** | ผ่าน observed-schema trial-with-rollback + RDS snapshot ก่อนอัปเกรด และ operational smoke บน API 16 (ยังไม่มีการซ้อมกู้คืนจาก backup บน RDS production จริง) | [Current deployment](current-deployment.md), [PR #175 release](coordinator-review-results-release.md) |

---

## 2. จุดล้มเหลว (Failure Modes) และวิธีตรวจปัญหา

| ชั้นระบบ | จุดล้มเหลวที่อาจเกิด | ช่องทางตรวจปัญหา / Monitoring | การรับมือเบื้องต้น |
| --- | --- | --- | --- |
| **Frontend (Amplify)** | Asset mismatch, static hosting error หรือ build config ผิด | ตรวจ hash เทียบ `dist/` และสถานะ Amplify manual job; ตรวจ browser console / network status | Rollback ด้วยการ manual deploy bundle รุ่นก่อนที่ผ่านการตรวจแล้ว (Amplify auto-build ปิดอยู่เพื่อกัน deploy โดยไม่ตั้งใจ) |
| **API Gateway (HTTP API)** | `401` / `403` จาก JWT authorizer, CORS origin mismatch, หรือ `5xx` | ตรวจ HTTP status และ CORS preflight (`OPTIONS`) จาก client / smoke script | ตรวจ issuer/audience config ของ Cognito และ `config/v4-public.json`; ห้ามถอด authorizer เพื่อแก้ปัญหา |
| **Compute (Lambda x3)** | Timeout (limit `28s`), concurrency throttle (reserved `30` บน `coed-api`), หรือ `tu-bridge` invoke error | CloudWatch Logs `/aws/lambda/coed-api` (retention 30 วัน), log ของ `coed-tu-auth` / `coed-tu-session-issuer` | ใช้ CloudWatch Logs ไล่ `operation_id` / error code; แยก loadtest stack ออกจาก production เพื่อไม่ให้กระทบโควตา production |
| **Secrets & VPC Endpoint** | อ่าน DB/TU secret ไม่ผ่าน หรือ transient timeout จาก Interface Endpoint | Lambda startup/connection logs และผลทดสอบ retry | ใช้ retry mechanism (เช่นแนวทางที่ตรวจใน B2b) และตรวจ VPC Endpoint / SG โดยไม่ hardcode secret ลง env หรือ repo |
| **Database (RDS PostgreSQL 16)** | `409 Conflict` จาก optimistic lock, connection saturation (`max_connections` บน `db.t4g.micro`), หรือ schema drift | PostgreSQL error logs, `schema_migrations` / observed upgrade history, และ atomic transaction logs | คำสั่งซ้ำด้วย `operation_id` เดิมจะคืนผลเดิม; payload ต่างกันหรือ stale version คืน `409`; ห้ามรัน `migrate` / `seed` / reset ทับ RDS |
| **Storage (Private S3)** | Signed URL หมดอายุ (`300s` upload / `60s` download) หรือ CORS blocked | HTTP `403` จาก S3 และบันทึกการตรวจ file finalization บน backend | ออก signed URL ใหม่ภายใต้สิทธิ์เดิมและตรวจ gate ปิดรอบก่อน finalize |

---

## 3. Backup, Recovery และ Deploy/Rollback

1. **Application & Transaction Reliability:**
   - คำสั่งเปลี่ยนสถานะและส่งใบสมัครใช้ **Atomic DB Transaction** ร่วมกับ `operation_id` และ `expected_version` (`409` optimistic lock) เพื่อป้องกันข้อมูลซ้ำหรือเขียนทับกันเมื่อมีคำสั่งพร้อมกัน ([V3 concurrency evidence](../evidence/v3-t03-workflow-transitions-concurrency.md))
   - การส่งใบสมัคร Phase 1 บันทึก snapshot + delivery receipt + audit event แบบ atomic; หากไฟล์หรือ gate ไม่ผ่านจะไม่เปลี่ยนสถานะเป็น `SUBMITTED` ([Student intake verification](student-intake-verification.md))
2. **Application Rollback (Lambda & Amplify):**
   - `coed-api` ใช้ versioned Lambda alias (`live`) — ในรอบ PR #175 มี **version 14 (browse-only)** เตรียมไว้เป็น compatible rollback target ที่ปิด mutation gates แต่ยังอ่านข้อมูลได้ ([Current deployment](current-deployment.md))
   - Frontend บน Amplify ใช้ manual deployment (job **38**) และปิด auto-build เพื่อบังคับให้ผ่าน review และ `build:v4` ก่อนเผยแพร่
   - **ข้อจำกัดสำคัญ:** ห้าม rollback ย้อนไปใช้ API รุ่นเก่าที่เขียนทับข้อมูลใหม่ (เช่น ย้อนไป API4) หรือ restore DB ทับใบสมัคร/ผลการตรวจที่เกิดขึ้นแล้วโดยไม่มีแผนกู้คืนแยกเฉพาะ
3. **Database Backup & Observed-Schema Rollback:**
   - RDS `database-coed-postgres` เปิด **Automated Backups 1 วัน** และ **Deletion Protection**
   - การอัปเกรด schema บน RDS (ล่าสุด `023/024`) ใช้ guarded operator ที่ทำ **trial-with-rollback** ใน transaction ก่อน Apply จริง และสร้าง snapshot สำรองไว้ (`coed-pr175-preupgrade-77894d95cdc5`) พร้อมลบ temporary IAM/Lambda cleanup หลังจบงาน ([PR #175 release](coordinator-review-results-release.md))
   - **สิ่งที่ยังไม่เคยทดสอบ:** ยังไม่มีการซ้อม restore RDS snapshot ลง production จริง (หลีกเลี่ยงตามข้อจำกัดบัญชีและเพื่อรักษาข้อมูล pilot)

---

## 4. ผู้รับผิดชอบ ข้อจำกัดที่ทีมยอมรับ และทางเลือกด้านค่าใช้จ่าย

### ผู้ดำเนินการหลัก
- **Owner / Deployment Operator:** ปพนพัชร์ (ตรวจ AWS Billing, อนุมัติ/ดำเนินการ deploy ตาม guarded manifest และดูแล snapshot/alias)
- **Reliability & Automation Review:** รณกฤต และ ณัษฐภาคย์ (`#146` — ทบทวนจุดล้มเหลว, rollback gates และเอกสารความพร้อม)
- **Load & Cost Analysis:** ภูริณัฐ (วิเคราะห์โหลด, baseline และตารางต้นทุน)

### ข้อจำกัดด้านความพร้อมใช้งานที่ทีมยอมรับในระยะ Pilot
1. **Single-AZ RDS (`db.t4g.micro`, 20 GiB gp3):** ยอมรับ downtime หากเกิดเหตุระดับ Availability Zone เพื่อลดค่าใช้จ่าย RDS ลงมากกว่า 50% ในช่วงทดลอง
2. **Automated Backup 1 วัน:** ยอมรับ retention สั้นตามกรอบ Free Tier / งบโครงการ โดยอาศัย manual snapshot เพิ่มก่อนทำ schema upgrade สำคัญ
3. **Access JWT Expiry & Finalized Round Lock:** ไม่มี refresh/reopen อัตโนมัติหลัง Committee finalize (`2569/1` finalize แล้วเมื่อ 9 พ.ย.) เพื่อรักษาความถูกต้องของผลการคัดเลือก
4. **Manual Deployment Gate:** ลดความเสี่ยง deploy พลาดจาก push อัตโนมัติ แต่ต้องอาศัย operator ดำเนินการหลัง merge PR

### ทางเลือกปรับปรุงและผลกระทบค่าใช้จ่าย

| ทางเลือกที่พิจารณา | เหตุผลที่ยังไม่ใช้ใน Pilot | ผลกระทบถ้าเปิดใช้ในอนาคต |
| --- | --- | --- |
| **RDS Multi-AZ + Extended Backup Retention** | ค่าใช้จ่ายเพิ่มขึ้น ~2 เท่าสำหรับ workload ช่วง pilot | เพิ่ม High Availability ข้าม AZ และกู้คืนย้อนหลังได้หลายวัน |
| **RDS Proxy** | คิดค่าใช้จ่ายรายชั่วโมงตลอดเวลา; ปัจจุบันใช้ `DB_POOL_MAX=1` + Lambda reserved concurrency `30` แทน | ลด connection churn เมื่อขยายจำนวน concurrent users สูงขึ้น |
| **NAT Gateway สำหรับ Lambda** | ค่าใช้จ่ายคงที่สูง (~US$32+/เดือน + data transfer); ปัจจุบันแยก `coed-tu-auth` ออกเป็น Split TU Broker | ลดความซับซ้อนของการเรียก external API จากใน VPC |
| **ยอด AWS Billing จริง (พ.ย. 2569, `ap-southeast-2`, ก่อนหัก Credits)** | **รวม US$33.15** (RDS $21.46 [64.7%], VPC Endpoint $9.36 [28.2%], Secrets $2.22 [6.7%], Amplify $0.04, API GW $0.04, Cost Explorer $0.02, Lambda/Cognito/S3/CW $0.00; เหลือ Credits $124.84) | ฐาน Production ปกติ **$1.084/วัน (~$32.52/เดือน)**; Loadtest stack (17–18 พ.ย.) เพิ่มเพียง **+$0.76** และยืนยันหลังลบ (19–30 พ.ย. & หลัง 26 พ.ย.) กลับมา $1.084/วัน ($0.00 ค้าง) |
