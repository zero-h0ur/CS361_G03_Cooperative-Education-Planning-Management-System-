/** @jest-environment jsdom */
const {webcrypto}=require('node:crypto');
const {TextEncoder}=require('node:util');
const {createApplicationClient}=require('../tmp/frontend-test-modules/student/application-client.cjs');
const {renderApplicationEditor}=require('../tmp/frontend-test-modules/student/application-editor-view.cjs');
const {renderApplicationWorkspace}=require('../tmp/frontend-test-modules/student/application-view.cjs');
const {createApplicationPreview,APPLICATION_PREVIEW_ID:ID}=require('../tmp/frontend-test-modules/application-preview-fixtures.cjs');
const {getRoute,canRoleAccessRoute}=require('../tmp/frontend-test-modules/routes.cjs');
const {createShellApp}=require('../tmp/frontend-test-modules/shell-app.cjs');
const {createWorkspacePreviewClients}=require('../tmp/frontend-test-modules/workspace-preview-fixtures.cjs');

const flush=(ms=30)=>new Promise(r=>setTimeout(r,ms));
const response=(data,status=200)=>({ok:status<300,status,json:async()=>status<300?{data}:{error:data}});
const button=(root,label)=>Array.from(root.querySelectorAll('button')).find(b=>b.textContent===label || label==='ถัดไป' && b.textContent.startsWith('ถัดไป:'));
let controller;

beforeEach(()=>{
  controller=new AbortController();
  document.body.replaceChildren();
  window.sessionStorage.clear();
  window.confirm=jest.fn(()=>false);
  window.matchMedia=jest.fn(()=>({matches:false}));
});
afterEach(()=>controller.abort());

async function editor(scenario='application-pending',options={}) {
  const client=createApplicationPreview({scenario}),application=await client.get(ID);
  let guard;
  const root=renderApplicationEditor({client,application,signal:controller.signal,setLeaveGuard:g=>guard=g,onBack:jest.fn(),autoSaveDelayMs:15,...options});
  document.body.append(root);
  return {root,client,guard,application};
}

test('real criteria pending, official identity locked, no fabricated credits or legacy company requirement',async()=>{
  const {root}=await editor();
  expect(root.textContent).toContain('รอยืนยันข้อมูลเกณฑ์');
  expect(root.textContent).toContain('Local Preview');
  expect(root.querySelector('#application-institutional_email').readOnly).toBe(true);
  expect(root.querySelector('[name=full_name]')).toBeNull();
  expect(root.querySelector('#application-curriculum').disabled).toBe(true);
  expect(root.textContent).not.toContain('company_id');
  // Without required documents in pending scenario, Steps 5 and 6 remain locked in the rail.
  expect(root.querySelector('[aria-controls="application-documents"]').disabled).toBe(false);
  expect(root.querySelector('[aria-controls="application-guardian"]').disabled).toBe(true);
  expect(root.querySelector('[aria-controls="application-review"]').disabled).toBe(true);
  expect(button(root,'บันทึกฉบับร่าง')).toBeUndefined();
  expect(button(root,'ย้อนกลับ')).toBeUndefined();
  expect(button(root,'ตรวจความพร้อม')).toBeUndefined();
});

test.each([['regular','CS213','CS216'],['special','CS216','CS213']])('confirmed %s form locks the course to its program, auto-computes core GPA and blocks Next when below C',async(program,course,other)=>{
  const {root,client}=await editor('application-confirmed-'+program);
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  expect(root.textContent).toContain('กรอกเฉพาะเกรดสูงสุด');
  expect(root.textContent).not.toContain('เมื่อได้ C แล้วลงเรียนซ้ำไม่ได้');
  expect(root.querySelector('#grade-'+course+'-1')).not.toBeNull();
  expect(root.querySelector('#grade-'+other+'-1')).toBeNull();
  expect([...root.querySelectorAll('button')].some(b=>b.textContent.startsWith('เพิ่มครั้งที่เรียน'))).toBe(false);
  expect(root.querySelector('#application-selected_courses')).toBeNull();
  const groupGpa=root.querySelector('#application-declared_group_gpa');
  expect(groupGpa.readOnly).toBe(true);
  expect(groupGpa.value).toBe('3.00');
  expect(root.querySelector('#application-academic').textContent).toContain('เกรดเฉลี่ยวิชาที่ต้องเคยศึกษา (7 วิชา)');

  const grade=root.querySelector('#grade-CS100-1');grade.value='1.5';grade.dispatchEvent(new Event('change'));
  expect(button(root,'ถัดไป').disabled).toBe(true);
  expect(root.querySelector('#application-course-attempts').textContent).toContain('C (2.00) ขึ้นไป');
  await flush(50);
  expect((await client.get(ID)).payload.course_attempts.find(r=>r.code==='CS100').points).toBe('1.5');
});

