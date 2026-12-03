import {renderStudentPageHeader} from '../student/workspace-components.js';
import {el,text,score,date,button,badge,field,select,table,note,dialog,bangkokInput,feedback} from './components.js';
import {renderDetail} from './detail.js';
import {renderIntakeControls} from './intake-controls.js';
import {renderResultsDashboard} from './results-dashboard.js';
const ROOT='/api/v4/coordinator';
const PAGE={review:['รับแผนสหกิจศึกษา','ตรวจใบสมัคร รับเรื่อง และส่งต่อกรรมการ'],tracking:['ติดตามการพิจารณา','ดูข้อมูลเรียงลำดับ และติดตามมติคณะกรรมการ'],schedule:['กำหนดการและช่วงเวลายืนยันสิทธิ์','ตั้งค่าวัน–เวลาของแต่ละช่วงในรอบสหกิจศึกษา']};
const WINDOWS=[['ช่วงรับสมัคร','opens_at','เปิดรับสมัคร','closes_at','ปิดรับสมัคร'],['ช่วงพิจารณาใบสมัคร','review_opens_at','เริ่มพิจารณา','review_closes_at','สิ้นสุดการพิจารณา'],['ช่วงยืนยันสิทธิ์','confirmation_opens_at','เริ่มยืนยันสิทธิ์','confirmation_closes_at','หมดเขตยืนยันสิทธิ์']];

