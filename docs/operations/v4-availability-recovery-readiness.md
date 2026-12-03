# V4 availability and recovery readiness

บันทึกสำหรับ [Issue #146](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/146) ปรับจาก [PR #185](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/185) ด้วยหลักฐานของ [PR #186](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/pull/186) และผลอ่าน AWS วันที่ 3 ธ.ค. 2569

## รุ่นและข้อจำกัดของระบบ

| รายการ | หลักฐานและขอบเขต |
| --- | --- |
| Application | อ่าน alias `coed-api:live` ได้ **17** และ Amplify job **39** เป็น `SUCCEED` เมื่อจบงานวันที่ 2 ธ.ค. เวลา 22:01 น. ตามเวลาไทย รุ่นที่เผยแพร่มาจาก `403e1418f648ad9d96ae12915ef127dd2a77c998` ตาม [บันทึก Deploy](current-deployment.md) |
| ฐานข้อมูล | หลักฐานวันที่ 2 ธ.ค. ยืนยัน observed upgrade **025** หลัง trial/rollback, Apply และตรวจข้อมูลเดิม ส่วน `023/024` เป็นประวัติของรอบก่อน |
| การสำรอง | AWS แสดง RDS `available`, `db.t4g.micro`, 20 GiB, Single-AZ, retention **1 วัน** และ deletion protection เปิดอยู่ จุดกู้คืนล่าสุดที่รายงานตอนตรวจคือ 3 ธ.ค. 2569 เวลา **02:48:38 น.** ตามเวลาไทย ตรวจพบว่า manual snapshot ก่อนอัปเกรด PR #175 ยัง `available` และเข้ารหัสอยู่ |
| ผลต่อความพร้อมใช้งาน | Single-AZ อาจหยุดให้บริการเมื่อ AZ ขัดข้อง และ retention หนึ่งวันจำกัดช่วงที่จะกู้ย้อนหลัง การ Deploy ผ่าน Amplify เป็นแบบ manual ส่วนการอ่านข้อมูลกับการเปิดให้เขียนขึ้นกับรุ่นและ configuration ที่เข้ากับ schema |

## ตรวจปัญหาและเลือกวิธีรับมือ

| อาการ | ตรวจตามลำดับ | การรับมือ |
| --- | --- | --- |
| หน้าเว็บโหลดไม่ครบ หรือแสดงข้อมูลจากคนละรุ่น | ตรวจสถานะ Amplify, `runtime-config.js`, HTTP status และ hash ของ asset ที่เสิร์ฟเทียบ release manifest | ใช้ bundle ที่ตรวจ hash แล้วและเข้ากับ backend ที่ใช้งาน ตรวจหน้าและเส้นทางหลักใหม่หลังดำเนินการ |
| เข้าสู่ระบบไม่ได้ หรือ `401` / `403` | ตรวจ issuer/audience, บทบาทและ assignment, preflight/CORS และสถานะ TU broker หรือ Cognito ตามเส้นทางจริง | ใช้บัญชีตรวจรับของบทบาทที่เกี่ยวข้องและเก็บเวลาหรือ request ID ตรวจ authorization ตามขอบเขตของบัญชี |
| API ช้า, `5xx` หรืออ่าน secret ไม่ผ่าน | ตรวจ Lambda Errors, Duration และ Throttles ใน CloudWatch, logs ของ API/issuer, RDS connections และการเชื่อมต่อ VPC endpoint | เทียบช่วงเวลาที่เริ่มผิดปกติกับ Deploy ล่าสุด แยกสาเหตุของ Lambda, DB และ endpoint ก่อนเสนอวิธีแก้ |
| เขียนข้อมูลไม่ผ่าน `409` หรือเกิดคำสั่งซ้ำ | เทียบ operation ID, version ล่าสุด, สถานะและประวัติในรายละเอียดใบสมัคร | โหลดข้อมูลล่าสุดก่อนแก้ ใช้ operation ID เดิมเฉพาะการส่งซ้ำของคำสั่งเดิมตาม contract |
| เปิดเอกสารไม่ได้หรือ URL หมดอายุ | ตรวจสถานะ S3, CORS, metadata ของไฟล์ และขอบเขตสิทธิ์ของรายการ | โหลดลิงก์ใหม่ผ่านหน้าที่มีสิทธิ์ และตรวจไฟล์จากฉบับที่ถูกส่งแล้ว |

เมื่อส่งต่อเหตุขัดข้อง ให้บันทึกเวลาไทย บทบาท ชื่อรอบ ขั้นที่เกิดปัญหา รุ่นที่เสิร์ฟ และข้อความหรือรหัสข้อผิดพลาด โดยละ token, URL เอกสาร และข้อมูลส่วนตัว ดู [สัญญา API](../api/v4-coordinator-results.md) และ [ผลตรวจ #147](../evidence/v4-phase1-acceptance.md) สำหรับกรณี UI/API และคำสั่งซ้ำ

## Rollback และการกู้ข้อมูล

1. ผู้ดูแล Deploy ตรวจ alias, รุ่น frontend, migration และข้อมูลที่เขียนหลัง cutover ก่อนเลือกรุ่นกู้คืน รุ่น **16** คือรุ่น API ก่อนสลับไป 17 ที่บันทึกไว้ ส่วน **14** คือรุ่น browse-only ของรอบ PR #175 ให้ตรวจความเข้ากันได้กับ schema `025` และข้อมูลปัจจุบันก่อนเสนอการสลับจริง
2. หากต้องพิสูจน์การกู้ RDS ให้เลือกจุดกู้คืน เป้าหมายเวลาฟื้นระบบ และวงเงิน ขออนุมัติเพื่อ restore ไปยัง instance แยก ตรวจ schema, checksum history, ข้อมูลตัวอย่างตามขอบเขต และสิทธิ์ของ runtime ก่อนเสนอ cutover ดู [ขั้นตอนตรวจรับการกู้คืน](v4-recovery-and-retirement.md)
3. เมื่อ restore ใน AWS ผ่าน ให้บันทึกเวลาที่ใช้ เวลาของข้อมูลที่กู้ได้ ผล readback และสถานะการลบทรัพยากรทดสอบหลังจบ ปัจจุบันหลักฐาน AWS ครอบคลุมการมีจุดกู้คืนและ rollback trial ของ migration ส่วนการ restore จริงของ snapshot ชุดนี้ยังไม่มีผลตรวจรับ

ซ้อมกู้ฐานซ้ำวันที่ 3 ธ.ค. ด้วย source `403e141` ใช้ `pg_dump -Fc` และ `pg_restore --exit-on-error` ระหว่างฐาน PostgreSQL 16 ชั่วคราวสองฐาน ผลเทียบต้นทางและปลายทางตรงกันทั้งรายการและ checksum ของ migration **18 รายการ**, ID รอบจำลอง **1 รายการ**, สถานะเปิดของ trigger ประกาศผล และคุณสมบัติ `SECURITY DEFINER` ของฟังก์ชัน ดู [บันทึกการกู้คืนเดิม](v4-recovery-and-retirement.md), [PR #175](coordinator-review-results-release.md) และ [Deploy #186](current-deployment.md) สำหรับหลักฐานคนละช่วงเวลา

## ค่าใช้จ่ายและผู้รับผิดชอบ

ตรวจจาก [AWS Cost Explorer](https://console.aws.amazon.com/costmanagement/home#/cost-explorer) วันที่ 3 ธ.ค. 2569 สำหรับบัญชีโครงการ ช่วง **1–30 พ.ย. 2569 ตาม UTC** ใช้ Unblended costs และจัดกลุ่มตาม Charge type โดยรวมเครดิตและภาษี หน่วย USD

| รายการในรายงาน | USD |
| --- | ---: |
| Usage | 33.15 |
| Credit | -33.15 |
| Tax | 0.00 |
| รวมหลังเครดิต ตามความละเอียดที่รายงานแสดง | **0.00** |

ยอดนี้ครอบคลุมทั้งบัญชี Cost Explorer ไม่แสดงป้ายต้นทุนสำหรับแยกงานในช่วงนี้ รายงานระบุว่า resource-level data ยังไม่เปิดใช้ และนโยบายบัญชีปฏิเสธการอ่านรายการ Cost and Usage Reports และ Data Exports จึงยืนยันยอดแยก **Production / Loadtest** จากข้อมูลที่อ่านได้ไม่ได้ [ประมาณการของ Loadtest B1](loadtest-b1-infrastructure.md) กับ [บันทึกการปิดทรัพยากรหลังทดสอบ](../../scripts/loadtest/README.md#หลังเรียน) ใช้อธิบายขอบเขตของ Loadtest ได้ หากทีมมีรายงานต้นทุนรายทรัพยากรของช่วงนั้น ให้เพิ่มยอดที่ตรวจย้อนกลับได้และแยกค่าใช้จ่ายร่วม

| ทางเลือก | ประโยชน์และผลกระทบ |
| --- | --- |
| RDS Multi-AZ และ backup retention ที่ยาวขึ้น | ลดผลกระทบจากปัญหาใน AZ และเพิ่มช่วงกู้ย้อนหลัง ค่า instance, storage หรือ backup มีโอกาสเพิ่มตามรูปแบบที่เลือก |
| RDS Proxy | ลดการเปิด connection ใหม่เมื่อโหลดมากขึ้น เพิ่มค่าบริการตามขนาดฐานและเวลาที่เปิดใช้ |
| NAT Gateway | ช่วยให้ workload ใน private subnet เรียกภายนอกได้ เพิ่มค่าชั่วโมงและค่า data processing ระบบปัจจุบันแยก TU broker ตาม [architecture](../architecture/G03-V4-architecture.md) |

ปพนพัชร์ดูแลผลอ่าน AWS, Billing และการอนุมัติงานกู้คืน รณกฤตกับณัษฐภาคย์ดูแล runbook และตรวจผลกู้คืน ภูริณัฐดูแลข้อมูลต้นทุนและผล Loadtest งานแยกยอดย้อนหลังให้บันทึกสถานะพร้อมข้อจำกัดข้างต้น ส่วนการซ้อมกู้ RDS บน AWS ให้ติดตามตามขอบเขตและวงเงินที่ทีมอนุมัติร่วมกับ [#148](https://github.com/zero-h0ur/CS361_G03_Cooperative-Education-Planning-Management-System-/issues/148)
