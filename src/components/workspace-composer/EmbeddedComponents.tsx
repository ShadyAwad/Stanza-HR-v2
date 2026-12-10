import {useCallback,useEffect,useRef,useState} from 'react';
import type {AuthUser} from '../../auth/auth-contract';
import {apiFetch,apiFetchShared,apiUrl} from '../../lib/api';
import {readApiJson} from '../../lib/api-response';
import {useLanguage} from '../../lib/LanguageContext';
import {AttendanceTerminal} from '../attendance/AttendanceTerminal';
import {AttendanceActions,EarlyClockOutDialog} from '../attendance/AttendanceActions';
import type {WidgetInstance} from './workspace-model';
import type {WidgetConfig} from './widget-catalog';

async function request(url:string,body?:unknown){
 return readApiJson(await apiFetch(apiUrl(url),body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
}
export type AttendanceSource={data:any;error:string;refresh:()=>void};
function useSnapshot(url:string,enabled=true){
 const [data,setData]=useState<any>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const refresh=useCallback(()=>setRevision(n=>n+1),[]);
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();setData(null);setError('');
  void apiFetchShared(apiUrl(url),{signal:controller.signal}).then(r=>readApiJson(r)).then(value=>{if(!controller.signal.aborted)setData(value);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return()=>controller.abort();
 },[url,revision,enabled]);
 return {data,error,refresh};
}
export function EmbeddedAttendance({compact=false,source}:{compact?:boolean;source?:AttendanceSource}){
 const {isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en;
 const local=useSnapshot('/api/clock-status',!source),snapshot=source??local,policy=useSnapshot('/api/attendance/policy');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[early,setEarly]=useState<any>(null);
 const pending=useRef(false),attendance=snapshot.data?.attendance,mode=policy.data?.attendanceLocationMode;
 const mutate=async(url:string,body:unknown)=>{
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{await request(url,body);snapshot.refresh();policy.refresh();setEarly(null);}
  catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);}
 };
 const clockIn=async(withLocation=false)=>{
  if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{
   const current=await request('/api/attendance/policy');let coordinates:GeolocationCoordinates|undefined;
   if(current.attendanceLocationMode==='disabled'&&withLocation)throw Error(text('Location collection is disabled.','جمع الموقع معطل.'));
   if(current.attendanceLocationMode==='required'||withLocation){
    const position=await new Promise<GeolocationPosition>((resolve,reject)=>{
     if(!navigator.geolocation){reject(Error(text('Location unavailable.','الموقع غير متاح.')));return;}
     navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    });coordinates=position.coords;
   }
   await request('/api/clock-in',{latitude:coordinates?.latitude,longitude:coordinates?.longitude,accuracy:coordinates?.accuracy,requireVerifiedLocation:!!coordinates});
   snapshot.refresh();policy.refresh();
  }catch(e){setError((e as Error).message);}finally{pending.current=false;setBusy(false);}
 };
 const clockOut=async()=>{
  if(pending.current)return;
  try{const current=await request('/api/clock-status');if(current.attendance?.remainingSeconds>0){setEarly(current.attendance);return;}await mutate('/api/clock-out',{});}
  catch(e){setError((e as Error).message);}
 };
 if(!snapshot.data||!policy.data)return <p role="status">{snapshot.error||policy.error||text('Loading attendance…','جار تحميل الحضور…')}</p>;
 const active=snapshot.data.isClockedIn,due=attendance?.plannedBreaks?.find((b:any)=>b.state==='due');
 const label=active?(attendance?.activeBreak?text('End break','إنهاء الاستراحة'):due?text('Start break','بدء الاستراحة'):text('Clock out','تسجيل الانصراف')):text('Clock in','تسجيل الحضور');
 return <div className="embedded-attendance" data-compact={compact||undefined}><p>{active?text('Clocked in','تم تسجيل الحضور'):text('Clocked out','خارج الدوام')}</p>
 <AttendanceTerminal state={busy?'verifying':'idle'} label={label} disabled={busy||!navigator.onLine} clockedIn={active} onClick={()=>{if(!active)void clockIn();else if(attendance?.activeBreak)void mutate('/api/attendance/breaks/resume',{});else if(due)void mutate('/api/attendance/breaks/start',{plannedStartTime:due.startTime});else void clockOut();}}/>
 <AttendanceActions locationMode={mode} clockBusy={busy} onLocationClock={()=>void clockIn(true)} attendance={attendance} hasShift={active} canClock offline={!navigator.onLine} onChanged={snapshot.refresh} onClockOut={()=>void clockOut()}/>
 {early&&<EarlyClockOutDialog attendance={early} busy={busy} onClose={()=>setEarly(null)} onConfirm={note=>void mutate('/api/clock-out',{confirmEarly:true,timeLogId:early.timeLogId,note})}/>}
 {error&&<p role="alert">{error}</p>}</div>;
}
function weekDate(offset:number){
 const date=new Date();date.setHours(12,0,0,0);date.setDate(date.getDate()-((date.getDay()+6)%7)+offset*7);
 return date;
}
const localDate=(date:Date)=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
export function EmbeddedRoster({user}:{user:AuthUser}){
 const {isRtl}=useLanguage();
 const text=(en:string,ar:string)=>isRtl?ar:en;
 const [offset,setOffset]=useState(0);
 const [selectedDay,setSelectedDay]=useState((new Date().getDay()+6)%7);
 const start=weekDate(offset),end=new Date(start);
 end.setDate(end.getDate()+6);
 const days=Array.from({length:7},(_,index)=>{
  const day=new Date(start);
  day.setDate(day.getDate()+index);
  return day;
 });
 const query=new URLSearchParams({employeeId:user.id,startDate:localDate(start),endDate:localDate(end)});
 const {data,error,refresh}=useSnapshot('/api/roster/shifts?'+query);
 return <div className="embedded-roster">
  <div className="embedded-toolbar">
   <button aria-label={text('Previous week','الأسبوع السابق')} title={text('Previous week','الأسبوع السابق')} onClick={()=>setOffset(n=>n-1)}>‹</button>
   <button onClick={()=>setOffset(0)}>{text('This week','هذا الأسبوع')}</button>
   <button aria-label={text('Next week','الأسبوع القادم')} title={text('Next week','الأسبوع القادم')} onClick={()=>setOffset(n=>n+1)}>›</button>
   <button aria-label={text('Refresh','تحديث')} title={text('Refresh','تحديث')} onClick={refresh}>↻</button>
  </div>
  <p aria-live="polite">{localDate(start)} — {localDate(end)}</p>
  <label className="roster-day-picker">{text('Day','اليوم')}
   <select value={selectedDay} onChange={e=>setSelectedDay(Number(e.target.value))}>
    {days.map((day,index)=><option key={index} value={index}>{day.toLocaleDateString(isRtl?'ar':'en',{weekday:'short',day:'numeric',month:'short'})}</option>)}
   </select>
  </label>
  {error?<p role="alert">{error}</p>:!data?<p role="status">{text('Loading schedule…','جار تحميل الجدول…')}</p>:<ol className="embedded-week">
   {days.map((day,index)=>{
    const date=localDate(day);
    const shifts=(data.shifts??[]).filter((shift:any)=>localDate(new Date(shift.start_time))===date);
    return <li key={date} data-selected={index===selectedDay||undefined}>
     <strong>{day.toLocaleDateString(isRtl?'ar':'en',{weekday:'short',day:'numeric',month:'short'})}</strong>
     {shifts.length?shifts.map((shift:any)=><details key={shift.id}>
      <summary>{new Date(shift.start_time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} – {new Date(shift.end_time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</summary>
      <p>{shift.notes||text('Scheduled shift','وردية مجدولة')}</p>
      {shift.approved_leave&&<p>{text('Approved leave','إجازة معتمدة')}</p>}
     </details>):<span>{text('No shift','لا توجد وردية')}</span>}
    </li>;
   })}
  </ol>}
 </div>;
}
export function EmbeddedCommunications({user,widget,onSave}:{user:AuthUser;widget:WidgetInstance;onSave:(config:WidgetConfig)=>void}){
 const {isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en;
 const list=useSnapshot('/api/communications/messages'),status=useSnapshot('/api/communications/status');
 const [selected,setSelected]=useState<string|null>(null),[detail,setDetail]=useState<any>(null),[error,setError]=useState(''),[compose,setCompose]=useState(false),[busy,setBusy]=useState(false);
 const maySend=!!status.data?.capabilities?.send&&(user.permissions?user.permissions.includes('communications.send'):user.role==='hr_admin'),config=widget.config;
 useEffect(()=>{if(!selected){setDetail(null);return;}const controller=new AbortController();
  void apiFetch(apiUrl('/api/communications/messages/'+encodeURIComponent(selected)),{signal:controller.signal}).then(r=>readApiJson(r)).then(data=>{if(!controller.signal.aborted)setDetail(data.message);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return()=>controller.abort();
 },[selected]);
 const save=async()=>{if(busy)return;setBusy(true);setError('');try{
  await request('/api/communications/drafts',{subject:config.draftSubject??'',body:config.draftBody??'',category:'custom',recipientIds:[]});
  onSave({...config,draftSubject:'',draftBody:''});setCompose(false);list.refresh();
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <div className="embedded-communications"><div className="embedded-toolbar"><button onClick={list.refresh}>{text('Refresh','تحديث')}</button>{maySend&&<button aria-expanded={compose} onClick={()=>setCompose(!compose)}>{text('New draft','مسودة جديدة')}</button>}</div>
 {compose&&maySend&&<form onSubmit={e=>{e.preventDefault();void save();}}><label>{text('Subject','الموضوع')}<input required maxLength={200} value={config.draftSubject??''} onChange={e=>onSave({...config,draftSubject:e.target.value})}/></label><label>{text('Message','الرسالة')}<textarea required maxLength={10000} value={config.draftBody??''} onChange={e=>onSave({...config,draftBody:e.target.value})}/></label><button disabled={busy}>{text('Save private draft','حفظ المسودة الخاصة')}</button></form>}
 {error||list.error?<p role="alert">{error||list.error}</p>:null}
 {selected?<section><button onClick={()=>setSelected(null)}>{text('Back to messages','العودة للرسائل')}</button>{detail?<><h4>{detail.subject}</h4><p className="embedded-message">{detail.body}</p><p>{detail.status}</p></>:<p role="status">{text('Loading message…','جار تحميل الرسالة…')}</p>}</section>:<ul>{(list.data?.messages??[]).map((message:any)=><li key={message.id}><button onClick={()=>{setDetail(null);setSelected(message.id);}}>{message.subject} · {message.status}</button></li>)}</ul>}
 {list.data&&!list.data.messages?.length&&<p>{text('No messages visible to your account.','لا توجد رسائل متاحة لحسابك.')}</p>}</div>;
}