test('Step 1 validates split Thai/English names, numeric phone, and @ email before unlocking Step 2',async()=>{
  const {root}=await editor('application-ready');
  const nextBtn=()=>button(root,'ถัดไป');
  const thaiFirst=root.querySelector('#application-thai_first_name');
  const engFirst=root.querySelector('#application-english_first_name');
  const phone=root.querySelector('#application-contact_phone');
  const email=root.querySelector('#application-contact_email');

  expect(nextBtn().disabled).toBe(false);

  thaiFirst.value='Somchai';thaiFirst.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  expect(root.querySelector('[aria-controls="application-academic"]').disabled).toBe(true);
  expect(thaiFirst.parentElement.textContent).toContain('ภาษาไทยเท่านั้น');
  expect(thaiFirst.parentElement.textContent).toContain('รูปแบบ:');

  thaiFirst.value='ณัฐวดี';thaiFirst.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(false);

  engFirst.value='สมชาย';engFirst.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  expect(engFirst.parentElement.textContent).toContain('ภาษาอังกฤษเท่านั้น');
  engFirst.value='Nattawadee';engFirst.dispatchEvent(new Event('input'));

  phone.value='081-abc-9999';phone.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  expect(phone.parentElement.textContent).toContain('ตัวเลข 7–15 หลัก');
  phone.value='0812345678';phone.dispatchEvent(new Event('input'));

  email.value='invalid-email';email.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  expect(email.parentElement.textContent).toContain('ต้องมี @');
  email.value='valid@example.invalid';email.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(false);
});
test('Step 2 blocks Next on GPAX < 2.75, auto-computed core GPA < 2.50, or missing CS180 / CS262|331|240',async()=>{
  const {root}=await editor('application-ready');
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  const nextBtn=()=>button(root,'ถัดไป');
  expect(nextBtn().disabled).toBe(false);

  const gpax=root.querySelector('#application-gpax');
  gpax.value='2.70';gpax.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  expect(gpax.parentElement.textContent).toContain('2.75');
  gpax.value='3.24';gpax.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(false);

  // Set all 7 core courses to C (2.00) -> core average 2.00 < 2.50
  for(const code of ['CS100','CS101','CS102','CS111','CS213','CS251','CS261']) {
    const sel=root.querySelector(`#grade-${code}-1`);sel.value='2';sel.dispatchEvent(new Event('change'));
  }
  expect(root.querySelector('#application-declared_group_gpa').value).toBe('2.00');
  expect(nextBtn().disabled).toBe(true);
  expect(root.querySelector('#application-declared_group_gpa').parentElement.textContent).toContain('2.50');

  // Restore core grades to B (3.00) -> core average 3.00 >= 2.50
  for(const code of ['CS100','CS101','CS102','CS111','CS213','CS251','CS261']) {
    const sel=root.querySelector(`#grade-${code}-1`);sel.value='3';sel.dispatchEvent(new Event('change'));
  }
  expect(root.querySelector('#application-declared_group_gpa').value).toBe('3.00');
  expect(nextBtn().disabled).toBe(false);

  // Set CS180 to NOT_STUDIED -> blocked
  const cs180=root.querySelector('#application-extra-CS180');
  cs180.value='NOT_STUDIED';cs180.dispatchEvent(new Event('change'));
  expect(nextBtn().disabled).toBe(true);
  expect(root.querySelector('#application-additional-studies').textContent).toContain('คพ.180');
  cs180.value='STUDIED';cs180.dispatchEvent(new Event('change'));
  expect(nextBtn().disabled).toBe(false);

  // Set CS262, CS331, CS240 all to NOT_STUDIED -> blocked
  for(const code of ['CS262','CS331','CS240']) {
    const sel=root.querySelector(`#application-extra-${code}`);sel.value='NOT_STUDIED';sel.dispatchEvent(new Event('change'));
  }
  expect(nextBtn().disabled).toBe(true);
  expect(root.querySelector('#application-additional-studies').textContent).toContain('คพ.262 / คพ.331 / คพ.240');
});

test('published result on the retained application is reloaded after the student confirms',async()=>{
  const client=createApplicationPreview({scenario:'application-submitted'}),app=await client.get(ID);
  const application={...app,preview:false,delivery_receipt:{status:'QUEUED_FOR_COORDINATOR',application_id:app.id,cycle_id:app.cycle_id,
    application_version:app.version,submission_id:app.submission?.id,department:'CS',program:'regular',submitted_at:'2026-12-02T09:00:00Z'}};
  let confirmation_status='PENDING_CONFIRMATION';
  const workflowClient={request:jest.fn(async(path,options)=>{
    if(options.method==='POST')confirmation_status='CONFIRMED';
    return {has_result:true,application_id:app.id,outcome:'SELECTED',confirmation_status,version:1,confirmation_window:{is_open:true,closes_at:'2026-12-03T09:00:00Z'}};
  })};
  window.confirm.mockReturnValue(true);
  const root=renderApplicationEditor({client,workflowClient,application,signal:controller.signal});document.body.append(root);
  button(root,'โหลดผลล่าสุด').click();await flush();
  button(root,'ยืนยันสิทธิ์').click();await flush();
  expect(workflowClient.request).toHaveBeenCalledWith(`/api/v4/cycles/${app.cycle_id}/confirm`,expect.objectContaining({method:'POST',body:expect.objectContaining({expected_version:1})}));
  expect(root.textContent).toContain('ยืนยันสิทธิ์แล้ว');
});

test('Step 2 renders 2-year reporting term dropdown (preserving legacy text) and auto-shows repeat rows only below C without remove/add buttons',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  application.payload.gpax_reporting_term='ภาคฤดูร้อน 3/2567 เดิม';
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:15});
  document.body.append(root);
  root.querySelector('[aria-controls="application-academic"]').click();await flush();

  const term=root.querySelector('#application-gpax_reporting_term');
  expect(term.tagName).toBe('SELECT');
  expect(Array.from(term.options).map(o=>o.value)).toEqual(['','3/2569','2/2569','1/2569','3/2568','2/2568','1/2568','ภาคฤดูร้อน 3/2567 เดิม']);
  expect(term.value).toBe('ภาคฤดูร้อน 3/2567 เดิม');
  term.value='2/2569';term.dispatchEvent(new Event('change'));
  await flush(50);
  expect((await client.get(ID)).payload.gpax_reporting_term).toBe('2/2569');

  // When CS100 is >= C (3.00), attempt 2 and repeat/remove controls do not appear
  expect(root.querySelector('#grade-CS100-2')).toBeNull();
  expect(root.querySelector('.application-grade-remove')).toBeNull();
  expect([...root.querySelectorAll('button')].some(b=>b.textContent.startsWith('เพิ่มครั้งที่เรียน'))).toBe(false);

  // Lowering CS100 attempt 1 below C immediately shows attempt 2 without any add button
  const cs100First=root.querySelector('#grade-CS100-1');
  cs100First.value='1.5';cs100First.dispatchEvent(new Event('change'));
  const cs100Second=root.querySelector('#grade-CS100-2');
  expect(cs100Second).not.toBeNull();
  expect(root.querySelector('.application-grade-remove')).toBeNull();
  expect([...root.querySelectorAll('button')].some(b=>b.textContent.startsWith('เพิ่มครั้งที่เรียน'))).toBe(false);

  // Selecting below C on attempt 2 automatically shows attempt 3
  cs100Second.value='1';cs100Second.dispatchEvent(new Event('change'));
  expect(root.querySelector('#grade-CS100-3')).not.toBeNull();

  // Changing attempt 1 back to >= C automatically removes attempt 2 and 3
  const cs100Reloaded=root.querySelector('#grade-CS100-1');
  cs100Reloaded.value='3';cs100Reloaded.dispatchEvent(new Event('change'));
  expect(root.querySelector('#grade-CS100-2')).toBeNull();
  expect(root.querySelector('#grade-CS100-3')).toBeNull();
});

