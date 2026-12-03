# ชุดทดสอบโหลดด้วย AWS SAM (V5)

ไฟล์ในโฟลเดอร์นี้ใช้แทน `stack-up.sh` และ `stack-down.sh` โดยประกาศทรัพยากรของชุดทดสอบไว้ใน [template.yaml](template.yaml) แล้วให้ CloudFormation เป็นผู้สร้างและลบ ทรัพยากรทั้งหมดอยู่ใน stack เดียวชื่อ `coed-loadtest`

| ทรัพยากร | ชื่อ | หมายเหตุ |
| --- | --- | --- |
| Lambda | `coed-api-loadtest` | ใช้โค้ด รุ่น runtime หน่วยความจำ timeout และ VPC เดียวกับ `coed-api:live` แต่ต่อฐานทดสอบเท่านั้น |
| IAM role | สร้างโดย SAM | สิทธิ์ VPC และอ่านได้เฉพาะ secret ของฐานทดสอบ |
| HTTP API | `coed-loadtest-api` | `GET /api/directory/companies`, `GET /api/directory/companies/{id}` และ `ANY /api/v3/{proxy+}` ที่ต้องผ่าน JWT authorizer พร้อม scope `coed-api/access` |
| Log group | `/aws/lambda/coed-api-loadtest` | เก็บ 7 วัน และถูกลบพร้อม stack |
| Dashboard | `coed-loadtest` | Lambda, API Gateway และ RDS ทดสอบ |

RDS ทดสอบ, Secret, security group และผู้ใช้ Cognito ทดสอบยังเตรียมแยกตาม [README ของชุดทดสอบ](../README.md) เพราะมีข้อมูลและวงจรชีวิตของตัวเอง

## สิ่งที่ต่างจากสคริปต์เดิม

- CloudFormation จำสถานะของทรัพยากร จึงตรวจ drift ได้ และลบครบด้วยคำสั่งเดียว
- log group อยู่ใน stack จึงไม่ต้องลบแยก
- ถ้าตัวแปรใน `coed-api:live` มีค่าที่ template ยังไม่รองรับ `sam-up.sh` จะหยุดทันที แทนการคัดลอกไปโดยไม่ตรวจ
- `sam package --resolve-s3` ใช้ S3 bucket ที่ SAM จัดการเองสำหรับเก็บไฟล์โค้ดตอน deploy

## วิธีใช้

ต้องมี AWS CLI และ AWS SAM CLI ตรวจบัญชีและ region ก่อนทุกครั้ง

```bash
aws login --profile coed-v4 --region ap-southeast-2
TEST_DB_HOST=<endpoint ของ RDS ทดสอบ> TEST_DB_SECRET_ARN=<ARN ของ secret ทดสอบ> \
  bash scripts/loadtest/sam/sam-up.sh
bash scripts/loadtest/sam/sam-down.sh
```

ค่าที่ตั้งได้เพิ่มเหมือน `stack-up.sh` คือ `TEST_DB_NAME`, `TEST_DB_USER`, `TEST_DB_PORT`, `TEST_DB_ID`, `TEST_RESERVED_CONCURRENCY` และ `TEST_LAMBDA_SG`

## สถานะการตรวจ

- `cfn-lint` และ `sam validate --lint` ผ่าน
- แปลง template ด้วย SAM translator ในเครื่องแล้ว ได้ 3 route และ permission ตรงกับที่ `stack-up.sh` สร้าง

### ผลสร้างและลบซ้ำบน AWS วันที่ 4 ธ.ค. 2569

รันจาก Mac ด้วย AWS SAM CLI 1.174.1 บัญชี 130165494095 region ap-southeast-2 โค้ดที่คัดลอกคือ `coed-api:live` รุ่น 21 รอบนี้ไม่มี RDS ทดสอบ จึงตั้ง `TEST_DB_HOST` และ `TEST_DB_SECRET_ARN` เป็นค่าที่ไม่มีอยู่จริง เพื่อยืนยันว่าชุดทดสอบไม่มีทางต่อฐานข้อมูลจริง

| รอบ | สร้าง | ทดสอบ | ลบ |
| --- | --- | --- | --- |
| 1 (01:13 ถึง 01:17 น.) | stack `coed-loadtest` สำเร็จ ทรัพยากร 9 รายการ `CREATE_COMPLETE` | `/api/v3/plans` ไม่มี token ได้ 401, `/api/directory/companies` ได้ 500 | `sam-down.sh` ลบครบ ตรวจแล้วไม่เหลือ Lambda, API, dashboard หรือ log group |
| 2 (01:18 ถึง 01:20 น.) | สำเร็จจากคำสั่งเดิม ไม่แก้ระหว่างทาง ทรัพยากร 9 รายการ | ผลเหมือนรอบ 1 | ลบครบ ตรวจแล้วไม่เหลือ |

ก่อนรอบ 1 สคริปต์หยุดเองหนึ่งครั้งเพราะ `coed-api:live` มีตัวแปร `CO_ED_APPLICATION_BUCKET`, `CO_ED_APPLICATION_REGION` และ `DB_SSL_CA_FILE` ที่ template ยังไม่รองรับ จึงเพิ่มสามตัวนี้ก่อนรันจริง

Log ของ Lambda ในรอบ 1 แสดงว่าโค้ดโหลดและทำงานจบใน 177 ms ส่วน 500 ของ directory เกิดจาก `directory-repository.js` เรียก `pool.query` ตรง ไม่ผ่าน `executeQuery` ใน `dal.js` ข้อผิดพลาดต่อฐานไม่ได้จึงไม่ถูกแปลงเป็น 503 ข้อนี้เป็นข้อค้นพบของโค้ดระบบ ไม่ใช่ของ template

ไฟล์ผลรันทั้งสองรอบอยู่ใน [docs/operations/evidence/v5-sam](../../../docs/operations/evidence/v5-sam/) ส่วน S3 bucket ที่ `sam package --resolve-s3` สร้างไว้ใน stack `aws-sam-cli-managed-default` ยังอยู่

ยังไม่ได้ทดสอบกับ RDS ทดสอบและยังไม่ได้ยิงโหลดผ่าน stack นี้
