// Interpret Gregorian civil dates. UTC arithmetic below advances calendar dates,
// never instants in the reporting zone. Reporting weeks begin on Monday.
const day = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0,10);
export function validDate(value) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && value >= '1900-01-01' && value <= '2200-12-31'
    && Number.isFinite(Date.parse(value)) && iso(Date.parse(value)) === value;
}
export function validRange(from,to) {
  return validDate(from) && validDate(to) && from <= to && Date.parse(to)-Date.parse(from) < 93*day;
}
function civilToday(zone,now) {
  const parts = new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
  const n = key => Number(parts.find(p=>p.type===key).value);
  return Date.UTC(n('year'),n('month')-1,n('day'));
}
export function relativeRange(rule,zone,now) {
  const today=civilToday(zone,now);
  let start=today, end=today;
  if(rule.unit==='days') start -= (rule.count-1)*day;
  if(rule.unit==='week') {
    start += (7*rule.offset-(new Date(today).getUTCDay()+6)%7)*day;
    end=start+6*day;
  }
  if(rule.unit==='month') {
    const d=new Date(today), month=d.getUTCMonth()+rule.offset;
    start=Date.UTC(d.getUTCFullYear(),month,1);
    end=Date.UTC(d.getUTCFullYear(),month+1,0);
  }
  return {from:iso(start),to:iso(end)};
}
const monthNames=['january يناير','february فبراير','march مارس','april ابريل','may مايو','june يونيو','july يوليو','august اغسطس','september سبتمبر','october اكتوبر','november نوفمبر','december ديسمبر'];
const datePattern='\\d{4}-\\d{2}-\\d{2}';
const relative=[
  ['days',1,'today|اليوم|النهارده'],
  ['week',0,'this week|هذا الاسبوع|الاسبوع (?:الحالي|ده)'],
  ['week',-1,'last week|previous week|الاسبوع (?:الماضي|السابق|اللي فات)'],
  ['week',1,'next week|الاسبوع (?:القادم|الجاي)'],
  ['month',0,'this month|current month|هذا الشهر|الشهر (?:الحالي|ده)'],
  ['month',-1,'last month|previous month|الشهر (?:الماضي|السابق|اللي فات)'],
  ['month',1,'next month|الشهر (?:القادم|الجاي)'],
];
function normalize(raw) {
  return raw.toLowerCase().normalize('NFKC').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
    .replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065f]/g,'').trim().replace(/[.!?؟]+$/u,'').replace(/\s+/g,' ');
}
function complete(from,to) {
  if(!validRange(from,to)) return {kind:'invalid',tooLong:Date.parse(to)-Date.parse(from)>=93*day};
  return {kind:'complete',from,to};
}
export function interpretDates(raw,zone,now,{reply=false}={}) {
  const text=normalize(raw);
  if(!text) return {kind:'missing'};
  const matches=[];
  function collect(pattern,resolve) {
    const re=new RegExp('(?<![\\p{L}\\d-])(?:'+pattern+')(?![\\p{L}\\d-])','gu');
    for(const m of text.matchAll(re)) matches.push({m,resolve});
  }
  // Consume a whole ISO expression before considering its individual dates.
  const dates=[...text.matchAll(new RegExp(datePattern,'g'))];
  if(dates.some(([d])=>!validDate(d))) return {kind:'invalid'};
  if(dates.length>=2) {
    collect('(?:from |من |between |بين )?('+datePattern+')\\s*(?:through|to|until|الى|حتى|و|and|–|—| - )\\s*('+datePattern+')',m=>complete(m[1],m[2]));
  } else if(dates.length===1) {
    collect('(?:(correct start|correct end|تصحيح البداية|تصحيح النهاية|start|from|since|end|through|until|منذ|من|الى|حتى|on|في|يوم)\\s*:?\\s+)?('+datePattern+')',m=>{
      if(m[1]==='on'||m[1]==='في'||m[1]==='يوم') return complete(m[2],m[2]);
      if(!m[1]) return {kind:'single',single:m[2]};
      const field=/end|through|until|الى|حتى|النهاية/.test(m[1])?'to':'from';
      return {kind:'boundary',[field]:m[2],correction:/correct|تصحيح/.test(m[1])};
    });
  }
  for(const [unit,offset,pattern] of relative) collect(pattern,()=>{
    const rule=unit==='days'?{unit,count:1}:{unit,offset};
    const {from,to}=relativeRange(rule,zone,now);
    return {...complete(from,to),rule};
  });
  collect('(?:last|past|اخر) (\\d{1,4}) (?:days|يوم|ايام)',m=>{
    const count=Number(m[1]);
    if(!count||count>93)return {kind:'invalid',tooLong:count>93};
    const rule={unit:'days',count};
    return {kind:'complete',...relativeRange(rule,zone,now),rule};
  });
  collect('('+monthNames.join(' ').split(' ').join('|')+') (\\d{4})',m=>{
    const month=monthNames.findIndex(names=>names.split(' ').includes(m[1]));
    return complete(iso(Date.UTC(+m[2],month,1)),iso(Date.UTC(+m[2],month+1,0)));
  });
  if(matches.length>1)return {kind:'ambiguous'};
  if(!matches.length) {
    if(/last year|this year|last quarter|السنه|السنة|العام الماضي/.test(text))return {kind:'unsupported',tooLong:true};
    return {kind:dates.length?'ambiguous':'unsupported'};
  }
  const {m,resolve}=matches[0];
  const remainder=(text.slice(0,m.index)+' '+text.slice(m.index+m[0].length)).trim();
  if(/\b(?:first|second|last) (?:day|week|half)|\b(?:start|end) of|\b(?:excluding|except|rather than)\b|(?:^|\s)(?:اول|اخر|نصف|نهاية|بداية|عدا|الا)(?:\s|$)/u.test(remainder))return {kind:'ambiguous'};
  if(reply && remainder)return {kind:'unsupported'};
  const prefix=text.slice(0,m.index).trim();
  if(/(?:\b(?:not|except|before|after|since|until|between|from|through|first|last|instead of|other than)|(?:^|\s)(?:قبل|بعد|غير|منذ|حتى|الى|من|باستثناء|اول|اخر))\s*$/u.test(prefix))return {kind:'ambiguous'};
  if(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|yesterday|tomorrow)\b|(?:^|\s)(?:امس|غدا|بكرة)(?:\s|$)/u.test(remainder))return {kind:'ambiguous'};
  if(/\d{4}|\b(?:or|except|before|after|since|until|between|from|through|yesterday|tomorrow)\b|(?:^|\s)(?:او|قبل|بعد|باستثناء|منذ|حتى|الى|ليس)(?:\s|$)/u.test(remainder))return {kind:'ambiguous'};
  return resolve(m);
}