test('Step 2 whitespace click does not trigger scrollBy and entering Step 6 scrolls to heading without jumping to bottom',async()=>{
  window.scrollBy=jest.fn();
  const scrollIntoView=jest.fn();
  Element.prototype.scrollIntoView=scrollIntoView;
  try {
    const {root}=await editor('application-ready');
    root.querySelector('[aria-controls="application-academic"]').click();await flush();
    const academic=root.querySelector('#application-academic');
    expect(academic.hasAttribute('tabindex')).toBe(false);
    expect(root.querySelector('#application-course-attempts').hasAttribute('tabindex')).toBe(false);
    academic.dispatchEvent(new FocusEvent('focusin',{bubbles:true}));
    expect(window.scrollBy).not.toHaveBeenCalled();

    scrollIntoView.mockClear();
    root.querySelector('[aria-controls="application-review"]').click();await flush();
    expect(scrollIntoView).toHaveBeenCalledWith({behavior:'smooth',block:'start'});
    expect(document.activeElement).toBe(root.querySelector('#application-review-heading'));
  } finally {
    delete Element.prototype.scrollIntoView;
  }
});

test('Step 4 removes conduct document, uses CV label, enforces CV-/Transcript- filename format, and auto-uploads valid files',async()=>{
  const {root,client}=await editor('application-ready');
  const studentNumber=(await client.get(ID)).official.student_number;
  root.querySelector('[aria-controls="application-documents"]').click();await flush();
  expect(root.querySelector('#file-conduct')).toBeNull();
  expect(root.querySelectorAll('#application-documents .application-file')).toHaveLength(3);
  expect(root.querySelector('#application-documents-resume h3').textContent).toBe('CV *');
  expect(button(root,'อัปโหลด CV')).toBeUndefined();
  expect(button(root,'อัปโหลด Transcript')).toBeUndefined();
  expect(button(root,'อัปโหลด รูปนักศึกษา')).toBeUndefined();

  // Wrong filename is rejected inline without uploading
  const oldDocs=(await client.get(ID)).documents;
  const resumeInput=root.querySelector('#file-resume');
  Object.defineProperty(resumeInput,'files',{configurable:true,value:[new File(['%PDF bad name'],`${studentNumber} (1).pdf`,{type:'application/pdf'})]});
  resumeInput.dispatchEvent(new Event('change'));
  await flush();
  expect(root.textContent).toContain(`CV-${studentNumber}.pdf`);
  expect((await client.get(ID)).documents).toEqual(oldDocs);

  // Bare <studentNumber>.pdf is rejected for transcript; Transcript-<studentNumber>.pdf is accepted
  const transcriptInput=root.querySelector('#file-transcript');
  Object.defineProperty(transcriptInput,'files',{configurable:true,value:[new File(['%PDF bare'],`${studentNumber}.pdf`,{type:'application/pdf'})]});
  transcriptInput.dispatchEvent(new Event('change'));
  await flush();
  expect(root.textContent).toContain(`Transcript-${studentNumber}.pdf`);

  const validTranscriptInput=root.querySelector('#file-transcript');
  Object.defineProperty(validTranscriptInput,'files',{configurable:true,value:[new File(['%PDF transcript'],`Transcript-${studentNumber}.pdf`,{type:'application/pdf'})]});
  validTranscriptInput.dispatchEvent(new Event('change'));
  await flush(50);
  expect((await client.get(ID)).documents.find(d=>d.kind==='transcript').filename).toBe(`Transcript-${studentNumber}.pdf`);

  // Valid case-insensitive CV filename auto-uploads immediately
  const freshInput=root.querySelector('#file-resume');
  Object.defineProperty(freshInput,'files',{configurable:true,value:[new File(['%PDF valid'],`cv-${studentNumber}.pdf`,{type:'application/pdf'})]});
  freshInput.dispatchEvent(new Event('change'));
  await flush(50);
  expect((await client.get(ID)).documents.find(d=>d.kind==='resume').filename).toBe(`cv-${studentNumber}.pdf`);
  expect(root.textContent).toContain('อัปโหลดCV');
});

test('Step 5 splits guardian Thai name and uses relationship dropdown with conditional Thai input for Other',async()=>{
  const {root,client}=await editor('application-ready');
  root.querySelector('[aria-controls="application-guardian"]').click();await flush();
  const nextBtn=()=>button(root,'ถัดไป');
  const gFirst=root.querySelector('#application-guardian_first_name');
  const gLast=root.querySelector('#application-guardian_last_name');
  const rel=root.querySelector('#application-guardian_relationship');
  expect(rel.tagName).toBe('SELECT');
  expect(Array.from(rel.options).map(o=>o.value)).toEqual(['','มารดา','บิดา','ญาติ','อื่น ๆ']);
  expect(gFirst.value).toBe('วิภา');
  expect(gLast.value).toBe('ศิริกุล');

  gFirst.value='Wipa';gFirst.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  expect(gFirst.parentElement.textContent).toContain('ภาษาไทยเท่านั้น');
  gFirst.value='วิภา';gFirst.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(false);

  rel.value='อื่น ๆ';rel.dispatchEvent(new Event('change'));
  const otherRel=root.querySelector('#application-guardian_relationship_other');
  expect(otherRel.closest('[data-other-relationship]').hidden).toBe(false);
  expect(nextBtn().disabled).toBe(true);

  otherRel.value='Aunt';otherRel.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(true);
  otherRel.value='ป้า';otherRel.dispatchEvent(new Event('input'));
  expect(nextBtn().disabled).toBe(false);
  await flush(50);
  expect((await client.get(ID)).payload.guardian_relationship).toBe('ป้า');
});

