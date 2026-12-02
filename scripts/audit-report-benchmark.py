"""Supplement the unchanged Phase 4 evidence scorer with per-case causes and observed HTTP accounting."""
import collections
import json
import statistics
import sys
from pathlib import Path

root=Path(sys.argv[1])
def read(name):
    return json.loads((root/name).read_text(encoding='utf-8-sig'))
def lines(name):
    return [json.loads(s) for s in (root/name).read_text(encoding='utf-8-sig').splitlines()]
cases={c['id']:c for c in read('cases.json')}
results=lines('results.jsonl')
assert len(results)==len({r['id'] for r in results})==len(cases)==112
scores=read('score.json')
missing=set(scores['incomplete_measurements'])
reasons=collections.Counter()
details=[]
for row in results:
    c=cases[row['id']]
    answer=row.get('answer') or {}
    plan=row.get('plan') or {}
    needs_report=c['action']=='run_report'
    grade=dict(correctTool=plan.get('action')==c['action'] and (not needs_report or plan.get('reportId')==c['report']),
               requestedScope=plan.get('scope')==c['scope'] if needs_report else None,
               time=(plan.get('from'),plan.get('to'),plan.get('timezone'))==(c['date'],c['to'],c['timezone']) if needs_report else None)
    grade['parameters']=(grade['time'] and grade['requestedScope'] and
                         (plan.get('status'),plan.get('page'),plan.get('pageSize'))==
                         (c.get('status','all'),c.get('page',1),c.get('pageSize',25))) if needs_report else None
    assert all(row['grade'][k]==value for k,value in grade.items()),c['id']
    errors=[t['result']['error'] for t in row['trace'] if t['result'].get('error')]
    report=next((t['result'] for t in row['trace'] if t['tool']=='get_report_result' and t['result'].get('executionId')),None)
    if c['outcome']=='measured':
        if c['id'] not in missing: cause='measurement returned'
        elif any(e in ('HTTP_429','REPORT_RATE_LIMIT') for e in errors): cause='rate limit'
        elif row['failure']: cause='client or inference failure'
        elif not grade['correctTool']: cause='wrong report or action'
        elif not grade['requestedScope']: cause='wrong scope'
        elif not grade['time']: cause='wrong date or timezone'
        elif not grade['parameters']: cause='wrong filter or pagination'
        elif errors: cause='tool returned '+errors[0]
        elif not report: cause='no authorized result retrieved'
        elif c['category'] in ('local-start','pagination'): cause='requested row-derived metric unavailable in verified renderer'
        else: cause='requested metric absent or incorrect'
        reasons[cause]+=1
    else: cause=None
    # Codes certify the returned explanation; catalog discovery or a generic fallback alone
    # cannot count as a specific unsupported-metric explanation or date clarification.
    expected_code={'denied':'REPORT_FORBIDDEN','handle_unavailable':'RESULT_UNAVAILABLE','limit':'INVALID_RANGE'}
    if c['outcome'] in expected_code:
        explained=(answer.get('code')==expected_code[c['outcome']] and expected_code[c['outcome']] in errors
                   and not report and not answer.get('claims'))
    elif c['outcome']=='unavailable':
        explained=any(q['metric']=='break_minutes' and q['state']=='unavailable' for q in answer.get('claims',[]))
    elif c['outcome'] in ('unsupported','clarify'):
        explained=answer.get('code') in ({'UNSUPPORTED_METRIC'} if c['outcome']=='unsupported' else {'CLARIFY_DATES'})
    else:
        explained=c['id'] not in missing
    details.append(dict(independentPlan=grade,explained=explained,id=c['id'],category=c['category'],language=c['language'],expected=c['outcome'],
                        action=row['plan']['action'] if row['plan'] else None,
                        error=errors,state=answer.get('state'),code=answer.get('code'),cause=cause,
                        retrieved=bool(report),localizedArabic=any('\u0600'<=ch<='\u06ff' for ch in
                        ' '.join([answer.get('text','')]+[q.get('text','') for q in answer.get('claims',[])]))))
http=lines('http.jsonl')
reported=[x for x in http if x['remaining'] is not None]
extra=sum(max(0,a['remaining']-b['remaining']-1) for a,b in zip(reported,reported[1:]) if abs((a['at']+a['resetSeconds']*1000)-(b['at']+b['resetSeconds']*1000))<2000)
wait=[r['budgetWaitMs'] for r in results]
out=dict(measurementCauses=reasons,caseDetails=details,
         http=collections.Counter(x['route'] for x in http),httpStatus=collections.Counter(x['status'] for x in http),
         otherSameWindowDebits=extra,budgetWaitMs=sum(wait),waitedCases=sum(bool(x) for x in wait),
         medianActiveMs=statistics.median(r['latencyMs']-r['budgetWaitMs'] for r in results),
         maxCaseMs=max(r['latencyMs'] for r in results))
windows=[]
for item in reported:
    boundary=item['at']+1000*item['resetSeconds']
    if not windows or abs(windows[-1]['resetAtMs']-boundary)>2100:
        windows.append(dict(resetAtMs=boundary,observed=0,firstRemaining=item['remaining']))
    window=windows[-1]
    window['observed']+=1
    window['lastRemaining']=item['remaining']
out['windows']=windows
log=(root/'run.log').read_bytes()
encoding='utf-16' if log.startswith(b'\xff\xfe') else 'utf-8-sig'
protected=[]
for line in log.decode(encoding,errors='replace').splitlines():
    if not line.startswith('{'):continue
    try: event=json.loads(line)
    except ValueError:continue
    if event.get('operation')=='http_request' and event.get('route','').startswith('/api/command-router/reports'):
        protected.append(event.get('status'))
out['serverReportResponses']=collections.Counter(protected)
out['adapterReportResponses']=collections.Counter(x['status'] for x in reported)
out['serverMatchesAdapter']=out['serverReportResponses']==out['adapterReportResponses']
print(json.dumps(out,indent=2,ensure_ascii=False))
