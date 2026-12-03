# CO-ED: Cooperative Education Planning and Management System (ระบบจัดการแผนสหกิจศึกษา)

**CO-ED** รุ่น V7 คือระบบจัดการแผนสหกิจศึกษาของกลุ่ม G03 (G650-03) รายวิชา คพ.361 สถาปัตยกรรมซอฟต์แวร์บนคลาวด์ ระบบรวมข้อมูลสถานประกอบการ การสมัครเข้าแผนสหกิจ (Phase 1) การตรวจคุณสมบัติ การพิจารณาของคณะกรรมการ การประกาศผล และการตอบรับสิทธิ์ไว้ในที่เดียว ทุกขั้นเก็บฉบับที่ส่งและประวัติไว้ให้ตรวจย้อนหลังได้

ระบบช่วยเก็บหลักฐานและแสดงความคืบหน้า แต่ **ไม่ตัดสินผลแทนผู้รับผิดชอบ** ผู้ประสานงานตรวจคุณสมบัติจากหลักฐาน และคณะกรรมการเป็นผู้ยืนยันรายชื่อผู้ได้รับคัดเลือก

## Quick Links (ลิงก์สำคัญ)

| สิ่งที่ต้องการ | ลิงก์ |
| --- | --- |
| เว็บไซต์ระบบ | [หน้าแรก](https://main.d1bpmj87vmjb96.amplifyapp.com/), [ค้นหาสถานประกอบการ](https://main.d1bpmj87vmjb96.amplifyapp.com/company-directory.html) และ [พื้นที่ผู้ใช้งาน](https://main.d1bpmj87vmjb96.amplifyapp.com/app.html) ซึ่งต้องเข้าสู่ระบบ |
| วิธีทดลองสำหรับผู้ตรวจ | [คู่มือตรวจรับระบบรวม](docs/evidence/v7-system-acceptance-and-evaluator-guide.md) |
| หลักฐาน Final V7 | [Evidence Index](docs/evidence/v7-evidence-index.md) รวมลิงก์ E01 ถึง E16 |
| สถานะระบบบน AWS | [Current deployment](docs/operations/current-deployment.md) |
| เอกสารทั้งหมด | [สารบัญเอกสาร](docs/README.md) |

## System Status (สถานะระบบ)

ข้อมูลอ่านจาก AWS วันที่ **4 ธ.ค. 2569** รายละเอียดและสิ่งที่ยังยืนยันไม่ได้อยู่ใน [Current deployment](docs/operations/current-deployment.md)

| ส่วน | สถานะ |
| --- | --- |
| Backend | `coed-api:live` รุ่น **21** deploy จาก branch ของ PR #207 ซึ่ง `src/` และ `package.json` ตรงกับ `main` |
| TU login | `coed-tu-auth:live` รุ่น **5** และ `coed-tu-session-issuer:live` รุ่น **4** |
| Frontend | Amplify job **45** เป็น manual deploy หลัง merge PR #174 และหน้าเว็บใน `main` ไม่เปลี่ยนหลังจากนั้น แต่ AWS ไม่ได้บันทึก commit ของ manual job |
| ผล End-to-End | ทีมทดสอบครบเส้นทาง Phase 1 บน AWS วันที่ 2 ถึง 3 ธ.ค. 2569 บน Lambda **17** และ Amplify job **39** ดู [ผลตรวจรับ](docs/evidence/v4-phase1-acceptance.md) รุ่นหลังจากนั้นตรวจเฉพาะ smoke |

รอบทดลองใช้ข้อมูลจริงเฉพาะที่เจ้าของอนุมัติ ส่วน Preview และชุดทดสอบใช้ข้อมูลจำลอง repository นี้ไม่เก็บเอกสารส่วนตัว รหัสผ่าน หรือ token

## Users and Roles (ผู้ใช้และบทบาท)

| ผู้ใช้ | เข้าสู่ระบบ | การใช้งาน |
| --- | --- | --- |
| บุคคลทั่วไป | ไม่ต้องเข้าสู่ระบบ | ค้นหาและดูชื่อ ที่ตั้ง คำอธิบาย และโลโก้ของสถานประกอบการ |
| นักศึกษา | บัญชี TU | ลงทะเบียนครั้งแรก เตรียมและส่งใบสมัคร แนบเอกสาร ติดตามสถานะ และยืนยันหรือสละสิทธิ์หลังประกาศผล |
| ผู้ประสานงาน | Amazon Cognito | กำหนดรอบและช่วงรับสมัคร ตรวจคุณสมบัติจากหลักฐาน ส่งกลับแก้ไข ส่งต่อคณะกรรมการ และประกาศผล เฉพาะรอบที่ได้รับมอบหมาย |
| คณะกรรมการ | Amazon Cognito | กรรมการ 3 คนจัดอันดับ เสนอและเห็นชอบจำนวนรับรวมของสาขา แล้วยืนยันมติ |
| Staff, Advisor และ Admin | Amazon Cognito | เส้นทางแผนสถานประกอบการเดิมจาก V3 ซึ่งยังเก็บไว้แยกจาก Phase 1 |

การเข้าสู่ระบบอย่างเดียวไม่ทำให้เห็นข้อมูลของทุกคน เซิร์ฟเวอร์ตรวจบทบาท ความเป็นเจ้าของ และรอบที่ได้รับมอบหมายทุกคำสั่ง

## Phase 1 Application Flow (เส้นทางใบสมัคร Phase 1)

1. นักศึกษาเข้าสู่ระบบด้วย TU เลือกรอบ กรอกข้อมูลและผลการเรียน แนบ Resume/CV, Transcript, รูป และใบรับรองความประพฤติ แล้วยืนยันคำรับรองก่อนส่ง
2. ระบบบันทึกฉบับที่ส่ง ใบรับของผู้ประสานงาน และ audit ในธุรกรรมเดียว **"ส่งเข้าคิวแล้ว" แปลว่ารอตรวจ ไม่ใช่ผ่านคุณสมบัติ**
3. ผู้ประสานงานตรวจหลักฐาน 6 ด้าน บันทึกผลรับรอง แล้วส่งต่อคณะกรรมการ หรือส่งกลับให้แก้ภายในกำหนด
4. คณะกรรมการจัดอันดับ เห็นชอบจำนวนรับ และยืนยันมติ
5. ผู้ประสานงานประกาศผล ระบบสร้างผลของทุกใบสมัครจากมติที่บันทึกไว้
6. ผู้ได้รับคัดเลือกยืนยันหรือสละสิทธิ์ได้ในช่วงที่กำหนด เมื่อถึงเวลาปิดพอดีระบบเปลี่ยนสถานะเป็น `AUTO_WAIVED`

กติกาเวลาและสถานะทั้งหมดใช้เวลาของเซิร์ฟเวอร์ตาม Asia/Bangkok รายละเอียดอยู่ใน [สัญญา API ของผลคัดเลือก](docs/api/v4-coordinator-results.md) และ [เกณฑ์ที่ยืนยันแล้ว](docs/api/v4-confirmed-academic-criteria.md)

## V7 Architecture (สถาปัตยกรรม V7)

![สถาปัตยกรรม CO-ED V7](docs/architecture/G03-V7-architecture.png)

ไฟล์ที่แก้ไขได้อยู่ใน [draw.io](docs/architecture/G03-V7-architecture.drawio) และ [SVG](docs/architecture/G03-V7-architecture.svg) ระบบทั้งหมดอยู่ใน AWS region `ap-southeast-2` ยกเว้น TU REST API ของมหาวิทยาลัย

| ส่วน | หน้าที่ |
| --- | --- |
| AWS Amplify | เก็บและส่งหน้าเว็บ ไม่มีรหัสผ่านหรือกุญแจใด ๆ ในหน้าเว็บ |
| Amazon Cognito | เข้าสู่ระบบของเจ้าหน้าที่แบบ Authorization Code ร่วมกับ PKCE |
| `coed-tu-auth` (Lambda นอก VPC) | ตรวจบัญชี TU แล้วส่งต่อให้ issuer ใน VPC |
| `coed-tu-session-issuer` (Lambda ใน VPC) | ค้นบัญชีภายในและลงนาม session ของนักศึกษา |
| Amazon API Gateway (HTTP API) | ทางเข้าเดียวของ API ตรวจ JWT ของ Cognito ก่อนถึงเส้นทางเจ้าหน้าที่ |
| `coed-api` (Lambda ใน VPC) | ตรวจสิทธิ์และประมวลผลคำสั่งทั้งหมด |
| Amazon RDS for PostgreSQL 16 | ข้อมูลผู้ใช้ ใบสมัคร มติ ผลประกาศ และ audit อยู่ใน private subnet |
| AWS Secrets Manager | รหัสผ่านฐานข้อมูล อ่านผ่าน VPC endpoint จึงไม่ต้องมี NAT Gateway |
| Amazon S3 | เอกสารแนบแบบ private อัปโหลดและดาวน์โหลดผ่าน presigned URL อายุสั้น |
| Amazon CloudWatch | log และ metric ของ Lambda แยกจาก audit ในฐานข้อมูล |

เหตุผลและทางเลือกของการออกแบบอยู่ใน [V4 architecture](docs/architecture/G03-V4-architecture.md) และ [ADR D1 ถึง D13](docs/decisions/v4-tu-intake-boundaries.md)

## Architecture Evolution V1 to V7 (วิวัฒนาการ V1 ถึง V7)

| รุ่น | สิ่งที่เปลี่ยน |
| --- | --- |
| [V1](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v1.0.0) | เว็บไซต์ข้อมูลแบบ static บน Amplify |
| [V2](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v2.0.0) | Company Directory ที่ดึงข้อมูลผ่าน API Gateway, Lambda และ RDS |
| [V3](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v3.0.0) | หลายบทบาทด้วย Cognito ตรวจสิทธิ์ที่เซิร์ฟเวอร์ และ audit ที่แก้ย้อนหลังไม่ได้ |
| [V4](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v4.0.0) | ย้ายไปบัญชี AWS ใหม่ใน ap-southeast-2 เพิ่ม TU login และใบสมัคร Phase 1 ครบจนถึงการตอบรับสิทธิ์ |
| [V5](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v5.0.0) | Automation ของชุดทดสอบ CI และ AWS SAM โดยคงสถาปัตยกรรมเดิม |
| [V6](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v6.0.0) | ปรับ query ของ public directory ลด CPU ของ PostgreSQL ต่อคำขอ 23.48% บนชุดทดสอบในเครื่อง |
| [V7](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/tree/v7.0.0) | รวมระบบ ตรวจรับ End-to-End และส่งรายงาน Final |

### V5 Automation (ระบบอัตโนมัติ)

- ชุดทดสอบบน AWS สร้างและลบด้วย [AWS SAM](scripts/loadtest/sam/README.md) ทดสอบสร้างและลบซ้ำบน AWS สองรอบวันที่ 4 ธ.ค. 2569 สคริปต์ Bash เดิมยังอยู่ใน [คู่มือชุดทดสอบ](scripts/loadtest/README.md)
- ทุก Pull Request ผ่าน [GitHub Actions](.github/workflows/v4-verification.yml) ที่รัน lint ตรวจลิงก์เอกสาร build และชุดทดสอบบน PostgreSQL 16 ชั่วคราว
- RDS, VPC, Cognito และการ deploy ระบบจริงยังทำด้วยมือและต้องอนุมัติทุกครั้ง

### V6 Performance & Cost (ประสิทธิภาพและค่าใช้จ่าย)

- Critical path คือ `GET /api/directory/companies` ผล Before–After, วิธีทำซ้ำ และข้อจำกัดอยู่ใน [รายงานประสิทธิภาพ](docs/operations/issue-195-directory-performance.md)
- ผลต่อค่าใช้จ่ายและเหตุผลที่ยังแปลงเป็นเงินไม่ได้อยู่ใน [รายงานต้นทุน](docs/operations/issue-196-directory-cost.md)

## Getting Started (เริ่มพัฒนา)

ใช้ Node.js 22 ตาม `.nvmrc` แล้วเปิดหน้าจอด้วยข้อมูลจำลองโดยไม่ต้องใช้ AWS หรือฐานข้อมูล:

```bash
npm ci
npm run dev:ui
```

เปิด [Local UI](http://localhost:8081/app.html#/student/plan) แล้วเปลี่ยนบทบาทและสถานการณ์ได้ตาม [Local UI Preview](docs/frontend/local-ui-preview.md) Preview ไม่ใช่การทดสอบ login หรือสิทธิ์จริง

ก่อนเปิด Pull Request ให้รัน:

```bash
npm run lint
npm run test:frontend
npm run test:ui-preview
npm run test:docs
```

ชุดทดสอบเต็ม `npm test` ต้องมีฐาน PostgreSQL ทดสอบแยกที่ล้างได้ตาม [คู่มือ Dev/Test](docs/operations/team-dev-test.md) **ห้ามใช้ RDS เป็นฐานทดสอบ** `npm run build:v4` สร้างหน้าเว็บใน `dist/` จาก [public configuration](config/v4-public.json) การ build ไม่ deploy หรือแก้ฐานข้อมูล

## Repository Structure (โครงสร้างโฟลเดอร์)

```text
/
├── README.md                 # ภาพรวมโครงการ
├── AGENTS.md                 # กติกาสำหรับ AI ที่ช่วยพัฒนา
├── CONTRIBUTING.md           # กติกา Branch, Commit และ PR
├── *.html, *.js, *.css       # หน้าเว็บ public และ app.html
├── amplify.yml               # ขั้น build ของ Amplify
├── .github/                  # CI workflow และ PR template
├── config/                   # Public configuration และ IAM templates
├── data/                     # ข้อมูลบริษัทและ fixtures จำลอง
├── src/
│   ├── api/                  # Routes, services และกฎฝั่งเซิร์ฟเวอร์
│   ├── auth/                 # TU broker, session และ TU bridge
│   ├── db/                   # การเชื่อมฐานข้อมูล, repositories และ SQL
│   ├── frontend/             # หน้าจอแยกตามบทบาท
│   ├── shared/               # กติกาที่ใช้ร่วมกัน
│   └── storage/              # ไฟล์แนบ local และ S3
├── scripts/
│   ├── loadtest/             # ชุดทดสอบโหลด, สคริปต์ Bash และ AWS SAM
│   ├── local-dev/            # เครื่องมือพัฒนาในเครื่อง
│   ├── ui-preview/           # Preview ด้วยข้อมูลจำลอง
│   └── operations/           # เครื่องมือปล่อยรุ่นและตรวจระบบ
├── tests/                    # Unit, UI, integration และ safety tests
└── docs/
    ├── architecture/         # แผนภาพและโครงสร้างระบบ
    ├── decisions/            # ADR และเหตุผลการตัดสินใจ
    ├── api/                  # สัญญา API
    ├── operations/           # คู่มือ สถานะ deploy และผลทดสอบ
    └── evidence/             # หลักฐานของงานแต่ละช่วง
```

รายละเอียดแต่ละโฟลเดอร์อยู่ใน [Repository map](docs/repository-map.md)

## Limitations and Future Work (ข้อจำกัดและงานต่อ)

- ระบบยังไม่มีสถานะระหว่างและหลังการฝึกงาน หน้าสรุปหลายรอบ และการส่งออกรายงานเป็น CSV หรือ Excel
- RDS เป็น Single-AZ เก็บข้อมูลสำรองอัตโนมัติ 1 วัน และยังไม่ได้ซ้อมกู้จาก RDS snapshot บน AWS ดู [ความพร้อมด้านการกู้ระบบ](docs/operations/v4-availability-recovery-readiness.md)
- การ deploy ระบบจริงยังทำด้วยมือ Amplify ปิด auto-build อยู่ จึงเกิดกรณีที่ระบบบน AWS ต่างจากรุ่นที่รีวิว ควรย้ายไป deploy ผ่าน pipeline จาก commit ที่ผ่าน CI
- ในโฟลเดอร์ upgrade มีไฟล์ migration เลข `025` สองไฟล์ ต้องแก้ด้วยการรีวิว เพราะเลขที่ใช้ไปแล้วถูกบันทึกในประวัติของฐานข้อมูล
- หน้า directory สาธารณะตอบ 500 แทน 503 เมื่อฐานข้อมูลไม่พร้อม ติดตามใน [Issue #209](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/209)
- ข้อมูลจาก TU ยืนยันได้เพียงตัวตนและสถานภาพ ข้อมูลหลักสูตรและผลการเรียนที่นักศึกษากรอกเองต้องให้ผู้ประสานงานตรวจจากหลักฐาน
- Logout เพิกถอน refresh token แล้ว แต่ access token เดิมยังใช้ได้จนหมดอายุ

## Contributing (การทำงานร่วมกัน)

ทีมทำงานผ่าน Issue, branch และ Pull Request ตาม [CONTRIBUTING](CONTRIBUTING.md) ทุก PR ต้องผ่าน CI และการรีวิวของสมาชิกอีกคนก่อน merge ส่วนการ deploy แยกจากการ merge และต้องอนุมัติเป็นครั้ง ๆ การใช้ AI ในโครงการต้องทำตาม [AGENTS.md](AGENTS.md) ซึ่งห้ามสร้างผลทดสอบเองและห้ามแก้ AWS โดยไม่ได้รับอนุมัติ

เอกสารของรุ่นก่อนเก็บไว้เป็นประวัติ จึงอาจมีคำสั่งหรือข้อจำกัดที่ต่างจากปัจจุบัน ก่อนแก้ฐานข้อมูลจริงต้องตรวจคู่มือและขอบเขตทุกครั้ง

## Team Members (สมาชิก)

- นายปพนพัชร์ มีวน 6709650458
- นายรณกฤต วรลักษณ์ภักดี 6709650607
- นายภูริณัฐ วรรธนะธัญญา 6709650565
- นายณัษฐภาคย์ ไกรวิชญ์ชนาพร 6709650334