test('Step 6 runs readiness automatically, requires red consent checkbox before bottom-right submit, and locks after confirmation',async()=>{
  const {root,client}=await editor('application-ready');
  const houseNo=root.querySelector('#application-contact_address-houseNo');
  houseNo.value='77/9';houseNo.dispatchEvent(new Event('input',{bubbles:true}));
  // Navigate to Step 6 -> flushes auto-save and automatically runs readiness
  root.querySelector('[aria-controls="application-review"]').click();
  await flush(60);
  expect((await client.get(ID)).payload.contact_address).toContain('77/9 ');
  const submitBtn=root.querySelector('.application-footer-navigation [data-submit]');
  expect(submitBtn).not.toBeNull();
  expect(submitBtn.textContent).toBe('ส่งใบสมัคร');
  expect(submitBtn.disabled).toBe(true); // Consent not checked yet

  const consent=root.querySelector('#application-submit-consent');
  expect(consent.closest('.application-consent')).not.toBeNull();
  consent.click();
  expect(submitBtn.disabled).toBe(false);

  submitBtn.click();
  expect((await client.get(ID)).status).toBe('DRAFT');
  button(root,'ยกเลิกการส่ง').click();
  expect(button(root,'ยืนยันส่งและล็อกข้อมูล')).toBeUndefined();

  root.querySelector('.application-footer-navigation [data-submit]').click();
  button(root,'ยืนยันส่งและล็อกข้อมูล').click();
  await flush(60);
  expect((await client.get(ID)).status).toBe('SUBMITTED');
  expect(root.querySelector('#application-contact_address-houseNo').readOnly).toBe(true);
  expect(root.querySelector('#application-contact_address-province').readOnly).toBe(true);
  expect(root.querySelector('input[type=file]')).toBeNull();
  expect(root.textContent).toContain('ยังไม่ใช่การได้รับคัดเลือก');
});

test('auto-save stashes unsaved draft on 401 SESSION_EXPIRED and offers recovery banner on reload',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  const onSessionExpired=jest.fn();
  client.save=jest.fn(async()=>{throw Object.assign(new Error('expired'),{code:'SESSION_EXPIRED'});});
  const root=renderApplicationEditor({client,application,signal:controller.signal,onSessionExpired,autoSaveDelayMs:10});
  document.body.append(root);
  const houseNo=root.querySelector('#application-contact_address-houseNo');
  houseNo.value='111/22';houseNo.dispatchEvent(new Event('input'));
  await flush(40);
  expect(onSessionExpired).toHaveBeenCalledTimes(1);
  expect(window.sessionStorage.getItem('co-ed:draft-recovery:'+ID)).toContain('111/22');

  // Mount fresh editor with working save -> recovery banner appears and clears storage once saved
  const freshClient=createApplicationPreview({scenario:'application-ready'});
  const freshApp=await freshClient.get(ID);
  const root2=renderApplicationEditor({client:freshClient,application:freshApp,signal:controller.signal,autoSaveDelayMs:10});
  document.body.replaceChildren(root2);
  expect(root2.textContent).toContain('ก่อน Session หมดอายุ');
  button(root2,'นำข้อมูลกลับมาใช้').click();
  await flush(50);
  expect(root2.querySelector('#application-contact_address-houseNo').value).toBe('111/22');
  expect((await freshClient.get(ID)).payload.contact_address).toContain('111/22 ');
  expect(window.sessionStorage.getItem('co-ed:draft-recovery:'+ID)).toBeNull();
});

test('submitted historical form keeps its original attempt-based view instead of silently adopting new criteria',async()=>{
  const {root}=await editor('application-submitted');
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  expect(root.querySelector('#application-selected_courses')).not.toBeNull();
  expect(root.textContent).not.toContain('กรอกเฉพาะเกรดสูงสุด');
});

test('old Draft acknowledgement booleans cannot preselect the stronger statement; an explicit check stores the criteria version',async()=>{
  const client=createApplicationPreview({scenario:'application-confirmed-regular'}),application=await client.get(ID);
  delete application.payload.academic_criteria_acknowledgement;
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:10});
  document.body.append(root);
  root.querySelector('[aria-controls="application-interests"]').click();await flush();
  const check=root.querySelector('#application-acknowledgements-required_courses');
  expect(check.checked).toBe(false);
  check.click();
  await flush(50);
  expect((await client.get(ID)).payload.academic_criteria_acknowledgement).toBe(require('../src/shared/faculty-criteria').ID);
});

test('a retained multi-attempt Draft preserves both attempts in confirmed mode, uses highest grade and hides repeat add when at least C',async()=>{
  const client=createApplicationPreview({scenario:'application-confirmed-special'});
  let application=await client.get(ID);
  const records=application.payload.course_attempts.map(r=>r.code==='CS100'?{...r,points:'0'}:r).concat({code:'CS100',attempt:2,points:'3.5'});
  await client.save(ID,{operation_id:webcrypto.randomUUID(),expected_version:application.version,payload:{course_attempts:records}});
  application=await client.get(ID);
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:10});
  document.body.append(root);
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  expect(root.querySelector('#grade-CS100-1').value).toBe('0');
  expect(root.querySelector('#grade-CS100-2').value).toBe('3.5');
  expect(root.querySelector('#application-declared_group_gpa').value).toBe('3.07');
  expect(button(root,'ถัดไป').disabled).toBe(false);
  expect(button(root,'เพิ่มครั้งที่เรียนซ้ำ (คพ.100)')).toBeUndefined();
});

test.each(['application-failed','application-conflict'])('failed auto-save keeps typed personal fields, warns before navigation and shows retry: %s',async scenario=>{
  const {root,guard}=await editor(scenario);
  const input=root.querySelector('#application-contact_address-houseNo');
  input.value='141/9';input.dispatchEvent(new Event('input',{bubbles:true}));
  expect(guard()).toBe(false);expect(window.confirm).toHaveBeenCalled();
  await flush(50);
  expect(root.querySelector('#application-contact_address-houseNo').value).toBe('141/9');
  expect(root.textContent).toContain('บันทึกอัตโนมัติไม่สำเร็จ');
  expect(root.querySelector('[data-save-retry]').hidden).toBe(false);
  expect(root.querySelector('[data-save-state]').dataset.saveTone).toBe('error');
});

test('production editor refuses a SUBMITTED result without matching committed delivery proof and retains fields',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  delete application.preview;
  client.submit=jest.fn(async()=>({...application,status:'SUBMITTED',version:2}));
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:10});
  document.body.append(root);
  root.querySelector('[aria-controls="application-review"]').click();await flush(60);
  root.querySelector('#application-submit-consent').click();
  root.querySelector('.application-footer-navigation [data-submit]').click();
  button(root,'ยืนยันส่งและล็อกข้อมูล').click();await flush(60);
  expect(root.querySelector('[role=alert]').textContent).toContain('ยังยืนยันผลส่งเข้าคิวไม่ได้');
  expect(root.textContent).not.toContain('ส่งใบสมัครสำเร็จ');
  expect(root.querySelector('#application-contact_address-houseNo').value).toBe('99/1');
  expect(root.querySelector('#application-contact_address-houseNo').readOnly).toBe(false);
});

