#!/usr/bin/env bash
# สร้างชุดทดสอบโหลดด้วย AWS SAM แทน stack-up.sh
# ได้ Lambda coed-api-loadtest, HTTP API coed-loadtest-api, log group และ dashboard coed-loadtest
# อยู่ใน CloudFormation stack เดียวชื่อ coed-loadtest ลบทั้งหมดด้วย sam-down.sh
#
# ต้องมี (ได้จากคนเตรียมฐานทดสอบ):
#   TEST_DB_HOST        endpoint ของ RDS ทดสอบ
#   TEST_DB_SECRET_ARN  ARN ของ secret ฐานทดสอบ
# ไม่บังคับ:
#   TEST_DB_NAME (coed)  TEST_DB_USER (coed_app)  TEST_DB_PORT (5432)  TEST_DB_ID (coed-loadtest-db)
#   TEST_RESERVED_CONCURRENCY (ค่าเริ่มต้น = เท่ากับ coed-api ตัวจริง)
#   TEST_LAMBDA_SG  security group ของ Lambda ทดสอบ (ค่าเริ่มต้น = ตัวเดียวกับ coed-api ตัวจริง)
#
# ใช้งาน:  aws login --profile coed-v4 --region ap-southeast-2
#          TEST_DB_HOST=... TEST_DB_SECRET_ARN=... bash scripts/loadtest/sam/sam-up.sh
set -euo pipefail

export AWS_PROFILE="${AWS_PROFILE:-coed-v4}"
export AWS_REGION=ap-southeast-2 AWS_DEFAULT_REGION=ap-southeast-2
export AWS_PAGER=""

STACK=coed-loadtest
PROD_FN=coed-api
PROD_API_ID=yhfevhqtoa
FN=coed-api-loadtest
EXPECTED_ACCOUNT=130165494095

: "${TEST_DB_HOST:?ต้องตั้ง TEST_DB_HOST}"
: "${TEST_DB_SECRET_ARN:?ต้องตั้ง TEST_DB_SECRET_ARN}"
export TEST_DB_NAME="${TEST_DB_NAME:-coed}" TEST_DB_USER="${TEST_DB_USER:-coed_app}"
export TEST_DB_PORT="${TEST_DB_PORT:-5432}" TEST_DB_ID="${TEST_DB_ID:-coed-loadtest-db}"

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
WORK="$ROOT/tmp/loadtest"
mkdir -p "$WORK"
printf '*\n' > "$WORK/.gitignore"   # ไม่ให้ config, โค้ด และ token ในโฟลเดอร์นี้หลุดเข้า git
# ลบไฟล์ชั่วคราวที่มีค่าตั้งต้นของระบบจริงทุกครั้งที่สคริปต์จบ ไม่ว่าจะสำเร็จหรือหยุดกลางทาง
trap 'rm -f "$WORK/prod-config.json" "$WORK/jwt.json" "$WORK/throttle.json" "$WORK/sam-params.txt" "$WORK/code.zip"' EXIT

step() { printf '\n==> %s\n' "$*"; }
die() { printf 'หยุด: %s\n' "$*" >&2; exit 1; }
command -v sam >/dev/null || die "ไม่พบ sam ติดตั้ง AWS SAM CLI ก่อน"

step "ตรวจบัญชี region และของเดิม"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
[ "$ACCOUNT" = "$EXPECTED_ACCOUNT" ] || die "บัญชีคือ $ACCOUNT ไม่ใช่ $EXPECTED_ACCOUNT"
[ -f "$WORK/stack-state.env" ] && die "มีชุดทดสอบจาก stack-up.sh ค้างอยู่ ให้รัน stack-down.sh ก่อน"
if aws cloudformation describe-stacks --stack-name "$STACK" >/dev/null 2>&1; then die "มี stack $STACK อยู่แล้ว ให้รัน sam-down.sh ก่อน"; fi
if aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then die "มีฟังก์ชัน $FN อยู่แล้ว"; fi

