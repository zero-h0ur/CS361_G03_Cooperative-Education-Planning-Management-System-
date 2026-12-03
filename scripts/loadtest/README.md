# Load test stack (CS361 Module 10 Auto Scaling)

ระบบทดสอบแยกจากของจริง: Lambda `coed-api-loadtest` + HTTP API `coed-loadtest-api` + dashboard `coed-loadtest`
ใช้โค้ดและค่าตั้งค่าเดียวกับ `coed-api:live` แต่ต่อฐานข้อมูลทดสอบ `coed-loadtest-db` เท่านั้น

- **ผลการทดสอบในคาบ (18 พ.ย. 2569):** [issue #181](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/181)
- **สถานะ:** ลบชุดทดสอบครบแล้ว (18–20 พ.ย. 2569) ดูเช็กลิสต์ท้ายไฟล์ ถ้าจะทดสอบใหม่ต้องสร้าง RDS ทดสอบ, secret และผู้ใช้ Cognito ใหม่ก่อน

## ขอบเขต Automation สำหรับ V5

| ส่วน | วิธีทำซ้ำ |
| --- | --- |
| Application stack บน AWS | [stack-up.sh](stack-up.sh) สร้าง IAM role ของชุดทดสอบ, Lambda, HTTP API พร้อม JWT authorizer และ CloudWatch Dashboard จากรุ่นและการตั้งค่าที่อ่านจากระบบจริง ณ เวลารัน [stack-down.sh](stack-down.sh) ลบทรัพยากรที่สคริปต์บันทึกไว้ตามรายการในไฟล์สถานะ |
| Application stack ด้วย AWS SAM | [sam/template.yaml](sam/template.yaml) ประกาศชุดเดียวกันเป็น CloudFormation stack `coed-loadtest` สร้างด้วย [sam-up.sh](sam/sam-up.sh) และลบด้วย [sam-down.sh](sam/sam-down.sh) ดู [คู่มือ SAM](sam/README.md) |
| ฐานข้อมูล เครือข่ายและตัวตน | ผู้ดูแลเตรียม RDS และ Secret สำหรับทดสอบ เครือข่ายและ security groups ที่แยกสำหรับทดสอบ พร้อมบัญชี Cognito ทดสอบตาม [runbook](../../docs/operations/loadtest-rds-preparation.md) ส่วนการเตรียม schema และข้อมูลสังเคราะห์ใช้เครื่องมือที่ระบุใน runbook |
| การตรวจซ้ำในเครื่อง/CI | คำสั่งด้านล่างและ [GitHub Actions workflow](../../.github/workflows/v4-verification.yml) สร้าง PostgreSQL 16 ชั่วคราว ลง schema และข้อมูลสังเคราะห์ แล้วตรวจการอ่านบริษัทและอ่าน/บันทึกแผนผ่าน Lambda handler ในเครื่อง |

ชุด Module 10 ใช้ Bash และ AWS CLI เพื่อบันทึกขั้นตอนจากสภาพแวดล้อมที่มีอยู่และสร้างเฉพาะชุดที่ใช้ในคาบ ทางเลือกอย่าง CloudFormation จะจัดการทรัพยากรและ lifecycle เป็น stack เดียวได้ แต่ต้องนิยามค่าที่ปัจจุบันอ่านจาก Lambda alias และ API ที่มีอยู่ก่อน สคริปต์ปัจจุบันจึงต้องตรวจรุ่นต้นทาง การเข้ากันได้กับ schema ทดสอบ และค่าที่อ้างถึงบริการอื่นก่อนรันแต่ละครั้ง

## ทำซ้ำฐานทดสอบ PostgreSQL 16 ในเครื่อง

ใช้ Node.js 22, Docker และ image `postgres:16-alpine` ตาม CI รันจาก root ของ repo หลัง `npm ci` ตัวอย่างนี้สร้าง container ใหม่คนละตัวสำหรับแต่ละรอบ ใช้ข้อมูลสังเคราะห์และพอร์ตว่างบน `127.0.0.1` เท่านั้น เวลารันต้องมี Docker image ในเครื่องแล้ว

```bash
coed_test_round() (
  set -euo pipefail
  coed_test_id=$(docker run --pull=never --detach --rm \
    -p 127.0.0.1::5432 --tmpfs /var/lib/postgresql/data \
    -e POSTGRES_USER=postgres -e POSTGRES_DB=coed_loadtest_test \
    -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine)
  trap 'docker stop --time 5 "$coed_test_id" >/dev/null' EXIT

  coed_test_ready=0
  for coed_test_try in {1..25}; do
    if docker exec "$coed_test_id" pg_isready -h 127.0.0.1 -U postgres -d coed_loadtest_test >/dev/null 2>&1; then
      coed_test_ready=1
      break
    fi
    sleep 1
  done
  test "$coed_test_ready" = 1
  coed_test_version=$(docker exec "$coed_test_id" psql -h 127.0.0.1 -U postgres \
    -d coed_loadtest_test -Atc 'SHOW server_version_num')
  test "$((coed_test_version / 10000))" = 16
  coed_test_addr=$(docker port "$coed_test_id" 5432/tcp)
  case "$coed_test_addr" in 127.0.0.1:[0-9]*) ;; *) exit 1 ;; esac

  NODE_ENV=test LOADTEST_PREP_DISPOSABLE=true \
    LOADTEST_PREP_TEST_DATABASE_URL="postgres://postgres@$coed_test_addr/coed_loadtest_test" \
    npm run test:loadtest:db

  docker stop --time 5 "$coed_test_id" >/dev/null
  trap - EXIT
  test -z "$(docker ps -aq --filter "id=$coed_test_id")"
)

coed_test_round && coed_test_round
```

ให้ตรวจว่าแต่ละรอบผ่านทุกกรณีและไม่มี skip ส่วนการตรวจสิทธิ์ระหว่างบทบาทใช้ Gateway claims จำลอง ดู [ผลทำซ้ำ V5 และข้อจำกัด](../../docs/operations/loadtest-preparation-verification.md#v5-194-local-repeat-verification).

## ค่าของระบบจริง (17 พ.ย. 2569)

| รายการ | ค่า |
| --- | --- |
| `coed-api:live` | เวอร์ชัน 16, nodejs22.x, 256 MB, timeout 28 s, x86_64 |
| reserved concurrency ของ `coed-api` | 30 |
| connection pool ต่อ Lambda 1 instance | `DB_POOL_MAX=1` (1 instance = 1 DB connection) |
| โควตา Lambda ทั้งบัญชี | 400 (unreserved 368) |
| RDS จริง | `database-coed-postgres`, db.t4g.micro, PostgreSQL 16.15, single-AZ, subnet group `coed-v4-db-private` |
| Lambda subnet / security group | `subnet-0fb8a4985d4e48f03` / `sg-01157dbde4cba48ab` |

## RDS ทดสอบ (รณกฤต)

- instance id `coed-loadtest-db`, db.t4g.micro, PostgreSQL 16.15, single-AZ, subnet group `coed-v4-db-private`, ไม่เปิด public
- `max_connections` = 79 (วัดจริง 18 พ.ย.: สงวนไว้ 5 ช่อง และ `rdsadmin` ใช้ 3)
- Lambda ทดสอบใช้ security group แยก (`TEST_LAMBDA_SG`) และ security group ของ RDS ทดสอบเปิด inbound TCP 5432 จาก security group นั้น
- เตรียมฐาน, schema และข้อมูลด้วยเครื่องมือ `b2-*` / `b2b-*` ดู [runbook](../../docs/operations/loadtest-rds-preparation.md)
- secret ใน Secrets Manager ต้องเป็น JSON แบบนี้ และค่าต้องตรงกับ env ทุกตัว ไม่อย่างนั้นโค้ดจะไม่ยอมต่อ:

```json
{"engine":"postgres","host":"<endpoint ของ RDS ทดสอบ>","dbname":"<ชื่อฐาน>","username":"coed_app","port":5432,"password":"<รหัสของ coed_app>"}
```

- user ต้องไม่ใช่ `postgres` (โค้ดปฏิเสธ) ใช้ `coed_app` ตาม `src/db/operations/v3-runtime-grants.sql`

## สร้าง / ลบ

สำหรับรอบ AWS ที่ได้รับอนุมัติ ให้ตรวจบัญชีและภูมิภาค รุ่นของ alias `live` และ schema ของ RDS ทดสอบก่อน สคริปต์คัดลอก environment ของ Lambda ต้นทางหลายค่า ผู้ดูแลจึงต้องตรวจปลายทางทุกบริการที่การตั้งค่านั้นอ้างถึงและยืนยันว่าใช้กับชุดทดสอบได้ ระบุ `TEST_LAMBDA_SG` ของชุดทดสอบทุกครั้ง เพราะถ้าเว้นไว้สคริปต์จะใช้ security group ของ Lambda ต้นทาง

```bash
umask 077
aws login --profile coed-v4 --region ap-southeast-2
: "${TEST_DB_HOST:?ตั้ง endpoint ของ RDS ทดสอบ}"
: "${TEST_DB_SECRET_ARN:?ตั้ง ARN ของ Secret ทดสอบ}"
: "${TEST_DB_NAME:?ตั้งชื่อฐานทดสอบ}"
: "${TEST_LAMBDA_SG:?ตั้ง security group ของ Lambda ทดสอบ}"
TEST_DB_HOST="$TEST_DB_HOST" TEST_DB_SECRET_ARN="$TEST_DB_SECRET_ARN" \
  TEST_DB_NAME="$TEST_DB_NAME" TEST_LAMBDA_SG="$TEST_LAMBDA_SG" \
  bash scripts/loadtest/stack-up.sh
```

- ค่าเพิ่มเติมที่ตั้งได้: `TEST_DB_USER` (ค่าเริ่มต้น `coed_app`), `TEST_DB_PORT` (5432), `TEST_RESERVED_CONCURRENCY` (ค่าเริ่มต้นเท่ากับ `coed-api` ตัวจริง)
- `stack-up.sh` ไม่ยอมรันถ้า host หรือ secret ตรงกับระบบจริง และ `stack-down.sh` ต้องพิมพ์ `yes` ยืนยันก่อนลบ
- ตั้งค่า ARN และปลายทางทดสอบใน shell ที่ใช้รัน เก็บรหัสผ่านฐานใน Secrets Manager เก็บ token สำหรับ smoke ในไฟล์ที่ผู้รันอ่านได้คนเดียว และใช้ `--token-file` ตาม [คู่มือสคริปต์ smoke](smoke.mjs) ไฟล์สถานะและ configuration ชั่วคราวใน `tmp/loadtest/` อาจมีค่าจากระบบต้นทางและเป็นไฟล์ส่วนตัว
- เก็บผลรันที่ตัดข้อมูลบัญชีและค่าลับแล้ว พร้อม commit หรือ Lambda version ต้นทางและผล smoke ของ list, detail และ draft บน API ทดสอบ หลังทดสอบให้ใช้ `bash scripts/loadtest/stack-down.sh` กับไฟล์สถานะของรอบนั้นและตรวจรายการทรัพยากรกลับ โดย RDS, Secrets และ Cognito ใช้ขั้นตอนของเจ้าของทรัพยากรแยกต่างหาก

## Token ของบัญชีทดสอบ

- บัญชีทดสอบ 10 บัญชี `loadtest01`–`loadtest10` สร้างด้วย `cognito-users.sh` และเก็บ token ด้วย `capture-tokens.py` (PR #177 ของณัษฐภาคย์)
- token ต้องมี scope `coed-api/access` ซึ่งได้จาก Hosted UI เท่านั้น
- พิมพ์รหัสผ่านบัญชีทดสอบในช่องที่สคริปต์ถามเท่านั้น ห้ามวางในแชทหรือใส่ไว้ใน shell history
- locustfile หาไฟล์ token ตามลำดับ: `$LOADTEST_TOKENS` → `scripts/loadtest/tokens.json` → `tmp/loadtest/tokens.json` รูปแบบดู `tokens.example.json`
- `tokens.json` อยู่ใน `.gitignore` ห้าม commit และลบทิ้งหลังเรียน
- access token ขอใหม่จาก refresh token อัตโนมัติ refresh token อายุ 480 นาที ถ้าหมดต้องเก็บใหม่

## Locust

```bash
pip install locust && locust --version

# 1) baseline: 2 users นาน 3 นาที (ปิดขั้นบันได)
LOADTEST_STEPS=off locust -f scripts/loadtest/locustfile.py --host <API_URL> --headless -u 2 -r 1 -t 3m

# 2) step test: เปิด http://localhost:8089 แล้วกด Start
locust -f scripts/loadtest/locustfile.py --host <API_URL>
```

- **ขั้นบันได (`StepLoad`):** 10 → 20 → 40 users ขั้นละ 2 นาที แล้ว 80 users อีก 6 นาที รวม 12 นาที หยุดเอง ตามกฎของคาบ (สูงสุด 80 users)
- **สัดส่วน list : detail : write = 4 : 4 : 2:** เขียน 20% คือ `PATCH /api/v3/plans/{id}` บันทึกร่างแผนของบัญชีทดสอบ
- **409 จากบัญชีซ้ำ:** virtual user วนใช้ 10 บัญชี จึงแสดงเป็นแถว `write 409 (บัญชีซ้ำ)` และไม่นับเป็น error
- **`write: read plan`:** การอ่านแผนเพื่อเอา version ล่าสุด เกิดตอนเริ่มและหลัง 409
- **กันยิงผิดเป้า:** สคริปต์ปฏิเสธ host ของ API ตัวจริง
- **เก็บผล:** แท็บ Download Data → Download Report (HTML) ก่อนปิด Locust พร้อมแคป CloudWatch dashboard `coed-loadtest` ช่วงเวลาที่ยิง (ตั้งเป็น Local timezone)

## หลังเรียน

- [x] `bash scripts/loadtest/stack-down.sh` (Lambda, API, dashboard, log group, IAM role)
- [x] ลบ `scripts/loadtest/tokens.json`
- [x] ลบ RDS `coed-loadtest-db` แบบไม่มี final snapshot, owner secret, security group 2 ตัว และ ENI 3 ตัว และถอนเฉพาะสิทธิ์ Load Test ออกจาก VPC endpoint ที่ใช้ร่วมกับ production (รณกฤต)
- [x] app secret ตั้งลบถาวรวันที่ 26 พ.ย. 2569 (ช่วงกู้คืน 7 วัน)
- [x] ลบผู้ใช้ Cognito `loadtest01`–`loadtest10` และยืนยันด้วย `admin-get-user` ว่าเป็น NOT_FOUND ครบ (ณัษฐภาคย์)
- [x] ลบ log group `/aws/lambda/coed-loadtest-maxconn` (Lambda ชั่วคราวที่ใช้อ่าน `max_connections`) และตรวจแล้วว่าไม่เหลือ Lambda, log group, API, dashboard, RDS หรือ IAM role ของ loadtest (20 พ.ย.)
- [ ] เช็ก Billing ของบัญชีกลุ่มหลัง 26 พ.ย.