export function renderCoordinatorWorkspace({client,applicationClient,page='review',signal,onSessionExpired,onAccessDenied,setLeaveGuard}={}) {
  const root=el('div','coord-workspace');root.dataset.coordinatorPage='true';
  const content=el('div','coord-content'),status=el('p','coord-feedback');status.tabIndex=-1;status.setAttribute('role','status');
  let cycleId='',cycles=[],canCreateRound=false,pageNo=1,selectedId=null,activeTab='summary',detailToken=0,queryToken=0,busy=false,dirty=false,academicDirty=false,currentSchedule=null,scheduleAttempt=null;
  let filters={search:'',state:'',curriculum:'',program_type:'',sort:page==='tracking'?'core':'newest'},searchTimer,requestController;
  const attempts=new Map(),urls=new Set();
  let intakePanel,syncIntakeDisplay=null;
  const hasChanges=()=>dirty || academicDirty || intakePanel?.isDirty();
  const canLeave=()=>!(hasChanges() || busy) || window.confirm(busy?'กำลังทำรายการ ผลอาจถูกบันทึกแล้ว ต้องการออกจากหน้านี้หรือไม่?':'มีข้อมูลที่แก้ไขและยังไม่บันทึก ต้องการทิ้งการแก้ไขหรือไม่?');setLeaveGuard?.(canLeave);
  const unload=e=>{if(hasChanges()||busy){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',unload);
  signal?.addEventListener('abort',()=>{clearTimeout(searchTimer);requestController?.abort();detailToken++;queryToken++;window.removeEventListener('beforeunload',unload);for(const u of urls)URL.revokeObjectURL(u);},{once:true});
  const stopped=()=>signal?.aborted;
  function failure(error){if(stopped()||error.name==='AbortError')return;if(error.status===401||error.code==='SESSION_EXPIRED'){onSessionExpired?.();return;}
    if(error.status===403||error.code==='ACCESS_DENIED'){onAccessDenied?.('ไม่มีสิทธิ์ทำรายการในขอบเขตนี้');return;}feedback(status,error.message || 'โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่',true);}
  function header(){const meta=el('div','student-page-header__meta'+(page==='schedule' && canCreateRound?' coord-cycle-bar':'')),picker=el('select','coord-cycle');picker.setAttribute('aria-label','รอบรับสมัคร');
    for(const cycle of cycles)picker.append(new Option(cycle.name,cycle.id));picker.value=cycleId;picker.disabled=!cycles.length || busy;
    picker.addEventListener('change',()=>{if(busy){picker.value=cycleId;feedback(status,'กรุณารอทำรายการปัจจุบันให้เสร็จก่อนเปลี่ยนรอบ');return;}if(hasChanges()&&!canLeave()){picker.value=cycleId;return;}cycleId=picker.value;try{window.sessionStorage?.setItem('coed:coordinator:cycleId',cycleId);}catch{}dirty=false;academicDirty=false;pageNo=1;selectedId=null;scheduleAttempt=null;attempts.clear();drawHeader();load();});
    meta.append(picker);
    if(page==='schedule' && canCreateRound){
      const addBtn=button('+ เพิ่มรอบรับสมัครใหม่',()=>{if(busy)return;if(hasChanges()&&!canLeave())return;openCreateRoundModal();},{primary:true});
      addBtn.classList.add('coord-create-round-btn');addBtn.disabled=busy;meta.append(addBtn);
    }
    return renderStudentPageHeader({title:PAGE[page][0],description:PAGE[page][1],meta});}
  const intakeHost=el('div','coord-content');
  let heading=header();root.append(heading,intakeHost,content);
  function drawHeader(){const next=header();heading.replaceWith(next);heading=next;}
  function request(path,options={}){return client.request(ROOT+path,{signal,...options});}
  function attempt(id,body){const signature=JSON.stringify(body),old=attempts.get(id);if(old?.signature===signature)return old.body;const value={...body,operation_id:crypto.randomUUID()};attempts.set(id,{signature,body:value});return value;}
  async function download(record,doc,{download:saveFile=false}={}){if(!applicationClient?.download){feedback(status,'ไม่พร้อมเปิดเอกสาร กรุณาโหลดหน้าใหม่',true);return;}
    feedback(status,'กำลังเตรียมเอกสาร…');try{const blob=await applicationClient.download(record.id,doc.id,{signal});if(stopped())return;
      const preview=['application/pdf','image/jpeg','image/png'].includes(doc.content_type),type=preview?doc.content_type:'application/octet-stream';
      const url=URL.createObjectURL(new Blob([blob],{type}));urls.add(url);
      const name=doc.filename || (type==='image/png'?'student-photo.png':type==='image/jpeg'?'student-photo.jpg':type==='application/pdf'?'document.pdf':'coed-document');
      const save=el('a','coord-button coord-button--outline','ดาวน์โหลด '+name);save.href=url;save.download=name;
      const links=el('span','coord-document-actions');
      let open;if(preview){open=el('a','coord-button coord-button--outline','เปิดดู '+name);open.href=url;open.target='_blank';open.rel='noopener noreferrer';links.append(open);}links.append(save);
      status.replaceChildren(el('span','','เตรียมเอกสารแล้ว '),links);(saveFile || !preview?save:open).click();
    }catch(e){failure(e);}}
  function paginate(host,data,refresh){const n=el('nav','coord-pagination');n.setAttribute('aria-label','หน้าใบสมัคร');const pages=Math.max(1,Math.ceil(data.total/data.pageSize));
    const previous=button('ก่อนหน้า',()=>{pageNo--;refresh();}),next=button('ถัดไป',()=>{pageNo++;refresh();});previous.disabled=pageNo<=1;next.disabled=pageNo>=pages;
    n.append(el('span','',data.total?`แสดง ${(pageNo-1)*data.pageSize+1}–${Math.min(pageNo*data.pageSize,data.total)} จาก ${data.total} รายการ`:'ไม่พบรายการ'),previous,el('span','',`${pageNo} / ${pages}`),next);host.append(n);}
  function filterBar(host,refresh){const bar=el('form','coord-filters');bar.setAttribute('aria-label','กรองใบสมัคร');bar.addEventListener('submit',e=>{e.preventDefault();clearTimeout(searchTimer);pageNo=1;refresh();});
    const search=el('input');search.type='search';search.placeholder='รหัสนักศึกษา หรือชื่อ–นามสกุล';search.value=filters.search;search.maxLength=200;
    search.addEventListener('input',()=>{filters.search=search.value;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{pageNo=1;refresh();},250);});bar.append(field('ค้นหานักศึกษา',search));
    const controls={search};const add=(key,label,choices)=>{const item=select(label,choices,filters[key],()=>{filters[key]=item.control.value;pageNo=1;refresh();});controls[key]=item.control;bar.append(item.element);return item.control;};
    let state;if(page==='review')state=add('state','สถานะใบสมัคร',[['','ทั้งหมด'],['PENDING','รอตรวจสอบ'],['RETURNED','ส่งกลับแก้ไข'],['FORWARDED','ส่งต่อกรรมการแล้ว']]);
    add('curriculum','หลักสูตร',[['','ทั้งหมด'],['66','หลักสูตร 66'],['61','หลักสูตร 61']]);
    add('program_type','ประเภทหลักสูตร',[['','ทั้งหมด'],['regular','ภาคปกติ'],['special','ภาคพิเศษ'],['unknown','รอยืนยันประเภท']]);
    add('sort','เรียงลำดับ',page==='tracking'?[['core','เฉลี่ยวิชาหลักมากไปน้อย'],['gpax','GPAX มากไปน้อย']]:[['newest','ส่งล่าสุดก่อน'],['oldest','ส่งเก่าสุดก่อน'],['name','ชื่อ–นามสกุล']]);
    if(page==='tracking'){bar.classList.add('coord-filters--tracking');bar.lastElementChild.append(el('small','coord-muted',filters.sort==='gpax'?'คะแนนเท่ากัน เรียงตามเฉลี่ยวิชาหลัก':'คะแนนเท่ากัน เรียงตาม GPAX'));}host.append(bar);return {...controls,state};}
  function query(){const q=new URLSearchParams({cycle_id:cycleId,page:String(pageNo),pageSize:page==='review'?'8':'20'});for(const [key,value] of Object.entries(filters))if(value.trim() && !(page==='tracking'&&key==='state'))q.set(key,value.trim());return q;}
  function returnForm(record,refresh){if(busy)return;const form=el('form','coord-return-form'),reason=el('textarea');reason.required=true;reason.maxLength=2000;reason.rows=4;form.append(field('เหตุผลที่ส่งกลับแก้ไข',reason),note('นักศึกษาที่ถูกส่งกลับแก้ไขและส่งซ้ำได้จนสิ้นสุดช่วงพิจารณา โดยเก็บฉบับเดิมไว้'));
    const message=el('p','coord-feedback');message.setAttribute('role','status');let pending=false;
    const confirm=button('ยืนยันส่งกลับแก้ไข',null,{primary:true});confirm.type='submit';form.append(message,confirm);
    const modal=dialog(root,'ส่งกลับแก้ไขใบสมัคร',form,{signal,canClose:()=>!pending});
    modal.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
    form.addEventListener('submit',async e=>{e.preventDefault();if(pending||!reason.value.trim()){reason.focus();return;}pending=true;busy=true;confirm.disabled=true;reason.readOnly=true;
      const body=attempt('return-'+record.id,{expected_version:record.review_version,submission_id:record.submission_id,reason:reason.value.trim()});
      try{await request('/applications/'+record.id+'/return',{method:'POST',body});if(stopped())return;academicDirty=false;attempts.delete('return-'+record.id);modal.close();feedback(status,'ส่งกลับแก้ไขแล้ว');await refresh();}
      catch(error){if(!stopped()){feedback(message,(error.message || 'ยังยืนยันผลไม่ได้')+' · เหตุผลที่กรอกยังอยู่ ลองรายการเดิมซ้ำได้',true);message.tabIndex=-1;message.focus();if(error.status===401)onSessionExpired?.();if(error.status===403)onAccessDenied?.('ไม่มีสิทธิ์ทำรายการในขอบเขตนี้');}}
      finally{pending=false;busy=false;confirm.disabled=false;reason.readOnly=false;}
    });reason.focus();}
  async function forward(record,refresh){if(busy)return;
    const review=el('div','coord-forward-confirmation'),applicant=el('section','coord-confirm-applicant');
    applicant.append(el('span','coord-confirm-applicant__label','ใบสมัครที่จะรับเรื่องและส่งต่อ'),el('strong','coord-confirm-applicant__name',text(record.full_name)),el('span','coord-confirm-applicant__number','รหัสนักศึกษา '+text(record.student_number)));
    const question=el('p','coord-confirm-question','รับเรื่องและส่งใบสมัครของนักศึกษารายนี้ให้กรรมการพิจารณาหรือไม่?');
    review.append(applicant,question,note('การรับเรื่องไม่ใช่ผลคัดเลือก และไม่สามารถส่งกลับแก้ไขหลังส่งต่อแล้ว'));
    const confirm=button('รับเรื่องและส่งต่อกรรมการ',async()=>{if(busy)return;busy=true;confirm.disabled=true;
      try{await request('/applications/'+record.id+'/forward',{method:'POST',body:attempt('forward-'+record.id,{expected_version:record.review_version,submission_id:record.submission_id})});if(stopped())return;attempts.delete('forward-'+record.id);modal.close();feedback(status,'รับเรื่องและส่งต่อกรรมการแล้ว');await refresh();}
      catch(error){failure(error);review.append(note('ยังยืนยันผลไม่ได้ ลองรายการเดิมซ้ำหรือโหลดข้อมูลล่าสุดเพื่อตรวจสถานะ'));}
      finally{busy=false;confirm.disabled=false;}
    },{primary:true});review.append(confirm);const modal=dialog(root,'ยืนยันรับเรื่อง',review,{signal,canClose:()=>!busy});modal.classList.add('coord-dialog--confirmation');const descriptionId='coord-confirm-'+crypto.randomUUID();question.id=descriptionId+'-question';applicant.id=descriptionId+'-applicant';modal.setAttribute('aria-describedby',applicant.id+' '+question.id);modal.addEventListener('cancel',e=>{if(busy)e.preventDefault();});}
  async function showDetail(id,host,refresh,{modal=false}={}){const token=++detailToken;host.replaceChildren(el('p','coord-loading','กำลังโหลดใบสมัคร…'));
    try{const record=await request('/applications/'+id);if(stopped()||token!==detailToken)return;
      host.replaceChildren(renderDetail(record,{activeTab,onTab:key=>{activeTab=key;},onReturn:modal?undefined:()=>returnForm(record,refresh),onForward:modal?undefined:()=>forward(record,refresh),
        onAcademicDirty:value=>{academicDirty=value;},onConfirmAcademics:modal?undefined:async body=>{if(busy)throw new Error('กำลังทำรายการอื่น กรุณารอสักครู่');busy=true;
        try{await request('/applications/'+record.id+'/academic-review',{method:'POST',body});if(stopped())return;academicDirty=false;feedback(status,'บันทึกผลรับรองแล้ว');await showDetail(id,host,refresh,{modal});const saved=host.querySelector('.coord-academic-confirmed');if(saved){saved.tabIndex=-1;saved.focus();}}
        finally{busy=false;}},onDownload:(doc,options)=>download(record,doc,options),host:root,signal}));
    }catch(error){if(token!==detailToken)return;failure(error);if(!stopped())host.replaceChildren(note('โหลดใบสมัครไม่สำเร็จ'),button('ลองโหลดใบสมัครอีกครั้ง',()=>showDetail(id,host,refresh,{modal})));}}
  function reviewPage(){content.replaceChildren(status);const shortcuts=el('nav','coord-status-filters');shortcuts.setAttribute('aria-label','กรองใบสมัครตามสถานะ');content.append(shortcuts);
    const host=el('div'),layout=el('div','coord-review-layout'),queue=el('aside','coord-queue'),detail=el('div','coord-detail-host');
    const fields=filterBar(host,refresh);let displayedFilters={...filters},displayedPage=pageNo;content.append(host,layout);layout.append(queue,detail);
    async function refresh(){if(!cycleId)return;
      if(academicDirty){if(!canLeave()){filters={...displayedFilters};pageNo=displayedPage;for(const [key,input] of Object.entries(fields))if(input)input.value=filters[key];return;}academicDirty=false;}
      const token=++queryToken;requestController?.abort();requestController=new AbortController();const abort=()=>requestController?.abort();signal?.addEventListener('abort',abort,{once:true});
      queue.setAttribute('aria-busy','true');detailToken++;detail.replaceChildren(el('p','coord-loading','กำลังโหลดข้อมูล…'));
      try{const data=await request('/applications?'+query(),{signal:requestController.signal});if(stopped()||token!==queryToken)return;displayedFilters={...filters};displayedPage=pageNo;
        shortcuts.replaceChildren();for(const [key,label] of [['','ทั้งหมด'],['PENDING','รอตรวจสอบ'],['RETURNED','ส่งกลับแก้ไข'],['FORWARDED','ส่งต่อกรรมการแล้ว']]){
          const b=button(label,()=>{filters.state=key;fields.state.value=key;pageNo=1;refresh();});b.className='coord-status-filter '+(key?'coord-status-filter--'+key.toLowerCase():'');b.setAttribute('aria-pressed',String(filters.state===key));b.append(el('span','coord-count',data.counts[key || 'all'] || 0));shortcuts.append(b);}
        if(!data.applications.length&&pageNo>1){pageNo--;return refresh();}queue.replaceChildren();const title=el('div','coord-queue-heading');title.append(el('h2','','รายชื่อผู้สมัครสหกิจศึกษา'),el('span','coord-count',`${data.total} คน`));queue.append(title);
        if(!data.applications.length){queue.append(note('ไม่พบใบสมัครตามตัวกรอง'),button('ล้างตัวกรอง',()=>{filters={search:'',state:'',curriculum:'',program_type:'',sort:'newest'};pageNo=1;reviewPage();}));detail.replaceChildren(note('เลือกตัวกรองอื่น หรือรอใบสมัครที่ส่งเข้ามาในรอบนี้'));return;}
        if(!data.applications.some(a=>a.id===selectedId))selectedId=data.applications[0].id;
        const choose=id=>{if((academicDirty || busy) && !canLeave())return;academicDirty=false;selectedId=id;for(const b of queue.querySelectorAll('[data-application]'))b.setAttribute('aria-pressed',String(b.dataset.application===id));showDetail(id,detail,refresh);};
        for(const app of data.applications){const b=button('',()=>choose(app.id));b.className='coord-queue-item';b.dataset.application=app.id;b.setAttribute('aria-pressed',String(app.id===selectedId));
          const top=el('span','coord-queue-item__top');top.append(el('strong','',text(app.student_number)),badge(app.state));b.append(top,el('strong','',text(app.full_name)),el('span','coord-muted',`หลักสูตร ${text(app.curriculum)} / ${text(app.major_group)}`));queue.append(b);}
        paginate(queue,data,refresh);await showDetail(selectedId,detail,refresh);
      }catch(error){if(token!==queryToken)return;failure(error);queue.replaceChildren(button('ลองโหลดรายการอีกครั้ง',refresh));}
      finally{if(token===queryToken)queue.setAttribute('aria-busy','false');signal?.removeEventListener('abort',abort);}
    }refresh();}
  function trackingPage(){content.replaceChildren(status);const heading=el('div','coord-section-heading'),intro=el('div'),actions=el('div','coord-tracking-actions coord-tracking-actions--results');intro.append(el('h2','','ผลการพิจารณาจากกรรมการ'));heading.append(intro,actions);content.append(heading);
    const dashboardHost=el('div'),host=el('div'),records=el('div'),forwardedTitle=el('h2','','รายชื่อที่ส่งให้กรรมการ'),resultState=new Map();
    dashboardHost.append(el('p','coord-loading','กำลังโหลดผลการคัดเลือก…'));filterBar(host,refresh);content.append(dashboardHost,forwardedTitle,host,records);
    const openResult=id=>{const body=el('div');dialog(root,'ใบสมัครฉบับที่ส่ง',body,{signal});showDetail(id,body,refresh,{modal:true});};
    function meetingSummary(meetings){const body=el('div');for(const meeting of meetings){body.append(el('h3','',meeting.department));if(meeting.scope_limited){body.append(note('มติชุดนี้มีข้อมูลนอกขอบเขตที่ได้รับมอบหมาย กรุณาตรวจสอบการมอบหมายกับผู้ดูแลระบบ'));continue;}const state=meeting.state,p=state?.proposal;body.append(el('p','','กรรมการชุดเดียว 3 คน พิจารณาทั้งภาคปกติและภาคพิเศษ'));
      if(!p)body.append(note('ยังไม่มีข้อเสนอจำนวนรับที่บันทึกไว้'));
      else{body.append(el('h3','','จำนวนรับนักศึกษาตามข้อเสนอ'),rowsForMeeting(p),el('p','',p.status==='accepted'?'ตกลงจำนวนรับแล้ว':p.status==='rejected'?'ข้อเสนอนี้ถูกส่งกลับเพื่อปรับปรุง':'อยู่ระหว่างตกลงจำนวนรับ'));}
      body.append(note(meeting.result?.status==='INCOMPLETE'?'ข้อมูลผลที่บันทึกไว้ไม่ตรงกับรายชื่อ กรุณาตรวจสอบก่อนใช้ผล':state?.finalized?`กรรมการยืนยันรายชื่อแล้ว ${state.selected?.length || 0} คน · ยังไม่ใช่การประกาศผล`:'ยังไม่มีการยืนยันรายชื่อคัดเลือก'),note('หน้านี้อ่านอย่างเดียว Coordinator ไม่แก้ผลคัดเลือกหรือข้อเสนอจำนวนรับ'));
    }if(!meetings.length)body.append(note('ยังไม่มีข้อมูลมติในขอบเขตที่ได้รับมอบหมาย'));dialog(root,'มติและจำนวนรับ',body,{signal});}
    function rowsForMeeting(p){const dl=el('dl','coord-meeting-counts');const items=p.total!==undefined?[['จำนวนรับนักศึกษาที่เสนอ',p.total],['เหตุผลที่เสนอ',p.reason]]:[['จำนวนรับภาคปกติ',p.normal],['จำนวนรับภาคพิเศษ',p.special],['เหตุผลที่เสนอ',p.reason]];for(const [label,value] of items){const item=el('div');item.append(el('dt','',label),el('dd','',text(value)));dl.append(item);}return dl;}
    async function openPublication(){
      const id=cycleId,endpoint=`/api/v4/cycles/${id}`;
      const body=el('div'),notice=el('p','coord-feedback');
      let saving=false;
      const modal=dialog(root,'ประกาศผลให้นักศึกษา',body,{signal,canClose:()=>!saving});
      body.append(notice);feedback(notice,'กำลังโหลดกำหนดการ…');
      try {
        const data=await client.request(`${endpoint}/schedule`,{signal});
        if(stopped() || !modal.open)return;
        if(data.announced_at){feedback(notice,`ประกาศผลแล้วเมื่อ ${date(data.announced_at,true)}`);return;}
        if(!data.publication_ready){feedback(notice,'ระบบยังไม่พร้อมประกาศผล กรุณาตรวจการตั้งค่ารอบกับผู้ดูแลระบบ',true);return;}
        if(data.application_window?.is_open){feedback(notice,'ปิดรับสมัครจากหน้ากำหนดการก่อนประกาศผล',true);return;}
        feedback(notice,'กำหนดช่วงยืนยันสิทธิ์เป็นเวลาประเทศไทย แล้วตรวจทานก่อนประกาศ');
        const opens=el('input'),closes=el('input');
        opens.type=closes.type='datetime-local';opens.required=closes.required=true;
        opens.value=bangkokInput(data.confirmation_window?.opens_at);
        closes.value=bangkokInput(data.confirmation_window?.closes_at);
        const publish=button('ยืนยันประกาศผล',async()=>{
          if(saving || !opens.reportValidity() || !closes.reportValidity())return;
          if(opens.value>=closes.value){feedback(notice,'เวลาหมดเขตต้องอยู่หลังเวลาเริ่มยืนยันสิทธิ์',true);return;}
          saving=true;publish.disabled=true;opens.disabled=closes.disabled=true;
          feedback(notice,'กำลังประกาศผล…');
          try {
            const values={expected_version:data.version,confirmation_opens_at:`${opens.value}:00+07:00`,confirmation_closes_at:`${closes.value}:00+07:00`};
            await client.request(`${endpoint}/announce`,{method:'POST',body:attempt(`announce:${id}`,values),signal});
            if(stopped())return;
            feedback(status,'ประกาศผลให้นักศึกษาแล้ว');modal.close();await refresh();
          }catch(error){if(!stopped())feedback(notice,error.message || 'ประกาศผลไม่สำเร็จ กรุณาลองอีกครั้ง',true);}
          finally{saving=false;publish.disabled=false;opens.disabled=closes.disabled=false;}
        },{primary:true});
        body.append(field('เริ่มยืนยันสิทธิ์',opens),field('หมดเขตยืนยันสิทธิ์',closes),publish);
      }catch(error){if(!stopped())feedback(notice,error.message || 'โหลดกำหนดการไม่สำเร็จ',true);}
    }
    async function refresh(){const token=++queryToken;records.setAttribute('aria-busy','true');dashboardHost.setAttribute('aria-busy','true');
      try{const data=await request('/tracking?'+query());if(stopped()||token!==queryToken)return;
        dashboardHost.replaceChildren(renderResultsDashboard({dashboard:data.dashboard,meetings:data.meetings,onOpen:openResult,state:resultState}));
        forwardedTitle.textContent=`รายชื่อที่ส่งให้กรรมการ · ${data.total} รายการ`;intro.replaceChildren(el('h2','','ผลการพิจารณาจากกรรมการ'));const one=data.meetings?.length===1 && !data.meetings[0].scope_limited;
        intro.append(el('p','',one?'คณะกรรมการ 3 คน พิจารณาทั้งภาคปกติและภาคพิเศษ':'กรุณาตรวจการมอบหมายกรรมการของรอบนี้กับผู้ดูแลระบบ'));
        const confirmed=Boolean(data.dashboard?.panels && data.dashboard.confirmed_panels===data.dashboard.panels);
        actions.replaceChildren(button('ดูมติและจำนวนรับ',()=>meetingSummary(data.meetings || []),{primary:true,icon:'file'}),button('โหลดผลล่าสุด',refresh,{icon:'refresh'}),badge('PENDING',data.announced_at?'ประกาศผลแล้ว':data.meetings?.some(m=>m.scope_limited)?'ตรวจสอบขอบเขตการมอบหมาย':data.meetings?.some(m=>m.result?.status==='INCOMPLETE')?'ตรวจสอบข้อมูลผลคัดเลือก':confirmed?'ยืนยันรายชื่อแล้ว · รอประกาศผล':'รอมติที่ประชุม'));
        if(confirmed && !data.announced_at)actions.append(button('ประกาศผลให้นักศึกษา',openPublication));
        records.replaceChildren();if(!data.applications.length){records.append(note('ยังไม่มีใบสมัครที่ส่งให้กรรมการตามตัวกรองนี้'));return;}
        const t=table(['ลำดับรายการ','นักศึกษา','ประเภทหลักสูตร','เฉลี่ยวิชาหลัก','GPAX','ดำเนินการ'],'รายชื่อที่ส่งให้กรรมการ เรียงตามตัวกรอง ไม่ใช่ผลคัดเลือก');
        data.applications.forEach((app,index)=>{const row=el('tr'),person=el('td');person.append(el('strong','',text(app.full_name)),el('small','coord-muted',text(app.student_number)));const action=el('td');
          action.append(button('ดูใบสมัคร',()=>{const body=el('div');dialog(root,'ใบสมัครฉบับที่ส่ง',body,{signal});showDetail(app.id,body,refresh,{modal:true});},{icon:'file'}));
          const cells=[el('td','coord-numeric',String((pageNo-1)*data.pageSize+index+1)),person,el('td','',app.program_type==='regular'?'ภาคปกติ':app.program_type==='special'?'ภาคพิเศษ':'รอยืนยันประเภท'),el('td','coord-numeric',score(app.core)),el('td','coord-numeric',score(app.gpax)),action];
          cells.forEach((cell,i)=>cell.dataset.label=['ลำดับรายการ','นักศึกษา','ประเภทหลักสูตร','เฉลี่ยวิชาหลัก','GPAX','ดำเนินการ'][i]);row.append(...cells);t.body.append(row);});records.append(t.table);paginate(records,data,refresh);
        records.append(note('การเรียงข้อมูลไม่เปลี่ยนสถานะใบสมัคร ผลคัดเลือกเป็นไปตามมติที่ประชุม · ข้อมูลที่ไม่ครบแสดง —'));
      }catch(error){if(stopped()||token!==queryToken)return;failure(error);actions.replaceChildren(button('โหลดผลล่าสุด',refresh,{icon:'refresh'}));dashboardHost.replaceChildren(note('โหลดผลการคัดเลือกไม่สำเร็จ กรุณาลองโหลดอีกครั้ง'));records.replaceChildren(button('ลองโหลดอีกครั้ง',refresh));}finally{if(token===queryToken){records.setAttribute('aria-busy','false');dashboardHost.setAttribute('aria-busy','false');}}
    }refresh();}
  function schedulePage(data){
    content.replaceChildren(status);const intro=el('div','coord-section-heading'),copy=el('div');
    copy.append(el('h2','','ตั้งค่ากำหนดการของรอบ'),el('p','','การเปลี่ยนแปลงมีผลกับรอบที่เลือก หลังบันทึกกำหนดการ'));intro.append(copy,el('span','','เวลาประเทศไทย (UTC+7)'));content.append(intro);
    const reviewOnly=!data.can_edit && data.can_edit_review===true,canEdit=Boolean(data.can_edit || reviewOnly);
    const layout=el('div','coord-schedule-layout'),form=el('form','coord-schedule-form'),overview=el('aside','coord-schedule-overview'),fields={};
    form.noValidate=true;layout.append(form,overview);content.append(layout);
    const editable=key=>Boolean(data.can_edit || reviewOnly && ['review_opens_at','review_closes_at'].includes(key));
    const value=key=>{const item=fields[key];return item?.date.value && item.time.value?`${item.date.value}T${item.time.value}:00+07:00`:null;};
    const intakeSummary=intake=>{
      if(!intake)return '—';
      if(intake.mode==='SCHEDULED')return `${date(intake.opens_at,true)} – ${date(intake.closes_at,true)}`;
      if(intake.mode==='MANUAL_OPEN')return `เปิดรับจนกว่าจะสั่งปิด (เปิดเมื่อ ${date(intake.opens_at,true)})`;
      if(intake.mode==='CLOSED')return 'ปิดรับสมัคร';
      return 'ยังไม่ได้จัดเตรียมรอบ';
    };
    const preview=()=>{
      overview.replaceChildren(el('h2','','ภาพรวมกำหนดการ'),el('p','',data.cycle_name));if(dirty)overview.append(badge('PENDING','ค่าที่กำลังแก้ไข · ยังไม่บันทึก'));
      for(const [title,start,,end] of WINDOWS){const item=el('section');item.append(el('h3','',title),el('p','',start==='opens_at'&&data.intake?intakeSummary(data.intake):date(value(start),true)+' – '+date(value(end),true)));
        if(start==='review_opens_at' && (!data[start] || !data[end]))item.append(note('ยังไม่กำหนดช่วงพิจารณาใบสมัคร'));overview.append(item);}
      const deadline=el('section','coord-deadline');deadline.append(el('h3','','หมดเขตยืนยันสิทธิ์'),el('strong','',date(value('confirmation_closes_at'))),el('p','',value('confirmation_closes_at')?new Intl.DateTimeFormat('th-TH',{timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(value('confirmation_closes_at')))+' น.':'—'));overview.append(deadline);
    };
    for(const [title,start,startLabel,end,endLabel] of WINDOWS){const section=el('fieldset','coord-schedule-section');section.append(el('legend','',title));const pair=el('div','coord-schedule-pair');
      for(const [key,label] of [[start,startLabel],[end,endLabel]]){
        const raw=(key==='opens_at'||key==='closes_at')&&data.intake?data.intake[key]:data[key];
        const values=bangkokInput(raw).split('T'),d=el('input'),time=el('input'),error=el('p','coord-feedback coord-feedback--error');
        error.id='schedule-error-'+crypto.randomUUID();error.hidden=true;d.type='date';time.type='time';d.value=values[0] || '';time.value=values[1] || '';
        for(const input of [d,time]){input.required=editable(key);input.disabled=!editable(key);input.dataset.scheduleField=key;input.setAttribute('aria-describedby',error.id);
          input.addEventListener('input',()=>{dirty=true;scheduleAttempt=null;error.hidden=true;d.removeAttribute('aria-invalid');time.removeAttribute('aria-invalid');feedback(status,'มีข้อมูลที่แก้ไขและยังไม่บันทึก');preview();});}
        fields[key]={date:d,time,error};const group=el('div','coord-datetime');group.append(field(label+' · วันที่',d),field(label+' · เวลา',time),error);pair.append(group);
      }section.append(pair);form.append(section);
    }
    if(reviewOnly)form.prepend(note('แก้ไขได้เฉพาะช่วงพิจารณาใบสมัคร · สถานะรับสมัครควบคุมจากแผงด้านบน วันรับสมัครเดิมเป็นข้อมูลอ้างอิง และช่วงยืนยันสิทธิ์แสดงตามข้อมูลที่บันทึกไว้'));
    else if(!canEdit)form.prepend(note(data.intake && data.review_schema_ready===false?'ช่วงพิจารณาใบสมัครยังอ่านอย่างเดียว ต้องอัปเกรดระบบบันทึกกำหนดการก่อนใช้งาน':'อ่านอย่างเดียว: รอบปิด มีผู้ประสานงานอื่น หรือการบันทึกกำหนดการยังไม่เปิดใช้งาน'));
    form.append(note(reviewOnly?'วันสิ้นสุดช่วงพิจารณาต้องอยู่หลังวันเริ่ม และไม่เกินวันเริ่มยืนยันสิทธิ์ที่บันทึกไว้ · ใบสมัครที่ส่งกลับแก้ได้ถึงสิ้นสุดช่วงพิจารณา':'วันสิ้นสุดต้องอยู่หลังวันเริ่มต้น และแต่ละช่วงต้องเรียงตามลำดับ · ใบสมัครที่ถูกส่งกลับแก้ได้ถึงสิ้นสุดช่วงพิจารณา'));
    const discard=(title,proceed)=>{
      if(busy)return;if(!dirty){proceed();return;}
      const body=el('div');body.append(el('p','','วันเวลาที่ยังไม่บันทึกจะถูกทิ้ง'));
      const keep=button('แก้ไขต่อ',()=>modal.close()),confirm=button('ทิ้งการแก้ไข',()=>{modal.close();proceed();});body.append(keep,confirm);
      const modal=dialog(root,title,body,{signal});keep.focus();
    };
    const actions=el('div','coord-schedule-actions'),cancel=button('ยกเลิกการแก้ไข',()=>discard('ทิ้งการแก้กำหนดการ?',()=>{dirty=false;scheduleAttempt=null;schedulePage(currentSchedule);feedback(status,'ยกเลิกการแก้ไขแล้ว');})),save=button('บันทึกกำหนดการ',null,{primary:true,icon:'save'});
    save.type='submit';cancel.disabled=save.disabled=!canEdit;actions.append(cancel,save);form.append(actions);
    form.append(button('โหลดกำหนดการล่าสุด',()=>discard('โหลดกำหนดการล่าสุด?',()=>{dirty=false;scheduleAttempt=null;loadSchedule();})));preview();
    syncIntakeDisplay=nextIntake=>{
      data.intake=nextIntake;
      for(const key of ['opens_at','closes_at']){
        if(!fields[key] || editable(key))continue;
        const parts=bangkokInput(nextIntake?.[key]).split('T');
        fields[key].date.value=parts[0] || '';fields[key].time.value=parts[1] || '';
      }
      preview();
    };
    function invalid(key,message,input=fields[key].date){const f=fields[key];f.error.textContent=message;f.error.hidden=false;input.setAttribute('aria-invalid','true');feedback(status,message,true);input.focus();}
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(busy||!canEdit)return;
      const body={expected_version:data.version};if(!reviewOnly)body.expected_window_version=data.window_version;
      const keys=Object.keys(fields).filter(editable);
      for(const key of keys){const f=fields[key];if(!f.date.value){invalid(key,'กรุณาระบุวันที่ให้ครบ');return;}if(!f.time.value){invalid(key,'กรุณาระบุเวลาให้ครบ',f.time);return;}
        body[key]=value(key);if(!Number.isFinite(Date.parse(body[key]))){invalid(key,'วันเวลาไม่ถูกต้อง');return;}}
      if(reviewOnly){
        if(Date.parse(body.review_closes_at)<=Date.parse(body.review_opens_at)){invalid('review_closes_at','วันสิ้นสุดช่วงพิจารณาต้องอยู่หลังวันเริ่มพิจารณา');return;}
        if(data.confirmation_opens_at && Date.parse(body.review_closes_at)>Date.parse(data.confirmation_opens_at)){invalid('review_closes_at','วันสิ้นสุดช่วงพิจารณาต้องไม่เกินวันเริ่มยืนยันสิทธิ์ที่กำหนดไว้');return;}
      }else{
        const times=keys.map(key=>Date.parse(body[key]));for(let i=0;i<times.length-1;i++)if(i%2?times[i]>times[i+1]:times[i]>=times[i+1]){invalid(keys[i+1],'ตรวจลำดับช่วงเวลา: รับสมัคร → พิจารณา → ยืนยันสิทธิ์ โดยวันสิ้นสุดอยู่หลังวันเริ่ม');return;}
      }
      scheduleAttempt ||= {...body,operation_id:crypto.randomUUID()};busy=true;form.setAttribute('aria-busy','true');
      const disabled=new Map();for(const control of [...form.querySelectorAll('input,button'),...intakeHost.querySelectorAll('input,button,select')]){disabled.set(control,control.disabled);control.disabled=true;}
      feedback(status,'กำลังบันทึกกำหนดการ…');
      try{const saved=await request('/schedules/'+cycleId+(reviewOnly?'/review':''),{method:'POST',body:scheduleAttempt});if(stopped())return;currentSchedule={...data,...saved};dirty=false;scheduleAttempt=null;schedulePage(currentSchedule);feedback(status,'บันทึกกำหนดการแล้ว');status.focus();}
      catch(error){if(!stopped()){failure(error);status.append(el('span','',' · วันเวลาที่กรอกยังอยู่ หากข้อมูลขัดแย้งให้โหลดล่าสุดก่อนบันทึกใหม่'));status.focus();}}
      finally{busy=false;form.removeAttribute('aria-busy');if(!stopped())for(const [control,prior] of disabled)if(control.isConnected)control.disabled=prior;}
    });
  }
  function openCreateRoundModal(){
    if(busy || !cycles.length)return;
    const form=el('form','coord-return-form');
    const nameInput=el('input');nameInput.type='text';nameInput.required=true;nameInput.maxLength=200;nameInput.placeholder='เช่น CO-ED 2569/2 · รอบรับสมัครสหกิจศึกษา';
    const currentCycle=cycles.find(c=>c.id===cycleId) || cycles[0];
    const defaultYear=Number(currentCycle?.academic_year) || (new Date().getFullYear()+543);
    const yearInput=el('input');yearInput.type='number';yearInput.required=true;yearInput.min='2500';yearInput.max='2700';yearInput.value=String(defaultYear);
    const semSelect=select('ภาคเรียน',[['1','ภาคเรียนที่ 1'],['2','ภาคเรียนที่ 2'],['3','ภาคฤดูร้อน (3)']],String(currentCycle?.semester===1?2:1));
    const pair=el('div','coord-schedule-pair');pair.append(field('ปีการศึกษา (พ.ศ.)',yearInput),semSelect.element);
    const templateSelect=select('คัดลอกโครงสร้างสิทธิ์และเกณฑ์จากรอบต้นแบบ',cycles.map(c=>[c.id,c.name]),currentCycle?.id || '');
    const modeSelect=select('วิธีเปิดรับสมัครเริ่มต้น',[['CLOSED','ปิดรับสมัคร (เปิดภายหลังได้ทันที)'],['MANUAL_OPEN','เปิดรับจนกว่าจะสั่งปิด'],['SCHEDULED','กำหนดวัน–เวลาอัตโนมัติ (เวลาไทย UTC+7)']],'MANUAL_OPEN');
    const range=el('div','coord-schedule-pair'),opensInput=el('input'),closesInput=el('input');
    for(const inp of [opensInput,closesInput])inp.type='datetime-local';
    range.append(field('เปิดรับ · วันเวลาไทย',opensInput),field('ปิดรับ · วันเวลาไทย',closesInput));
    const updateRange=()=>{const scheduled=modeSelect.control.value==='SCHEDULED';range.hidden=!scheduled;opensInput.required=closesInput.required=scheduled;};
    updateRange();
    let pending=false,roundAttempt=null;
    const resetAttempt=()=>{roundAttempt=null;};
    for(const ctrl of [nameInput,yearInput,semSelect.control,templateSelect.control,modeSelect.control,opensInput,closesInput])ctrl.addEventListener('input',()=>{resetAttempt();updateRange();});
    const message=el('p','coord-feedback');message.setAttribute('role','status');
    const actions=el('div','coord-schedule-actions');actions.style.margin='4px 0 0';
    const cancelBtn=button('ยกเลิก',()=>{if(!pending)modal.close();});
    const submitBtn=button('สร้างรอบรับสมัครใหม่',null,{primary:true});submitBtn.type='submit';
    actions.append(cancelBtn,submitBtn);
    form.append(field('ชื่อรอบรับสมัคร',nameInput),pair,templateSelect.element,
      note('ระบบจะคัดลอกผู้ประสานงาน กรรมการ 3 ท่าน เส้นทางนักศึกษา TU (ภาคปกติ/ภาคพิเศษ หลักสูตร 61/66) และเกณฑ์วิชาการที่ยืนยันแล้วจากรอบต้นแบบให้อัตโนมัติ โดยไม่กระทบข้อมูลใบสมัครเดิม'),
      modeSelect.element,range,message,actions);
    const modal=dialog(root,'สร้างรอบรับสมัครใหม่',form,{signal,canClose:()=>!pending});
    modal.classList.add('coord-dialog--confirmation');
    modal.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(pending || !form.reportValidity())return;
      const trimmed=nameInput.value.trim();if(!trimmed){feedback(message,'กรุณาระบุชื่อรอบรับสมัคร',true);nameInput.focus();return;}
      const body={template_cycle_id:templateSelect.control.value,name:trimmed,academic_year:Number(yearInput.value),semester:Number(semSelect.control.value),mode:modeSelect.control.value};
      if(body.mode==='SCHEDULED'){
        body.opens_at=opensInput.value+':00+07:00';body.closes_at=closesInput.value+':00+07:00';
        if(Date.parse(body.closes_at)<=Date.parse(body.opens_at)){feedback(message,'วันปิดรับต้องอยู่หลังวันเปิดรับ',true);closesInput.focus();return;}
      }
      roundAttempt ||= {...body,operation_id:crypto.randomUUID()};
      pending=true;busy=true;for(const ctrl of form.querySelectorAll('input,select,button'))ctrl.disabled=true;
      feedback(message,'กำลังสร้างรอบรับสมัครใหม่…');
      try{
        const created=await request('/rounds',{method:'POST',body:roundAttempt});if(stopped())return;
        const nextCycle={id:created.id || created.cycle_id,name:created.name,academic_year:created.academic_year,semester:created.semester,status:created.status || 'OPEN'};
        cycles=[nextCycle,...cycles.filter(c=>c.id!==nextCycle.id)];
        cycleId=nextCycle.id;try{window.sessionStorage?.setItem('coed:coordinator:cycleId',cycleId);}catch{}
        dirty=false;academicDirty=false;scheduleAttempt=null;intakePanel=null;
        pending=false;busy=false;modal.close();drawHeader();load();
        feedback(status,'สร้างรอบรับสมัครใหม่แล้ว: '+nextCycle.name);status.focus();
      }catch(error){
        if(!stopped()){feedback(message,(error.message || 'สร้างรอบไม่สำเร็จ')+' · ข้อมูลที่กรอกยังอยู่ สามารถลองอีกครั้งได้',true);message.tabIndex=-1;message.focus();
          if(error.status===401)onSessionExpired?.();if(error.status===403)onAccessDenied?.('ไม่มีสิทธิ์ทำรายการในขอบเขตนี้');}
      }finally{pending=false;busy=false;if(!stopped()&&modal.isConnected)for(const ctrl of form.querySelectorAll('input,select,button'))ctrl.disabled=false;}
    });
    nameInput.focus();
  }
  async function loadSchedule(){const token=++queryToken;syncIntakeDisplay=null;content.replaceChildren(status,el('p','coord-loading','กำลังโหลดกำหนดการ…'));
    if(intakePanel?.cycleId!==cycleId){intakePanel=renderIntakeControls({request,cycleId,signal,onBusy:value=>{busy=value;},onSaved:saved=>{if(currentSchedule && saved?.control){currentSchedule={...currentSchedule,intake:saved.control};syncIntakeDisplay?.(saved.control);}}});intakeHost.replaceChildren(intakePanel.element);}
    try{const data=await request('/schedules/'+cycleId);if(stopped()||token!==queryToken)return;currentSchedule=data;schedulePage(data);}catch(error){failure(error);if(!stopped()&&token===queryToken)content.append(button('ลองโหลดกำหนดการอีกครั้ง',loadSchedule));}}
  function load(){if(page==='schedule')loadSchedule();else if(page==='tracking')trackingPage();else reviewPage();}
  async function start(){feedback(status,'กำลังโหลดรอบที่ได้รับมอบหมาย…');content.append(status);
    try{const options=await request('/options');if(stopped())return;cycles=options.cycles || [];canCreateRound=options.can_create_round!==false && cycles.length>0;
      let savedCycle=null;try{savedCycle=window.sessionStorage?.getItem('coed:coordinator:cycleId');}catch{}
      const preferred=cycles.find(c=>c.id===savedCycle)||cycles.find(c=>/2569/.test(c.name || ''))||cycles.find(c=>!/จำลอง/.test(c.name || ''))||cycles[0];
      cycleId=preferred?.id || '';try{if(cycleId)window.sessionStorage?.setItem('coed:coordinator:cycleId',cycleId);}catch{}
      drawHeader();feedback(status,'');if(!cycleId){content.append(note('ยังไม่มีรอบที่ได้รับมอบหมาย กรุณาติดต่อผู้ดูแลระบบ'));return;}load();}
    catch(error){failure(error);if(!stopped())content.append(button('ลองโหลดรอบอีกครั้ง',start));}}
  start();return root;
}