step "อ่านค่าของ $PROD_FN:live และ API จริง"
aws lambda get-function-configuration --function-name "$PROD_FN" --qualifier live > "$WORK/prod-config.json"
PROD_RESERVED=$(aws lambda get-function-concurrency --function-name "$PROD_FN" --query ReservedConcurrentExecutions --output text)
export RESERVED="${TEST_RESERVED_CONCURRENCY:-$PROD_RESERVED}"
aws apigatewayv2 get-authorizers --api-id "$PROD_API_ID" \
  --query "Items[?AuthorizerType=='JWT']|[0].JwtConfiguration" --output json > "$WORK/jwt.json"
aws apigatewayv2 get-stages --api-id "$PROD_API_ID" \
  --query "Items[?StageName=='\$default']|[0].DefaultRouteSettings" --output json > "$WORK/throttle.json"

# แปลงค่าจริงเป็น parameter ของ template และหยุดถ้าเจอค่าที่ template ยังไม่รู้จัก
python3 - "$WORK" <<'PY'
import json, os, sys
work = sys.argv[1]
cfg = json.load(open(f"{work}/prod-config.json"))
env = dict(cfg.get("Environment", {}).get("Variables", {}))
if env.get("DB_HOST") == os.environ["TEST_DB_HOST"]:
    sys.exit("หยุด: TEST_DB_HOST ตรงกับฐานข้อมูลจริง")
if env.get("DB_SECRET_ARN") == os.environ["TEST_DB_SECRET_ARN"]:
    sys.exit("หยุด: TEST_DB_SECRET_ARN ตรงกับ secret ของจริง")
if os.environ["TEST_DB_USER"] == "postgres":
    sys.exit("หยุด: ต้องใช้บัญชี coed_app ไม่ใช่ postgres")
replaced = {"DB_HOST", "DB_SECRET_ARN", "DB_NAME", "DB_USER", "DB_PORT", "COED_API_MAINTENANCE"}
mapping = {
    "APP_ENV": "AppEnv", "APP_ORIGIN": "AppOrigin", "AUTH_ISSUER": "AuthIssuer", "AUTH_AUDIENCE": "AuthAudience",
    "COGNITO_ISSUER": "CognitoIssuer", "COGNITO_CLIENT_ID": "CognitoClientId",
    "CO_ED_APPLICATION_STORAGE": "ApplicationStorage", "CO_ED_APPLICATION_BUCKET": "ApplicationBucket",
    "CO_ED_APPLICATION_REGION": "ApplicationRegion", "DB_SSL_CA_FILE": "DbSslCaFile", "COED_INTAKE_PILOT": "IntakePilot",
    "COED_INTAKE_AUDIENCE": "IntakeAudience", "COED_INTAKE_CONTROLS_REQUIRED": "IntakeControlsRequired",
    "COED_COORDINATOR_REVIEW_ENABLED": "CoordinatorReviewEnabled",
    "COED_COMMITTEE_HANDOFF_ENABLED": "CommitteeHandoffEnabled", "TU_ONBOARDING_ENABLED": "TuOnboardingEnabled",
    "TU_AUTH_PUBLIC_KEY": "TuAuthPublicKey", "TU_AUTH_ISSUER": "TuAuthIssuer", "TU_AUTH_KEY_ID": "TuAuthKeyId",
    "TU_AUTH_CLIENT_ID": "TuAuthClientId", "TU_SESSION_FUNCTION_ARN": "TuSessionFunctionArn",
    "TU_LOGIN_MAINTENANCE": "TuLoginMaintenance", "PHASE1_TEAMS_JOIN_URL": "Phase1TeamsJoinUrl",
    "DB_POOL_MAX": "DbPoolMax", "DB_QUERY_TIMEOUT": "DbQueryTimeout", "DB_IDLE_TIMEOUT": "DbIdleTimeout",
    "DB_CONN_TIMEOUT": "DbConnTimeout", "STAGE": "Stage", "NODE_ENV": "NodeEnv",
}
unknown = sorted(k for k in env if k not in mapping and k not in replaced)
if unknown:
    sys.exit("หยุด: coed-api:live มีตัวแปรที่ template ยังไม่รองรับ: " + ", ".join(unknown))
