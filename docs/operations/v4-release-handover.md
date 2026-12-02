# V4 Release Verification & Handover — #147

> เอกสารตรวจรับและส่งมอบระบบ CO-ED V4 ตามขอบเขต Phase 1 (อ้างอิงสถานะโค้ดและหลักฐานใน Repo — แยกผลตรวจในเครื่องออกจากสถานะ AWS Live และผลทดสอบผู้ใช้จริง)

งาน [#147](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/147) ภายใต้ Milestone V4

## 1. ความสอดคล้องของรุ่นโค้ด การตั้งค่า และสิ่งที่เผยแพร่

| รายการ | สถานะที่ยืนยันได้ | แหล่งอ้างอิง |
| --- | --- | --- |
| **Source Baseline (`main`)** | `70f8551` (รวม `e6cfb6c` และ PR #183/#184; ตรวจสอบล่าสุด 2 ธ.ค. 2569) | [Root README](../../README.md), [G03-V4-architecture](../architecture/G03-V4-architecture.md) |
| **Public Config** | `config/v4-public.json` (ไม่มี password/token/secret) | [V4 baseline](v4-baseline.md) |
| **Live AWS Backend** | `coed-api:live` **16** (`38d5cd7`), `coed-tu-auth:live` **5**, `coed-tu-session-issuer:live` **4** | [Current deployment](current-deployment.md) |
| **Live AWS Frontend & DB** | Amplify manual job **38** (auto-build ปิด), RDS `database-coed-postgres` (`023/024`) | [Current deployment](current-deployment.md) |
| **TU API Integration** | Split TU Broker (`coed-tu-auth` + `coed-tu-session-issuer`) read-only identity; ข้อมูลหลักสูตร/เกรดที่กรอกเองยังคงสถานะรอตรวจ (`UNKNOWN`) | [Student intake verification](student-intake-verification.md) |

---

## 2. ผลตรวจเส้นทาง Phase 1, สิทธิ์ และข้อจำกัดการทดสอบ

### ก. ผลที่รันตรวจจริงในรอบจัดทำเอกสารนี้ (2 ธ.ค. 2569, Local Non-DB)

| ชุดคำสั่ง | ขอบเขตที่ตรวจ | ผลลัพธ์ |
| --- | --- | --- |
| `npm run test:authz` | Role, Ownership (`OWN`), Advisor `ASSIGNED` read-only, Staff `SCOPED`, Admin OPS guard (`tests/authorization.test.js`) | **30/30 passed** |
| `npm run test:v3-t02` | Unauthenticated/invalid token rejection และ permission matrix ทุก route (`tests/v3-t02-authn-authz-boundaries.test.js`) | **125/125 passed** |
| `npm run test:ui-preview` | Loopback UI Preview scenarios, CSP no-network และ production bundle isolation (`tests/ui-preview.test.js`, `tests/ui-preview-server.test.mjs`) | **48/48 + 2/2 passed** |
| `npm run lint` & `npm run test:docs` | Syntax lint JS และตรวจ local links/anchors | **344 modules / 9/9 tests passed** |

> ชุดด้านบนตรวจตรรกะสิทธิ์ใน Node.js/JSDOM และ UI Preview ใน memory ไม่ใช่การยิงคำสั่งจริงไปยัง AWS Cognito, TU API หรือ RDS production

### ข. หลักฐานการตรวจรับเดิมใน Repo และรายการที่รอแนบเพิ่ม

| ส่วนงาน | หลักฐานอ้างอิง | สถานะ / ข้อจำกัด |
| --- | --- | --- |
| **Security Smoke #83** | [v3-deployed-security-smoke](v3-deployed-security-smoke.md) | ผ่าน 50 public/anon, 43 auth reads, 21 mutation denials, 0 DB writes (token expiry test skipped) |
| **Student Intake / Academic Review / Schedule** | [student-intake-verification](student-intake-verification.md), [academic-review-verification](academic-review-verification.md), [review-window-verification](review-window-verification.md) | ผ่าน unit + DB integration บน disposable local DB; ใช้ข้อมูลสังเคราะห์ |
| **Coordinator Tracking & Committee** | [coordinator-results-verification](coordinator-results-verification.md), [committee-integration-verification](committee-integration-verification.md) | ผ่าน local integration; รอบ `2569/1` บน Live ถูก finalize แล้วตั้งแต่ 9 พ.ย. |
| **Real-User Testing (TC1/TC2)** | *(รอแนบไฟล์บันทึกผลที่ตัด PII ลง `docs/evidence/`)* | ยังไม่ถือว่าปิดครบจนกว่าจะแนบหลักฐานผู้ใช้จริง (`≥ 3 คน, ≥ 2 Roles`) |

---

## 3. คู่มือส่งมอบและเข้าทดลองระบบ (Test Access Guide)

### 1) Live AWS (Public + Scoped Demo)
- **Public Home:** <https://main.d1bpmj87vmjb96.amplifyapp.com/>
- **Public Company Directory:** <https://main.d1bpmj87vmjb96.amplifyapp.com/company-directory.html> (ดูเฉพาะชื่อ/ที่ตั้ง/คำอธิบาย/โลโก้ โดยไม่ต้อง Login)
- **App Workspace:** <https://main.d1bpmj87vmjb96.amplifyapp.com/app.html>
- **ข้อจำกัดสำคัญของรอบ `2569/1` บน Live:** คณะกรรมการได้ finalize ผลของรอบ `2569/1` ไปแล้วตั้งแต่ **9 พ.ย. 2569** ทำให้ปุ่มรับรอง/ส่งกลับ/ส่งต่อของ Coordinator และปุ่มลงมติใหม่ของ Committee ถูกล็อกตามกติกาห้ามแก้หลัง finalize (Student ยังส่งใบสมัครได้ และ Coordinator เปิดดูใบสมัคร/ดาวน์โหลดไฟล์/ดู Results Dashboard ได้ตามปกติ) ดูรายละเอียดใน [diagnostic](coordinator-finalized-round-diagnostic.md)

### 2) Local UI Preview (ไม่ใช้ AWS / ไม่ต้อง Login)
เหมาะสำหรับทดลองหน้าจอทุก role และทุก state (รวมถึงขั้นตอน Return / Forward / Committee ที่ล็อกบน Live):

```bash
npm ci
npm run dev:ui
```

- เปิด <http://localhost:8081/app.html#/student/plan> แล้วเลือก role/scenario จากแถบ Preview ด้านบน
- ข้อมูลทั้งหมดอยู่ใน memory และปิด network (`connect-src 'none'`) จึงแนบ/ดาวน์โหลดไฟล์จริงไม่ได้และไม่เชื่อม state ข้าม role ดูรายละเอียดใน [Local UI Preview](../frontend/local-ui-preview.md)

### 3) Local Dev API & Database Integration Tests
- ใช้ PostgreSQL 16 ใน Docker (`127.0.0.1:54329`) ด้วยคำสั่ง `npm run dev:db`, `npm run dev:setup`, `npm run dev:api` และ `npm run dev:token`
- ชุด DB integration tests (`test:coordinator`, `test:committee`, `test:student-intake`) ต้องรันกับ disposable local DB ตามขั้นตอนใน [Team Dev/Test](team-dev-test.md) และ [Student intake verification](student-intake-verification.md)

---

## 4. รายการงานค้างและข้อจำกัดก่อนปิด Milestone V4

| รายการ | สถานะปัจจุบัน | ผู้รับผิดชอบ / แนวทางต่อยอด |
| --- | --- | --- |
| **Application History UI/Endpoint (`#145`)** | Backend บันทึก immutable snapshot/events แล้ว แต่ยังไม่มีหน้าจอ/endpoint แยก | ยกเป็น Future Work (Section 7.3) |
| **ประกาศผลไปหน้า Student & ยืนยัน/สละสิทธิ์ (FR5)** | Coordinator เห็นผลที่ Committee ยืนยันแล้ว แต่ยังไม่เชื่อมประกาศผลและยืนยันสิทธิ์ฝั่ง Student ใน Phase 1 | งานต่อเนื่องหลัง V4 / Future Work |
| **Analytics ภาพรวมหลายรอบ (FR9) & Export บนเว็บ (FR10)** | มี Results Dashboard ต่อรอบและ CSV import script; ยังขาด analytics หลายรอบและ Export CSV/Excel บนเว็บ | Future Work |
| **Real-User Testing (TC1/TC2)** | รอรวบรวมและตัด PII อัปโหลดเข้า `docs/evidence/` | ภูริณัฐ |
| **Availability & Recovery Readiness (`#146`)** | จัดทำเอกสารแล้ว รอเติมยอด AWS Billing จริง | ณัษฐภาคย์ / รณกฤต / ปพนพัชร์ |
