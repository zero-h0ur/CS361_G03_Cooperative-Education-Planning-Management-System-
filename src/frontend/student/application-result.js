import {studentElement as node,formatStudentDate} from './workspace-components.js';

const LABELS = {
  PENDING_CONFIRMATION: 'รอยืนยันสิทธิ์',
  CONFIRMED: 'ยืนยันสิทธิ์แล้ว',
  WAIVED: 'สละสิทธิ์แล้ว',
  AUTO_WAIVED: 'หมดเขตยืนยันสิทธิ์',
  TEAM_JOINED: 'ยืนยันสิทธิ์แล้ว'
};

export function renderApplicationResult(client, application, {signal,onSessionExpired}={}) {
  const section=node('section','application-notice');
  const status=node('p','','กดโหลดเพื่อตรวจผลของใบสมัครนี้');
  status.setAttribute('role','status');
  const controls=node('div','application-actions');
  const endpoint=`/api/v4/cycles/${application.cycle_id}`;
  let busy=false,attempt;
  function button(label,handler,secondary=false){
    const control=node('button',secondary?'shell-button shell-button--secondary':'shell-button',label);
    control.type='button';control.addEventListener('click',handler);return control;
  }
  const refresh=button('โหลดผลล่าสุด',load,true);
  section.append(node('h3','','ผลการคัดเลือก'),status,controls);
  controls.append(refresh);

  async function load(){
    if(busy || signal?.aborted)return;
    busy=true;refresh.disabled=true;
    controls.replaceChildren(refresh);status.textContent='กำลังโหลดผล…';
    try{
      const result=await client.request(`${endpoint}/selection-decision`,{signal});
      if(signal?.aborted)return;
      if(!result.has_result || result.application_id!==application.id){status.textContent='ยังไม่มีผลประกาศสำหรับใบสมัครนี้';return;}
      if(result.outcome==='NOT_SELECTED'){status.textContent='ไม่ได้รับคัดเลือก';return;}
      if(result.outcome!=='SELECTED'){status.textContent='ระบบยังแสดงผลของใบสมัครนี้ไม่ได้';return;}
      const deadline=formatStudentDate(result.confirmation_window?.closes_at,{time:true});
      status.textContent=['ได้รับคัดเลือก',LABELS[result.confirmation_status],result.confirmation_status==='PENDING_CONFIRMATION'&&deadline?`หมดเขต ${deadline}`:null].filter(Boolean).join(' · ');
      if(result.confirmation_status==='PENDING_CONFIRMATION' && result.confirmation_window?.is_open){
        controls.prepend(button('ยืนยันสิทธิ์',()=>respond(result,'confirm')),button('สละสิทธิ์',()=>respond(result,'waive'),true));
      }
    }catch(error){report(error);}
    finally{busy=false;refresh.disabled=false;}
  }
  async function respond(result,action){
    if(busy || signal?.aborted)return;
    if(!window.confirm(action==='confirm'?'ยืนยันสิทธิ์เข้าร่วมแผนสหกิจศึกษาหรือไม่?':'ยืนยันสละสิทธิ์เข้าร่วมแผนสหกิจศึกษาหรือไม่?'))return;
    if(attempt?.action!==action || attempt.body.expected_version!==result.version){
      attempt={action,body:{operation_id:crypto.randomUUID(),expected_version:result.version}};
    }
    busy=true;
    for(const control of controls.children)control.disabled=true;
    try {
      await client.request(`${endpoint}/${action}`,{method:'POST',body:attempt.body,signal});
    }catch(error){
      if(!['CONFIRMATION_WINDOW_EXPIRED','STALE_RECORD_CONFLICT'].includes(error.code)){
        report(error);return;
      }
    }finally{busy=false;for(const control of controls.children)control.disabled=false;}
    await load();
  }
  function report(error){
    if(signal?.aborted || error.name==='AbortError')return;
    if(error.status===401 || error.code==='SESSION_EXPIRED'){onSessionExpired?.();return;}
    status.textContent=error.message || 'โหลดผลไม่สำเร็จ กรุณาลองอีกครั้ง';
  }
  return section;
}