vpc = cfg["VpcConfig"]
sgs = os.environ.get("TEST_LAMBDA_SG") or ",".join(vpc["SecurityGroupIds"])
jwt = json.load(open(f"{work}/jwt.json"))
if not jwt or not jwt.get("Issuer"):
    sys.exit("หยุด: หา JWT authorizer ของ API จริงไม่เจอ")
throttle = json.load(open(f"{work}/throttle.json")) or {}
params = {
    "Runtime": cfg["Runtime"], "Handler": cfg["Handler"], "MemorySize": cfg["MemorySize"],
    "Timeout": cfg["Timeout"], "Architecture": cfg["Architectures"][0],
    "SubnetIds": ",".join(vpc["SubnetIds"]), "SecurityGroupIds": sgs,
    "ReservedConcurrency": os.environ["RESERVED"],
    "JwtIssuer": jwt["Issuer"], "JwtAudience": ",".join(jwt.get("Audience", [])),
    "TestDbHost": os.environ["TEST_DB_HOST"], "TestDbSecretArn": os.environ["TEST_DB_SECRET_ARN"],
    "TestDbName": os.environ["TEST_DB_NAME"], "TestDbUser": os.environ["TEST_DB_USER"],
    "TestDbPort": os.environ["TEST_DB_PORT"], "TestDbInstanceId": os.environ["TEST_DB_ID"],
}
if throttle.get("ThrottlingBurstLimit") is not None and throttle.get("ThrottlingRateLimit") is not None:
    params["ThrottlingBurstLimit"] = throttle["ThrottlingBurstLimit"]
    params["ThrottlingRateLimit"] = throttle["ThrottlingRateLimit"]
for key, name in mapping.items():
    if key in env:
        params[name] = env[key]
with open(f"{work}/sam-params.txt", "w") as f:
    for k, v in params.items():
        f.write(f"{k}={v}\0")
print(f"ใช้โค้ดเวอร์ชัน {cfg['Version']}, {cfg['Runtime']}, {cfg['MemorySize']}MB, timeout {cfg['Timeout']}s, reserved concurrency {os.environ['RESERVED']}")
print(f"security group ของ Lambda: {sgs} (RDS ทดสอบต้องเปิดพอร์ต {os.environ['TEST_DB_PORT']} ให้ security group นี้)")
PY
rm -f "$WORK/prod-config.json" "$WORK/jwt.json" "$WORK/throttle.json"

step "ดาวน์โหลดโค้ด $PROD_FN:live"
CODE_URL=$(aws lambda get-function --function-name "$PROD_FN" --qualifier live --query Code.Location --output text)
curl -fsSL "$CODE_URL" -o "$WORK/code.zip"

step "ตรวจ template"
sam validate --lint --template-file "$HERE/template.yaml"

step "อัปโหลดโค้ดและ deploy stack $STACK"
sam package --template-file "$HERE/template.yaml" --resolve-s3 \
  --output-template-file "$WORK/packaged.yaml" >/dev/null
PARAMS=()
while IFS= read -r -d '' p; do PARAMS+=("$p"); done < "$WORK/sam-params.txt"
aws cloudformation deploy --stack-name "$STACK" --template-file "$WORK/packaged.yaml" \
  --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND --tags purpose=loadtest \
  --parameter-overrides "${PARAMS[@]}"
rm -f "$WORK/sam-params.txt" "$WORK/code.zip"

step "เสร็จแล้ว"
aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs" --output table
API_URL=$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)
echo "ลองเรียก:   curl -s \"$API_URL/api/directory/companies?page=1&pageSize=5\" | head -c 300"
echo "ลบทั้งหมด:  bash scripts/loadtest/sam/sam-down.sh"
