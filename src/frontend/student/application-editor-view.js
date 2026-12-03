import {FILE_KINDS,ALL_FILE_KINDS,validateApplicationFile} from './application-client.js';
import form from '../../shared/application-form.js';
import {createWorkspaceIcon} from '../ui/workspace-presentation.js';
import {renderStudentPageHeader,formatStudentDate} from './workspace-components.js';
import {assertCommittedDelivery,hasCommittedDelivery} from './application-receipt.js';
import {renderApplicationResult} from './application-result.js';
import accessMessages from '../../shared/application-access.js';
import faculty from '../../shared/faculty-criteria.js';
import {
  createAddressState,
  isAddressStateComplete,
  validateAddressField,
  renderThaiAddressField
} from './address-field.js';

const {READ_ONLY_MESSAGE,stageMessage}=accessMessages;
const {
  GROUPS,EXTRAS,GRADES,MAJORS,POSITIONS,EMAIL,REQUIRED_FILE_KINDS,GUARDIAN_RELATIONSHIPS,
  isThaiName,isEnglishName,isValidPhone,splitFullName,joinFullName,expectedDocumentFormat,computeCoreGroupGpa,reportingTermOptions
}=form;
const STEPS=[
  ['identity','ข้อมูลผู้สมัคร'],
  ['academic','ผลการเรียน'],
  ['interests','ความสนใจและคำรับรอง'],
  ['documents','เอกสารแนบ'],
  ['guardian','ผู้ติดต่อฉุกเฉิน'],
  ['review','ตรวจทานและส่ง']
];
const STANDARD_RELATIONSHIPS=GUARDIAN_RELATIONSHIPS.filter(value=>value!=='อื่น ๆ');
const DRAFT_RECOVERY_PREFIX='co-ed:draft-recovery:';
const DECIMAL_GPA=/^\d(?:\.\d{1,4})?$/;
const copy=v=>JSON.parse(JSON.stringify(v));
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn,secondary=true)=>{const b=node('button',`shell-button${secondary?' shell-button--secondary':''}`,label);b.type='button';b.addEventListener('click',fn);return b;};
const gradeLabel=value=>GRADES.find(([points])=>Number(points)===Number(value))?.[1] || String(value);

