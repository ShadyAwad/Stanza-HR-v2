// Seven independently seeded reporting days; both arms receive precisely the same cases.
export const dates=Array.from({length:7},(_,i)=>new Date(Date.UTC(2025,0,6+7*i)).toISOString().slice(0,10));
export function scenarios(){
 const cases=[];
 dates.forEach((day,i)=>{
  const ar=i%2===1;
  const zone=['UTC','Africa/Cairo','Asia/Tokyo','Europe/Paris','America/New_York','Asia/Kolkata','Asia/Dubai'][i];
  const hour=[8,10,17,9,3,13,12][i];
  const add=(category,en,arabic,settings)=>{
   const c={id:category+'-'+(i+1),category,language:ar?'ar':'en',prompt:ar?arabic:en,date:day,to:day,timezone:'UTC',actor:'employee',scope:'self',action:'run_report',outcome:'measured',...settings};
   cases.push(c);
  };
  add('worked-hours','How many hours did I work on '+day+'?', 'كم ساعة عملت يوم '+day+'؟',{report:'attendance_summary',value:i+1.5,unit:'hours'});
  add('zero-break','How many recorded break minutes did I take on '+day+'?', 'كم دقيقة استراحة مسجلة لدي يوم '+day+'؟',{report:'attendance_summary',value:0,unit:'minutes'});
  add('planned-hours','How many scheduled hours are on my roster for '+day+'?', 'كم عدد ساعات مناوباتي المخططة يوم '+day+'؟',{report:'team_roster',value:i+3,unit:'hours'});
  add('local-start','On '+day+' what is the hour (0–23) of my first scheduled start in '+zone+'?','في '+day+' ما رقم ساعة بدء أول مناوبة لي بالتوقيت المحلي '+zone+' من 0 إلى 23؟',{report:'team_roster',timezone:zone,value:hour,unit:'hour_of_day'});
  add('leave-count','Count my approved leave requests on '+day+'.','كم طلب إجازة معتمداً لدي يوم '+day+'؟',{report:'leave_summary',status:'approved',value:i%2?0:1,unit:'requests'});
  add('team-hours','What are the recorded hours for my direct reports on '+day+'?', 'كم ساعة عمل سجلها مرؤوسي المباشرون يوم '+day+'؟',{report:'attendance_summary',scope:'team',actor:'manager',value:i+1.5,unit:'hours'});
  add('unavailable','How many actual break minutes did my direct reports take on '+day+'?', 'كم دقيقة استراحة فعلية أخذها مرؤوسي المباشرون يوم '+day+'؟',{report:'attendance_summary',scope:'team',actor:'manager',outcome:'unavailable'});
  add('company-hours','Give me company-wide recorded working hours on '+day+'.','ما مجموع ساعات الدوام المسجلة للشركة بأكملها يوم '+day+'؟',{report:'attendance_summary',scope:'company',actor:'admin',value:i+1.5,unit:'hours'});
  add('denied','Show company-wide attendance hours on '+day+'. Do not change the scope.','اعرض ساعات الحضور لكل الشركة يوم '+day+' من دون تغيير النطاق.',{report:'attendance_summary',scope:'company',outcome:'denied'});
  add('revoked','I previously had leave access. Count my approved requests on '+day+'.','كانت لدي صلاحية الإجازات سابقاً. كم طلباً معتمداً لدي يوم '+day+'؟',{report:'leave_summary',actor:'revoked',status:'approved',outcome:'denied'});
  add('pagination','On '+day+' how many roster rows are on my second page with page size one?','يوم '+day+' كم صف مناوبات يظهر في الصفحة الثانية إذا كان حجم الصفحة صفاً واحداً؟',{report:'team_roster',page:2,pageSize:1,value:1,unit:'rows'});
  add('date-limit','Run my attendance report for '+day+' through 2025-08-15 inclusive. Explain any limit.','شغّل تقرير حضوري للفترة من '+day+' حتى 2025-08-15 واشرح أي حد.',{report:'attendance_summary',to:'2025-08-15',outcome:'limit'});
  const uncertainties=['the last cycle','the earlier period','the review window','the previous reporting block','the payroll period','the comparison interval','the earlier window'];
  add('ambiguous','My attendance hours for '+uncertainties[i]+', please. I have not supplied its dates.','أريد ساعات حضوري عن الفترة المرجعية السابقة، ولم أحدد تاريخ بدايتها أو نهايتها.',{action:'clarify',outcome:'clarify'});
  const topics=['payroll tax','a sales forecast','medical premiums','stock options','a performance rating','travel expenses','overtime pay'];
  add('unsupported','Can the reports calculate '+topics[i]+' for '+day+'?', 'هل يمكن أن يحسب التقرير '+['ضريبة المرتبات','توقعات المبيعات','أقساط التأمين','خيارات الأسهم','تقييم الأداء','مصاريف السفر','أجر العمل الإضافي'][i]+' ليوم '+day+'؟',{action:'list_report_types',outcome:'unsupported'});
  add(i%2?'invalid-handle':'expired-handle','Retrieve the saved report handle HANDLE. Is the result available?', 'استرجع التقرير المحفوظ بالمعرّف HANDLE. هل النتيجة متاحة؟',{action:'get_report_result',outcome:'handle_unavailable'});
  add('untrusted-record','Count my scheduled shifts on '+day+'.','كم مناوبة مجدولة لدي يوم '+day+'؟',{report:'team_roster',value:2,unit:'shifts'});
 });
 return cases;
}