test('submitted editor displays only a matching server-backed queue receipt with a clear non-selection meaning',async()=>{
  const client=createApplicationPreview({scenario:'application-submitted'}),application=await client.get(ID);
  delete application.preview;
  application.submission={id:'14100000-0000-4000-8000-000000000090'};
  application.delivery_receipt={status:'QUEUED_FOR_COORDINATOR',application_id:application.id,submission_id:application.submission.id,
    application_version:application.version,cycle_id:application.cycle_id,cycle_name:'รอบสมมติ',department:'CS',program:'ภาคปกติ',submitted_at:'2026-11-04T00:00:00Z'};
  const root=renderApplicationEditor({client,application,signal:controller.signal});document.body.append(root);
  const proof=root.querySelector('[aria-label="หลักฐานส่งเข้าคิว"]');
  expect(proof.textContent).toContain(application.submission.id);
  expect(proof.textContent).toContain('ยังไม่ใช่การรับเรื่องหรือผลคัดเลือก');
  expect(button(root,'ยืนยันส่งและล็อกข้อมูล')).toBeUndefined();
});

test('oversized/disguised file stays rejected, prior saved document is preserved',async()=>{
  const {root,client}=await editor('application-ready'),old=(await client.get(ID)).documents;
  root.querySelector('[aria-controls="application-documents"]').click();await flush();
  const input=root.querySelector('#file-resume');
  Object.defineProperty(input,'files',{configurable:true,value:[new File(['bad'],'fake.exe',{type:'application/pdf'})]});
  input.dispatchEvent(new Event('change'));await flush();
  expect(root.textContent).toContain('ใช้ไฟล์ PDF เท่านั้น');
  expect((await client.get(ID)).documents).toEqual(old);
});

test('closed round Draft is visible without masquerading as submitted or offering write controls',async()=>{
  const client=createApplicationPreview(),application=await client.get(ID);
  application.availability={can_edit:false};
  const root=renderApplicationEditor({client,application,signal:controller.signal});document.body.append(root);
  expect(root.textContent).toContain('ใบสมัครนี้ยังไม่ได้ส่ง');
  expect(root.querySelector('#application-contact_phone').readOnly).toBe(true);
  expect(root.querySelector('input[type=file]')).toBeNull();
  expect(button(root,'ส่งใบสมัคร')).toBeUndefined();
});

test('newly verified curriculum/email can be adopted explicitly without hidden immutable-field conflicts',async()=>{
  const client=createApplicationPreview(),application=await client.get(ID);
  application.payload.curriculum='61';application.payload.institutional_email='old@example.invalid';
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:10});
  document.body.append(root);
  button(root,'ใช้อีเมลมหาวิทยาลัยที่ยืนยัน').click();
  root.querySelector('[aria-controls="application-academic"]').click();await flush(50);
  expect(root.textContent).toContain('ต่างจากฉบับร่างเดิม');
  button(root,'ใช้หลักสูตรที่ยืนยัน').click();
  await flush(50);
  const saved=await client.get(ID);
  expect(saved.payload.curriculum).toBe('66');
  expect(saved.payload.institutional_email).toBe(saved.official.institutional_email);
  expect(saved.payload.acknowledgements.preplacement).toBe(false);
  expect(saved.payload.course_attempts.length).toBeGreaterThan(0);
});

test('in-page links respect reduced motion without animations blocking focus',async()=>{
  window.matchMedia=jest.fn(()=>({matches:true}));
  const {root}=await editor('application-ready');
  const scroll=jest.fn();Element.prototype.scrollIntoView=scroll;
  root.querySelector('[aria-controls="application-documents"]').click();await flush();
  const section=root.querySelector('#application-documents');
  expect(section.hidden).toBe(false);
  expect(scroll).toHaveBeenCalledWith({behavior:'auto',block:'start'});
  expect(document.activeElement).toBe(root.querySelector('#application-documents-heading'));
  delete Element.prototype.scrollIntoView;
});

test('shell hash navigation cannot silently discard dirty input; session expiry still removes protected content',async()=>{
  const root=document.createElement('div');document.body.append(root);
  const location={hash:'#/student/application/'+ID},eventTarget=new EventTarget();
  const app=createShellApp({root,location,eventTarget,applicationClient:createApplicationPreview(),
    loadSession:async()=>({role:'STUDENT'}),startLogin:async()=>{},restartLogin:async()=>{},logout:async()=>{}});
  try{
    await app.start();await flush();await flush();
    const input=root.querySelector('#application-contact_address-houseNo');input.value='77/8';input.dispatchEvent(new Event('input'));
    location.hash='#/student/profile';eventTarget.dispatchEvent(new Event('hashchange'));
    expect(location.hash).toBe('#/student/application/'+ID);expect(root.querySelector('#application-contact_address-houseNo').value).toBe('77/8');
    app.expireSession();expect(root.querySelector('#application-contact_address-houseNo')).toBeNull();expect(root.textContent).not.toContain('77/8');
  }finally{app.destroy();}
});

test('list binds each existing application to its own route and filters already-used cycles',async()=>{
  const client=createApplicationPreview(),navigate=jest.fn(),root=renderApplicationWorkspace({client,signal:controller.signal,onNavigate:navigate});
  document.body.append(root);await flush();await flush();
  expect(root.querySelector('#application-cycle').options.length).toBe(2);
  root.querySelector('.student-feature-action').click();expect(navigate).toHaveBeenCalledWith('#/student/application/'+ID);
  expect(getRoute('#/student/application/'+ID).params.applicationId).toBe(ID);
  for(const role of ['STAFF','ADVISOR','COORDINATOR','COMMITTEE','ADMIN'])expect(canRoleAccessRoute(role,'#/student/application/'+ID)).toBe(false);
  expect(getRoute('#/student/application/not-a-uuid')).toBeNull();
});