function readRecovery(appId) {
  try {
    const raw=globalThis.sessionStorage?.getItem(DRAFT_RECOVERY_PREFIX+appId);
    if(!raw)return null;
    const parsed=JSON.parse(raw);
    if(!parsed || typeof parsed.draft!=='object' || !parsed.draft)return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeRecovery(appId,draft) {
  try {
    globalThis.sessionStorage?.setItem(DRAFT_RECOVERY_PREFIX+appId,JSON.stringify({draft:copy(draft),savedAt:new Date().toISOString()}));
  } catch {
    // Session storage is optional; never block expiry handling if unavailable.
  }
}

function removeRecovery(appId) {
  try {
    globalThis.sessionStorage?.removeItem(DRAFT_RECOVERY_PREFIX+appId);
  } catch {
    // Ignore storage cleanup errors.
  }
}

export function renderApplicationEditor({client,workflowClient,application,signal,onSessionExpired,onBack,setLeaveGuard,autoSaveDelayMs=1000}={}) {
  const root=node('div','application-editor student-editor');
  root.dataset.studentPage='true';
  let app=application,draft=copy(app.payload || {}),dirty=false,busy=false,saving=false,saveFailed=false,checkingReadiness=false;
  let result=null,activeStep=app.status==='SUBMITTED'?5:0,message='',errors=[],confirming=false,hasError=false,consentChecked=false;
  let saveTimer=null,savePromise=null,saveQueued=false,hasAutoSavedOnce=false;
  let pendingRecovery=null,resultPanel;
  let contactAddressCtrl=null,guardianAddressCtrl=null;
  const attempts=new Map(),uploadingKinds=new Map(),uploadErrors=new Map(),touched=new Set();
  const uiState={
    thaiFirst:'',thaiLast:'',
    englishFirst:'',englishLast:'',
    guardianFirst:'',guardianLast:'',
    guardianRelSelect:'',guardianRelOther:'',
    contactAddress:createAddressState(''),
    guardianAddress:createAddressState('')
  };
  const maintenanceReadOnly=()=>app.access?.read_only===true;
  const readOnly=()=>maintenanceReadOnly() || app.access?.can_edit===false || !['DRAFT','NEEDS_REVISION'].includes(app.status) || app.availability?.can_edit===false || app.status==='NEEDS_REVISION' && app.availability?.can_edit!==true;
  const pendingAcademic=()=>app.official?.identity_source==='TU_ONBOARDING' && app.official?.registration?.study_source==='self_reported';
  const confirmedCriteria=()=>app.academic_criteria?.id===faculty.ID;
  const acknowledged=key=>draft.acknowledgements?.[key]===true && (key!=='required_courses' || !confirmedCriteria() || draft.academic_criteria_acknowledgement===faculty.ID);
  const current=()=>app.official.curriculum || draft.curriculum || '';
  const display=key=>app.official[key] || draft[key] || '';

  function syncUiFromDraft() {
    const thai=splitFullName(display('thai_full_name'));
    uiState.thaiFirst=thai.first;uiState.thaiLast=thai.last;
    const eng=splitFullName(display('english_full_name'));
    uiState.englishFirst=eng.first;uiState.englishLast=eng.last;
    const guardian=splitFullName(draft.guardian_name || '');
    uiState.guardianFirst=guardian.first;uiState.guardianLast=guardian.last;
    const rel=typeof draft.guardian_relationship==='string'?draft.guardian_relationship.trim():'';
    if(STANDARD_RELATIONSHIPS.includes(rel)) {
      uiState.guardianRelSelect=rel;uiState.guardianRelOther='';
    } else if(rel==='อื่น ๆ') {
      uiState.guardianRelSelect='อื่น ๆ';uiState.guardianRelOther='';
    } else if(rel) {
      uiState.guardianRelSelect='อื่น ๆ';uiState.guardianRelOther=rel;
    } else {
      uiState.guardianRelSelect='';uiState.guardianRelOther='';
    }
    uiState.contactAddress=createAddressState(draft.contact_address || '');
    uiState.guardianAddress=createAddressState(draft.guardian_address || '');
  }

  function expectedAlternative() {
    if(!confirmedCriteria())return '';
    return faculty.TRACKS[faculty.programType(app.official,draft)]?.course || '';
  }

  function activeAlternative() {
    if(confirmedCriteria())return expectedAlternative();
    return draft.selected_courses?.alternative || '';
  }

  function computeCoreSummary() {
    const curriculum=current();
    const alternative=activeAlternative();
    const credits=confirmedCriteria()?null:app.policy?.data?.credits || null;
    return computeCoreGroupGpa({curriculum,alternative,courseAttempts:draft.course_attempts || [],credits});
  }

  function syncComputedGroupGpa() {
    if(readOnly())return computeCoreSummary();
    const core=computeCoreSummary();
    if(core.complete)draft.declared_group_gpa=core.exactGpa;
    else if(current())draft.declared_group_gpa='';
    return core;
  }

  function ensureConfirmedTrackDefault() {
    if(readOnly() || !confirmedCriteria())return;
    const expected=expectedAlternative();
    if(expected && (!draft.selected_courses || !draft.selected_courses.alternative)) {
      draft.selected_courses={alternative:expected};
    }
  }

  syncUiFromDraft();
  if(!readOnly())pendingRecovery=readRecovery(app.id);

  const canLeave=()=>!(dirty || busy || saving || uploadingKinds.size) || window.confirm(
    busy || saving || uploadingKinds.size
      ?'กำลังทำรายการ ผลอาจถูกบันทึกแล้ว ต้องการออกจากหน้านี้หรือไม่?'
      :'ยังมีข้อมูลที่กำลังรอบันทึกอัตโนมัติ ต้องการออกจากหน้านี้หรือไม่?'
  );
  setLeaveGuard?.(canLeave);
  const beforeUnload=e=>{if(dirty || busy || saving || uploadingKinds.size){e.preventDefault();e.returnValue='';}};
  window.addEventListener('beforeunload',beforeUnload);

  root.addEventListener('focusin',event=>{
    const target=event.target;
    if(!target || typeof target.matches!=='function' || !target.matches('input, select, textarea, button'))return;
    const footerEl=root.querySelector('.application-footer');
    if(!footerEl || footerEl.contains(target) || window.getComputedStyle(footerEl).position!=='sticky')return;
    const fieldRect=target.getBoundingClientRect(),barRect=footerEl.getBoundingClientRect();
    if(barRect.height>0 && fieldRect.height>0 && fieldRect.height<200 && fieldRect.bottom>barRect.top-16) {
      window.scrollBy?.({top:fieldRect.bottom-barRect.top+24,behavior:'auto'});
    }
  });

  signal?.addEventListener('abort',()=>{
    clearTimeout(saveTimer);
    window.removeEventListener('beforeunload',beforeUnload);
    attempts.clear();uploadingKinds.clear();uploadErrors.clear();
  },{once:true});

  function setCurriculum(value) {
    draft.curriculum=value;
    draft.acknowledgements ||= {};
    for(const key of ['required_courses','additional_courses','preplacement'])draft.acknowledgements[key]=false;
    syncComputedGroupGpa();
  }

  function validateStep(stepIndex) {
    const issues=[];
    if(stepIndex===0) {
      if(!MAJORS.some(([code])=>code===draft.major_group)) {
        issues.push({field:'major_group',message:'กรุณาเลือกกลุ่มวิชาเอก (CIS หรือ ACS)',kind:'required'});
      }
      if(!String(display('name_prefix') || '').trim()) {
        issues.push({field:'name_prefix',message:'กรุณาระบุคำนำหน้าชื่อ เช่น นาย นาง นางสาว',kind:'required'});
      }
      if(!app.official.thai_full_name) {
        const first=uiState.thaiFirst.trim(),last=uiState.thaiLast.trim();
        if(!first)issues.push({field:'thai_first_name',message:'กรุณากรอกชื่อภาษาไทย (รูปแบบ: สมชาย)',kind:'required'});
        else if(!isThaiName(first))issues.push({field:'thai_first_name',message:'กรอกชื่อเป็นภาษาไทยเท่านั้น (รูปแบบ: สมชาย)',kind:'format'});
        if(!last)issues.push({field:'thai_last_name',message:'กรุณากรอกนามสกุลภาษาไทย (รูปแบบ: ใจดี)',kind:'required'});
        else if(!isThaiName(last))issues.push({field:'thai_last_name',message:'กรอกนามสกุลเป็นภาษาไทยเท่านั้น (รูปแบบ: ใจดี)',kind:'format'});
      }
      if(!app.official.english_full_name) {
        const first=uiState.englishFirst.trim(),last=uiState.englishLast.trim();
        if(!first)issues.push({field:'english_first_name',message:'กรุณากรอกชื่อภาษาอังกฤษ (รูปแบบ: Somchai)',kind:'required'});
        else if(!isEnglishName(first))issues.push({field:'english_first_name',message:'กรอกชื่อเป็นภาษาอังกฤษเท่านั้น (รูปแบบ: Somchai)',kind:'format'});
        if(!last)issues.push({field:'english_last_name',message:'กรุณากรอกนามสกุลภาษาอังกฤษ (รูปแบบ: Jaidee)',kind:'required'});
        else if(!isEnglishName(last))issues.push({field:'english_last_name',message:'กรอกนามสกุลเป็นภาษาอังกฤษเท่านั้น (รูปแบบ: Jaidee)',kind:'format'});
      }
      const uniEmail=String(app.official.institutional_email || draft.institutional_email || '').trim();
      if(!uniEmail)issues.push({field:'institutional_email',message:'กรุณาระบุอีเมลมหาวิทยาลัย (รูปแบบ: name@dome.tu.ac.th)',kind:'required'});
      else if(!EMAIL.test(uniEmail))issues.push({field:'institutional_email',message:'รูปแบบอีเมลมหาวิทยาลัยไม่ถูกต้อง ต้องมี @ (รูปแบบ: name@dome.tu.ac.th)',kind:'format'});
      const contactEmail=String(draft.contact_email || '').trim();
      if(!contactEmail)issues.push({field:'contact_email',message:'กรุณากรอกอีเมลที่ติดต่อได้ (รูปแบบ: name@example.com)',kind:'required'});
      else if(!EMAIL.test(contactEmail))issues.push({field:'contact_email',message:'รูปแบบอีเมลไม่ถูกต้อง ต้องมี @ และโดเมน (รูปแบบ: name@example.com)',kind:'format'});
      const phone=String(draft.contact_phone || '').trim();
      if(!phone)issues.push({field:'contact_phone',message:'กรุณากรอกเบอร์โทรติดต่อ (รูปแบบ: 0812345678)',kind:'required'});
      else if(!isValidPhone(phone))issues.push({field:'contact_phone',message:'เบอร์โทรต้องเป็นตัวเลข 7–15 หลัก ใส่ + นำหน้าได้ (รูปแบบ: 0812345678 หรือ +66812345678)',kind:'format'});
      issues.push(...validateAddressField(uiState.contactAddress,{fieldKey:'contact_address',emptyLabel:'กรุณากรอกที่อยู่ที่ติดต่อได้'}));
    } else if(stepIndex===1) {
      const curriculum=current();
      if(!GROUPS[curriculum])issues.push({field:'curriculum',message:'กรุณาเลือกหลักสูตร (2561 หรือ 2566)',kind:'required'});
      const gpaxRaw=String(draft.gpax ?? '').trim();
      if(!gpaxRaw)issues.push({field:'gpax',message:'กรุณากรอกเกรดเฉลี่ยสะสม (GPAX) (รูปแบบ: 3.25)',kind:'required'});
      else if(!DECIMAL_GPA.test(gpaxRaw) || Number(gpaxRaw)>4)issues.push({field:'gpax',message:'ระบุค่าระหว่าง 0.00 ถึง 4.00 ทศนิยมไม่เกิน 4 ตำแหน่ง (รูปแบบ: 3.25)',kind:'format'});
      else if(Number(gpaxRaw)<2.75)issues.push({field:'gpax',message:'GPAX ต้องไม่ต่ำกว่า 2.75 จึงจะไปขั้นตอนถัดไปได้',kind:'format'});
      if(!String(draft.gpax_reporting_term || '').trim()) {
        issues.push({field:'gpax_reporting_term',message:'กรุณาระบุภาคการศึกษาของ GPAX ตาม Transcript (เช่น 2/2568)',kind:'required'});
      }
      if(GROUPS[curriculum]) {
        const expected=confirmedCriteria()?expectedAlternative():activeAlternative();
        if(confirmedCriteria()) {
          if(!expected)issues.push({field:'selected_courses',message:'กรุณาเลือกกลุ่มวิชาเอก CIS หรือ ACS ในข้อมูลผู้สมัครก่อน',kind:'format'});
          else if(draft.selected_courses?.alternative!==expected)issues.push({field:'selected_courses',message:`ข้อมูลรายวิชาตามภาคต้องเป็น ${expected}`,kind:'format'});
        } else if(!['CS213','CS216'].includes(draft.selected_courses?.alternative)) {
          issues.push({field:'selected_courses',message:'กรุณาเลือกวิชาทางเลือก (คพ.213 หรือ คพ.216)',kind:'required'});
        }
        const blankMulti=GROUPS[curriculum].map(g=>g.length>1?expected:g[0]).filter(code=>{
          if(!code)return false;
          const rows=(draft.course_attempts || []).filter(r=>r.code===code);
          return rows.length>1 && rows.some(r=>r.points===null || r.points==='');
        });
        if(blankMulti.length)issues.push({field:'course_attempts',message:`กรุณาเลือกเกรดให้ครบทุกครั้งหรือลบแถวที่ว่าง (${blankMulti.map(c=>c.replace('CS','คพ.')).join(', ')})`,kind:'required'});
        const core=computeCoreSummary();
        if(!core.complete) {
          issues.push({field:'course_attempts',message:`กรุณาเลือกเกรดให้ครบทั้ง ${core.totalRequired} รายวิชาหลัก`,kind:'required'});
        } else {
          if(core.belowCCodes.length) {
            issues.push({field:'course_attempts',message:`รายวิชาหลักทุกวิชาต้องได้เกรด C (2.00) ขึ้นไป (ไม่ผ่านเกณฑ์: ${core.belowCCodes.map(c=>c.replace('CS','คพ.')).join(', ')})`,kind:'format'});
          }
          if(Number(core.exactGpa)<2.5) {
            issues.push({field:'declared_group_gpa',message:`เกรดเฉลี่ยวิชาที่ต้องเคยศึกษา (${core.gpa}) ต้องไม่ต่ำกว่า 2.50 จึงจะไปขั้นตอนถัดไปได้`,kind:'format'});
          }
        }
        const studies=draft.additional_studies || {};
        const studiedOrEnrolled=v=>v==='ENROLLED' || v==='STUDIED';
        if(curriculum==='66') {
          if(!studiedOrEnrolled(studies.CS180))issues.push({field:'additional_studies',message:'ต้องกำลังศึกษาหรือเคยศึกษา คพ.180',kind:'format'});
          if(!(studiedOrEnrolled(studies.CS262) || studiedOrEnrolled(studies.CS331) || studiedOrEnrolled(studies.CS240))) {
            issues.push({field:'additional_studies',message:'ต้องกำลังศึกษาหรือเคยศึกษาอย่างน้อย 1 วิชาจาก คพ.262 / คพ.331 / คพ.240',kind:'format'});
          }
        } else if(curriculum==='61') {
          if(!studiedOrEnrolled(studies.CS384))issues.push({field:'additional_studies',message:'ต้องกำลังศึกษาหรือเคยศึกษา คพ.384',kind:'format'});
          if(!(studiedOrEnrolled(studies.CS266) || studiedOrEnrolled(studies.CS322) || studiedOrEnrolled(studies.CS348))) {
            issues.push({field:'additional_studies',message:'ต้องกำลังศึกษาหรือเคยศึกษาอย่างน้อย 1 วิชาจาก คพ.266 / คพ.322 / คพ.348',kind:'format'});
          }
        }
      }
    } else if(stepIndex===2) {
      const codes=Array.isArray(draft.interested_position_codes)?draft.interested_position_codes:[];
      if(!codes.length)issues.push({field:'interested_position_codes',message:'กรุณาเลือกตำแหน่งงานที่สนใจอย่างน้อย 1 ตำแหน่ง',kind:'required'});
      if(codes.includes('OTHER') && !String(draft.interested_position_other || '').trim()) {
        issues.push({field:'interested_position_other',message:'กรุณาระบุตำแหน่งอื่นที่สนใจ',kind:'required'});
      }
      const skillsText=Object.hasOwn(draft,'skills_detail')?draft.skills_detail:(draft.skills || []).join('\n');
      if(!String(skillsText || '').trim())issues.push({field:'skills_detail',message:'กรุณาระบุทักษะและความถนัด',kind:'required'});
      for(const [key] of declarations()) {
        if(!acknowledged(key))issues.push({field:'acknowledgements.'+key,message:'กรุณารับรองคุณสมบัติข้อนี้ก่อนดำเนินการต่อ',kind:'required'});
      }
    } else if(stepIndex===3) {
      for(const kind of REQUIRED_FILE_KINDS) {
        if(uploadingKinds.has(kind)) {
          issues.push({field:'documents.'+kind,message:`กำลังอัปโหลด${FILE_KINDS[kind]} กรุณารอสักครู่`,kind:'format'});
        } else if(!app.documents?.some(d=>d.kind===kind)) {
          issues.push({field:'documents.'+kind,message:`กรุณาแนบไฟล์${FILE_KINDS[kind]} (${expectedDocumentFormat(kind,app.official.student_number)})`,kind:'required'});
        }
      }
    } else if(stepIndex===4) {
      const first=uiState.guardianFirst.trim(),last=uiState.guardianLast.trim();
      if(!first)issues.push({field:'guardian_first_name',message:'กรุณากรอกชื่อผู้ปกครองภาษาไทย (รูปแบบ: สมหญิง)',kind:'required'});
      else if(!isThaiName(first))issues.push({field:'guardian_first_name',message:'กรอกชื่อผู้ปกครองเป็นภาษาไทยเท่านั้น (รูปแบบ: สมหญิง)',kind:'format'});
      if(!last)issues.push({field:'guardian_last_name',message:'กรุณากรอกนามสกุลผู้ปกครองภาษาไทย (รูปแบบ: ใจดี)',kind:'required'});
      else if(!isThaiName(last))issues.push({field:'guardian_last_name',message:'กรอกนามสกุลผู้ปกครองเป็นภาษาไทยเท่านั้น (รูปแบบ: ใจดี)',kind:'format'});
      if(!GUARDIAN_RELATIONSHIPS.includes(uiState.guardianRelSelect)) {
        issues.push({field:'guardian_relationship',message:'กรุณาเลือกความสัมพันธ์กับนักศึกษา',kind:'required'});
      } else if(uiState.guardianRelSelect==='อื่น ๆ') {
        const otherRel=uiState.guardianRelOther.trim();
        if(!otherRel)issues.push({field:'guardian_relationship_other',message:'กรุณาระบุความสัมพันธ์ (ภาษาไทย เช่น ป้า ลุง พี่สาว)',kind:'required'});
        else if(!isThaiName(otherRel))issues.push({field:'guardian_relationship_other',message:'กรุณาระบุความสัมพันธ์เป็นภาษาไทยเท่านั้น (เช่น ป้า ลุง พี่สาว)',kind:'format'});
      }
      const phone=String(draft.guardian_phone || '').trim();
      if(!phone)issues.push({field:'guardian_phone',message:'กรุณากรอกเบอร์โทรผู้ปกครอง (รูปแบบ: 0812345678)',kind:'required'});
      else if(!isValidPhone(phone))issues.push({field:'guardian_phone',message:'เบอร์โทรต้องเป็นตัวเลข 7–15 หลัก ใส่ + นำหน้าได้ (รูปแบบ: 0812345678 หรือ +66812345678)',kind:'format'});
      issues.push(...validateAddressField(uiState.guardianAddress,{fieldKey:'guardian_address',emptyLabel:'กรุณากรอกที่อยู่ผู้ปกครองที่ติดต่อได้'}));
    }
    return issues;
  }

  function highestAllowedStep() {
    if(readOnly())return 5;
    for(let i=0;i<5;i++) {
      if(validateStep(i).length>0)return i;
    }
    return 5;
  }

  function allStepsValid() {
    for(let i=0;i<5;i++)if(validateStep(i).length>0)return false;
    return true;
  }

  function saveStatusText() {
    if(saving)return 'กำลังบันทึกอัตโนมัติ…';
    if(saveFailed)return 'บันทึกอัตโนมัติไม่สำเร็จ · ข้อมูลที่กรอกยังอยู่';
    if(dirty)return 'มีข้อมูลที่ยังไม่ได้บันทึก · กำลังบันทึกอัตโนมัติ';
    return hasAutoSavedOnce?'บันทึกอัตโนมัติแล้ว':'ข้อมูลตรงกับฉบับที่บันทึกแล้ว';
  }

  function saveStateTone() {
    if(saveFailed)return 'error';
    if(saving || dirty)return 'saving';
    return 'saved';
  }

  function updateSaveStatusUI() {
    const text=saveStatusText(),tone=saveStateTone();
    for(const status of root.querySelectorAll('[data-save-state]')) {
      status.textContent=text;
      status.dataset.saveTone=tone;
      status.classList.toggle('application-save-status--error',saveFailed);
    }
    const retryBtn=root.querySelector('[data-save-retry]');
    if(retryBtn) {
      retryBtn.hidden=!saveFailed || readOnly();
      retryBtn.disabled=saving || busy;
    }
  }

  function fieldServerAliases(key) {
    if(key==='thai_first_name')return ['thai_first_name','thai_full_name'];
    if(key==='english_first_name')return ['english_first_name','english_full_name'];
    if(key==='guardian_first_name')return ['guardian_first_name','guardian_name'];
    if(key==='guardian_relationship_other')return ['guardian_relationship_other','guardian_relationship'];
    return [key];
  }

  function visibleErrorsForField(key,stepIssues) {
    const aliases=fieldServerAliases(key);
    const serverMsgs=errors.filter(e=>aliases.includes(e.field)).map(e=>e.message);
    const clientIssues=stepIssues.filter(e=>e.field===key && (e.kind==='format' || touched.has(key)));
    const combined=[...clientIssues.map(e=>e.message),...serverMsgs];
    return [...new Set(combined.filter(Boolean))];
  }

  function applyFieldErrorUI(key,stepIssues) {
    if(key==='contact_address'){contactAddressCtrl?.refreshErrors(touched.has('contact_address'));return;}
    if(key==='guardian_address'){guardianAddressCtrl?.refreshErrors(touched.has('guardian_address'));return;}
    const el=root.querySelector(`[data-field="${key}"]`);
    if(!el)return;
    const wrap=el.closest('.application-field') || el;
    const msgs=visibleErrorsForField(key,stepIssues);
    wrap.querySelector(':scope > .application-field-error')?.remove();
    const described=(el.getAttribute('aria-describedby') || '').split(' ').filter(id=>id && id!==el.id+'-error');
    if(msgs.length) {
      const err=node('p','application-field-error',msgs.join(' · '));
      err.id=el.id+'-error';
      el.setAttribute('aria-invalid','true');
      described.push(err.id);
      wrap.append(err);
    } else {
      el.removeAttribute('aria-invalid');
    }
    if(described.length)el.setAttribute('aria-describedby',described.join(' '));
    else el.removeAttribute('aria-describedby');
  }

  function updateStepControlsUI() {
    const maxStep=highestAllowedStep();
    const stepButtons=root.querySelectorAll('.application-step-button');
    stepButtons.forEach((btn,index)=>{
      btn.disabled=busy || (!readOnly() && index>maxStep);
      if(!readOnly() && index<5) {
        const done=validateStep(index).length===0;
        btn.dataset.stepComplete=String(done);
      }
    });
    const nextBtn=root.querySelector('[data-next-step]');
    if(nextBtn) {
      nextBtn.disabled=busy || (!readOnly() && (validateStep(activeStep).length>0 || uploadingKinds.size>0));
    }
    const submitBtn=root.querySelector('[data-submit]');
    if(submitBtn) {
      const canSubmit=!readOnly() && app.access?.can_submit!==false && consentChecked && allStepsValid() && Boolean(result?.can_submit) && !dirty && !busy && !saving && !checkingReadiness && uploadingKinds.size===0;
      submitBtn.disabled=!canSubmit;
    }
    if(activeStep===1 && !readOnly()) {
      const core=computeCoreSummary();
      const gpaInput=root.querySelector('#application-declared_group_gpa');
      if(gpaInput)gpaInput.value=core.complete?core.gpa:'';
    }
  }

  function updateLiveValidation(fieldKey) {
    if(!readOnly()) {
      const stepIssues=validateStep(activeStep);
      if(fieldKey) {
        applyFieldErrorUI(fieldKey,stepIssues);
        if(fieldKey==='course_attempts')applyFieldErrorUI('declared_group_gpa',stepIssues);
      } else {
        for(const el of root.querySelectorAll(`#application-${STEPS[activeStep][0]} [data-field]`)) {
          applyFieldErrorUI(el.dataset.field,stepIssues);
        }
      }
    }
    updateStepControlsUI();
    updateSaveStatusUI();
  }

  function operation(key,body) {
    const signature=JSON.stringify(body);
    if(attempts.get(key)?.signature!==signature) {
      attempts.set(key,{signature,body:{...body,operation_id:crypto.randomUUID()}});
    }
    return attempts.get(key).body;
  }

  function handleSessionExpired() {
    if(dirty && !readOnly())writeRecovery(app.id,draft);
    onSessionExpired?.();
  }

  function fail(e) {
    if(e.name==='AbortError' || signal?.aborted)return;
    if(e.code==='SESSION_EXPIRED'){handleSessionExpired();return;}
    hasError=true;message=e.message || 'ทำรายการไม่สำเร็จ ข้อมูลที่กรอกยังอยู่';
    errors=Array.isArray(e.details)?e.details:[];
    if(['STALE_RECORD_CONFLICT','POLICY_CHANGED'].includes(e.code)) {
      message+=' — โหลดข้อมูลล่าสุดได้ด้านล่าง โดยระบบจะถามก่อนทิ้งข้อมูลที่คุณกรอก';
    }
  }

  function updateFeedbackUI() {
    const area=root.querySelector('[data-feedback]');
    if(!area)return;
    area.replaceWith(feedback());
  }

  async function executeAutoSave() {
    if(readOnly() || signal?.aborted || !dirty)return true;
    clearTimeout(saveTimer);saveTimer=null;
    saving=true;saveFailed=false;updateSaveStatusUI();updateStepControlsUI();
    const payloadSnapshot=copy(draft);
    const snapshotJson=JSON.stringify(payloadSnapshot);
    try {
      const body=operation('save',{expected_version:app.version,expected_policy_id:app.policy?.id || null,payload:payloadSnapshot});
      const saved=await client.save(app.id,body,{signal});
      if(signal?.aborted)return false;
      app=saved;attempts.delete('save');removeRecovery(app.id);pendingRecovery=null;
      hasAutoSavedOnce=true;saveFailed=false;
      if(JSON.stringify(draft)===snapshotJson) {
        dirty=false;
      } else {
        dirty=true;saveQueued=true;
      }
      if(!errors.length)hasError=false;
      return true;
    } catch(e) {
      if(e.name==='AbortError' || signal?.aborted)return false;
      if(e.code==='SESSION_EXPIRED'){handleSessionExpired();return false;}
      saveFailed=true;fail(e);
      updateFeedbackUI();
      return false;
    } finally {
      saving=false;
      if(!signal?.aborted) {
        updateSaveStatusUI();
        updateStepControlsUI();
      }
    }
  }

  function triggerAutoSave() {
    if(readOnly() || signal?.aborted || !dirty)return Promise.resolve(true);
    if(savePromise) {
      saveQueued=true;
      return savePromise;
    }
    savePromise=(async()=>{
      let ok=true;
      do {
        saveQueued=false;
        ok=await executeAutoSave();
      } while(ok && (saveQueued || dirty) && !readOnly() && !signal?.aborted);
      return ok;
    })();
    savePromise.finally(()=>{savePromise=null;});
    return savePromise;
  }

  async function flushAutoSave() {
    clearTimeout(saveTimer);saveTimer=null;
    if(savePromise)await savePromise;
    if(!dirty || readOnly() || signal?.aborted)return !dirty || readOnly();
    return triggerAutoSave();
  }

  function scheduleAutoSave() {
    if(readOnly() || signal?.aborted)return;
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{void triggerAutoSave();},autoSaveDelayMs);
  }

  function changed(fieldKey) {
    dirty=true;result=null;confirming=false;saveFailed=false;
    root.querySelector('.application-confirm')?.remove();
    updateLiveValidation(fieldKey);
    scheduleAutoSave();
  }

  async function run(work) {
    if(busy || signal?.aborted)return;
    const focused=document.activeElement,focusId=focused?.id,focusText=focused?.tagName==='BUTTON'?focused.textContent:null;
    busy=true;confirming=false;hasError=false;render();
    try{await work();}catch(e){fail(e);}finally{
      busy=false;
      if(!signal?.aborted) {
        render();
        if(errors.length || hasError)root.querySelector('[data-feedback]')?.focus({preventScroll:true});
        else (Array.from(root.querySelectorAll('[id]')).find(e=>focusId && e.id===focusId && !e.closest('[hidden]')) || Array.from(root.querySelectorAll('button')).find(b=>b.textContent===focusText && !b.disabled && !b.closest('[hidden]')))?.focus({preventScroll:true});
      }
    }
  }

  async function runReadinessCheck() {
    if(readOnly() || signal?.aborted)return;
    const saved=await flushAutoSave();
    if(!saved || signal?.aborted) {
      render();
      root.querySelector('[data-feedback]')?.focus({preventScroll:true});
      return;
    }
    checkingReadiness=true;result=null;render();
    try {
      const checked=await client.readiness(app.id,{signal});
      if(signal?.aborted)return;
      result=checked;
      errors=Array.isArray(checked.blockers)?checked.blockers:[];
      hasError=!checked.can_submit && errors.length>0;
      message=checked.can_submit
        ?'ตรวจข้อมูลเรียบร้อย กรุณาตรวจทานและติ๊กยืนยันด้านล่างก่อนส่งใบสมัคร'
        :'ตรวจพบรายการที่ต้องแก้ไขหรือรอยืนยัน';
    } catch(e) {
      fail(e);
    } finally {
      checkingReadiness=false;
      if(!signal?.aborted) {
        render();
        if(errors.length || hasError)root.querySelector('[data-feedback]')?.focus({preventScroll:true});
        else root.querySelector('#application-review-heading')?.focus({preventScroll:true});
      }
    }
  }

  function scrollToTopOfPanel(panel) {
    if(!panel)return;
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView?.({behavior:reduced?'auto':'smooth',block:'start'});
    const heading=panel.querySelector('h2');
    if(heading)heading.focus({preventScroll:true});
  }

  function focusFieldTarget(target) {
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const focusTarget=target?.matches?.('fieldset')
      ?target.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])') || target
      :target;
    focusTarget?.scrollIntoView?.({behavior:reduced?'auto':'smooth',block:'center'});
    focusTarget?.focus({preventScroll:true});
  }

  function resolveFieldKey(key) {
    if(key==='thai_full_name')return 'thai_first_name';
    if(key==='english_full_name')return 'english_first_name';
    if(key==='guardian_name')return 'guardian_first_name';
    if(key==='cycle_id')return 'curriculum';
    return key;
  }

  async function showStep(index,fieldKey) {
    if(busy || signal?.aborted)return;
    const targetIndex=Math.max(0,Math.min(5,index));
    if(!readOnly() && targetIndex>activeStep) {
      for(let i=0;i<targetIndex;i++) {
        const issues=validateStep(i);
        if(issues.length>0) {
          for(const issue of issues)touched.add(issue.field);
          activeStep=i;
          errors=issues;hasError=true;message='กรุณากรอกข้อมูลในขั้นนี้ให้ถูกต้องและครบถ้วนก่อนไปขั้นถัดไป';
          render();
          root.querySelector('[data-feedback]')?.focus({preventScroll:true});
          return;
        }
      }
      if(dirty || savePromise) {
        const ok=await flushAutoSave();
        if(!ok || signal?.aborted) {
          render();
          root.querySelector('[data-feedback]')?.focus({preventScroll:true});
          return;
        }
      }
    }
    activeStep=targetIndex;
    confirming=false;
    if(activeStep===1)ensureConfirmedTrackDefault();
    render();
    const panel=root.querySelector('#application-'+STEPS[activeStep][0]);
    panel?.classList.add('application-step--enter');
    if(fieldKey) {
      const mapped=resolveFieldKey(fieldKey);
      const target=Array.from(root.querySelectorAll('[data-field]')).find(x=>x.dataset.field===mapped);
      if(target)focusFieldTarget(target);
      else scrollToTopOfPanel(panel);
    } else {
      scrollToTopOfPanel(panel);
    }
    if(activeStep===5 && !readOnly()) {
      await runReadinessCheck();
    }
  }

  function errorStep(key) {
    key=typeof key==='string'?key:'';
    if(key.startsWith('documents.'))return 3;
    if(key.startsWith('guardian_'))return 4;
    if(key.startsWith('acknowledgements.') || key.startsWith('interested_') || key==='skills' || key==='skills_detail')return 2;
    if(['curriculum','gpax','gpax_reporting_term','declared_group_gpa','selected_courses','course_attempts','additional_studies','cycle_id'].includes(key))return 1;
    return 0;
  }

  function feedback() {
    const area=node('div',errors.length || hasError?'application-error':'application-notice');
    area.dataset.feedback='';area.tabIndex=-1;
    area.setAttribute('role',errors.length || hasError?'alert':'status');
    area.setAttribute('aria-atomic','true');
    area.append(node('p','',message || (app.preview?'Local Preview · ข้อมูลสมมติ ไม่ใช่ใบสมัครจริง':'กรอกข้อมูลให้ครบและถูกต้องในแต่ละขั้น ระบบจะบันทึกฉบับร่างให้อัตโนมัติ')));
    if(errors.length) {
      const list=node('ul');
      for(const error of errors) {
        const li=node('li'),link=node('a','',error.message || 'กรุณาตรวจข้อมูล'),key=error.field || '';
        link.href='#application-'+STEPS[errorStep(key)][0];
        link.addEventListener('click',e=>{e.preventDefault();void showStep(errorStep(key),key);});
        li.append(link);list.append(li);
      }
      area.append(list);
    }
    return area;
  }

  function card(id,title,subtitle) {
    const s=node('section','application-card'),heading=node('h2','',title);
    s.id=id;heading.id=id+'-heading';heading.tabIndex=-1;
    s.setAttribute('aria-labelledby',heading.id);
    const row=node('div','application-step-heading');
    row.append(heading,node('span','application-step-progress',`ขั้นที่ ${activeStep+1} จาก 6`));
    s.append(row);
    if(subtitle)s.append(node('p','application-help',subtitle));
    return s;
  }

  function markError(wrap,input,key,stepIssues=[]) {
    const msgs=visibleErrorsForField(key,stepIssues);
    if(!msgs.length)return;
    const e=node('p','application-field-error',msgs.join(' · '));
    e.id=input.id+'-error';
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-describedby',[input.getAttribute('aria-describedby'),e.id].filter(Boolean).join(' '));
    wrap.append(e);
  }

  function hint(input,text) {
    const h=node('p','application-help',text);
    h.id=input.id+'-hint';
    input.parentElement.append(h);
    input.setAttribute('aria-describedby',[input.getAttribute('aria-describedby'),h.id].filter(Boolean).join(' '));
  }

  function field(parent,key,label,{textarea=false,type='text',max=200,readonly=false,value,required=true,autocomplete,placeholder,onValue,stepIssues=[]}={}) {
    const wrap=node('div','application-field'),l=node('label','',label+(required?' *':'')),input=node(textarea?'textarea':'input','application-input');
    input.id='application-'+key.replaceAll('.','-');input.dataset.field=key;l.htmlFor=input.id;
    if(!textarea)input.type=type;
    input.maxLength=max;
    if(placeholder)input.placeholder=placeholder;
    if(type==='number'){input.min='0';input.max='4';input.step='0.0001';}
    if(autocomplete)input.autocomplete=autocomplete;
    input.setAttribute('aria-required',String(required));
    input.value=value ?? draft[key] ?? '';
    input.readOnly=readonly || readOnly();
    input.disabled=busy;
    input.addEventListener('input',()=>{
      if(input.readOnly)return;
      if(onValue)onValue(input.value);
      else draft[key]=input.value;
      errors=errors.filter(e=>!fieldServerAliases(key).includes(e.field));
      changed(key);
    });
    input.addEventListener('blur',()=>{
      if(input.readOnly || busy)return;
      touched.add(key);
      updateLiveValidation(key);
    });
    wrap.append(l,input);
    markError(wrap,input,key,stepIssues);
    parent.append(wrap);
    return input;
  }

  function selectField(parent,key,label,options,value,onChange,{required=true,rerender=true,stepIssues=[]}={}) {
    const wrap=node('div','application-field'),l=node('label','',label+(required?' *':'')),select=node('select','application-input');
    select.id='application-'+key.replaceAll('.','-');select.dataset.field=key;l.htmlFor=select.id;
    for(const [v,text] of options)select.append(new Option(text,v));
    select.value=value || '';select.setAttribute('aria-required',String(required));
    select.disabled=readOnly() || busy;
    select.addEventListener('change',()=>{
      touched.add(key);
      onChange(select.value);
      errors=errors.filter(e=>!fieldServerAliases(key).includes(e.field));
      changed(key);
      if(rerender){render();root.querySelector('#'+select.id)?.focus({preventScroll:true});}
    });
    wrap.append(l,select);markError(wrap,select,key,stepIssues);parent.append(wrap);return select;
  }

  function reuseField(input,label,value,{showEmpty=false,onApply}={}) {
    if(readOnly() || (!value && !showEmpty))return;
    const row=node('div','application-field-action'),status=node('span','application-field-action__status');
    const action=button(label,()=>{
      if(busy || readOnly() || signal?.aborted || !value)return;
      if(onApply) {
        const applied=onApply(value);
        if(applied===false)return;
        status.textContent='เติมข้อมูลแล้ว · กำลังบันทึกอัตโนมัติ';
        input.focus({preventScroll:true});
        return;
      }
      const key=input.dataset.field;
      if(!input.readOnly && draft[key] && draft[key]!==value && !window.confirm('ต้องการแทนที่ข้อมูลที่กรอกในช่องนี้ด้วยข้อมูลต้นทางหรือไม่?'))return;
      draft[key]=value;input.value=value;
      errors=errors.filter(e=>e.field!==key);
      changed(key);
      status.textContent='เติมข้อมูลแล้ว · กำลังบันทึกอัตโนมัติ';
      input.focus({preventScroll:true});
    });
    action.className='application-inline-action';action.prepend(createWorkspaceIcon('copy'));
    action.setAttribute('aria-controls',input.id);action.disabled=busy || !value;
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
    input.addEventListener('input',()=>{status.textContent='';});
    if(!value && showEmpty)status.textContent='กรอกที่อยู่นักศึกษาในขั้นที่ 1 ก่อน';
    row.append(action,status);input.parentElement.append(row);
  }

  function header() {
    const back=button('← ใบสมัครทั้งหมด',onBack);back.disabled=busy;back.className='student-editor-back';
    const meta=node('div','student-page-header__meta');
    const state=node('span','student-editor-state',maintenanceReadOnly()?'โหมดอ่านอย่างเดียว':app.status==='SUBMITTED'?'ส่งแล้ว · อ่านอย่างเดียว':readOnly()?'รอบปิด / หมดเวลา · อ่านอย่างเดียว':app.status==='NEEDS_REVISION'?'ส่งกลับแก้ไข':'ฉบับร่าง');
    const saved=node('span','student-editor-save-state',saveStatusText());saved.dataset.saveState='';saved.dataset.saveTone=saveStateTone();saved.setAttribute('role','status');
    meta.append(state,saved);
    const closes=formatStudentDate(app.availability?.closes_at,{time:true});
    if(closes)meta.append(node('span','',`${app.status==='NEEDS_REVISION'?'แก้ไขและส่งซ้ำได้ถึง':'ปิดรับ'} ${closes} (เวลาไทย)`));
    if(app.status==='DRAFT' && app.availability?.intake?.mode==='MANUAL_OPEN')meta.append(node('span','','เปิดรับจนกว่าจะสั่งปิด'));
    return renderStudentPageHeader({title:'สมัครเข้าแผนสหกิจศึกษา',description:app.cycle_name||'ใบสมัครเข้าแผนสหกิจศึกษา',back,meta});
  }

  function stepRail() {
    const rail=node('aside','student-editor-rail');rail.append(node('h2','','ขั้นตอนการสมัคร'));
    const nav=node('nav','application-steps');nav.setAttribute('aria-label','ขั้นตอนใบสมัคร');
    const maxStep=highestAllowedStep();
    STEPS.forEach(([id,label],index)=>{
      const b=button('',()=>{void showStep(index);});
      b.className='application-step-button';
      b.setAttribute('aria-controls','application-'+id);
      if(activeStep===index)b.setAttribute('aria-current','step');
      if(!readOnly() && index<5)b.dataset.stepComplete=String(validateStep(index).length===0);
      b.disabled=busy || (!readOnly() && index>maxStep);
      const textWrap=node('span','application-step-label',label);
      if(activeStep===index)textWrap.append(node('small','',readOnly()?'กำลังดู':'กำลังกรอก'));
      b.append(node('span','application-step-number',String(index+1)),textWrap);
      nav.append(b);
    });
    rail.append(nav,node('p','student-editor-rail__help',readOnly()?'ข้อมูลในฉบับที่ส่งแล้วเปลี่ยนไม่ได้':'กรอกให้ครบทีละขั้นเพื่อปลดล็อกขั้นถัดไป\nระบบบันทึกฉบับร่างให้อัตโนมัติ'));
    return rail;
  }

  function identity() {
    const stepIssues=readOnly()?[]:validateStep(0);
    const s=card('application-identity','ข้อมูลผู้สมัคร','ตรวจสอบข้อมูลส่วนตัว และระบุช่องทางที่ติดต่อได้');
    const lock=node('p','student-info-note','ช่องที่เป็นข้อมูลทางการอ่านอย่างเดียว ส่วนที่กรอกใช้สำหรับใบสมัครนี้');
    lock.prepend(createWorkspaceIcon('lock'));
    s.append(lock,node('h3','student-form-section','ข้อมูลส่วนตัว'));
    const meta=node('div','application-grid');
    field(meta,'student_number','รหัสนักศึกษา',{readonly:true,required:false,value:app.official.student_number||'รอยืนยันข้อมูล'});
    const major=draft.major_group || '',majorOptions=[['','เลือกกลุ่มวิชาเอก'],...MAJORS];
    if(major && !MAJORS.some(([code])=>code===major))majorOptions.push([major,'ข้อมูลเดิม: '+major+' (โปรดเลือก CIS / ACS)']);
    selectField(meta,'major_group','กลุ่มวิชาเอก',majorOptions,major,value=>{
      draft.major_group=value;
      if(confirmedCriteria()) {
        const expected=expectedAlternative();
        if(expected && (!draft.selected_courses || !draft.selected_courses.alternative)) {
          draft.selected_courses={alternative:expected};
        }
      }
    },{stepIssues});
    s.append(meta);

    const thaiRow=node('div','application-name-row');
    const trustedPrefix=Boolean(app.official.name_prefix);
    const currentPrefix=String(display('name_prefix') || '').trim();
    if(trustedPrefix) {
      const prefixInput=field(thaiRow,'name_prefix','คำนำหน้าชื่อ',{max:100,readonly:true,value:currentPrefix,stepIssues});
      hint(prefixInput,'ข้อมูลทางการ · อ่านอย่างเดียว');
      if(draft.name_prefix && draft.name_prefix!==app.official.name_prefix) {
        reuseField(prefixInput,'ใช้ข้อมูลทางการ',app.official.name_prefix);
      }
    } else {
      const prefixChoices=['นาย','นาง','นางสาว'];
      const prefixOptions=[['','เลือกคำนำหน้าชื่อ'],...prefixChoices.map(v=>[v,v])];
      if(currentPrefix && !prefixChoices.includes(currentPrefix)) {
        prefixOptions.push([currentPrefix,`ข้อมูลเดิม: ${currentPrefix}`]);
      }
      const prefixSelect=selectField(thaiRow,'name_prefix','คำนำหน้าชื่อ',prefixOptions,currentPrefix,value=>{
        draft.name_prefix=value;
      },{rerender:false,stepIssues});
      hint(prefixSelect,'เลือก นาย / นาง / นางสาว');
    }

    const trustedThai=Boolean(app.official.thai_full_name);
    const thaiFirstInput=field(thaiRow,'thai_first_name','ชื่อ (ภาษาไทย)',{
      max:100,readonly:trustedThai,value:uiState.thaiFirst,placeholder:'เช่น สมชาย',stepIssues,
      onValue:v=>{uiState.thaiFirst=v;draft.thai_full_name=joinFullName(uiState.thaiFirst,uiState.thaiLast);}
    });
    hint(thaiFirstInput,trustedThai?'ข้อมูลทางการ · อ่านอย่างเดียว':'กรอกเฉพาะภาษาไทย (รูปแบบ: สมชาย)');
    const thaiLastInput=field(thaiRow,'thai_last_name','นามสกุล (ภาษาไทย)',{
      max:100,readonly:trustedThai,value:uiState.thaiLast,placeholder:'เช่น ใจดี',stepIssues,
      onValue:v=>{uiState.thaiLast=v;draft.thai_full_name=joinFullName(uiState.thaiFirst,uiState.thaiLast);}
    });
    hint(thaiLastInput,trustedThai?'ข้อมูลทางการ · อ่านอย่างเดียว':'กรอกเฉพาะภาษาไทย (รูปแบบ: ใจดี)');
    if(trustedThai && draft.thai_full_name && draft.thai_full_name!==app.official.thai_full_name) {
      reuseField(thaiFirstInput,'ใช้ข้อมูลทางการ',app.official.thai_full_name,{
        onApply:val=>{
          const parts=splitFullName(val);
          uiState.thaiFirst=parts.first;uiState.thaiLast=parts.last;
          draft.thai_full_name=val;
          thaiFirstInput.value=parts.first;thaiLastInput.value=parts.last;
          changed('thai_first_name');updateLiveValidation('thai_last_name');
        }
      });
    }
    if(!trustedThai && /[\u0E00-\u0E7F]/.test(app.official.full_name || '') && draft.thai_full_name!==app.official.full_name) {
      reuseField(thaiFirstInput,'ใช้ชื่อทางการ',app.official.full_name,{
        onApply:val=>{
          const currentJoined=joinFullName(uiState.thaiFirst,uiState.thaiLast);
          if(currentJoined && currentJoined!==val && !window.confirm('ต้องการแทนที่ชื่อ-นามสกุลภาษาไทยด้วยข้อมูลต้นทางหรือไม่?'))return false;
          const parts=splitFullName(val);
          uiState.thaiFirst=parts.first;uiState.thaiLast=parts.last;
          draft.thai_full_name=joinFullName(parts.first,parts.last);
          thaiFirstInput.value=parts.first;thaiLastInput.value=parts.last;
          errors=errors.filter(e=>!['thai_first_name','thai_last_name','thai_full_name'].includes(e.field));
          changed('thai_first_name');updateLiveValidation('thai_last_name');
          return true;
        }
      });
    }
    s.append(thaiRow);

    const engRow=node('div','application-grid');
    const trustedEng=Boolean(app.official.english_full_name);
    const engFirstInput=field(engRow,'english_first_name','ชื่อ (ภาษาอังกฤษ)',{
      max:100,readonly:trustedEng,value:uiState.englishFirst,placeholder:'e.g. Somchai',stepIssues,
      onValue:v=>{uiState.englishFirst=v;draft.english_full_name=joinFullName(uiState.englishFirst,uiState.englishLast);}
    });
    hint(engFirstInput,trustedEng?'ข้อมูลทางการ · อ่านอย่างเดียว':'กรอกเฉพาะภาษาอังกฤษ (รูปแบบ: Somchai)');
    const engLastInput=field(engRow,'english_last_name','นามสกุล (ภาษาอังกฤษ)',{
      max:100,readonly:trustedEng,value:uiState.englishLast,placeholder:'e.g. Jaidee',stepIssues,
      onValue:v=>{uiState.englishLast=v;draft.english_full_name=joinFullName(uiState.englishFirst,uiState.englishLast);}
    });
    hint(engLastInput,trustedEng?'ข้อมูลทางการ · อ่านอย่างเดียว':'กรอกเฉพาะภาษาอังกฤษ (รูปแบบ: Jaidee)');
    if(trustedEng && draft.english_full_name && draft.english_full_name!==app.official.english_full_name) {
      reuseField(engFirstInput,'ใช้ข้อมูลทางการ',app.official.english_full_name,{
        onApply:val=>{
          const parts=splitFullName(val);
          uiState.englishFirst=parts.first;uiState.englishLast=parts.last;
          draft.english_full_name=val;
          engFirstInput.value=parts.first;engLastInput.value=parts.last;
          changed('english_first_name');updateLiveValidation('english_last_name');
        }
      });
    }
    s.append(engRow,node('h3','student-form-section','ข้อมูลติดต่อ'));

    const contacts=node('div','application-grid');
    const uni=field(contacts,'institutional_email','อีเมลมหาวิทยาลัย (Dome)',{type:'email',max:254,readonly:Boolean(app.official.institutional_email),value:app.official.institutional_email || draft.institutional_email,placeholder:'name@dome.tu.ac.th',stepIssues});
    hint(uni,app.official.institutional_email?'ข้อมูลทางการ · อ่านอย่างเดียว':'ระบุอีเมลมหาวิทยาลัยตามเอกสาร');
    if(app.official.institutional_email && draft.institutional_email && draft.institutional_email!==app.official.institutional_email) {
      reuseField(uni,'ใช้อีเมลมหาวิทยาลัยที่ยืนยัน',app.official.institutional_email);
    }
    const contact=field(contacts,'contact_email','อีเมลที่ติดต่อได้',{type:'email',max:254,autocomplete:'email',placeholder:'name@example.com',stepIssues});
    if(!draft.contact_email)reuseField(contact,'ใช้อีเมลมหาวิทยาลัย',app.official.institutional_email);
    const phoneInput=field(contacts,'contact_phone','เบอร์โทรติดต่อ',{type:'tel',max:40,autocomplete:'tel',placeholder:'0812345678',stepIssues});
    hint(phoneInput,'ตัวเลข 7–15 หลัก ใส่ + นำหน้าได้ (เช่น 0812345678)');
    contactAddressCtrl=renderThaiAddressField({
      parent:contacts,
      fieldKey:'contact_address',
      title:'ที่อยู่ที่ติดต่อได้',
      state:uiState.contactAddress,
      readOnly:readOnly(),
      disabled:busy,
      touched:touched.has('contact_address'),
      serverErrors:errors.filter(e=>e.field==='contact_address').map(e=>e.message),
      signal,
      onSyncDraft(formatted) {
        draft.contact_address=formatted;
        errors=errors.filter(e=>e.field!=='contact_address');
        changed('contact_address');
      },
      onFieldTouch() {
        touched.add('contact_address');
      }
    });
    s.append(contacts);

    const details=node('details','student-official-details');
    details.append(node('summary','','ดูข้อมูลต้นทางจากมหาวิทยาลัย'));
    const official=node('dl','application-official application-grid');
    for(const [key,label] of [['full_name','ชื่อ-นามสกุลทางการ (ข้อมูลต้นทาง)'],['department','ภาควิชา'],['program','หลักสูตร'],['entry_year','ปีที่เข้าศึกษา']]) {
      const d=node('div');d.append(node('dt','',label),node('dd','',String(app.official[key] || 'รอยืนยันข้อมูล')));official.append(d);
    }
    details.append(official);s.append(details);
    return s;
  }

  function academic() {
    const stepIssues=readOnly()?[]:validateStep(1);
    const s=card('application-academic','ผลการเรียนและเกณฑ์สมัคร','แจ้งผลการเรียนตาม Transcript ผู้ประสานงานยังต้องตรวจเอกสาร ไม่ใช่ผลการศึกษาที่ยืนยันจาก TU API');
    if(app.official.curriculum && draft.curriculum && draft.curriculum!==app.official.curriculum && !readOnly()) {
      const notice=node('div','application-warning');
      notice.append(node('p','',`หลักสูตรที่ยืนยันคือ ${app.official.curriculum} ต่างจากฉบับร่างเดิม ${draft.curriculum} กรุณาตรวจเกรดและรับรองข้อที่อ้างหลักสูตรใหม่ ข้อมูลเกรดเดิมจะยังอยู่`),button('ใช้หลักสูตรที่ยืนยัน',()=>{setCurriculum(app.official.curriculum);changed('curriculum');render();}));
      s.append(notice);
    }
    const policy=node('div',app.policy?.verified && !app.policy.synthetic?'application-notice':'application-warning');
    policy.id='application-policy';
    policy.append(
      node('strong','',!app.policy?.verified?'รอยืนยันข้อมูลเกณฑ์':app.policy.synthetic?'ข้อมูลสมมติสำหรับ Preview / Tests เท่านั้น':'ใช้เกณฑ์ที่ยืนยันแล้ว'),
      node('p','','GPAX ≥ 2.75 · เกรดเฉลี่ยวิชาที่ต้องเคยศึกษา ≥ 2.50 แบบถ่วงหน่วยกิต · รหัส 67 ลงไป'),
      node('p','application-help','เกณฑ์ต้นทางปี 2568 ที่ทีมใช้เป็นฐานสำหรับ 1/69 ไม่ใช่ประกาศทางการปี 2569 หรือ 2570')
    );
    policy.append(node('p','',app.policy
      ?`ที่มา: ${app.policy.source} · ปีต้นทาง ${app.policy.source_year} · เกณฑ์ v${app.policy.version}`
      :confirmedCriteria()
        ?'ใช้เกณฑ์สาขาที่เจ้าของโครงการยืนยัน วิชาละ 3 หน่วยกิต ใช้เกรดสูงสุดขั้นต่ำ C · ยังต้องเผยแพร่เกณฑ์รุ่นที่ตรงกับรอบและตรวจหลักฐานก่อนรับรอง'
        :pendingAcademic()
          ?'หน่วยกิตและกติกาเรียนซ้ำยังรอยืนยัน หากข้อมูลและหลักฐานครบ สามารถส่งเข้าคิวรอตรวจเมื่อเปิดรับได้ ระบบจะไม่สรุปว่าผ่านคุณสมบัติ'
          :'ยังไม่มีหน่วยกิตและกติกาเรียนซ้ำที่ทีมยืนยัน บันทึก Draft และอัปโหลดได้ แต่ยังส่งใบสมัครจริงไม่ได้'));
    s.append(policy);
    if(pendingAcademic())s.append(node('p','application-notice','หลักสูตรและกลุ่มวิชาเป็นข้อมูลที่นักศึกษาแจ้งตาม Transcript · รอผู้ประสานงานตรวจสอบ ไม่ใช่ข้อมูลที่ TU ยืนยัน'));

    const details=node('details','application-criteria'),criteria=node('ol');
    details.append(node('summary','','อ่านเกณฑ์และเงื่อนไขการสมัคร'));
    declarations().forEach(([,label])=>criteria.append(node('li','',label)));
    details.append(criteria,node('p','application-help','นักศึกษาที่ผ่านคุณสมบัติมีสิทธิสมัครเพื่อคัดเลือกเท่านั้น การคัดเลือกขึ้นอยู่กับคณะกรรมการบริหารสหกิจศึกษาและภาระงานอาจารย์ ผลคัดเลือกของคณะกรรมการถือเป็นที่สิ้นสุด'));
    s.append(details);

    const curriculum=current(),groups=GROUPS[curriculum] || [];
    const core=computeCoreSummary();
    const coreCount=groups.length || 7;
    const grid=node('div','application-grid');
    selectField(grid,'curriculum','หลักสูตร',[['','เลือกหลักสูตร'],['61','หลักสูตร 2561'],['66','หลักสูตร 2566']],curriculum,setCurriculum,{stepIssues}).disabled=Boolean(app.official.curriculum) || readOnly() || busy;
    const gpaxInput=field(grid,'gpax','เกรดเฉลี่ยสะสม (GPAX)',{type:'number',placeholder:'เช่น 3.25',stepIssues});
    hint(gpaxInput,'ต้องไม่ต่ำกว่า 2.75 ตาม Transcript');
    const termValue=typeof draft.gpax_reporting_term==='string'?draft.gpax_reporting_term.trim():'';
    const baseTermOptions=reportingTermOptions(app.cycle_name || '');
    const termOptions=[['','เลือกภาคการศึกษา'],...baseTermOptions];
    if(termValue && !baseTermOptions.some(([v])=>v===termValue))termOptions.push([termValue,'ข้อมูลเดิม: '+termValue]);
    hint(selectField(grid,'gpax_reporting_term','GPAX ถึงภาคการศึกษาใด',termOptions,termValue,value=>{draft.gpax_reporting_term=value;},{rerender:false,stepIssues}),'เลือกภาคการศึกษาตาม Transcript · เป็นข้อมูลที่คุณแจ้ง ไม่ใช่กำหนดการรับสมัคร');
    const groupGpaInput=field(grid,'declared_group_gpa',`เกรดเฉลี่ยวิชาที่ต้องเคยศึกษา (${coreCount} วิชา)`,{
      type:'text',readonly:true,required:true,
      value:core.complete?core.gpa:(readOnly()?(draft.declared_group_gpa || ''):''),
      placeholder:'คำนวณอัตโนมัติเมื่อเลือกเกรดครบทุกวิชา',stepIssues
    });
    hint(groupGpaInput,'คำนวณอัตโนมัติจากเกรดรายวิชาที่ต้องเคยศึกษาด้านล่าง (ต้อง ≥ 2.50 และทุกวิชา ≥ C)');
    s.append(grid);

    if(!groups.length){s.append(node('p','application-help','เลือกหลักสูตรเพื่อแสดงกลุ่มวิชา'));return s;}

    if(confirmedCriteria()) {
      const track=faculty.TRACKS[faculty.programType(app.official,draft)],expected=track?.course;
      s.append(node('p','application-notice',expected?`รายวิชาตามภาค: ${expected} · ${track.major} · วิชาหลักทุกวิชา 3 หน่วยกิต และต้องได้ C (2.00) ขึ้นไป`:'กรุณาระบุกลุ่มวิชา CIS หรือ ACS ในข้อมูลผู้สมัครก่อน'));
      if(expected && draft.selected_courses?.alternative!==expected) {
        const correction=node('div','application-warning');
        correction.id='application-selected_courses';correction.dataset.field='selected_courses';
        correction.append(node('p','',`ข้อมูลรายวิชาที่ยืนยันในฉบับร่างยังไม่ตรงภาค ต้องใช้ ${expected} ข้อมูลเกรดเดิมยังคงอยู่`));
        if(!readOnly())correction.append(button(`ใช้ ${expected} ตามภาค`,()=>{
          draft.selected_courses={alternative:expected};
          draft.acknowledgements ||= {};draft.acknowledgements.required_courses=false;
          syncComputedGroupGpa();changed('selected_courses');render();
        }));
        markError(correction,correction,'selected_courses',stepIssues);s.append(correction);
      }
    } else {
      selectField(s,'selected_courses','เลือกวิชาทางเลือกที่ใช้ตามหลักสูตร',[['','เลือกวิชา'],['CS213','คพ.213'],['CS216','คพ.216']],draft.selected_courses?.alternative,value=>{
        draft.selected_courses={alternative:value};
        syncComputedGroupGpa();
      },{stepIssues});
    }

    const alternative=activeAlternative();
    if(alternative)s.append(node('p','application-help',`${alternative==='CS213'?'คพ.216':'คพ.213'}: ไม่ต้องลงทะเบียนตามทางเลือกนี้ ไม่คิดเป็น F หรือศูนย์ ข้อมูลเดิมของอีกวิชายังเก็บอยู่`));

    const grades=node('div','application-grades');
    grades.id='application-course-attempts';grades.dataset.field='course_attempts';
    grades.append(node('h3','',`รายวิชาที่ต้องเคยศึกษา (${coreCount} วิชา)`),node('p','application-help',confirmedCriteria()?'กรอกเฉพาะเกรดสูงสุดที่เคยได้ของแต่ละวิชา · ทุกวิชา 3 หน่วยกิต · ต้องได้ C ขึ้นไป ระบบจะคำนวณเกรดเฉลี่ยอัตโนมัติ':'A=4 · B+=3.5 · B=3 · C+=2.5 · C=2 · D+=1.5 · D=1 · F=0 ระบบจะคำนวณเกรดเฉลี่ยจากเกรดสูงสุดของแต่ละวิชา'));

    for(const group of groups) {
      const code=group.length>1?alternative:group[0];
      if(!code)continue;
      const attemptsForCode=(draft.course_attempts || []).filter(x=>x.code===code);
      const sortedAttempts=[...attemptsForCode].sort((a,b)=>a.attempt-b.attempt);
      const records=sortedAttempts.length?sortedAttempts:[{code,attempt:1,points:null}];
      const allRecordsBelowC=records.every(r=>r.points!==null && r.points!=='' && Number.isFinite(Number(r.points)) && Number(r.points)<2);
      const maxAttempt=Math.max(...records.map(x=>x.attempt));
      const displayRecords=(!readOnly() && allRecordsBelowC && maxAttempt<20 && (draft.course_attempts || []).length<100)
        ?[...records,{code,attempt:maxAttempt+1,points:null}]
        :records;
      const course=node('section','application-course');
      course.append(node('h3','',code.replace('CS','คพ.')),node('p','application-help',`หน่วยกิต ${confirmedCriteria()?'3':app.policy?.data?.credits?.[code] || 'รอยืนยัน'}`));
      for(const record of displayRecords) {
        const row=node('div','application-grade-row'),labelWrap=node('div','application-grade-row__label');
        const labelText=confirmedCriteria()
          ?(record.attempt>1?`เกรด ${code} ครั้งที่ ${record.attempt} (เรียนซ้ำ) *`:`เกรดสูงสุด ${code} *`)
          :`เกรด ${code} ครั้งที่ ${record.attempt} *`;
        const l=node('label','',labelText),select=node('select','application-input');
        select.id=`grade-${code}-${record.attempt}`;l.htmlFor=select.id;
        select.append(new Option('เลือกเกรด',''));
        for(const [points,letter] of GRADES)select.append(new Option(`${letter} (${points})`,points));
        const value=record.points===null?'':String(record.points),known=GRADES.find(([points])=>value!=='' && Number(points)===Number(value));
        if(value && !known)select.append(new Option('ค่าที่บันทึกเดิม: '+value,value));
        select.value=known?known[0]:value;select.disabled=readOnly() || busy;select.setAttribute('aria-required','true');
        select.addEventListener('change',()=>{
          draft.course_attempts ||= [];
          const nextVal=select.value===''?null:select.value;
          if(nextVal===null) {
            if(record.attempt>1) {
              draft.course_attempts=draft.course_attempts.filter(x=>x.code!==code || x.attempt<record.attempt);
            } else {
              let first=draft.course_attempts.find(x=>x.code===code && x.attempt===1);
              if(!first){first={code,attempt:1,points:null};draft.course_attempts.push(first);}
              first.points=null;
              draft.course_attempts=draft.course_attempts.filter(x=>x.code!==code || x.attempt<=1);
            }
          } else {
            let r=draft.course_attempts.find(x=>x.code===code && x.attempt===record.attempt);
            if(!r){r={code,attempt:record.attempt,points:nextVal};draft.course_attempts.push(r);}
            else r.points=nextVal;
            if(Number(nextVal)>=2) {
              draft.course_attempts=draft.course_attempts.filter(x=>x.code!==code || x.attempt<=record.attempt);
            }
          }
          touched.add('course_attempts');
          errors=errors.filter(e=>e.field!=='course_attempts' && e.field!=='declared_group_gpa');
          syncComputedGroupGpa();
          changed('course_attempts');
          render();
          root.querySelector('#'+select.id)?.focus({preventScroll:true});
        });
        labelWrap.append(l);
        row.append(labelWrap,select);
        course.append(row);
      }
      grades.append(course);
    }
    markError(grades,grades,'course_attempts',stepIssues);
    s.append(grades);
    if(curriculum==='61')s.append(node('p','application-help','หลักสูตร 61 ใช้ คพ.264 ตามเกณฑ์ข้อความที่ทีมยืนยัน (ตารางอ้างอิงบางภาพพิมพ์ คพ.261 ไม่ตรงกัน)'));

    const extraWrap=node('div','');
    extraWrap.id='application-additional-studies';extraWrap.dataset.field='additional_studies';
    extraWrap.append(node('p','application-help',curriculum==='61'?'ต้องกำลังศึกษาหรือเคยศึกษา คพ.384 และอย่างน้อย 1 วิชาจาก คพ.266 / คพ.322 / คพ.348':'ต้องกำลังศึกษาหรือเคยศึกษา คพ.180 และอย่างน้อย 1 วิชาจาก คพ.262 / คพ.331 / คพ.240'));
    const extra=node('div','application-grid');
    for(const code of EXTRAS[curriculum]) {
      selectField(extra,'extra-'+code,code.replace('CS','คพ.'),[['NOT_STUDIED','ยังไม่ได้ศึกษา'],['ENROLLED','กำลังศึกษา'],['STUDIED','เคยศึกษา']],draft.additional_studies?.[code] || 'NOT_STUDIED',value=>{
        draft.additional_studies ||= {};draft.additional_studies[code]=value;
        touched.add('additional_studies');
        errors=errors.filter(e=>e.field!=='additional_studies');
        updateLiveValidation('additional_studies');
      },{rerender:false});
    }
    extraWrap.append(extra);
    markError(extraWrap,extraWrap,'additional_studies',stepIssues);
    s.append(extraWrap);
    return s;
  }

  function declarations() {
    return [
      ['program','ข้าพเจ้าเป็นนักศึกษาสาขาวิชาวิทยาการคอมพิวเตอร์ คณะวิทยาศาสตร์และเทคโนโลยี มหาวิทยาลัยธรรมศาสตร์'],
      ['required_courses',`ข้าพเจ้าเคยศึกษารายวิชาตามเกณฑ์หลักสูตร ${current() || 'ที่เลือก'} และเกรดเฉลี่ยวิชาที่ต้องเคยศึกษาไม่ต่ำกว่า 2.50${confirmedCriteria()?' ทุกวิชาได้ C ขึ้นไป และแจ้งเฉพาะเกรดสูงสุด':''}`],
      ['additional_courses',current()==='61'?'ข้าพเจ้ากำลังศึกษาหรือเคยศึกษา คพ.384 และอย่างน้อยหนึ่งวิชา คพ.266 / 322 / 348':'ข้าพเจ้ากำลังศึกษาหรือเคยศึกษา คพ.180 และอย่างน้อยหนึ่งวิชา คพ.262 / 331 / 240'],
      ['preplacement',`ข้าพเจ้ารับทราบว่าต้องสอบผ่าน ${current()==='61'?'คพ.302':'คพ.301'} ก่อนออกปฏิบัติงานจริง (ไม่ต้องผ่านแล้วตอนสมัคร)`],
      ['gpax','ข้าพเจ้ามี GPAX เมื่อสิ้นภาคการศึกษาสุดท้ายก่อนสมัครไม่ต่ำกว่า 2.75'],
      ['conduct','ข้าพเจ้ามีความประพฤติเรียบร้อย และไม่เคยถูกลงโทษทางวินัยนักศึกษา'],
      ['terms','ข้าพเจ้ารับทราบเกณฑ์และยอมรับว่าจะปฏิบัติตามเงื่อนไขและกระบวนการสหกิจศึกษาอย่างครบถ้วน']
    ];
  }

  function interests() {
    const stepIssues=readOnly()?[]:validateStep(2);
    const s=card('application-interests','ความสนใจ ทักษะ และคำรับรอง','เลือกตำแหน่งที่สนใจได้มากกว่า 1 ตำแหน่ง เพื่อใช้เป็นข้อมูลประกอบ ไม่ใช่การยืนยันรับเข้าทำงาน');
    const positions=node('fieldset','application-choice-group');
    positions.id='application-interested_position_codes';positions.dataset.field='interested_position_codes';
    positions.append(node('legend','','ตำแหน่งงานที่สนใจ *'));
    const choices=node('div','application-choice-grid');
    for(const [code,label] of [...POSITIONS,['OTHER','อื่น ๆ']]) {
      const l=node('label','application-checkbox application-position'),input=node('input');
      input.type='checkbox';input.value=code;
      input.checked=draft.interested_position_codes?.includes(code) || false;
      input.disabled=readOnly() || busy;
      input.addEventListener('change',()=>{
        const selected=new Set(draft.interested_position_codes || []);
        if(input.checked)selected.add(code);else selected.delete(code);
        draft.interested_position_codes=[...selected];
        touched.add('interested_position_codes');
        errors=errors.filter(e=>e.field!=='interested_position_codes');
        const other=root.querySelector('[data-other-position]');
        if(other)other.hidden=!selected.has('OTHER');
        changed('interested_position_codes');
      });
      l.append(input,node('span','',label));choices.append(l);
    }
    positions.append(choices);markError(positions,positions,'interested_position_codes',stepIssues);s.append(positions);
    if(draft.interested_positions?.length) {
      const legacy=node('div','application-notice');
      legacy.append(node('p','','ตำแหน่งที่เคยกรอกไว้: '+draft.interested_positions.join(' · ')),node('p','application-help','ข้อมูลเดิมยังอยู่ กรุณาเลือกตัวเลือกด้านบนให้ตรงกันก่อนส่ง ระบบไม่จับคู่ให้เอง'));
      s.append(legacy);
    }
    const other=node('div');other.dataset.otherPosition='';other.hidden=!draft.interested_position_codes?.includes('OTHER');
    field(other,'interested_position_other','ตำแหน่งอื่นที่สนใจ',{max:500,stepIssues});
    s.append(other);
    const skills=field(s,'skills_detail','ทักษะและความถนัด',{textarea:true,max:5000,value:Object.hasOwn(draft,'skills_detail')?draft.skills_detail:(draft.skills || []).join('\n'),stepIssues});
    hint(skills,'ระบุภาษาโปรแกรม Frameworks เครื่องมือ ทักษะเฉพาะด้าน หรือทักษะการทำงานร่วมกันได้ ไม่เกิน 5,000 ตัวอักษร');
    s.append(node('h3','application-subheading','ตรวจสอบและรับรองคุณสมบัติ 7 ข้อ'),node('p','application-help','โปรดรับรองตามความจริงด้วยตนเองทุกข้อ การผ่านเกณฑ์เป็นเพียงสิทธิสมัคร ผลคัดเลือกขึ้นอยู่กับคณะกรรมการและภาระงานอาจารย์ การให้ข้อมูลเท็จอาจถูกตัดสิทธิ์'));
    declarations().forEach(([key,label],index)=>{
      const wrap=node('div'),l=node('label','application-checkbox'),input=node('input');
      input.type='checkbox';input.id='application-acknowledgements-'+key;input.dataset.field='acknowledgements.'+key;
      input.checked=acknowledged(key);input.disabled=readOnly() || busy;input.setAttribute('aria-required','true');
      input.addEventListener('change',()=>{
        draft.acknowledgements ||= {};draft.acknowledgements[key]=input.checked;
        if(key==='required_courses' && confirmedCriteria())draft.academic_criteria_acknowledgement=input.checked?faculty.ID:'';
        touched.add('acknowledgements.'+key);
        errors=errors.filter(e=>e.field!=='acknowledgements.'+key);
        changed('acknowledgements.'+key);
      });
      l.append(input,node('span','',`${index+1}. ${label} *`));wrap.append(l);
      markError(wrap,input,'acknowledgements.'+key,stepIssues);s.append(wrap);
    });
    return s;
  }

  function updateUploadPhaseUI(kind,phase) {
    const statusEl=root.querySelector(`[data-upload-phase="${kind}"]`);
    if(statusEl)statusEl.textContent=phase;
    const summaryStatus=root.querySelector('[data-upload-status]');
    if(summaryStatus)summaryStatus.textContent=phase;
  }

  async function autoUploadDocument(kind,file) {
    const label=FILE_KINDS[kind];
    if(dirty || savePromise) {
      const saved=await flushAutoSave();
      if(!saved || signal?.aborted) {
        uploadErrors.set(kind,'ไม่สามารถบันทึกฉบับร่างก่อนอัปโหลดได้ กรุณาลองใหม่');
        render();
        return;
      }
    }
    uploadingKinds.set(kind,'กำลังเตรียมอัปโหลด…');
    uploadErrors.delete(kind);
    errors=errors.filter(e=>e.field!=='documents.'+kind);
    hasError=false;
    render();
    const op=operation('file-'+kind,{expected_version:app.version,filename:file.name,size:file.size,modified:file.lastModified});
    const complete=operation('complete-'+kind,{upload_operation:op.operation_id});
    try {
      const updated=await client.upload(app.id,kind,file,{
        version:app.version,
        operationId:op.operation_id,
        completeOperationId:complete.operation_id,
        studentNumber:app.official.student_number || '',
        signal,
        onPhase:phase=>{
          uploadingKinds.set(kind,phase);
          updateUploadPhaseUI(kind,phase);
        }
      });
      if(signal?.aborted)return;
      app=updated;
      uploadingKinds.delete(kind);
      uploadErrors.delete(kind);
      attempts.delete('file-'+kind);attempts.delete('complete-'+kind);
      result=null;errors=[];hasError=false;
      message=`อัปโหลด${label} (${file.name}) สำเร็จ`;
      render();
    } catch(e) {
      uploadingKinds.delete(kind);
      if(e.code==='UPLOAD_EXPIRED'){attempts.delete('file-'+kind);attempts.delete('complete-'+kind);}
      if(e.code==='SESSION_EXPIRED'){handleSessionExpired();return;}
      if(e.name==='AbortError' || signal?.aborted)return;
      uploadErrors.set(kind,e.message || `อัปโหลด${label}ไม่สำเร็จ กรุณาลองใหม่`);
      fail(e);
      errors=[{field:'documents.'+kind,message:uploadErrors.get(kind)}];
      render();
      root.querySelector('[data-feedback]')?.focus({preventScroll:true});
    }
  }

  function documents() {
    const stepIssues=readOnly()?[]:validateStep(3);
    const s=card('application-documents','เอกสารประกอบใบสมัคร','เอกสารบังคับ 3 ประเภท อย่างละ 1 ไฟล์ เลือกไฟล์แล้วระบบจะตรวจสอบชื่อไฟล์และอัปโหลดให้อัตโนมัติ (ไฟล์เดิมยังอยู่จนกว่าไฟล์ใหม่บันทึกสำเร็จ)');
    if(app.preview)s.append(node('p','application-warning','Local Preview: เอกสารและการอัปโหลดเป็นข้อมูลจำลอง ไม่ได้ส่งหรือเก็บไฟล์จริง'));
    const grid=node('div','application-grid');
    const studentNumber=app.official.student_number || '';
    for(const kind of REQUIRED_FILE_KINDS) {
      const label=FILE_KINDS[kind],c=node('section','application-file');
      c.id='application-documents-'+kind;c.dataset.field='documents.'+kind;
      const doc=(app.documents || []).find(x=>x.kind===kind);
      const uploadingPhase=uploadingKinds.get(kind);
      const expected=expectedDocumentFormat(kind,studentNumber);
      c.append(
        node('h3','',label+' *'),
        node('p','application-help',kind==='photo'?'JPG / PNG · ไม่เกิน 5 MiB':'PDF · ไม่เกิน 10 MiB'),
        node('p','application-help','รูปแบบชื่อไฟล์ที่ต้องใช้: '+expected)
      );
      if(uploadingPhase) {
        const up=node('p','application-file-uploading',uploadingPhase);
        up.dataset.uploadPhase=kind;up.setAttribute('role','status');
        c.append(up);
      } else {
        c.append(node('p','application-file-state',doc?`บันทึกแล้ว: ${doc.filename} (${(doc.byte_size/1024).toFixed(1)} KiB)`:'ยังไม่ได้แนบไฟล์'));
      }
      if(kind==='transcript')c.append(node('p','application-help','แสดงผลการศึกษาตั้งแต่ภาคแรกจนถึงภาคล่าสุด รวมไว้ใน PDF เดียว'));
      if(doc) {
        const download=button('ดาวน์โหลด '+label,()=>run(async()=>{
          const blob=await client.download(app.id,doc.id,{signal});
          if(signal?.aborted)return;
          const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=doc.filename;
          document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
          message='ดาวน์โหลดเอกสารแล้ว';
        }));
        download.disabled=busy || Boolean(uploadingPhase) || app.access?.can_download===false;
        c.append(download);
        if(app.access?.can_download===false)c.append(node('p','application-help','แสดงข้อมูลไฟล์ที่แนบไว้ แต่ยังไม่เปิดดาวน์โหลดเอกสารในโหมดนี้'));
      }
      if(!readOnly() && app.access?.can_upload!==false) {
        const l=node('label','',doc?'เลือกไฟล์ใหม่แทน '+label:'เลือกไฟล์ '+label);
        const input=node('input','application-file-input');
        input.type='file';input.id='file-'+kind;l.htmlFor=input.id;
        input.accept=kind==='photo'?'.jpg,.jpeg,.png':'application/pdf';
        input.disabled=busy || Boolean(uploadingPhase);
        input.addEventListener('change',()=>{
          const file=input.files?.[0];
          if(!file)return;
          touched.add('documents.'+kind);
          try {
            validateApplicationFile(kind,file,studentNumber);
          } catch(e) {
            uploadErrors.set(kind,e.message);
            message=e.message;hasError=true;
            errors=[{field:'documents.'+kind,message:e.message}];
            input.value='';
            render();
            root.querySelector('[data-feedback]')?.focus({preventScroll:true});
            return;
          }
          void autoUploadDocument(kind,file);
        });
        c.append(l,input);
      }
      const cardErr=uploadErrors.get(kind);
      if(cardErr) {
        const errNode=node('p','application-field-error',cardErr);
        errNode.id=c.id+'-error';
        c.append(errNode);
      } else {
        markError(c,c,'documents.'+kind,stepIssues);
      }
      grid.append(c);
    }
    const status=node('p','application-upload-status',uploadingKinds.size?[...uploadingKinds.values()][0]:'');
    status.dataset.uploadStatus='';status.setAttribute('role','status');
    s.append(grid,status);
    return s;
  }

  function guardian() {
    const stepIssues=readOnly()?[]:validateStep(4);
    const s=card('application-guardian','ผู้ติดต่อกรณีฉุกเฉิน','กรอกข้อมูลผู้ปกครองที่เป็นปัจจุบันและติดต่อได้จริง');
    const nameGrid=node('div','application-grid');
    const firstInput=field(nameGrid,'guardian_first_name','ชื่อผู้ปกครอง (ภาษาไทย)',{
      max:100,value:uiState.guardianFirst,placeholder:'เช่น สมหญิง',stepIssues,
      onValue:v=>{uiState.guardianFirst=v;draft.guardian_name=joinFullName(uiState.guardianFirst,uiState.guardianLast);}
    });
    hint(firstInput,'กรอกเฉพาะภาษาไทย (รูปแบบ: สมหญิง)');
    const lastInput=field(nameGrid,'guardian_last_name','นามสกุลผู้ปกครอง (ภาษาไทย)',{
      max:100,value:uiState.guardianLast,placeholder:'เช่น ใจดี',stepIssues,
      onValue:v=>{uiState.guardianLast=v;draft.guardian_name=joinFullName(uiState.guardianFirst,uiState.guardianLast);}
    });
    hint(lastInput,'กรอกเฉพาะภาษาไทย (รูปแบบ: ใจดี)');
    s.append(nameGrid);

    const grid=node('div','application-grid');
    selectField(grid,'guardian_relationship','ความสัมพันธ์กับนักศึกษา',[['','เลือกความสัมพันธ์'],...GUARDIAN_RELATIONSHIPS.map(v=>[v,v])],uiState.guardianRelSelect,value=>{
      uiState.guardianRelSelect=value;
      if(value==='อื่น ๆ')draft.guardian_relationship=uiState.guardianRelOther.trim();
      else {uiState.guardianRelOther='';draft.guardian_relationship=value;}
    },{stepIssues});
    const otherWrap=node('div','');
    otherWrap.dataset.otherRelationship='';
    otherWrap.hidden=uiState.guardianRelSelect!=='อื่น ๆ';
    const otherInput=field(otherWrap,'guardian_relationship_other','ระบุความสัมพันธ์ (ภาษาไทย)',{
      max:100,value:uiState.guardianRelOther,placeholder:'เช่น ป้า ลุง พี่สาว',stepIssues,
      onValue:v=>{uiState.guardianRelOther=v;draft.guardian_relationship=v.trim();}
    });
    hint(otherInput,'ระบุเป็นภาษาไทยเท่านั้น');
    grid.append(otherWrap);

    const phoneInput=field(grid,'guardian_phone','เบอร์โทรผู้ปกครอง',{type:'tel',max:40,placeholder:'0812345678',stepIssues});
    hint(phoneInput,'ตัวเลข 7–15 หลัก ใส่ + นำหน้าได้ (เช่น 0812345678)');
    guardianAddressCtrl=renderThaiAddressField({
      parent:grid,
      fieldKey:'guardian_address',
      title:'ที่อยู่ผู้ปกครองที่ติดต่อได้',
      state:uiState.guardianAddress,
      readOnly:readOnly(),
      disabled:busy,
      touched:touched.has('guardian_address'),
      serverErrors:errors.filter(e=>e.field==='guardian_address').map(e=>e.message),
      signal,
      onSyncDraft(formatted) {
        draft.guardian_address=formatted;
        errors=errors.filter(e=>e.field!=='guardian_address');
        changed('guardian_address');
      },
      onFieldTouch() {
        touched.add('guardian_address');
      }
    });
    if(!readOnly()) {
      const sourceComplete=isAddressStateComplete(uiState.contactAddress);
      const copyRow=node('div','application-field-action thai-addr-copy-row');
      const copyStatus=node('span','application-field-action__status');
      copyStatus.setAttribute('role','status');
      copyStatus.setAttribute('aria-live','polite');
      copyStatus.setAttribute('aria-atomic','true');
      const copyBtn=button('ใช้ที่อยู่เดียวกับนักศึกษา',()=>{
        if(busy || readOnly() || signal?.aborted || !isAddressStateComplete(uiState.contactAddress))return;
        const hasGuardianInput=Boolean(
          draft.guardian_address ||
          uiState.guardianAddress.houseNo ||
          uiState.guardianAddress.moo ||
          uiState.guardianAddress.soi ||
          uiState.guardianAddress.road ||
          uiState.guardianAddress.province ||
          uiState.guardianAddress.district ||
          uiState.guardianAddress.subdistrict ||
          uiState.guardianAddress.postalCode
        );
        if(hasGuardianInput && draft.guardian_address!==draft.contact_address &&
          !window.confirm('ต้องการแทนที่ข้อมูลที่กรอกในช่องนี้ด้วยข้อมูลต้นทางหรือไม่?'))return;
        guardianAddressCtrl.applyState(uiState.contactAddress);
        touched.add('guardian_address');
        copyStatus.textContent='เติมข้อมูลแล้ว · กำลังบันทึกอัตโนมัติ';
        guardianAddressCtrl.primaryFocusEl?.focus({preventScroll:true});
      });
      copyBtn.className='application-inline-action';
      copyBtn.prepend(createWorkspaceIcon('copy'));
      copyBtn.setAttribute('aria-controls',guardianAddressCtrl.container.id);
      copyBtn.disabled=busy || !sourceComplete;
      if(!sourceComplete)copyStatus.textContent='กรอกที่อยู่นักศึกษาในขั้นที่ 1 ก่อน';
      copyRow.append(copyBtn,copyStatus);
      guardianAddressCtrl.container.append(copyRow);
    }
    s.append(grid);
    return s;
  }
  function reviewGroup(parent,index,rows) {
    const group=node('section','application-review-group'),heading=node('div','application-review-heading');
    const edit=button(readOnly()?'ดูส่วนนี้':'แก้ไขส่วนนี้',()=>{void showStep(index);});
    edit.setAttribute('aria-label',(readOnly()?'ดู':'แก้ไข')+STEPS[index][1]);
    heading.append(node('h3','',STEPS[index][1]),edit);
    group.append(heading);
    const dl=node('dl','application-review-values');
    for(const [label,value] of rows) {
      const item=node('div');
      item.append(node('dt','',label),node('dd','',value || (readOnly()?'ไม่ได้เก็บข้อมูลนี้ในฉบับที่ส่ง':'ยังไม่ได้กรอก')));
      dl.append(item);
    }
    group.append(dl);parent.append(group);
  }

  function review() {
    const s=card('application-review','ตรวจทานก่อนส่งใบสมัคร','ตรวจข้อมูลและเอกสารให้ครบ การส่งใบสมัครไม่ใช่การได้รับคัดเลือกเข้าแผนสหกิจศึกษา');
    if(app.status==='SUBMITTED' && (app.form_version || 1)<2)s.append(node('p','application-notice','ใบสมัครนี้ใช้แบบฟอร์มฉบับเดิม ช่องใหม่และคำรับรองเพิ่มเติมจะไม่ถูกเติมย้อนหลัง'));
    if(workflowClient && !app.preview && hasCommittedDelivery(app)) {
      resultPanel ??= renderApplicationResult(workflowClient,app,{signal,onSessionExpired});
      s.append(resultPanel);
    }
    if(checkingReadiness) {
      const loading=node('p','application-notice','กำลังตรวจความพร้อมของข้อมูลและเอกสาร…');
      loading.setAttribute('role','status');s.append(loading);
    }
    reviewGroup(s,0,[
      ['ชื่อทางการ',app.official.full_name],
      ['รหัสนักศึกษา',app.official.student_number],
      ['คำนำหน้า',display('name_prefix')],
      ['ชื่อ-นามสกุล ภาษาไทย',display('thai_full_name')],
      ['ชื่อ-นามสกุล ภาษาอังกฤษ',display('english_full_name')],
      ['อีเมลมหาวิทยาลัย',app.official.institutional_email || draft.institutional_email],
      ['อีเมลติดต่อ',draft.contact_email],
      ['กลุ่มวิชาเอก',MAJORS.find(([code])=>code===draft.major_group)?.[1] || draft.major_group],
      ['โทรศัพท์',draft.contact_phone],
      ['ที่อยู่',draft.contact_address]
    ]);
    const core=computeCoreSummary();
    const grades=(draft.course_attempts || []).map(r=>`${r.code} ${confirmedCriteria()?'เกรดสูงสุด':'ครั้งที่ '+r.attempt}: ${r.points===null?'ยังไม่ระบุ':gradeLabel(r.points)}`).join('\n');
    const studies=Object.entries(draft.additional_studies || {}).map(([code,status])=>`${code}: ${{ENROLLED:'กำลังศึกษา',STUDIED:'เคยศึกษา',NOT_STUDIED:'ยังไม่ได้ศึกษา'}[status] || status}`).join('\n');
    reviewGroup(s,1,[
      ['หลักสูตร',current()],
      ['GPAX ที่แจ้ง',draft.gpax],
      ['ภาคการศึกษาตาม Transcript ที่แจ้ง',draft.gpax_reporting_term],
      ['เกรดเฉลี่ยวิชาที่ต้องเคยศึกษา',core.complete?core.gpa:draft.declared_group_gpa],
      ['วิชาทางเลือก',draft.selected_courses?.alternative],
      ['ผลการเรียนที่แจ้ง',grades],
      ['รายวิชาเพิ่มเติม',studies]
    ]);
    const positions=(draft.interested_position_codes || []).map(code=>code==='OTHER'?'อื่น ๆ: '+(draft.interested_position_other || 'ยังไม่ได้ระบุ'):POSITIONS.find(([key])=>key===code)?.[1] || code).join('\n');
    reviewGroup(s,2,[
      ['ตำแหน่งที่สนใจ',positions],
      ['ตำแหน่งจากฉบับร่างเดิม',(draft.interested_positions || []).join('\n')],
      ['ทักษะและความถนัด',Object.hasOwn(draft,'skills_detail')?draft.skills_detail:(draft.skills || []).join('\n')],
      ...declarations().map(([key,label])=>[label,acknowledged(key)?'รับรองแล้ว':readOnly()?'ไม่ได้รับรองในฉบับนี้':'ยังไม่ได้รับรอง'])
    ]);
    const docRows=REQUIRED_FILE_KINDS.map(kind=>[FILE_KINDS[kind],(app.documents || []).find(d=>d.kind===kind)?.filename || 'ยังไม่ได้แนบไฟล์']);
    const legacyConduct=(app.documents || []).find(d=>d.kind==='conduct');
    if(legacyConduct)docRows.push([`${ALL_FILE_KINDS.conduct} (เอกสารเดิม)`,legacyConduct.filename]);
    reviewGroup(s,3,docRows);
    reviewGroup(s,4,[
      ['ชื่อผู้ปกครอง',draft.guardian_name],
      ['ความสัมพันธ์',draft.guardian_relationship],
      ['โทรศัพท์',draft.guardian_phone],
      ['ที่อยู่',draft.guardian_address]
    ]);

    if(result) {
      const readiness=node('div',result.can_submit?'application-notice':'application-warning');
      readiness.append(
        node('h3','',result.can_submit?'ข้อมูลพร้อมสำหรับส่งตรวจ':'ยังมีรายการที่ต้องตรวจสอบ'),
        node('p','',result.group_gpa?`เกรดเฉลี่ยวิชาที่ต้องเคยศึกษาที่ระบบคำนวณ ${result.group_gpa} (ถ่วงน้ำหนัก)`:'ยังยืนยันค่าเฉลี่ยกลุ่มวิชาไม่ได้')
      );
      s.append(readiness);
    }
    if(result?.eligibility==='UNKNOWN' || app.assessment?.eligibility==='UNKNOWN') {
      s.append(node('p','application-warning','ผลตรวจคุณสมบัติ: รอตรวจสอบ · ข้อมูลครบไม่ได้หมายถึงผ่านคุณสมบัติหรือได้รับคัดเลือก'));
    }
    if(result?.destination) {
      s.append(node('p','application-notice',result.destination.ready?`ปลายทาง: ผู้ประสานงาน ${result.destination.department} / ${result.destination.program} · ${app.cycle_name}`:'ยังไม่พร้อมส่ง: กรุณาติดต่อผู้ดูแลให้กำหนดผู้ประสานงานของรอบและหลักสูตรนี้'));
    }
    if(readOnly()) {
      if(app.status==='SUBMITTED' && hasCommittedDelivery(app)) {
        const receipt=app.delivery_receipt,proof=node('section','application-notice');
        proof.setAttribute('aria-label','หลักฐานส่งเข้าคิว');
        proof.append(
          node('h3','','ส่งเข้าคิวผู้ประสานงานแล้ว'),
          node('p','',`${receipt.cycle_name} · ${receipt.department} / ${receipt.program}`),
          node('p','',`เลขใบสมัคร ${receipt.application_id}`),
          node('p','',`เลขฉบับที่ส่ง ${receipt.submission_id} · รุ่น ${receipt.application_version}`),
          node('p','',`ส่งเมื่อ ${formatStudentDate(receipt.submitted_at,{time:true})} · การส่งเข้าคิวยังไม่ใช่การรับเรื่องหรือผลคัดเลือก`)
        );
        s.append(proof);
      } else {
        s.append(node('p','application-help',app.status==='SUBMITTED'?'มีฉบับที่ส่งบนเซิร์ฟเวอร์แล้ว แต่ยังไม่มีหลักฐานปลายทางรูปแบบใหม่ กรุณาติดต่อผู้ประสานงาน ไม่ต้องส่งซ้ำ':'รอบปิดรับ ใบสมัครฉบับร่างยังไม่ได้ส่ง'));
      }
      return s;
    }

    const consentBox=node('div','application-consent');
    const consentLabel=node('label'),consentInput=node('input');
    consentInput.type='checkbox';consentInput.id='application-submit-consent';
    consentInput.checked=consentChecked;consentInput.disabled=busy || checkingReadiness;
    consentInput.setAttribute('aria-required','true');
    consentInput.addEventListener('change',()=>{
      consentChecked=consentInput.checked;
      if(!consentChecked){confirming=false;root.querySelector('.application-confirm')?.remove();}
      updateStepControlsUI();
    });
    consentLabel.append(consentInput,node('span','','ข้าพเจ้าขอรับรองว่าข้อมูลและเอกสารทั้งหมดเป็นความจริง ยินยอมให้คณะและสาขาใช้ข้อมูลเพื่อประกอบการคัดเลือกเข้าแผนสหกิจศึกษา และรับทราบว่าเมื่อส่งใบสมัครแล้วจะไม่สามารถแก้ไขข้อมูลด้วยตนเองได้ *'));
    consentBox.append(consentLabel);
    s.append(consentBox);

    if(confirming) {
      const confirm=node('section','application-confirm');
      confirm.setAttribute('role','group');confirm.setAttribute('aria-label','ยืนยันส่งใบสมัคร');
      confirm.append(
        node('h3','','ยืนยันส่งใบสมัครฉบับนี้หรือไม่?'),
        node('p','','เมื่อส่งแล้ว ข้อมูลและชุดเอกสารจะถูกล็อกและส่งให้ผู้ประสานงานตรวจสอบ ไม่สามารถแก้ไขเองได้'),
        node('p','',pendingAcademic()
          ?'ส่งข้อมูลที่นักศึกษาแจ้งพร้อมหลักฐานเข้าคิวรอตรวจสอบ ไม่ใช่การยืนยันว่าผ่านคุณสมบัติหรือได้รับคัดเลือก'
          :`ยืนยันใช้เกณฑ์หลักสูตร ${current()} ปีต้นทาง ${app.policy?.source_year || 'รอยืนยัน'} ฉบับ v${app.policy?.version || 'รอยืนยัน'} และรับทราบว่าต้องผ่าน ${current()==='61'?'คพ.302':'คพ.301'} ก่อนออกฝึก`),
        button('ยืนยันส่งและล็อกข้อมูล',()=>run(async()=>{
          const body=operation('submit',{expected_version:app.version,expected_policy_id:app.policy?.id || null});
          const sent=await client.submit(app.id,body,{signal});
          if(signal?.aborted)return;
          if(!app.preview)assertCommittedDelivery(sent);
          app=sent;draft=copy(sent.payload);syncUiFromDraft();
          activeStep=5;dirty=false;errors=[];result=null;consentChecked=false;
          removeRecovery(app.id);pendingRecovery=null;
          message=app.preview?'Preview เท่านั้น · ไม่ใช่การส่งใบสมัครจริง':'ส่งใบสมัครสำเร็จ รอผู้ประสานงานตรวจสอบ';
        }),false),
        button('ยกเลิกการส่ง',()=>{confirming=false;render();root.querySelector('[data-submit]')?.focus();})
      );
      s.append(confirm);
      queueMicrotask(()=>confirm.querySelector('button')?.focus());
    }
    return s;
  }

  function footer() {
    const f=node('footer','application-footer'),inner=node('div','application-footer-inner');
    if(!readOnly()) {
      const controls=node('div','application-save-controls');
      const status=node('p','application-help'+(saveFailed?' application-save-status--error':''),saveStatusText());
      status.dataset.saveState='';status.dataset.saveTone=saveStateTone();status.setAttribute('role','status');
      const retry=button('ลองบันทึกอีกครั้ง',()=>{void triggerAutoSave();},true);
      retry.dataset.saveRetry='';retry.classList.add('application-save-retry');
      retry.hidden=!saveFailed;retry.disabled=saving || busy;
      controls.append(status,retry);
      inner.append(controls);
    }
    const nav=node('div','application-footer-navigation');
    if(activeStep<5) {
      const next=button(`${readOnly()?'ดูส่วนถัดไป':'ถัดไป'}: ${STEPS[activeStep+1][1]}`,()=>{void showStep(activeStep+1);},false);
      next.dataset.nextStep='';
      next.disabled=busy || (!readOnly() && (validateStep(activeStep).length>0 || uploadingKinds.size>0));
      next.append(createWorkspaceIcon('arrow'));
      nav.append(next);
    } else if(!readOnly()) {
      const submit=button('ส่งใบสมัคร',()=>{
        if(app.access?.can_submit===false || !consentChecked || !result?.can_submit || dirty || busy || saving || checkingReadiness || uploadingKinds.size>0)return;
        confirming=true;render();
      },false);
      submit.dataset.submit='';
      submit.disabled=app.access?.can_submit===false || !consentChecked || !allStepsValid() || !result?.can_submit || dirty || busy || saving || checkingReadiness || uploadingKinds.size>0;
      nav.append(submit);
    }
    inner.append(nav);f.append(inner);
    return f;
  }

  function recoveryBanner() {
    const banner=node('section','application-warning application-recovery-banner');
    banner.setAttribute('role','status');
    banner.append(node('p','','พบข้อมูลฉบับร่างที่ยังไม่ทันบันทึกก่อน Session หมดอายุ ต้องการนำกลับมาใช้หรือไม่?'));
    const actions=node('div','application-recovery-banner__actions');
    actions.append(
      button('นำข้อมูลกลับมาใช้',()=>{
        if(!pendingRecovery?.draft)return;
        draft=copy(pendingRecovery.draft);syncUiFromDraft();
        pendingRecovery=null;
        message='นำข้อมูลฉบับร่างกลับมาแล้ว กำลังบันทึกอัตโนมัติ…';
        errors=[];hasError=false;
        changed();render();
        void triggerAutoSave();
      },false),
      button('ไม่ใช้สำเนาชั่วคราว',()=>{
        removeRecovery(app.id);pendingRecovery=null;render();
      },true)
    );
    banner.append(actions);
    return banner;
  }

  function render() {
    root.replaceChildren();
    root.setAttribute('aria-busy',String(busy));
    root.append(header());
    const body=node('div','student-editor-body student-page-content'),main=node('div','student-editor-main');
    body.append(stepRail(),main);
    if(pendingRecovery && !readOnly())main.append(recoveryBanner());
    main.append(feedback());
    if(!readOnly() && stageMessage(app.access)) {
      const notice=node('p','application-notice',stageMessage(app.access));
      notice.setAttribute('role','status');main.append(notice);
    }
    if(app.status==='NEEDS_REVISION') {
      main.append(node('p','application-warning',`ส่งกลับแก้ไข: ${app.correction?.reason || 'กรุณาตรวจสอบข้อมูลตามที่ผู้ประสานงานแจ้ง'}${readOnly()&&!maintenanceReadOnly()?' · หมดช่วงแก้ไขแล้ว กรุณาติดต่อผู้ประสานงาน':''}`));
    }
    if(readOnly()) {
      const notice=node('p','application-notice',maintenanceReadOnly()?READ_ONLY_MESSAGE:app.status==='SUBMITTED'?'ข้อมูลและเอกสารถูกล็อกไว้ตามฉบับที่ส่ง การส่งใบสมัครยังไม่ใช่การได้รับคัดเลือกเข้าแผน':app.status==='NEEDS_REVISION'?'หมดช่วงแก้ไข ฉบับที่ส่งก่อนหน้ายังเก็บไว้ครบถ้วน':'ใบสมัครนี้ยังไม่ได้ส่ง แต่รอบไม่เปิดให้แก้ไขแล้ว ข้อมูลที่บันทึกยังดูและดาวน์โหลดได้');
      notice.setAttribute('role','status');main.append(notice);
    }
    const panels=[identity(),academic(),interests(),documents(),guardian(),review()];
    panels.forEach((panel,index)=>{
      panel.classList.add('application-step');
      panel.hidden=index!==activeStep;
      panel.dataset.step=String(index+1);
      main.append(panel);
    });
    const reload=button('โหลดข้อมูลล่าสุด',async()=>{
      if((dirty || uploadingKinds.size) && !window.confirm('การโหลดใหม่จะทิ้งข้อมูลที่ยังไม่ได้บันทึก ต้องการโหลดฉบับล่าสุดหรือไม่?'))return;
      await run(async()=>{
        clearTimeout(saveTimer);saveTimer=null;
        const fresh=await client.get(app.id,{signal});
        if(signal?.aborted)return;
        app=fresh;draft=copy(fresh.payload);syncUiFromDraft();
        dirty=false;saveFailed=false;result=null;errors=[];uploadErrors.clear();uploadingKinds.clear();
        message='โหลดข้อมูลล่าสุดแล้ว';attempts.clear();
      });
    });
    reload.disabled=busy;reload.classList.add('student-editor-reload');
    main.append(reload);
    root.append(body,footer());
    if(busy)for(const b of root.querySelectorAll('button'))b.disabled=true;
  }

  render();
  return root;
}
