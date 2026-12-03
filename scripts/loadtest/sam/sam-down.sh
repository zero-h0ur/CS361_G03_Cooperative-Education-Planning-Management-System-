#!/usr/bin/env bash
# ลบ CloudFormation stack coed-loadtest ที่ sam-up.sh สร้าง (Lambda, HTTP API, log group, dashboard, IAM role)
# ไม่แตะ RDS ทดสอบ secret ทดสอบ และบัญชี Cognito ทดสอบ ซึ่งมีขั้นตอนลบของตัวเอง
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-coed-v4}"
export AWS_REGION=ap-southeast-2 AWS_DEFAULT_REGION=ap-southeast-2
export AWS_PAGER=""

STACK=coed-loadtest
EXPECTED_ACCOUNT=130165494095

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
[ "$ACCOUNT" = "$EXPECTED_ACCOUNT" ] || { echo "หยุด: บัญชีคือ $ACCOUNT ไม่ใช่ $EXPECTED_ACCOUNT"; exit 1; }
aws cloudformation describe-stacks --stack-name "$STACK" >/dev/null 2>&1 || { echo "ไม่พบ stack $STACK"; exit 1; }

echo "ทรัพยากรที่จะลบ:"
aws cloudformation list-stack-resources --stack-name "$STACK" \
  --query "StackResourceSummaries[].[ResourceType,PhysicalResourceId]" --output table
read -r -p "พิมพ์ yes เพื่อยืนยัน: " OK
[ "$OK" = "yes" ] || { echo "ยกเลิก"; exit 1; }

aws cloudformation delete-stack --stack-name "$STACK"
aws cloudformation wait stack-delete-complete --stack-name "$STACK"
echo "ลบ stack $STACK แล้ว"

echo "ตรวจของเหลือ"
left=0
aws lambda get-function --function-name coed-api-loadtest >/dev/null 2>&1 && { echo "ยังมี Lambda coed-api-loadtest"; left=1; }
[ -n "$(aws apigatewayv2 get-apis --query "Items[?Name=='coed-loadtest-api'].ApiId" --output text)" ] && { echo "ยังมี API coed-loadtest-api"; left=1; }
[ -n "$(aws cloudwatch list-dashboards --dashboard-name-prefix coed-loadtest --query 'DashboardEntries[].DashboardName' --output text)" ] && { echo "ยังมี dashboard coed-loadtest"; left=1; }
[ -n "$(aws logs describe-log-groups --log-group-name-prefix /aws/lambda/coed-api-loadtest --query 'logGroups[].logGroupName' --output text)" ] && { echo "ยังมี log group"; left=1; }
[ "$left" = 0 ] && echo "ไม่เหลือทรัพยากรของชุดทดสอบ" || exit 1
echo "อย่าลืมลบ RDS ทดสอบ secret และผู้ใช้ Cognito ทดสอบตามขั้นตอนใน README"