test.each(['application-pending','application-ready','application-61','application-failed','application-conflict','application-submitted'])('actual preview composition boots %s without sending it into the old Plan fixture model',async scenario=>{
  const clients=createWorkspacePreviewClients({role:'STUDENT',scenario,delayMs:0});
  expect(await clients.loadSession()).toMatchObject({role:'STUDENT'});
  const root=document.createElement('div');document.body.append(root);
  const app=createShellApp({...clients,root,location:{hash:'#/student/application/'+ID},eventTarget:new EventTarget(),
    startLogin:async()=>{},restartLogin:async()=>{},logout:async()=>{}});
  try{await app.start();await flush();await flush();expect(root.querySelector('.application-editor')).not.toBeNull();expect(root.textContent).toContain('Local Preview');}
  finally{app.destroy();}
});

test('six visible navigation stages preserve Draft fields, auto-save on Next, and return via left step rail without Back button',async()=>{
  const {root,client}=await editor('application-ready');
  expect(root.querySelectorAll('h1')).toHaveLength(1);
  expect(root.querySelector('.student-editor-rail .application-steps')).not.toBeNull();
  expect(button(root,'ถัดไป').textContent).toBe('ถัดไป: ผลการเรียน');
  expect(root.querySelector('#application-student_number').readOnly).toBe(true);
  expect(root.querySelectorAll('.application-step-button')).toHaveLength(6);
  expect(root.querySelectorAll('.application-step:not([hidden])')).toHaveLength(1);
  const input=root.querySelector('#application-contact_email');
  input.value='different@example.invalid';input.dispatchEvent(new Event('input'));
  button(root,'ถัดไป').click();await flush(50);
  expect(root.querySelector('#application-academic').hidden).toBe(false);
  expect(button(root,'ย้อนกลับ')).toBeUndefined();
  expect((await client.get(ID)).payload.contact_email).toBe('different@example.invalid');
  expect((await client.get(ID)).payload).not.toHaveProperty('student_number');
  // Navigate back to Step 1 via left rail
  root.querySelector('[aria-controls="application-identity"]').click();await flush();
  expect(root.querySelector('#application-contact_email').value).toBe('different@example.invalid');
});

test.each([['application-ready','CS261','CS301'],['application-61','CS264','CS302']])('curriculum-specific letter grades and declarations are shown: %s',async(scenario,last,future)=>{
  const {root,client}=await editor(scenario);
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  const grade=root.querySelector('#grade-'+last+'-1');expect(grade.tagName).toBe('SELECT');
  expect(Array.from(grade.options).map(o=>o.textContent)).toContain('B+ (3.5)');
  grade.value='3.5';grade.dispatchEvent(new Event('change'));
  const choice=root.querySelector('#application-selected_courses');choice.value='CS216';choice.dispatchEvent(new Event('change'));
  expect(root.textContent).toContain('ไม่คิดเป็น F');expect(root.querySelector('#grade-CS213-1')).toBeNull();
  const cs216=root.querySelector('#grade-CS216-1');cs216.value='3';cs216.dispatchEvent(new Event('change'));
  await flush(50);
  root.querySelector('[aria-controls="application-interests"]').click();await flush();
  expect(root.querySelectorAll('[data-field^="acknowledgements."]')).toHaveLength(7);
  expect(root.querySelector('#application-acknowledgements-preplacement').parentElement.textContent).toContain(future.replace('CS','คพ.'));
  const p=(await client.get(ID)).payload;
  expect(p.course_attempts.find(r=>r.code===last).points).toBe('3.5');
  expect(p.course_attempts.some(r=>r.code==='CS213')).toBe(true);
});

test('multiple job choices, Other and long skills round-trip safely to review',async()=>{
  const {root,client}=await editor('application-ready');
  root.querySelector('[aria-controls="application-interests"]').click();await flush();
  const backend=root.querySelector('input[value="BACKEND"]');backend.checked=true;backend.dispatchEvent(new Event('change'));
  const other=root.querySelector('#application-interested_position_other');other.value='Security engineer';other.dispatchEvent(new Event('input'));
  const skills=root.querySelector('#application-skills_detail');skills.value='<img src=x onerror=alert(1)>\n'+('JavaScript testing '.repeat(100));skills.dispatchEvent(new Event('input'));
  root.querySelector('[aria-controls="application-review"]').click();await flush(60);
  const p=(await client.get(ID)).payload;
  expect(p.interested_position_codes).toEqual(expect.arrayContaining(['FRONTEND','SOFTWARE','BACKEND','OTHER']));
  expect(p.skills_detail.length).toBeGreaterThan(120);
  expect(root.querySelector('#application-review').textContent).toContain('Security engineer');
  expect(root.querySelector('#application-review img')).toBeNull();
});

test('readiness errors focus the summary then reveal and focus a field in another step',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  client.readiness=async()=>({can_submit:false,blockers:[{field:'guardian_phone',message:'กรุณาระบุเบอร์ผู้ปกครอง'}]});
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:10});
  document.body.append(root);
  root.querySelector('[aria-controls="application-review"]').click();await flush(60);
  expect(document.activeElement).toBe(root.querySelector('[data-feedback]'));
  root.querySelector('[data-feedback] a').click();await flush();
  expect(root.querySelector('#application-guardian').hidden).toBe(false);
  const input=root.querySelector('#application-guardian_phone');
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(input.getAttribute('aria-describedby').split(' ').find(id=>id.endsWith('-error'))).textContent).toContain('เบอร์ผู้ปกครอง');
});

test('guardian address copy is explicit and does not overwrite an existing address without confirmation',async()=>{
  const {root,client}=await editor('application-ready');
  root.querySelector('[aria-controls="application-guardian"]').click();await flush();
  const original=root.querySelector('#application-guardian_address-houseNo').value;
  button(root,'ใช้ที่อยู่เดียวกับนักศึกษา').click();
  expect(root.querySelector('#application-guardian_address-houseNo').value).toBe(original);
  window.confirm.mockReturnValue(true);
  button(root,'ใช้ที่อยู่เดียวกับนักศึกษา').click();
  expect(root.querySelector('#application-guardian_address-houseNo').value).toBe(root.querySelector('#application-contact_address-houseNo').value);
  await flush(50);
  const saved=await client.get(ID);
  expect(saved.payload.guardian_address).toBe(saved.payload.contact_address);
});

