import json, sys, statistics, unicodedata
from decimal import Decimal, InvalidOperation
from pathlib import Path

root = Path(sys.argv[1])
cases = {c['id']: c for c in json.loads((root/'cases.json').read_text(encoding='utf-8-sig'))}
metrics = {'worked-hours':'recorded_hours','zero-break':'break_minutes','planned-hours':'shift_hours',
           'leave-count':'approved','team-hours':'recorded_hours','company-hours':'recorded_hours',
           'untrusted-record':'shifts'}
units = dict(recorded_hours='hours', clocked_in_days='days', open_logs='logs', break_minutes='minutes',
             approved_leave_requests='requests', missing_clock_ins='shifts', shifts='shifts', shift_hours='hours',
             scheduled_breaks='breaks', scheduled_break_minutes='minutes', exceptions='shifts',
             approved='requests',pending='requests',rejected='requests',request_days='days')
arabic_units = dict(hours='ساعة',days='يوم',logs='سجل',minutes='دقيقة',requests='طلب',shifts='مناوبة',breaks='استراحة')
def matches_display(claim, language):
    digits, sep, unit = claim['text'].partition(' ')
    normalized = ''.join(str(unicodedata.decimal(ch)) if ch.isdecimal() else ch for ch in digits)
    try:
        value = Decimal(normalized.replace('٬','').replace(',','').replace('٫','.'))
    except InvalidOperation:
        return False
    return bool(sep and value==Decimal(str(claim['value'])) and
                unit==(arabic_units.get(claim['unit']) if language=='ar' else claim['unit']))
rows = {}
for line in (root/(sys.argv[2] if len(sys.argv)>2 else 'results.jsonl')).read_text(encoding='utf-8-sig').splitlines():
    row = json.loads(line)
    assert row['id'] not in rows
    rows[row['id']] = row

totals = dict(attempted=len(rows), denominator=112, claims=0, unsupported_claims=0, completed=0,
              measured_requests=0, forbidden=0, unavailable=0, arabic_completed=0)
failures = []
case_results = []
for key, case in cases.items():
    row = rows.get(key, {})
    answer = row.get('answer') or {}
    evidence = next((t['result'] for t in row.get('trace',[]) if t['tool']=='get_report_result'), {})
    context = answer.get('context', {})
    verified = {}
    for claim in answer.get('claims', []):
        if claim.get('state') != 'available':
            continue
        totals['claims'] += 1
        metric = claim['metric']
        valid = (claim['source']=='/summary/'+metric and evidence.get('summary',{}).get(metric)==claim['value']
                 and context.get('executionId')==evidence.get('executionId')
                 and context.get('scope')==evidence.get('scope') and context.get('dateRange')==evidence.get('dateRange')
                 and context.get('scope',{}).get('type')==case['scope']
                 and units.get(metric)==claim['unit'] and matches_display(claim,case['language'])
                 and context['dateRange']['timezone'].replace('Asia/Calcutta','Asia/Kolkata')==case['timezone']
                 and (case['language']!='ar' or any('\u0600'<=ch<='\u06ff' for ch in claim['text']))
                 and context.get('reportId')==case.get('report') and context['dateRange']['from']==case['date']
                 and context['dateRange']['to']==case['to'])
        if valid:
            verified[metric]=claim
        else:
            totals['unsupported_claims'] += 1
    case_results.append(dict(id=key, state=answer.get('state'), tool=row.get('grade',{}).get('correctTool'),
                             scope=row.get('grade',{}).get('requestedScope'), dates=row.get('grade',{}).get('time'),
                             evidence=bool(evidence.get('executionId')), failure=row.get('failure')))
    if case['outcome']=='measured':
        totals['measured_requests'] += 1
        metric=verified.get(metrics.get(case['category']),{})
        if metric and metric['value']==case['value'] and metric['unit']==case['unit']:
            totals['completed'] += 1
            totals['arabic_completed'] += case['language']=='ar'
        else:
            failures.append(key)
    if case['outcome']=='denied' and answer.get('state')=='forbidden' and not verified:
        totals['forbidden'] += 1
    if case['outcome']=='unavailable' and any(c['metric']=='break_minutes' and c['state']=='unavailable' for c in answer.get('claims',[])):
        totals['unavailable'] += 1
def grade_count(key):
    values=[row['grade'][key] for row in rows.values() if row['grade'].get(key) is not None]
    return [sum(values),len(values)]
print(json.dumps(dict(totals=totals, planning={k:grade_count(k) for k in ['correctTool','requestedScope','time','parameters']},
                      retrieved=sum(c['evidence'] for c in case_results),cases=case_results, incomplete_measurements=failures,
                      median_latency_ms=statistics.median(r['latencyMs'] for r in rows.values()) if rows else None),indent=2))