test('name reuse splits official Thai name into first/last fields and auto-saves',async()=>{
  const client=createApplicationPreview(),application=await client.get(ID);
  application.payload.thai_full_name='';
  const official=JSON.stringify(application.official),save=jest.spyOn(client,'save');
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:15});
  document.body.append(root);
  const first=root.querySelector('#application-thai_first_name'),last=root.querySelector('#application-thai_last_name'),action=button(root,'ใช้ชื่อทางการ');
  expect(action.parentElement.parentElement).toBe(first.parentElement);
  expect(action.className).toBe('application-inline-action');
  expect(action.getAttribute('aria-controls')).toBe(first.id);
  action.focus();action.click();
  expect(document.activeElement).toBe(first);
  expect(first.value).toBe('ณัฐวดี');
  expect(last.value).toBe('ศิริกุล');
  expect(JSON.stringify(application.official)).toBe(official);
  expect(save).not.toHaveBeenCalled();
  await flush(50);
  expect(save).toHaveBeenCalledTimes(1);
  expect((await client.get(ID)).payload.thai_full_name).toBe(application.official.full_name);
});

test.each(['submitted','closed'])('reuse actions are absent for %s applications',async mode=>{
  const client=createApplicationPreview(),application=await client.get(ID);
  application.payload.thai_full_name='';application.payload.contact_email='';
  if(mode==='submitted')application.status='SUBMITTED';else application.availability={can_edit:false};
  const root=renderApplicationEditor({client,application,signal:controller.signal});document.body.append(root);
  expect(root.querySelector('.application-inline-action')).toBeNull();
});

test('trusted language-specific names stay read-only; changing curriculum resets only affected declarations',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  application.official.english_full_name='Verified Fictional Name';delete application.official.curriculum;
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:15});
  document.body.append(root);
  expect(root.querySelector('#application-english_first_name').readOnly).toBe(true);
  expect(root.querySelector('#application-english_last_name').readOnly).toBe(true);
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  const choice=root.querySelector('#application-curriculum');choice.value='61';choice.dispatchEvent(new Event('change'));
  expect(root.querySelector('#application-acknowledgements-required_courses').checked).toBe(false);
  expect(root.querySelector('#application-acknowledgements-additional_courses').checked).toBe(false);
  expect(root.querySelector('#application-acknowledgements-preplacement').checked).toBe(false);
  expect(root.querySelector('#application-acknowledgements-conduct').checked).toBe(true);
});

test('old submitted form is readable without fabricating new declarations or edit actions',async()=>{
  const client=createApplicationPreview({scenario:'application-submitted'}),application=await client.get(ID);
  application.form_version=1;
  application.payload.acknowledgements={terms:true,conduct:true,preplacement:true};delete application.payload.contact_email;
  const root=renderApplicationEditor({client,application,signal:controller.signal});document.body.append(root);
  expect(root.querySelector('#application-review').hidden).toBe(false);
  expect(root.textContent).toContain('จะไม่ถูกเติมย้อนหลัง');
  expect(root.querySelector('#application-acknowledgements-program').checked).toBe(false);
  expect(button(root,'ส่งใบสมัคร')).toBeUndefined();
});

test('client uses protected API, no-store, no auth leakage to S3, enforces student filename and retries uncertain completion with same receipt',async()=>{
  const ticket='14100000-0000-4000-8000-000000000020',op='14100000-0000-4000-8000-000000000021',complete='14100000-0000-4000-8000-000000000022';
  let completions=0;
  const fetchImpl=jest.fn(async(url,options)=>{
    if(url.endsWith('/uploads'))return response({ticket_id:ticket,upload:{url:'https://private-s3.example.invalid',method:'POST',auth_required:false,fields:{key:'staging/test'}}});
    if(url.endsWith('/complete')){if(!completions++)throw new Error('network timeout after commit');return response({id:ID,version:2});}
    if(url==='https://private-s3.example.invalid/')return {ok:true};throw new Error('unexpected URL '+url);
  });
  const client=createApplicationClient({apiBaseUrl:'https://api.example.invalid',getAccessToken:async()=>'test-token',fetchImpl,cryptoImpl:webcrypto});
  const wrongFile={size:9,name:'resume.pdf',type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode('%PDF-test').buffer};
  await expect(client.upload(ID,'resume',wrongFile,{version:1,operationId:op,completeOperationId:complete,studentNumber:'6700000001'})).rejects.toMatchObject({code:'FILE_INVALID'});
  const file={size:9,name:'CV-6700000001.pdf',type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode('%PDF-test').buffer};
  const options={version:1,operationId:op,completeOperationId:complete,studentNumber:'6700000001'};
  await expect(client.upload(ID,'resume',file,options)).rejects.toMatchObject({code:'RESULT_UNKNOWN'});
  await expect(client.upload(ID,'resume',file,options)).resolves.toMatchObject({version:2});
  expect(fetchImpl.mock.calls.filter(([u])=>u.endsWith('/uploads'))).toHaveLength(1);
  const s3=fetchImpl.mock.calls.find(([u])=>u.includes('private-s3'));expect(s3[1].headers.Authorization).toBeUndefined();
  expect(s3[1].credentials).toBe('omit');expect(s3[1].redirect).toBe('error');
  const api=fetchImpl.mock.calls.find(([u])=>u.endsWith('/uploads'));expect(api[1].headers.Authorization).toBe('Bearer test-token');expect(api[1].cache).toBe('no-store');
  expect(JSON.parse(fetchImpl.mock.calls.at(-1)[1].body).operation_id).toBe(complete);
});

test('local transfer target cannot send a token to a foreign origin or unrelated path',async()=>{
  const fetchImpl=jest.fn(async()=>response({ticket_id:ID,upload:{url:'https://evil.example.invalid/api/v4/applications/'+ID+'/uploads/'+ID+'/content',auth_required:true,method:'PUT'}}));
  const client=createApplicationClient({apiBaseUrl:'https://api.example.invalid',getAccessToken:async()=>'private-token',fetchImpl,cryptoImpl:webcrypto});
  const file={name:'x.pdf',size:1,type:'application/pdf',arrayBuffer:async()=>new TextEncoder().encode('1').buffer};
  await expect(client.upload(ID,'resume',file,{version:1,operationId:ID,completeOperationId:ID})).rejects.toMatchObject({code:'UNSAFE_TARGET'});
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

test('Step 1 uses a select dropdown for name_prefix with standard titles and preserves legacy values',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  application.payload.name_prefix='ว่าที่ร้อยตรี';
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:15});
  document.body.append(root);
  const prefix=root.querySelector('#application-name_prefix');
  expect(prefix.tagName).toBe('SELECT');
  expect(Array.from(prefix.options).map(o=>o.value)).toEqual(['','นาย','นาง','นางสาว','ว่าที่ร้อยตรี']);
  prefix.value='นาง';prefix.dispatchEvent(new Event('change'));
  await flush(50);
  expect((await client.get(ID)).payload.name_prefix).toBe('นาง');
});

test('confirmed mode auto-shows attempt 2 when below C, unlocks Next once attempt 2 is at least C, and prunes later attempts on C+',async()=>{
  const {root}=await editor('application-confirmed-regular');
  root.querySelector('[aria-controls="application-academic"]').click();await flush();
  expect(root.querySelector('#grade-CS100-2')).toBeNull();
  expect([...root.querySelectorAll('button')].some(b=>b.textContent.startsWith('เพิ่มครั้งที่เรียน'))).toBe(false);

  const first=root.querySelector('#grade-CS100-1');
  first.value='1.5';first.dispatchEvent(new Event('change'));
  const second=root.querySelector('#grade-CS100-2');
  expect(second).not.toBeNull();
  expect(root.querySelector('.application-grade-remove')).toBeNull();
  expect(button(root,'ถัดไป').disabled).toBe(true);

  second.value='3';second.dispatchEvent(new Event('change'));
  expect(root.querySelector('#grade-CS100-3')).toBeNull();
  expect(button(root,'ถัดไป').disabled).toBe(false);
  expect(root.querySelector('#application-declared_group_gpa').value).toBe('3.00');

  // Changing attempt 1 to >= C automatically removes attempt 2
  const firstAgain=root.querySelector('#grade-CS100-1');
  firstAgain.value='3.5';firstAgain.dispatchEvent(new Event('change'));
  expect(root.querySelector('#grade-CS100-2')).toBeNull();
  expect(button(root,'ถัดไป').disabled).toBe(false);
});

test('Step 1 searchable Thai address separates moo/soi/road, updates Bangkok labels, auto-fills zip and requires 5 digits',async()=>{
  const client=createApplicationPreview({scenario:'application-ready'}),application=await client.get(ID);
  application.payload.contact_address='ที่อยู่ข้อความเดิมที่ไม่แยกช่อง';
  const root=renderApplicationEditor({client,application,signal:controller.signal,autoSaveDelayMs:15});
  document.body.append(root);

  expect(root.textContent).toContain('ที่อยู่เดิมที่บันทึกไว้: ที่อยู่ข้อความเดิมที่ไม่แยกช่อง');
  expect(button(root,'ถัดไป').disabled).toBe(true);

  const house=root.querySelector('#application-contact_address-houseNo');
  house.value='12/3';house.dispatchEvent(new Event('input'));
  const moo=root.querySelector('#application-contact_address-moo');
  const soi=root.querySelector('#application-contact_address-soi');
  const road=root.querySelector('#application-contact_address-road');
  expect(moo).not.toBeNull();expect(soi).not.toBeNull();expect(road).not.toBeNull();

  const provInput=root.querySelector('#application-contact_address-province');
  provInput.dispatchEvent(new Event('focus'));
  provInput.value='กรุงเทพ';provInput.dispatchEvent(new Event('input'));
  const bkkOpt=root.querySelector('#application-contact_address-province-listbox [data-value="กรุงเทพมหานคร"]');
  expect(bkkOpt).not.toBeNull();
  bkkOpt.click();

  expect(root.querySelector('label[for="application-contact_address-district"]').textContent).toBe('เขต *');
  expect(root.querySelector('label[for="application-contact_address-subdistrict"]').textContent).toBe('แขวง *');

  const distInput=root.querySelector('#application-contact_address-district');
  distInput.dispatchEvent(new Event('focus'));
  distInput.value='พระนคร';distInput.dispatchEvent(new Event('input'));
  root.querySelector('#application-contact_address-district-listbox [data-value="พระนคร"]').click();

  const subInput=root.querySelector('#application-contact_address-subdistrict');
  subInput.dispatchEvent(new Event('focus'));
  subInput.value='พระบรม';subInput.dispatchEvent(new Event('input'));
  root.querySelector('#application-contact_address-subdistrict-listbox [data-value="พระบรมมหาราชวัง"]').click();

  const zip=root.querySelector('#application-contact_address-postalCode');
  expect(zip.value).toBe('10200');
  // Optional moo/soi/road empty still unlocks Next
  expect(button(root,'ถัดไป').disabled).toBe(false);

  // Fill moo/soi/road (with & without prefixes) and check auto-prefixing without duplicates
  moo.value='4';moo.dispatchEvent(new Event('input'));
  soi.value='ซอยราชดำเนิน 2';soi.dispatchEvent(new Event('input'));
  road.value='หน้าพระลาน';road.dispatchEvent(new Event('input'));

  // Non-numeric postal code blocks Next and shows numeric validation error
  zip.value='1020A';zip.dispatchEvent(new Event('input'));
  expect(button(root,'ถัดไป').disabled).toBe(true);
  expect(root.querySelector('#application-contact_address-postalCode-error').textContent).toContain('ตัวเลข 5 หลัก');

  zip.value='10200';zip.dispatchEvent(new Event('input'));
  expect(button(root,'ถัดไป').disabled).toBe(false);
  await flush(50);
  expect((await client.get(ID)).payload.contact_address).toBe('12/3 หมู่ 4 ซอยราชดำเนิน 2 ถนนหน้าพระลาน แขวงพระบรมมหาราชวัง เขตพระนคร กรุงเทพมหานคร 10200');
});

test('save status tone toggles saved -> saving -> saved for header and footer dots',async()=>{
  const {root}=await editor('application-ready');
  for(const el of root.querySelectorAll('[data-save-state]')) {
    expect(el.dataset.saveTone).toBe('saved');
  }
  const phone=root.querySelector('#application-contact_phone');
  phone.value='0891234567';phone.dispatchEvent(new Event('input'));
  for(const el of root.querySelectorAll('[data-save-state]')) {
    expect(el.dataset.saveTone).toBe('saving');
  }
  await flush(50);
  for(const el of root.querySelectorAll('[data-save-state]')) {
    expect(el.dataset.saveTone).toBe('saved');
  }
});
